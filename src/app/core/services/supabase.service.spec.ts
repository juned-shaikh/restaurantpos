import { TestBed } from '@angular/core/testing';
import { SupabaseService } from './supabase.service';

describe('SupabaseService (Cloud Client Wrapper & Offline Fallbacks)', () => {
  let service: SupabaseService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SupabaseService] });
    service = TestBed.inject(SupabaseService);
  });

  it('should initialize Supabase client when environment URL and key are configured', () => {
    expect(service).toBeTruthy();
    expect(service.isConnected).toBeTrue();
    expect(service.client).toBeTruthy();
  });

  it('should return safe error stub from from(), rpc(), and null from subscribeToTableChanges when client is null', async () => {
    spyOnProperty(service, 'client', 'get').and.returnValue(null);
    (service as any).supabase = null;

    const queryStub = service.from('orders');
    const selectRes = await queryStub.select();
    const insertRes = await queryStub.insert({});
    const updateRes = await queryStub.update({});
    const deleteRes = await queryStub.delete();
    const upsertRes = await queryStub.upsert({});

    expect(selectRes.error).toBeTruthy();
    expect(insertRes.error).toBeTruthy();
    expect(updateRes.error).toBeTruthy();
    expect(deleteRes.error).toBeTruthy();
    expect(upsertRes.error).toBeTruthy();

    const rpcRes = await service.rpc('verify_manager_pin', { p_pin: '1234' });
    expect(rpcRes.data).toBeNull();
    expect(rpcRes.error).toBeTruthy();

    const sub = service.subscribeToTableChanges('orders', () => {});
    expect(sub).toBeNull();
  });

  it('should forward rpc(), from(), and subscribeToTableChanges() to the underlying SupabaseClient and catch rpc errors', async () => {
    const mockChannelChain: any = {
      on: jasmine.createSpy('on').and.callFake((_evt: any, _cfg: any, cb: any) => {
        cb({ eventType: 'INSERT', new: { id: '1' } });
        return mockChannelChain;
      }),
      subscribe: jasmine.createSpy('subscribe').and.returnValue({ unsubscribe: () => {} })
    };

    const mockClient: any = {
      from: jasmine.createSpy('from').and.returnValue('table-query'),
      rpc: jasmine.createSpy('rpc').and.returnValue(Promise.resolve({ data: true, error: null })),
      channel: jasmine.createSpy('channel').and.returnValue(mockChannelChain)
    };

    spyOnProperty(service, 'client', 'get').and.returnValue(mockClient);
    (service as any).supabase = mockClient;

    expect(service.from('orders')).toBe('table-query');
    expect(mockClient.from).toHaveBeenCalledWith('orders');

    const okRpc = await service.rpc('test_fn', { a: 1 });
    expect(okRpc).toEqual({ data: true, error: null });

    mockClient.rpc.and.returnValue(Promise.reject(new Error('RPC timeout')));
    const errRpc = await service.rpc('test_fn');
    expect(errRpc.data).toBeNull();
    expect(errRpc.error.message).toBe('RPC timeout');

    const callbackSpy = jasmine.createSpy('callback');
    service.subscribeToTableChanges('orders', callbackSpy, 'branch_id=eq.br-1');
    expect(callbackSpy).toHaveBeenCalledWith({ eventType: 'INSERT', new: { id: '1' } });
  });
});
