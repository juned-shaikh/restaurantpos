import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { QrOrderComponent } from './qr-order.component';
import { MenuService } from '../../core/services/menu.service';
import { OrderService } from '../../core/services/order.service';
import { TableService } from '../../core/services/table.service';
import { TenantService } from '../../core/services/tenant.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { MenuCategory, MenuItem } from '../../core/models/menu.model';
import { Table } from '../../core/models/table.model';
import { Order } from '../../core/models/order.model';

describe('QrOrderComponent (Guest Self-Ordering & Bilingual Menu)', () => {
  let component: QrOrderComponent;
  let fixture: ComponentFixture<QrOrderComponent>;
  let queryParamsSubject: BehaviorSubject<Record<string, any>>;
  let tablesSubject: BehaviorSubject<Table[]>;
  let activeOrdersSubject: BehaviorSubject<Order[]>;

  let mockMenuService: any;
  let mockOrderService: any;
  let mockTableService: any;
  let mockTenantService: any;
  let mockAuthService: any;
  let mockToastService: any;

  const mockCategories: MenuCategory[] = [
    { id: 'cat-1', organization_id: 'org-1', name: 'Coffee', slug: 'coffee', display_order: 1, is_active: true },
    { id: 'cat-2', organization_id: 'org-1', name: 'Bakery', slug: 'bakery', display_order: 2, is_active: true }
  ];

  const mockItems: MenuItem[] = [
    {
      id: 'item-1',
      organization_id: 'org-1',
      category_id: 'cat-1',
      name: 'Iced Latte',
      price: 180,
      cost_price: 50,
      tax_rate: 5,
      is_veg: true,
      is_available: true,
      prep_time_mins: 5,
      display_order: 1,
      is_combo: false
    },
    {
      id: 'item-2',
      organization_id: 'org-1',
      category_id: 'cat-2',
      name: 'Croissant',
      price: 140,
      cost_price: 40,
      tax_rate: 5,
      is_veg: true,
      is_available: true,
      prep_time_mins: 5,
      display_order: 2,
      is_combo: false
    },
    {
      id: 'item-unavailable',
      organization_id: 'org-1',
      category_id: 'cat-2',
      name: 'Sold Out Muffin',
      price: 100,
      cost_price: 30,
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
      qr_token: 'tok-1',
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
      pos_x: 100,
      pos_y: 0,
      width: 80,
      height: 80,
      qr_token: 'tok-2',
      is_active: true
    }
  ];

  const mockTableOrder: Order = {
    id: 'ord-qr-1',
    organization_id: 'org-1',
    branch_id: 'br-1',
    order_number: 'ORD-77',
    order_type: 'QR_ORDER',
    table_id: 'tbl-2',
    table_number: 'T-02',
    status: 'PREPARING',
    items: [],
    subtotal: 180,
    discount_pct: 0,
    discount_amount: 0,
    taxable_amount: 180,
    cgst_amount: 4.5,
    sgst_amount: 4.5,
    round_off: 0,
    total_amount: 189,
    is_settled: false,
    created_at: '2026-06-15T12:00:00Z'
  };

  beforeEach(async () => {
    sessionStorage.clear();
    queryParamsSubject = new BehaviorSubject<Record<string, any>>({});
    tablesSubject = new BehaviorSubject<Table[]>(mockTables);
    activeOrdersSubject = new BehaviorSubject<Order[]>([]);

    mockMenuService = {
      categories$: new BehaviorSubject<MenuCategory[]>(mockCategories).asObservable(),
      items$: new BehaviorSubject<MenuItem[]>(mockItems).asObservable(),
      loadMenuForOrg: jasmine.createSpy('loadMenuForOrg')
    };

    mockOrderService = {
      activeOrders$: activeOrdersSubject.asObservable(),
      getOrderByTableId: jasmine.createSpy('getOrderByTableId').and.callFake((id: string) =>
        id === 'tbl-2' ? { ...mockTableOrder } : undefined
      ),
      submitGuestRequest: jasmine.createSpy('submitGuestRequest'),
      createOrder: jasmine.createSpy('createOrder').and.returnValue(Promise.resolve(mockTableOrder))
    };

    mockTableService = {
      tables$: tablesSubject.asObservable(),
      loadTablesForOrg: jasmine.createSpy('loadTablesForOrg'),
      getTableByQrToken: jasmine.createSpy('getTableByQrToken').and.callFake((tok: string) =>
        mockTables.find(t => t.qr_token === tok)
      )
    };

    mockTenantService = {
      currentOrg: { id: 'org-1', name: 'Artisan Brew' },
      switchTenant: jasmine.createSpy('switchTenant')
    };

    mockAuthService = {
      isAuthenticated: false
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule, RouterTestingModule],
      declarations: [QrOrderComponent, CustomSelectComponent],
      providers: [
        { provide: MenuService, useValue: mockMenuService },
        { provide: OrderService, useValue: mockOrderService },
        { provide: TableService, useValue: mockTableService },
        { provide: TenantService, useValue: mockTenantService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: ActivatedRoute, useValue: { queryParams: queryParamsSubject.asObservable() } },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  const createComp = () => {
    fixture = TestBed.createComponent(QrOrderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  it('should filter out unavailable items, resolve table by token, and switch tenant in-memory for unauthenticated QR scan', () => {
    queryParamsSubject.next({ orgId: 'org-guest', token: 'tok-2' });
    createComp();

    expect(sessionStorage.getItem('orderrestro_qr_session_org_id')).toBe('org-guest');
    expect(mockTenantService.switchTenant).toHaveBeenCalledWith('org-guest', false);
    expect(mockMenuService.loadMenuForOrg).toHaveBeenCalledWith('org-guest');
    expect(mockTableService.loadTablesForOrg).toHaveBeenCalledWith('org-guest');

    expect(component.isDirectScan).toBeTrue();
    expect(component.currentTable?.id).toBe('tbl-2');
    expect(component.items.length).toBe(2);
    expect(component.items.some(i => i.id === 'item-unavailable')).toBeFalse();
  });

  it('should not mutate tenant when authenticated staff opens QR simulator and should support table/category/language switching', () => {
    mockAuthService.isAuthenticated = true;
    queryParamsSubject.next({ orgId: 'org-other', tableId: 'tbl-1' });
    createComp();

    expect(mockTenantService.switchTenant).not.toHaveBeenCalled();
    expect(component.currentTable?.id).toBe('tbl-1');
    expect(component.tableOptions.length).toBe(2);

    // Table switch
    component.selectedTableId = 'tbl-2';
    component.onTableSwitch();
    expect(component.currentTable?.id).toBe('tbl-2');

    // Category filtering
    expect(component.filteredDishes.length).toBe(2);
    component.selectedCatId = 'cat-2';
    expect(component.filteredDishes.length).toBe(1);
    expect(component.filteredDishes[0].id).toBe('item-2');

    // Bilingual status labels
    component.activeTableOrder = { ...mockTableOrder, status: 'PREPARING' };
    expect(component.activeOrderStatusLabel).toBe('Chef Preparing');
    component.setLang('HI');
    expect(component.activeOrderStatusLabel).toBe('खाना बन रहा है');
    component.activeTableOrder = { ...mockTableOrder, status: 'READY' };
    expect(component.activeOrderStatusLabel).toBe('परोसने के लिए तैयार');
    component.activeTableOrder = { ...mockTableOrder, status: 'IN_KITCHEN' };
    expect(component.activeOrderStatusLabel).toBe('किचन में भेजा गया');
    component.activeTableOrder = null;
    expect(component.activeOrderStatusLabel).toBe('');
  });

  it('should add, increment, decrement, and remove items from guestCart', () => {
    createComp();
    component.incrementDish(mockItems[0]);
    component.incrementDish(mockItems[0]);
    component.addToGuestCart(mockItems[1]);

    expect(component.getCartItemQty('item-1')).toBe(2);
    expect(component.getCartItemQty('item-missing')).toBe(0);
    expect(component.totalGuestItemCount).toBe(3);
    expect(component.guestCartTotal).toBe(500);

    component.decrementDish('item-1');
    expect(component.getCartItemQty('item-1')).toBe(1);

    component.decrementDish('item-1');
    expect(component.getCartItemQty('item-1')).toBe(0);
    expect(component.guestCart.length).toBe(1);

    // Decrementing non-existent dish is a no-op
    component.decrementDish('item-1');
    expect(component.guestCart.length).toBe(1);
  });

  it('should guard callWaiter and requestBill when currentTable is null and submit requests when present', () => {
    createComp();
    component.currentTable = null;
    component.callWaiter();
    component.requestBill();
    expect(mockOrderService.submitGuestRequest).not.toHaveBeenCalled();

    component.currentTable = mockTables[0];
    component.callWaiter();
    expect(mockOrderService.submitGuestRequest).toHaveBeenCalledWith('tbl-1', 'T-01', 'CALL_WAITER', jasmine.any(String));
    expect(mockToastService.success).toHaveBeenCalled();

    component.requestBill();
    expect(mockOrderService.submitGuestRequest).toHaveBeenCalledWith('tbl-1', 'T-01', 'REQUEST_BILL', jasmine.any(String));
    expect(mockToastService.info).toHaveBeenCalled();
  });

  it('should enforce empty cart, invalid quantity/price, double-submit, and 10s cooldown guards on submitGuestOrder', async () => {
    createComp();

    // 1. Empty cart warns
    await component.submitGuestOrder();
    expect(mockToastService.warning).toHaveBeenCalledWith('Please add at least one item to your cart.');
    expect(mockOrderService.createOrder).not.toHaveBeenCalled();

    // 2. isSubmitting guard
    component.addToGuestCart(mockItems[0]);
    component.isSubmitting = true;
    await component.submitGuestOrder();
    expect(mockOrderService.createOrder).not.toHaveBeenCalled();
    component.isSubmitting = false;

    // 3. Invalid quantity (> 50) & negative price
    component.guestCart[0].quantity = 51;
    await component.submitGuestOrder();
    expect(mockToastService.error).toHaveBeenCalled();
    expect(mockOrderService.createOrder).not.toHaveBeenCalled();

    mockToastService.error.calls.reset();
    component.guestCart[0].quantity = 1;
    component.guestCart[0].unit_price = -10;
    await component.submitGuestOrder();
    expect(mockToastService.error).toHaveBeenCalled();
    expect(mockOrderService.createOrder).not.toHaveBeenCalled();

    // 4. Valid first order succeeds and triggers 10s cooldown on immediate second attempt
    component.guestCart[0].unit_price = 180;
    component.guestName = '  ';
    component.guestNotes = '  No ice  ';
    component.showCartReviewDrawer = true;

    await component.submitGuestOrder();

    expect(mockOrderService.createOrder).toHaveBeenCalledWith(
      'tbl-1',
      'T-01',
      'QR_ORDER',
      [jasmine.objectContaining({ menu_item_id: 'item-1', notes: 'No ice' })],
      'Self-Order Guest',
      ''
    );
    expect(component.guestCart.length).toBe(0);
    expect(component.guestNotes).toBe('');
    expect(component.showCartReviewDrawer).toBeFalse();
    expect(component.orderPlacedSuccess).toBeTrue();
    expect(component.isSubmitting).toBeFalse();

    // Immediate second order blocked by 10s cooldown
    mockOrderService.createOrder.calls.reset();
    mockToastService.warning.calls.reset();
    component.addToGuestCart(mockItems[0]);
    await component.submitGuestOrder();
    expect(mockToastService.warning).toHaveBeenCalledWith(
      jasmine.stringContaining('wait 10 seconds'),
      'Please Wait'
    );
    expect(mockOrderService.createOrder).not.toHaveBeenCalled();
  });

  it('should reset isSubmitting flag even if createOrder rejects', async () => {
    createComp();
    component.addToGuestCart(mockItems[0]);
    mockOrderService.createOrder.and.returnValue(Promise.reject(new Error('Network error')));

    await expectAsync(component.submitGuestOrder()).toBeRejected();
    expect(component.isSubmitting).toBeFalse();
  });
});
