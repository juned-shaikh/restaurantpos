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
import { BehaviorSubject, of } from 'rxjs';

describe('OrderService (POS Till & Settlement Engine)', () => {
  let service: OrderService;

  beforeEach(() => {
    const mockTaxCalculator = {
      calculateTax: jasmine.createSpy('calculateTax').and.returnValue({
        subtotal: 500,
        discountAmount: 0,
        taxableAmount: 500,
        cgstRate: 2.5,
        cgstAmount: 12.5,
        sgstRate: 2.5,
        sgstAmount: 12.5,
        totalTax: 25,
        roundOff: 0,
        grandTotal: 525,
        regime: 'INDIA_GST',
        taxLabel: 'CGST + SGST'
      }),
      generateUpiIntentString: jasmine.createSpy('generateUpiIntentString').and.returnValue('upi://pay?test')
    };

    const mockSoundService = {
      playSuccessChime: jasmine.createSpy('playSuccessChime'),
      playKotDing: jasmine.createSpy('playKotDing')
    };

    const mockTableService = {
      tableTransferred$: new BehaviorSubject(null),
      getTableById: jasmine.createSpy('getTableById').and.returnValue({ id: 'tbl-1', table_number: 'T-01' }),
      updateTableStatus: jasmine.createSpy('updateTableStatus')
    };

    const mockKdsService = {
      bumpTicket: jasmine.createSpy('bumpTicket')
    };

    const mockOfflineSync = {
      isOnline: true,
      syncQueue: jasmine.createSpy('syncQueue')
    };

    const mockSupabase = {
      client: null,
      from: jasmine.createSpy('from').and.returnValue({
        select: jasmine.createSpy('select').and.returnValue(Promise.resolve({ data: [], error: null })),
        insert: jasmine.createSpy('insert').and.returnValue(Promise.resolve({ error: null })),
        update: jasmine.createSpy('update').and.returnValue({
          eq: jasmine.createSpy('eq').and.returnValue(Promise.resolve({ error: null }))
        })
      })
    };

    const mockTenantService = {
      currentOrg: { id: 'org-test', name: 'Test Restro' },
      activeBranch: { id: 'br-test', name: 'Main' },
      currentOrg$: new BehaviorSubject({ id: 'org-test', name: 'Test Restro' })
    };

    const mockInventoryService = {
      deductStockForOrder: jasmine.createSpy('deductStockForOrder')
    };

    const mockStorageService = {
      getItem: jasmine.createSpy('getItem').and.returnValue(Promise.resolve([])),
      setItem: jasmine.createSpy('setItem').and.returnValue(Promise.resolve())
    };

    TestBed.configureTestingModule({
      providers: [
        OrderService,
        { provide: TaxCalculatorService, useValue: mockTaxCalculator },
        { provide: SoundService, useValue: mockSoundService },
        { provide: TableService, useValue: mockTableService },
        { provide: KdsService, useValue: mockKdsService },
        { provide: OfflineSyncService, useValue: mockOfflineSync },
        { provide: SupabaseService, useValue: mockSupabase },
        { provide: TenantService, useValue: mockTenantService },
        { provide: InventoryService, useValue: mockInventoryService },
        { provide: StorageService, useValue: mockStorageService }
      ]
    });

    service = TestBed.inject(OrderService);
  });

  it('should initialize OrderService and provide activeOrders$ observable', () => {
    expect(service).toBeTruthy();
    let orders: any = null;
    service.activeOrders$.subscribe(o => orders = o);
    expect(Array.isArray(orders)).toBeTrue();
  });

  it('should broadcast live till changes across dual-screen customer display', () => {
    let liveOrder: any = null;
    service.liveTillOrder$.subscribe(o => liveOrder = o);

    service.broadcastTillCart({
      order_type: 'DINE_IN',
      table_number: 'T-01',
      total_amount: 525,
      items: []
    });

    expect(liveOrder).toBeTruthy();
    expect((liveOrder as any).total_amount).toBe(525);
  });
});
