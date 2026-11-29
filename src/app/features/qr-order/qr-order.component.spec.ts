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
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { MenuCategory, MenuItem } from '../../core/models/menu.model';
import { Table } from '../../core/models/table.model';
import { Order } from '../../core/models/order.model';

describe('QrOrderComponent (View-Only Digital QR Menu)', () => {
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
      description: 'Chilled espresso with milk',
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
    order_type: 'DINE_IN',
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
      )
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

    await TestBed.configureTestingModule({
      imports: [FormsModule, RouterTestingModule],
      declarations: [QrOrderComponent, CustomSelectComponent],
      providers: [
        { provide: MenuService, useValue: mockMenuService },
        { provide: OrderService, useValue: mockOrderService },
        { provide: TableService, useValue: mockTableService },
        { provide: TenantService, useValue: mockTenantService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: ActivatedRoute, useValue: { queryParams: queryParamsSubject.asObservable() } }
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

  it('should not mutate tenant when authenticated staff opens QR menu and should support table, category, search, and language switching', () => {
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

    // Search filtering
    component.selectedCatId = 'ALL';
    component.searchQuery = 'latte';
    expect(component.filteredDishes.length).toBe(1);
    expect(component.filteredDishes[0].id).toBe('item-1');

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

  it('should render view-only menu without Call Waiter, Request Bill, Add to Cart, or Place Order controls', () => {
    createComp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.view-only-banner')).toBeTruthy();
    expect(compiled.querySelector('.quick-service-actions')).toBeNull();
    expect(compiled.querySelector('.add-to-cart-btn')).toBeNull();
    expect(compiled.querySelector('.floating-cart-bar')).toBeNull();
    expect(compiled.querySelector('.place-order-btn')).toBeNull();
  });
});
