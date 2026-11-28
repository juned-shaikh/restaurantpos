import { TestBed } from '@angular/core/testing';
import { RealtimeSyncService } from './realtime-sync.service';
import { SupabaseService } from './supabase.service';
import { KdsService } from './kds.service';
import { TableService } from './table.service';
import { OrderService } from './order.service';
import { SoundService } from './sound.service';
import { TenantService } from './tenant.service';

describe('RealtimeSyncService (Branch-Scoped Realtime Listeners)', () => {
  let service: RealtimeSyncService;
  let mockSupabaseService: any;
  let mockSoundService: any;
  let handlers: Record<string, (payload: any) => void>;

  beforeEach(() => {
    handlers = {};
    mockSupabaseService = {
      isConnected: true,
      subscribeToTableChanges: jasmine.createSpy('subscribeToTableChanges').and.callFake(
        (table: string, cb: (payload: any) => void) => {
          handlers[table] = cb;
        }
      )
    };

    mockSoundService = {
      playNewKotChime: jasmine.createSpy('playNewKotChime'),
      playCallWaiterAlert: jasmine.createSpy('playCallWaiterAlert')
    };

    TestBed.configureTestingModule({
      providers: [
        RealtimeSyncService,
        { provide: SupabaseService, useValue: mockSupabaseService },
        { provide: KdsService, useValue: {} },
        { provide: TableService, useValue: {} },
        { provide: OrderService, useValue: {} },
        { provide: SoundService, useValue: mockSoundService },
        { provide: TenantService, useValue: { activeBranch: { id: 'br-99' } } }
      ]
    });

    service = TestBed.inject(RealtimeSyncService);
  });

  it('should not subscribe when Supabase is disconnected', () => {
    mockSupabaseService.isConnected = false;
    service.initRealtimeListeners();
    expect(mockSupabaseService.subscribeToTableChanges).not.toHaveBeenCalled();
  });

  it('should subscribe once with branch filter and trigger sounds for matching events only', () => {
    service.initRealtimeListeners();
    service.initRealtimeListeners(); // Idempotent second call

    expect(mockSupabaseService.subscribeToTableChanges).toHaveBeenCalledTimes(4);
    expect(mockSupabaseService.subscribeToTableChanges).toHaveBeenCalledWith('orders', jasmine.any(Function), 'branch_id=eq.br-99');

    // Orders INSERT -> IN_KITCHEN plays KOT chime, SETTLED does not
    handlers['orders']({ eventType: 'INSERT', new: { status: 'SETTLED' } });
    expect(mockSoundService.playNewKotChime).not.toHaveBeenCalled();
    handlers['orders']({ eventType: 'INSERT', new: { status: 'IN_KITCHEN', order_number: '101' } });
    expect(mockSoundService.playNewKotChime).toHaveBeenCalledTimes(1);

    // KOT tickets INSERT
    handlers['kot_tickets']({ eventType: 'INSERT', new: { id: 'k-1' } });
    expect(mockSoundService.playNewKotChime).toHaveBeenCalledTimes(2);

    // Tables UPDATE -> BILL_REQUESTED plays alert, AVAILABLE does not
    handlers['tables']({ eventType: 'UPDATE', new: { status: 'AVAILABLE' } });
    expect(mockSoundService.playCallWaiterAlert).not.toHaveBeenCalled();
    handlers['tables']({ eventType: 'UPDATE', new: { status: 'BILL_REQUESTED' } });
    expect(mockSoundService.playCallWaiterAlert).toHaveBeenCalledTimes(1);

    // Guest requests INSERT
    handlers['table_guest_requests']({ eventType: 'INSERT', new: { id: 'gr-1' } });
    expect(mockSoundService.playCallWaiterAlert).toHaveBeenCalledTimes(2);
  });
});
