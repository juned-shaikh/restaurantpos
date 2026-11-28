import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { OrdersComponent } from './orders.component';
import { MenuService } from '../../core/services/menu.service';
import { OrderService } from '../../core/services/order.service';
import { TableService } from '../../core/services/table.service';
import { TaxCalculatorService } from '../../core/services/tax-calculator.service';
import { PrintService } from '../../core/services/print.service';
import { TenantService } from '../../core/services/tenant.service';
import { SecurityService } from '../../core/services/security.service';
import { QrCodeService } from '../../core/services/qr-code.service';
import { CrmService } from '../../core/services/crm.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { MenuCategory, MenuItem } from '../../core/models/menu.model';
import { Table } from '../../core/models/table.model';
import { Order } from '../../core/models/order.model';

describe('OrdersComponent (POS Billing, KOT Dispatch & Settlement)', () => {
  let component: OrdersComponent;
  let fixture: ComponentFixture<OrdersComponent>;
  let queryParamsSubject: BehaviorSubject<Record<string, any>>;
  let tablesSubject: BehaviorSubject<Table[]>;
  let currentOrgSubject: BehaviorSubject<any>;

  let mockMenuService: any;
  let mockOrderService: any;
  let mockTableService: any;
  let mockTaxCalculator: TaxCalculatorService;
  let mockPrintService: any;
  let mockTenantService: any;
  let mockQrCodeService: any;
  let mockCrmService: any;
  let mockToastService: any;

  const mockCategories: MenuCategory[] = [
    { id: 'cat-1', organization_id: 'org-1', name: 'Beverages', slug: 'beverages', display_order: 1, is_active: true },
    { id: 'cat-2', organization_id: 'org-1', name: 'Snacks', slug: 'snacks', display_order: 2, is_active: true }
  ];

  const mockItems: MenuItem[] = [
    {
      id: 'dish-1',
      organization_id: 'org-1',
      category_id: 'cat-1',
      name: 'Cappuccino',
      short_code: 'CAP',
      price: 150,
      cost_price: 40,
      tax_rate: 5,
      is_veg: true,
      is_available: true,
      prep_time_mins: 5,
      display_order: 1,
      is_combo: false,
      kitchen_station_id: 'st-bar'
    },
    {
      id: 'dish-2',
      organization_id: 'org-1',
      category_id: 'cat-2',
      name: 'Garlic Bread',
      short_code: 'GB',
      price: 120,
      cost_price: 35,
      tax_rate: 5,
      is_veg: true,
      is_available: true,
      prep_time_mins: 8,
      display_order: 2,
      is_combo: false
    },
    {
      id: 'dish-out',
      organization_id: 'org-1',
      category_id: 'cat-2',
      name: 'Out of Stock Cake',
      price: 200,
      cost_price: 60,
      tax_rate: 5,
      is_veg: true,
      is_available: false,
      prep_time_mins: 5,
      display_order: 3,
      is_combo: false
    }
  ];

  const mockTables: Table[] = [
    {
      id: 'tbl-1',
      organization_id: 'org-1',
      branch_id: 'br-1',
      floor_id: 'fl-1',
      table_number: 'T-01',
      capacity: 4,
      shape: 'RECTANGLE',
      status: 'AVAILABLE',
      pos_x: 0,
      pos_y: 0,
      width: 80,
      height: 80,
      qr_token: 'qr-tbl-1',
      is_active: true
    },
    {
      id: 'tbl-2',
      organization_id: 'org-1',
      branch_id: 'br-1',
      floor_id: 'fl-1',
      table_number: 'T-02',
      capacity: 2,
      shape: 'ROUND',
      status: 'OCCUPIED',
      current_order_id: 'ord-running',
      pos_x: 100,
      pos_y: 0,
      width: 80,
      height: 80,
      qr_token: 'qr-tbl-2',
      is_active: true
    }
  ];

  const runningOrder: Order = {
    id: 'ord-running',
    organization_id: 'org-1',
    branch_id: 'br-1',
    order_number: 'ORD-202',
    order_type: 'DINE_IN',
    table_id: 'tbl-2',
    table_number: 'T-02',
    status: 'IN_KITCHEN',
    items: [
      {
        id: 'oi-1',
        menu_item_id: 'dish-1',
        name: 'Cappuccino',
        quantity: 2,
        unit_price: 150,
        total_price: 300,
        modifiers: [],
        is_sent_to_kitchen: true
      }
    ],
    subtotal: 300,
    discount_pct: 0,
    discount_amount: 0,
    taxable_amount: 300,
    cgst_amount: 7.5,
    sgst_amount: 7.5,
    round_off: 0,
    total_amount: 315,
    is_settled: false,
    created_at: '2026-06-15T10:00:00Z'
  };

  beforeEach(async () => {
    queryParamsSubject = new BehaviorSubject<Record<string, any>>({});
    tablesSubject = new BehaviorSubject<Table[]>(mockTables);
    currentOrgSubject = new BehaviorSubject<any>({ id: 'org-1', name: 'Test Cafe' });

    mockMenuService = {
      categories$: new BehaviorSubject<MenuCategory[]>(mockCategories).asObservable(),
      items$: new BehaviorSubject<MenuItem[]>(mockItems).asObservable()
    };

    mockOrderService = {
      getOrderByTableId: jasmine.createSpy('getOrderByTableId').and.callFake((id: string) => {
        if (id === 'tbl-2') return { ...runningOrder, items: runningOrder.items.map(i => ({ ...i })) };
        return undefined;
      }),
      broadcastTillCart: jasmine.createSpy('broadcastTillCart'),
      createOrder: jasmine.createSpy('createOrder').and.callFake(
        async (tableId: string | undefined, tableNo: string | undefined, orderType: any, items: any[], custName: string, custPhone: string, discPct: number): Promise<Order> => ({
          id: 'ord-new',
          organization_id: 'org-1',
          branch_id: 'br-1',
          order_number: 'ORD-999',
          order_type: orderType,
          table_id: tableId,
          table_number: tableNo,
          customer_name: custName,
          customer_phone: custPhone,
          status: 'IN_KITCHEN',
          items: items.map(i => ({ ...i })),
          subtotal: 150,
          discount_pct: discPct,
          discount_amount: 0,
          taxable_amount: 150,
          cgst_amount: 3.75,
          sgst_amount: 3.75,
          round_off: 0.5,
          total_amount: 158,
          is_settled: false,
          created_at: '2026-06-15T12:00:00Z'
        })
      ),
      appendItemsToRunningOrder: jasmine.createSpy('appendItemsToRunningOrder').and.callFake((id: string, items: any[]) => ({
        ...runningOrder,
        id,
        items: [...runningOrder.items, ...items],
        total_amount: 441
      })),
      applyDiscountToOrder: jasmine.createSpy('applyDiscountToOrder').and.callFake((id: string, discPct: number) => ({
        ...runningOrder,
        id,
        discount_pct: discPct,
        total_amount: 284
      })),
      settleOrder: jasmine.createSpy('settleOrder'),
      settleOrderWithSplitPayments: jasmine.createSpy('settleOrderWithSplitPayments'),
      getOrderById: jasmine.createSpy('getOrderById').and.returnValue(undefined)
    };

    mockTableService = {
      tables$: tablesSubject.asObservable(),
      updateTableStatus: jasmine.createSpy('updateTableStatus')
    };

    mockTaxCalculator = new TaxCalculatorService();

    mockPrintService = {
      printOrderReceipt: jasmine.createSpy('printOrderReceipt')
    };

    mockTenantService = {
      currentOrg: { id: 'org-1', name: 'Test Cafe' },
      currentOrg$: currentOrgSubject.asObservable(),
      activeBranch: {
        id: 'br-1',
        name: 'Main Branch',
        default_cgst_pct: 2.5,
        default_sgst_pct: 2.5,
        is_tax_inclusive: false,
        upi_vpa: 'cafe@upi',
        upi_payee_name: 'Test Cafe'
      }
    };

    mockQrCodeService = {
      generateDataUrl: jasmine.createSpy('generateDataUrl').and.returnValue(Promise.resolve('data:image/png;base64,QR'))
    };

    mockCrmService = {
      recordOrderVisit: jasmine.createSpy('recordOrderVisit')
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule, RouterTestingModule],
      declarations: [OrdersComponent, CustomSelectComponent],
      providers: [
        { provide: MenuService, useValue: mockMenuService },
        { provide: OrderService, useValue: mockOrderService },
        { provide: TableService, useValue: mockTableService },
        { provide: TaxCalculatorService, useValue: mockTaxCalculator },
        { provide: PrintService, useValue: mockPrintService },
        { provide: TenantService, useValue: mockTenantService },
        { provide: SecurityService, useValue: {} },
        { provide: QrCodeService, useValue: mockQrCodeService },
        { provide: CrmService, useValue: mockCrmService },
        { provide: ActivatedRoute, useValue: { queryParams: queryParamsSubject.asObservable() } },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(OrdersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should filter available dishes by category and search query while excluding unavailable dishes', () => {
    expect(component.filteredDishes.length).toBe(2);
    expect(component.filteredDishes.some(d => d.id === 'dish-out')).toBeFalse();

    component.selectedCategoryId = 'cat-2';
    expect(component.filteredDishes.length).toBe(1);
    expect(component.filteredDishes[0].id).toBe('dish-2');

    component.selectedCategoryId = 'ALL';
    component.searchQuery = 'capp';
    expect(component.filteredDishes.length).toBe(1);
    expect(component.filteredDishes[0].id).toBe('dish-1');
  });

  it('should add dishes, merge identical unsent items, update quantities, and remove at 0', () => {
    component.addToCart(mockItems[0]);
    component.addToCart(mockItems[0]);

    expect(component.cartItems.length).toBe(1);
    expect(component.cartItems[0].quantity).toBe(2);
    expect(component.cartSubtotal).toBe(300);
    expect(component.totalCartCount).toBe(2);
    expect(component.unsentCartCount).toBe(1);
    expect(component.getItemCartCount('dish-1')).toBe(2);

    component.decreaseQty(component.cartItems[0]);
    expect(component.cartItems[0].quantity).toBe(1);

    component.decreaseQty(component.cartItems[0]);
    expect(component.cartItems.length).toBe(0);
    expect(component.getItemCartCount('dish-1')).toBe(0);
  });

  it('should not merge new dish with kitchen-sent or modified items', () => {
    component.addToCart(mockItems[0]);
    component.cartItems[0].is_sent_to_kitchen = true;
    component.addToCart(mockItems[0]);

    expect(component.cartItems.length).toBe(2);
    expect(component.unsentCartCount).toBe(1);
  });

  it('should customize item modifiers and kitchen notes and recalculate line total', () => {
    component.addToCart(mockItems[0]);
    const item = component.cartItems[0];

    // Guard when activeEditingItem is null
    component.activeEditingItem = null;
    component.saveItemModifiers();
    expect(component.showModifierModal).toBeFalse();

    component.openItemModifierModal(item);
    expect(component.showModifierModal).toBeTrue();

    const cheese = { name: 'Extra Cheese', price: 30 };
    const lessSpicy = { name: 'Less Spicy', price: 0 };
    component.togglePresetModifier(cheese);
    component.togglePresetModifier(lessSpicy);
    expect(component.isModifierSelected('Extra Cheese')).toBeTrue();

    // Toggle off
    component.togglePresetModifier(lessSpicy);
    expect(component.isModifierSelected('Less Spicy')).toBeFalse();

    // Append notes without duplicating
    component.appendQuickNote('Serve Extra Hot');
    component.appendQuickNote('Serve Extra Hot');
    component.appendQuickNote('Urgent / Rush Order');
    expect(component.editingItemNotes).toBe('Serve Extra Hot, Urgent / Rush Order');

    component.saveItemModifiers();
    expect(component.showModifierModal).toBeFalse();
    expect(item.modifiers.length).toBe(1);
    expect(item.total_price).toBe(180);

    component.removeModifier(item, item.modifiers[0]);
    expect(item.modifiers.length).toBe(0);
    expect(item.total_price).toBe(150);
  });

  it('should synchronize discount percentage and flat amount, including empty cart edge case', () => {
    // Empty cart resets both to 0
    component.discountPct = 10;
    component.onDiscountPctChange();
    expect(component.discountAmount).toBe(0);
    component.discountAmount = 50;
    component.onDiscountAmountChange();
    expect(component.discountPct).toBe(0);

    component.addToCart(mockItems[0]);
    component.addToCart(mockItems[0]); // subtotal = 300
    component.discountPct = 10;
    component.onDiscountPctChange();
    expect(component.discountAmount).toBe(30);

    component.discountAmount = 60;
    component.onDiscountAmountChange();
    expect(component.discountPct).toBe(20);
  });

  it('should switch order modes cleanly and clear cart on table removal or org switch', () => {
    component.selectedTableId = 'tbl-1';
    component.addToCart(mockItems[0]);
    component.customerName = 'Riya';
    component.customerPhone = '9999999999';

    // Same mode does nothing
    component.setOrderMode('DINE_IN');
    expect(component.cartItems.length).toBe(1);

    // Switching to TAKEAWAY clears table, cart, customer
    component.setOrderMode('TAKEAWAY');
    expect(component.orderType).toBe('TAKEAWAY');
    expect(component.selectedTableId).toBe('');
    expect(component.cartItems.length).toBe(0);
    expect(component.customerName).toBe('');

    // Switching back to DINE_IN resets cart
    component.addToCart(mockItems[0]);
    component.setOrderMode('DINE_IN');
    expect(component.cartItems.length).toBe(0);

    // Removing selected table resets cart
    component.selectedTableId = 'tbl-1';
    component.addToCart(mockItems[0]);
    tablesSubject.next([mockTables[1]]);
    expect(component.selectedTableId).toBe('');
    expect(component.cartItems.length).toBe(0);

    // Org switch resets cart
    component.selectedTableId = 'tbl-2';
    component.onTableSelect();
    expect(component.cartItems.length).toBe(1);
    currentOrgSubject.next({ id: 'org-2', name: 'Other Cafe' });
    expect(component.selectedTableId).toBe('');
    expect(component.cartItems.length).toBe(0);
  });

  it('should load running table order from query params and open payment when settle=true', fakeAsync(() => {
    queryParamsSubject.next({ tableId: 'tbl-2', settle: 'true' });
    tick(200);

    expect(component.selectedTableId).toBe('tbl-2');
    expect(component.orderType).toBe('DINE_IN');
    expect(component.cartItems.length).toBe(1);
    expect(component.cartItems[0].is_sent_to_kitchen).toBeTrue();
    expect(component.showPaymentModal).toBeTrue();
  }));

  it('should build tableOptions with running bill badge and ignore stale orders on AVAILABLE tables', () => {
    mockOrderService.getOrderByTableId.and.returnValue(runningOrder);
    const opts = component.tableOptions;
    expect(opts[0].badge).toBe('Available');
    expect(opts[0].subtext).not.toContain('Running Bill');
    expect(opts[1].badge).toBe('Occupied');
    expect(opts[1].subtext).toContain('Running Bill: ₹315');
  });

  it('should warn on empty cart pre-bill, print proforma and mark table BILL_REQUESTED when valid', () => {
    component.printPreBill();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockPrintService.printOrderReceipt).not.toHaveBeenCalled();

    component.selectedTableId = 'tbl-1';
    component.addToCart(mockItems[0]);
    component.printPreBill();

    expect(mockPrintService.printOrderReceipt).toHaveBeenCalledWith(
      jasmine.objectContaining({ order_number: 'ESTIMATE', table_id: 'tbl-1' }),
      mockTenantService.activeBranch,
      true
    );
    expect(mockTableService.updateTableStatus).toHaveBeenCalledWith('tbl-1', 'BILL_REQUESTED', jasmine.any(Number));
  });

  it('should guard empty or fully-sent KOTs and dispatch only unsent items when running order exists', async () => {
    await component.sendToKitchen();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockOrderService.createOrder).not.toHaveBeenCalled();

    // Load running order (all items already sent)
    component.selectedTableId = 'tbl-2';
    component.onTableSelect();
    await component.sendToKitchen();
    expect(mockToastService.info).toHaveBeenCalled();
    expect(mockOrderService.createOrder).not.toHaveBeenCalled();

    // Add 1 new dish -> should send ONLY the 1 new dish
    component.addToCart(mockItems[1]);
    await component.sendToKitchen();
    expect(mockOrderService.createOrder).toHaveBeenCalledWith(
      'tbl-2', 'T-02', 'DINE_IN',
      [jasmine.objectContaining({ menu_item_id: 'dish-2' })],
      '', '', 0
    );
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should handle openPayment guards, appending unsent dishes, discount sync, and QR fallback', async () => {
    await component.openPayment();
    expect(mockToastService.warning).toHaveBeenCalled();

    // Running order + unsent item -> appendItemsToRunningOrder
    component.selectedTableId = 'tbl-2';
    component.onTableSelect();
    component.addToCart(mockItems[1]);
    mockQrCodeService.generateDataUrl.and.returnValue(Promise.reject(new Error('QR error')));

    await component.openPayment();
    expect(mockOrderService.appendItemsToRunningOrder).toHaveBeenCalled();
    expect(component.showPaymentModal).toBeTrue();

    // Running order with no unsent items but changed discount -> applyDiscountToOrder
    component.showPaymentModal = false;
    component.discountPct = 10;
    await component.openPayment();
    expect(mockOrderService.applyDiscountToOrder).toHaveBeenCalledWith('ord-running', 10);
  });

  it('should compute quick cash, change due, split tender balance, and enforce split settlement guard', async () => {
    component.addToCart(mockItems[0]); // 150 + 5% = 158
    await component.openPayment();

    component.setPaymentMode('CASH');
    component.setQuickCash(200);
    expect(component.cashChangeDue).toBe(42);
    component.addQuickCash(50);
    expect(component.cashReceived).toBe(250);
    expect(component.quickCashSuggestions).toContain(158);

    // Underpaid cash clamps change to 0
    component.setQuickCash(100);
    expect(component.changeToReturn).toBe(0);

    // Split tender
    component.setPaymentMode('SPLIT');
    component.addSplitTender('CASH', 0); // ignored
    expect(component.splitPayments.length).toBe(0);

    component.addSplitTender('CASH', 100);
    expect(component.totalPaidSoFar).toBe(100);
    expect(component.remainingBalance).toBe(58);

    // Remaining balance > 0 blocks settlement
    component.confirmSettlementAndPrint();
    expect(mockToastService.error).toHaveBeenCalled();
    expect(mockOrderService.settleOrderWithSplitPayments).not.toHaveBeenCalled();

    // Pay remaining balance -> settles
    component.addSplitTender('UPI', 58);
    expect(component.remainingBalance).toBe(0);
    component.confirmSettlementAndPrint();

    expect(mockOrderService.settleOrderWithSplitPayments).toHaveBeenCalledWith(
      'ord-new',
      jasmine.arrayContaining([
        jasmine.objectContaining({ payment_mode: 'CASH', amount: 100 }),
        jasmine.objectContaining({ payment_mode: 'UPI', amount: 58 })
      ])
    );
    expect(mockPrintService.printOrderReceipt).toHaveBeenCalled();
    expect(mockCrmService.recordOrderVisit).toHaveBeenCalled();
    expect(component.showPaymentModal).toBeFalse();
    expect(component.cartItems.length).toBe(0);
  });

  it('should settle single payment mode and ignore completeSettlement when no active order', async () => {
    component.activeOrderToSettle = null;
    component.completeSettlement();
    expect(mockOrderService.settleOrder).not.toHaveBeenCalled();

    component.orderType = 'TAKEAWAY';
    component.customerName = 'Asha';
    component.customerPhone = '9876543210';
    component.addToCart(mockItems[0]);
    await component.openPayment();
    component.setPaymentMode('CARD');
    component.completeSettlement();

    expect(mockOrderService.settleOrder).toHaveBeenCalledWith('ord-new', 'CARD', 158);
    expect(mockCrmService.recordOrderVisit).toHaveBeenCalledWith('Asha', '9876543210', 158);
  });

  it('should handle Escape, F8, and F9 keyboard shortcuts', () => {
    component.showPaymentModal = true;
    component.handleKeyboardShortcuts(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.showPaymentModal).toBeFalse();

    component.showModifierModal = true;
    component.handleKeyboardShortcuts(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.showModifierModal).toBeFalse();

    const sendSpy = spyOn(component, 'sendOrderToKitchen');
    const paySpy = spyOn(component, 'openPaymentModal');

    // Empty cart should not trigger F8/F9
    component.handleKeyboardShortcuts(new KeyboardEvent('keydown', { key: 'F8' }));
    component.handleKeyboardShortcuts(new KeyboardEvent('keydown', { key: 'F9' }));
    expect(sendSpy).not.toHaveBeenCalled();
    expect(paySpy).not.toHaveBeenCalled();

    component.addToCart(mockItems[0]);
    component.handleKeyboardShortcuts(new KeyboardEvent('keydown', { key: 'F8' }));
    component.handleKeyboardShortcuts(new KeyboardEvent('keydown', { key: 'F9' }));
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(paySpy).toHaveBeenCalledTimes(1);
  });
});
