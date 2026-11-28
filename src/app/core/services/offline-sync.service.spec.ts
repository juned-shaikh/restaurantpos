import { TestBed } from '@angular/core/testing';
import { OfflineSyncService } from './offline-sync.service';
import { SupabaseService } from './supabase.service';
import { StorageService } from './storage.service';
import { Order } from '../models/order.model';
import { Expense } from '../models/finance.model';

describe('OfflineSyncService (IndexedDB Offline Queue & Cloud Reconciliation)', () => {
  let service: OfflineSyncService;
  let mockSupabaseService: any;
  let mockStorageService: any;

  const sampleOrder: Order = {
    id: 'ord-off-1',
    organization_id: 'org-1',
    branch_id: 'br-1',
    order_number: '101',
    order_type: 'DINE_IN',
    status: 'IN_KITCHEN',
    items: [],
    subtotal: 200,
    discount_pct: 0,
    discount_amount: 0,
    taxable_amount: 200,
    cgst_amount: 5,
    sgst_amount: 5,
    round_off: 0,
    total_amount: 210,
    is_settled: false,
    created_at: '2026-06-15T10:00:00Z'
  };

  const sampleExpense: Expense = {
    id: 'exp-off-1',
    organization_id: 'org-1',
    branch_id: 'br-1',
    category_name: 'Dairy & Fresh Produce',
    amount: 150,
    payment_mode: 'CASH',
    paid_to: 'Dairy',
    description: 'Milk',
    expense_date: '2026-06-15'
  };

  beforeEach(async () => {
    mockSupabaseService = {
      client: null,
      from: jasmine.createSpy('from')
    };

    mockStorageService = {
      getItem: jasmine.createSpy('getItem').and.callFake(() => Promise.resolve([])),
      setItem: jasmine.createSpy('setItem').and.returnValue(Promise.resolve()),
      removeItem: jasmine.createSpy('removeItem').and.returnValue(Promise.resolve())
    };

    TestBed.configureTestingModule({
      providers: [
        OfflineSyncService,
        { provide: SupabaseService, useValue: mockSupabaseService },
        { provide: StorageService, useValue: mockStorageService }
      ]
    });

    service = TestBed.inject(OfflineSyncService);
    await (service as any).loadQueuesFromStorage();
    (service as any).isOnlineSubject.next(false);
  });

  it('should queue and deduplicate orders, inventory updates, and expenses and track queuedCount', () => {
    service.queueOrder(sampleOrder);
    service.queueOrder({ ...sampleOrder, total_amount: 250 }); // deduplicate by id
    expect(service.getQueuedOrders().length).toBe(1);
    expect(service.getQueuedOrders()[0].total_amount).toBe(250);
    expect(service.getQueuedOrders()[0].special_notes).toContain('[SAVED OFFLINE]');

    service.queueInventoryUpdate('inv-1', 12, false, 65);
    service.queueInventoryUpdate('inv-1', 10, true, 65); // deduplicate
    expect(service.getQueuedInventory().length).toBe(1);
    expect(service.getQueuedInventory()[0].current_stock).toBe(10);

    service.queueExpense(sampleExpense);
    expect(service.getQueuedExpenses().length).toBe(1);
    expect(service.queuedCount).toBe(3);

    service.clearQueue();
    expect(service.queuedCount).toBe(0);
    expect(mockStorageService.removeItem).toHaveBeenCalledTimes(3);
  });

  it('should return 0 from autoSync when Supabase client is unavailable', async () => {
    service.queueOrder(sampleOrder);
    expect(await service.autoSync()).toBe(0);
    expect(service.queuedCount).toBe(1);
  });

  it('should sync queued orders, inventory, and expenses to Supabase and retain failed items', async () => {
    service.queueOrder(sampleOrder);
    service.queueOrder({ ...sampleOrder, id: 'ord-fail', order_number: '102' });
    service.queueInventoryUpdate('inv-1', 8, true);
    service.queueExpense(sampleExpense);

    mockSupabaseService.client = {};
    mockSupabaseService.from.and.callFake((table: string) => {
      if (table === 'orders') {
        return {
          upsert: (payload: any) => Promise.resolve(
            payload.id === 'ord-fail'
              ? { error: new Error('RLS error') }
              : { error: null }
          )
        };
      }
      if (table === 'inventory_items') {
        return {
          update: () => ({ eq: () => Promise.resolve({ error: null }) })
        };
      }
      if (table === 'expenses') {
        return {
          upsert: () => Promise.resolve({ error: null })
        };
      }
      return {};
    });

    const synced = await service.autoSync();
    expect(synced).toBe(3); // 1 order + 1 inventory + 1 expense
    expect(service.getQueuedOrders().length).toBe(1);
    expect(service.getQueuedOrders()[0].id).toBe('ord-fail');
    expect(service.getQueuedInventory().length).toBe(0);
    expect(service.getQueuedExpenses().length).toBe(0);
    expect(service.queuedCount).toBe(1);
  });
});
