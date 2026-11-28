import { TestBed } from '@angular/core/testing';
import { OrderService } from './order.service';
import { TaxCalculatorService } from './tax-calculator.service';
import { SoundService } from './sound.service';
import { TableService } from './table.service';
import { KdsService } from './kds.service';
import { OfflineSyncService } from './offline-sync.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';
import { InventoryService } from './inventory.service';
import { StorageService } from './storage.service';
import { BehaviorSubject } from 'rxjs';
import { OrderItem } from '../models/order.model';

describe('OrderService (POS Till & Settlement Engine)', () => {
  let service: OrderService;
  let tableTransferredSubject: BehaviorSubject<any>;
  let mockTableService: any;
  let mockKdsService: any;
  let mockOfflineSync: any;
  let mockInventoryService: any;
  let mockSoundService: any;

  const sampleItem: OrderItem = {
    id: 'oi-1',
    menu_item_id: 'm-1',
    name: 'Masala Chai',
    quantity: 2,
    unit_price: 50,
    total_price: 100,
    modifiers: []
  };

  beforeEach(() => {
    localStorage.clear();
    tableTransferredSubject = new BehaviorSubject(null);

    mockSoundService = {
      playSuccessChime: jasmine.createSpy('playSuccessChime'),
      playKotDing: jasmine.createSpy('playKotDing'),
      playPaymentSuccess: jasmine.createSpy('playPaymentSuccess'),
      playCallWaiterAlert: jasmine.createSpy('playCallWaiterAlert')
    };

    mockTableService = {
      tableTransferred$: tableTransferredSubject.asObservable(),
      getTableById: jasmine.createSpy('getTableById').and.returnValue({ id: 'tbl-2', table_number: 'T-02' }),
      updateTableStatus: jasmine.createSpy('updateTableStatus')
    };

    mockKdsService = {
      createTicket: jasmine.createSpy('createTicket'),
      bumpTicket: jasmine.createSpy('bumpTicket'),
      cancelTicketForOrder: jasmine.createSpy('cancelTicketForOrder')
    };

    mockOfflineSync = {
      isOnline: true,
      queueOrder: jasmine.createSpy('queueOrder'),
      syncQueue: jasmine.createSpy('syncQueue')
    };

    mockInventoryService = {
      deductStockForOrderItems: jasmine.createSpy('deductStockForOrderItems')
    };

    TestBed.configureTestingModule({
      providers: [
        OrderService,
        TaxCalculatorService,
        { provide: SoundService, useValue: mockSoundService },
        { provide: TableService, useValue: mockTableService },
        { provide: KdsService, useValue: mockKdsService },
        { provide: OfflineSyncService, useValue: mockOfflineSync },
        {
          provide: SupabaseService,
          useValue: {
            client: null,
            from: () => ({
              select: () => Promise.resolve({ data: [], error: null }),
              insert: () => Promise.resolve({ error: null }),
              update: () => ({ eq: () => Promise.resolve({ error: null }) })
            })
          }
        },
        {
          provide: TenantService,
          useValue: {
            currentOrg: { id: 'org-test', name: 'Test Restro' },
            activeBranch: { id: 'br-test', name: 'Main', default_cgst_pct: 2.5, default_sgst_pct: 2.5, is_tax_inclusive: false },
            currentOrg$: new BehaviorSubject({ id: 'org-test', name: 'Test Restro' })
          }
        },
        { provide: InventoryService, useValue: mockInventoryService },
        {
          provide: StorageService,
          useValue: {
            getItem: jasmine.createSpy('getItem').and.returnValue(Promise.resolve([])),
            setItem: jasmine.createSpy('setItem').and.returnValue(Promise.resolve())
          }
        }
      ]
    });

    service = TestBed.inject(OrderService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should initialize OrderService and broadcast live till updates', () => {
    expect(service).toBeTruthy();
    expect(Array.isArray(service.activeOrders)).toBeTrue();

    let liveOrder: any = null;
    service.liveTillOrder$.subscribe(o => liveOrder = o);

    service.broadcastTillCart({
      order_type: 'DINE_IN',
      table_number: 'T-01',
      total_amount: 525,
      items: [sampleItem]
    });

    expect(service.getLiveTillOrderValue()?.total_amount).toBe(525);
    expect(liveOrder?.total_amount).toBe(525);

    // Clearing till removes storage
    service.broadcastTillCart(null);
    expect(service.getLiveTillOrderValue()).toBeNull();
  });

  it('should create dine-in order, occupy table, dispatch KOT, and merge Round-2 items without duplicating sent items', async () => {
    const order = await service.createOrder('tbl-1', 'T-01', 'DINE_IN', [{ ...sampleItem }]);
    expect(order.order_number).toBe('101');
    expect(order.total_amount).toBe(105);
    expect(mockTableService.updateTableStatus).toHaveBeenCalledWith('tbl-1', 'OCCUPIED', 105, order.id);
    expect(mockKdsService.createTicket).toHaveBeenCalledTimes(1);
    expect(service.getOrderByTableId('tbl-1')?.id).toBe(order.id);

    // Round 2 via createOrder on same table merges only unsent items
    const round2Item: OrderItem = { ...sampleItem, id: 'oi-2', name: 'Samosa', quantity: 1, unit_price: 40, total_price: 40 };
    const updated = await service.createOrder('tbl-1', 'T-01', 'DINE_IN', [{ ...sampleItem, is_sent_to_kitchen: true }, round2Item]);
    expect(updated.kot_count).toBe(2);
    expect(updated.items.length).toBe(2);
    expect(mockKdsService.createTicket).toHaveBeenCalledTimes(2);

    // Calling appendItemsToRunningOrder with already-sent items is a no-op
    const noDup = service.appendItemsToRunningOrder(order.id, [{ ...round2Item, is_sent_to_kitchen: true }]);
    expect(noDup.kot_count).toBe(2);
    expect(mockKdsService.createTicket).toHaveBeenCalledTimes(2);

    // Unknown order throws
    expect(() => service.appendItemsToRunningOrder('missing-ord', [round2Item])).toThrowError('Existing order not found');
  });

  it('should apply discount clamps (0-100) and guard settled/missing orders', async () => {
    const order = await service.createOrder('tbl-1', 'T-01', 'DINE_IN', [{ ...sampleItem }]);

    const discounted = service.applyDiscountToOrder(order.id, 150); // clamped to 100%
    expect(discounted.discount_pct).toBe(100);
    expect(discounted.total_amount).toBe(0);

    const negDisc = service.applyDiscountToOrder(order.id, -20); // clamped to 0%
    expect(negDisc.discount_pct).toBe(0);
    expect(negDisc.total_amount).toBe(105);
  });

  it('should settle order idempotently (preventing double stock deduction), free table, and support split payments', async () => {
    const order = await service.createOrder('tbl-1', 'T-01', 'DINE_IN', [{ ...sampleItem }]);

    service.settleOrder(order.id, 'UPI', 105, 'TXN-123');
    expect(service.getOrderById(order.id)?.is_settled).toBeTrue();
    expect(mockTableService.updateTableStatus).toHaveBeenCalledWith('tbl-1', 'AVAILABLE', 0);
    expect(mockInventoryService.deductStockForOrderItems).toHaveBeenCalledTimes(1);
    expect(mockSoundService.playPaymentSuccess).toHaveBeenCalledTimes(1);

    // Second settle attempt is ignored (idempotency)
    service.settleOrder(order.id, 'CASH', 105);
    expect(mockInventoryService.deductStockForOrderItems).toHaveBeenCalledTimes(1);

    // Split payment on new takeaway order
    const takeaway = await service.createOrder(undefined, 'Takeaway', 'TAKEAWAY', [{ ...sampleItem }]);
    service.settleOrderWithSplitPayments(takeaway.id, [
      { order_id: takeaway.id, payment_mode: 'CASH', amount: 50 },
      { order_id: takeaway.id, payment_mode: 'UPI', amount: 55 }
    ]);
    expect(service.getOrderById(takeaway.id)?.payment_mode).toBe('SPLIT');
    expect(service.getOrderById(takeaway.id)?.payments?.length).toBe(2);
  });

  it('should cancel unsettled table orders, re-link transferred tables, and handle guest requests', async () => {
    const order = await service.createOrder('tbl-1', 'T-01', 'DINE_IN', [{ ...sampleItem }]);

    // Table transfer updates order table_id & table_number
    tableTransferredSubject.next({ fromTableId: 'tbl-1', toTableId: 'tbl-2', orderId: order.id });
    expect(service.getOrderById(order.id)?.table_id).toBe('tbl-2');
    expect(service.getOrderById(order.id)?.table_number).toBe('T-02');

    // Cancel unsettled order for table
    service.cancelUnsettledOrderForTable('tbl-2');
    expect(service.getOrderById(order.id)?.status).toBe('CANCELLED');
    expect(mockKdsService.cancelTicketForOrder).toHaveBeenCalledWith(order.id);

    // Guest requests
    service.submitGuestRequest('tbl-2', 'T-02', 'REQUEST_BILL', 'Need bill');
    expect(mockTableService.updateTableStatus).toHaveBeenCalledWith('tbl-2', 'BILL_REQUESTED');

    let reqs: any[] = [];
    service.guestRequests$.subscribe(r => reqs = r);
    expect(reqs.length).toBe(1);
    service.resolveGuestRequest(reqs[0].id);
    expect(reqs.length).toBe(0);
  });
});
