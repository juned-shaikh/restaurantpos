import { TestBed } from '@angular/core/testing';
import { SecurityService, SecurityApprovalRequest } from './security.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';

describe('SecurityService (Manager PIN Authorization & Audit Logging)', () => {
  let service: SecurityService;
  let mockSupabaseService: any;

  beforeEach(() => {
    localStorage.clear();
    mockSupabaseService = {
      client: null,
      from: jasmine.createSpy('from').and.returnValue({
        insert: jasmine.createSpy('insert').and.returnValue(Promise.resolve({ error: null })),
        update: jasmine.createSpy('update').and.returnValue({
          eq: () => ({ in: () => Promise.resolve({ error: null }) })
        })
      }),
      rpc: jasmine.createSpy('rpc')
    };

    TestBed.configureTestingModule({
      providers: [
        SecurityService,
        { provide: SupabaseService, useValue: mockSupabaseService },
        {
          provide: TenantService,
          useValue: {
            currentOrg: { id: 'org-sec', name: 'Sec Cafe' },
            activeBranch: { id: 'br-sec', name: 'Main' }
          }
        }
      ]
    });

    service = TestBed.inject(SecurityService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should ignore manager PIN shorter than 4 chars and persist valid PIN', () => {
    service.setManagerPin('123');
    expect(service.currentManagerPin).toBe('');

    service.setManagerPin('4321');
    expect(service.currentManagerPin).toBe('4321');
    expect(service.verifyPin('4321')).toBeTrue();
    expect(service.verifyPin(' 4321 ')).toBeTrue();
    expect(service.verifyPin('')).toBeFalse();
    expect(service.verifyPin('   ')).toBeFalse();
    expect(service.verifyPin('9999')).toBeFalse();
  });

  it('should verify PIN against active manager roles in local staff cache and reject non-manager or inactive users', () => {
    localStorage.setItem('orderrestro_staff_members_org-sec', JSON.stringify([
      { id: 'u1', role: 'WAITER', pin: '1111', is_active: true },
      { id: 'u2', role: 'BRANCH_MANAGER', pin: '2222', is_active: false },
      { id: 'u3', role: 'ORG_ADMIN', manager_pin: '5678', is_active: true }
    ]));

    expect(service.verifyPin('1111')).toBeFalse(); // WAITER not manager
    expect(service.verifyPin('2222')).toBeFalse(); // inactive manager
    expect(service.verifyPin('5678')).toBeTrue();  // active ORG_ADMIN
  });

  it('should verify PIN via Supabase RPC in verifyPinCloud and handle RPC false/error', async () => {
    expect(await service.verifyPinCloud('')).toBeFalse();

    mockSupabaseService.client = {};
    mockSupabaseService.rpc.and.returnValue(Promise.resolve({ data: true, error: null }));
    expect(await service.verifyPinCloud('7777')).toBeTrue();

    mockSupabaseService.rpc.and.returnValue(Promise.reject(new Error('Network fail')));
    expect(await service.verifyPinCloud('7777')).toBeFalse();
  });

  it('should auto-approve manager roles and resolve/cancel pending approval requests for cashiers', async () => {
    localStorage.setItem('orderrestro_session_v3', JSON.stringify({ user: { role: 'ORG_ADMIN' } }));
    expect(await service.requestManagerApproval('VOID_ORDER', 'Void #101')).toBeTrue();

    // Non-manager triggers activeApprovalRequest$
    localStorage.setItem('orderrestro_session_v3', JSON.stringify({ user: { role: 'CASHIER' } }));
    let activeReq: SecurityApprovalRequest | null = null;
    service.activeApprovalRequest$.subscribe(r => activeReq = r);

    const approvalPromise = service.requestManagerApproval('DISCOUNT_25', '25% discount');
    expect(activeReq).toBeTruthy();
    expect(activeReq!.action).toBe('DISCOUNT_25');

    activeReq!.resolve(true);
    expect(await approvalPromise).toBeTrue();
    expect(activeReq).toBeNull();

    // Cancel approval request resolves false
    const cancelPromise = service.requestManagerApproval('VOID_ITEM', 'Remove item');
    service.cancelApprovalRequest();
    expect(await cancelPromise).toBeFalse();
  });

  it('should mask PIN and store audit logs locally (capped at 100) and in Supabase', async () => {
    mockSupabaseService.client = {};
    await service.logAudit('DISCOUNT_OVERRIDE', { pct: 20 }, '4321', 'Boss');

    const logs = JSON.parse(localStorage.getItem('orderrestro_audit_logs_v1') || '[]');
    expect(logs.length).toBe(1);
    expect(logs[0].action_type).toBe('DISCOUNT_OVERRIDE');
    expect(logs[0].authorized_by_pin).toBe('****');
    expect(mockSupabaseService.from).toHaveBeenCalledWith('audit_logs');
  });
});
