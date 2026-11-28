import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { AnalyticsComponent } from './analytics.component';
import { AnalyticsService, TableBreakdown, KitchenBreakdown } from '../../core/services/analytics.service';
import { OrderService } from '../../core/services/order.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { LiveDashboardKPIs, PeakHourSlot, ItemSalesVelocity, CustomerRetentionMetric } from '../../core/models/analytics.model';
import { Order } from '../../core/models/order.model';

describe('AnalyticsComponent (Live KPIs, Timeframe Filtering & CSV Export)', () => {
  let component: AnalyticsComponent;
  let fixture: ComponentFixture<AnalyticsComponent>;
  let activeOrdersSubject: BehaviorSubject<Order[]>;
  let peakHoursSubject: BehaviorSubject<PeakHourSlot[]>;
  let salesVelocitySubject: BehaviorSubject<ItemSalesVelocity[]>;
  let mockToastService: any;

  const mockKpis: LiveDashboardKPIs = {
    today_sales: 4500,
    today_orders_count: 12,
    active_tables_count: 4,
    total_tables_count: 10,
    occupancy_rate_pct: 40,
    pending_kot_count: 3,
    avg_prep_time_mins: 9,
    cash_in_drawer: 2000,
    upi_sales_collected: 2500
  };

  const mockTableBreakdown: TableBreakdown = { available: 5, occupied: 4, reserved: 1, cleaning: 0 };
  const mockKitchenBreakdown: KitchenBreakdown = { new: 1, accepted: 1, preparing: 1, ready: 2 };
  const mockRetention: CustomerRetentionMetric = {
    total_registered_customers: 120,
    new_customers_this_month: 18,
    repeat_customers_pct: 62,
    avg_spend_per_customer: 420,
    points_redeemed_value: 950
  };

  const makeOrder = (overrides: Partial<Order>): Order => ({
    id: 'ord-1',
    organization_id: 'org-1',
    branch_id: 'br-1',
    order_number: 'ORD-101',
    order_type: 'DINE_IN',
    status: 'SETTLED',
    items: [],
    subtotal: 500,
    discount_pct: 0,
    discount_amount: 0,
    taxable_amount: 500,
    cgst_amount: 12.5,
    sgst_amount: 12.5,
    round_off: 0,
    total_amount: 525,
    payment_mode: 'CASH',
    is_settled: true,
    created_at: new Date().toISOString(),
    ...overrides
  });

  beforeEach(async () => {
    activeOrdersSubject = new BehaviorSubject<Order[]>([]);
    peakHoursSubject = new BehaviorSubject<PeakHourSlot[]>([
      { hour_label: '13:00 - 14:00', order_count: 15, sales_amount: 6200, occupancy_intensity: 85 }
    ]);
    salesVelocitySubject = new BehaviorSubject<ItemSalesVelocity[]>([
      {
        menu_item_id: 'm-1',
        item_name: 'Masala Chai',
        category_name: 'Beverages',
        quantity_sold: 42,
        gross_revenue: 1680,
        ingredient_cost: 420,
        gross_margin_pct: 75,
        velocity_rank: 1
      }
    ]);

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error')
    };

    const mockAnalyticsService = {
      kpis$: new BehaviorSubject(mockKpis).asObservable(),
      tableBreakdown$: new BehaviorSubject(mockTableBreakdown).asObservable(),
      kitchenBreakdown$: new BehaviorSubject(mockKitchenBreakdown).asObservable(),
      recentTransactions$: new BehaviorSubject<Order[]>([]).asObservable(),
      peakHours$: peakHoursSubject.asObservable(),
      salesVelocity$: salesVelocitySubject.asObservable(),
      retention$: new BehaviorSubject(mockRetention).asObservable()
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [AnalyticsComponent, CustomSelectComponent],
      providers: [
        { provide: AnalyticsService, useValue: mockAnalyticsService },
        { provide: OrderService, useValue: { activeOrders$: activeOrdersSubject.asObservable() } },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AnalyticsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize KPIs, breakdowns, retention metrics, and switch tabs/timeframes', () => {
    expect(component).toBeTruthy();
    expect(component.kpis.today_sales).toBe(4500);
    expect(component.tableBreakdown.occupied).toBe(4);
    expect(component.kitchenBreakdown.ready).toBe(2);
    expect(component.retention.repeat_customers_pct).toBe(62);

    component.setActiveReport('velocity');
    expect(component.activeReport).toBe('velocity');

    component.onTimeframeSelect('week');
    expect(component.selectedTimeframe).toBe('week');
    expect(component.timeframeTitle).toBe("This Week's");

    const titles: Record<string, string> = {
      today: "Today's",
      week: "This Week's",
      month: "This Month's",
      last3m: 'Last 3 Months',
      last6m: 'Last 6 Months',
      year: "This Year's (YTD)"
    };
    for (const [tf, expected] of Object.entries(titles)) {
      component.onTimeframeSelect(tf);
      expect(component.timeframeTitle).toBe(expected);
    }
  });

  it('should exclude CANCELLED and unsettled orders from displayedRevenue/cash/upi while supporting split payments', () => {
    const todayIso = new Date().toISOString();
    activeOrdersSubject.next([
      makeOrder({ id: 'o1', status: 'SETTLED', is_settled: true, total_amount: 500, payment_mode: 'CASH', created_at: todayIso }),
      makeOrder({
        id: 'o2',
        status: 'SETTLED',
        is_settled: true,
        total_amount: 400,
        payment_mode: 'SPLIT',
        payments: [
          { order_id: 'o2', payment_mode: 'CASH', amount: 150 },
          { order_id: 'o2', payment_mode: 'UPI', amount: 250 }
        ],
        created_at: todayIso
      }),
      makeOrder({ id: 'o3', status: 'IN_KITCHEN', is_settled: false, total_amount: 999, payment_mode: 'CASH', created_at: todayIso }),
      makeOrder({ id: 'o4', status: 'CANCELLED', is_settled: false, total_amount: 300, payment_mode: 'UPI', created_at: todayIso }),
      makeOrder({ id: 'o5', status: 'SETTLED', is_settled: true, total_amount: 200, payment_mode: 'CARD', created_at: todayIso })
    ]);

    // Cancelled (o4) excluded -> 4 active/settled orders in displayedOrders
    expect(component.displayedOrders).toBe(4);
    // Settled revenue: 500 + 400 + 200 = 1100 (o3 unsettled excluded)
    expect(component.displayedRevenue).toBe(1100);
    // Cash: 500 + 150 = 650
    expect(component.displayedCash).toBe(650);
    // UPI: 250
    expect(component.displayedUpi).toBe(250);
  });

  describe('Timeframe Date Boundaries', () => {
    beforeEach(() => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date(2026, 5, 15, 14, 0, 0)); // June 15, 2026
    });

    afterEach(() => {
      jasmine.clock().uninstall();
    });

    it('should validate orders across today, week, month, last3m, last6m, year, and invalid/default cases', () => {
      expect(component.isOrderInTimeframe('', 'today')).toBeFalse();

      const todayDate = new Date(2026, 5, 15, 10, 0, 0).toISOString();
      const fiveDaysAgo = new Date(2026, 5, 10, 10, 0, 0).toISOString();
      const earlyMonth = new Date(2026, 5, 2, 10, 0, 0).toISOString();
      const aprilDate = new Date(2026, 3, 20, 10, 0, 0).toISOString();
      const janDate = new Date(2026, 0, 15, 10, 0, 0).toISOString();
      const prevYear = new Date(2025, 10, 15, 10, 0, 0).toISOString();

      expect(component.isOrderInTimeframe(todayDate, 'today')).toBeTrue();
      expect(component.isOrderInTimeframe(fiveDaysAgo, 'today')).toBeFalse();
      expect(component.isOrderInTimeframe(fiveDaysAgo, 'week')).toBeTrue();
      expect(component.isOrderInTimeframe(earlyMonth, 'week')).toBeFalse();
      expect(component.isOrderInTimeframe(earlyMonth, 'month')).toBeTrue();
      expect(component.isOrderInTimeframe(aprilDate, 'month')).toBeFalse();
      expect(component.isOrderInTimeframe(aprilDate, 'last3m')).toBeTrue();
      expect(component.isOrderInTimeframe(janDate, 'last3m')).toBeFalse();
      expect(component.isOrderInTimeframe(janDate, 'last6m')).toBeTrue();
      expect(component.isOrderInTimeframe(janDate, 'year')).toBeTrue();
      expect(component.isOrderInTimeframe(prevYear, 'year')).toBeFalse();
      expect(component.isOrderInTimeframe(prevYear, 'all')).toBeTrue();
    });
  });

  it('should warn when exporting empty peak hours or velocity data, and export CSV when populated', () => {
    const createObjUrlSpy = spyOn(URL, 'createObjectURL').and.returnValue('blob:mock-csv');
    const mockLink = document.createElement('a');
    const clickSpy = spyOn(mockLink, 'click');
    const createElSpy = spyOn(document, 'createElement').and.returnValue(mockLink);

    // Populated peak hours CSV
    component.exportPeakHoursCsv();
    expect(createObjUrlSpy).toHaveBeenCalled();
    expect(createElSpy).toHaveBeenCalledWith('a');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(mockToastService.success).toHaveBeenCalled();

    // Populated velocity CSV
    component.exportVelocityCsv();
    expect(clickSpy).toHaveBeenCalledTimes(2);

    // Empty guards
    component.peakHours = [];
    component.exportPeakHoursCsv();
    expect(mockToastService.warning).toHaveBeenCalledWith('No peak hours data available to export.');

    component.salesVelocity = [];
    component.exportVelocityCsv();
    expect(mockToastService.warning).toHaveBeenCalledWith('No sales velocity data available to export.');
  });
});
