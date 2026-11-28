import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { AnalyticsService } from './analytics.service';
import { OrderService } from './order.service';
import { TableService } from './table.service';
import { KdsService } from './kds.service';
import { CrmService } from './crm.service';
import { Order } from '../models/order.model';
import { Table } from '../models/table.model';
import { KotTicket } from '../models/kds.model';
import { Customer } from '../models/crm.model';

describe('AnalyticsService (Reactive Real-Time KPIs, Velocity & Retention)', () => {
  let service: AnalyticsService;
  let ordersSubject: BehaviorSubject<Order[]>;
  let tablesSubject: BehaviorSubject<Table[]>;
  let ticketsSubject: BehaviorSubject<KotTicket[]>;
  let customersSubject: BehaviorSubject<Customer[]>;

  beforeEach(() => {
    ordersSubject = new BehaviorSubject<Order[]>([]);
    tablesSubject = new BehaviorSubject<Table[]>([]);
    ticketsSubject = new BehaviorSubject<KotTicket[]>([]);
    customersSubject = new BehaviorSubject<Customer[]>([]);

    TestBed.configureTestingModule({
      providers: [
        AnalyticsService,
        { provide: OrderService, useValue: { activeOrders$: ordersSubject.asObservable() } },
        { provide: TableService, useValue: { tables$: tablesSubject.asObservable() } },
        { provide: KdsService, useValue: { tickets$: ticketsSubject.asObservable() } },
        { provide: CrmService, useValue: { customers$: customersSubject.asObservable() } }
      ]
    });
  });

  it('should compute zeroed KPIs safely when all streams are empty', fakeAsync(() => {
    service = TestBed.inject(AnalyticsService);
    tick(450);

    let kpis: any;
    service.kpis$.subscribe(k => kpis = k);
    expect(kpis.today_sales).toBe(0);
    expect(kpis.occupancy_rate_pct).toBe(0);
    expect(kpis.avg_prep_time_mins).toBe(0);
  }));

  it('should aggregate settled sales, split payments, occupancy, KDS breakdown, velocity, and retention', fakeAsync(() => {
    service = TestBed.inject(AnalyticsService);
    const now = new Date();
    const today13 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 13, 30, 0).toISOString();

    ordersSubject.next([
      {
        id: 'o-1',
        organization_id: 'org-1',
        branch_id: 'br-1',
        order_number: '101',
        order_type: 'DINE_IN',
        status: 'SETTLED',
        is_settled: true,
        payment_mode: 'SPLIT',
        payments: [
          { order_id: 'o-1', payment_mode: 'CASH', amount: 200 },
          { order_id: 'o-1', payment_mode: 'UPI', amount: 300 }
        ],
        items: [{ menu_item_id: 'm1', name: 'Chai', quantity: 5, unit_price: 40, total_price: 200, modifiers: [] }],
        subtotal: 500,
        discount_pct: 0,
        discount_amount: 0,
        taxable_amount: 500,
        cgst_amount: 0,
        sgst_amount: 0,
        round_off: 0,
        total_amount: 500,
        created_at: today13
      },
      {
        id: 'o-cancel',
        organization_id: 'org-1',
        branch_id: 'br-1',
        order_number: '102',
        order_type: 'TAKEAWAY',
        status: 'CANCELLED',
        is_settled: false,
        items: [{ menu_item_id: 'm1', name: 'Chai', quantity: 10, unit_price: 40, total_price: 400, modifiers: [] }],
        subtotal: 400,
        discount_pct: 0,
        discount_amount: 0,
        taxable_amount: 400,
        cgst_amount: 0,
        sgst_amount: 0,
        round_off: 0,
        total_amount: 400,
        created_at: today13
      }
    ]);

    tablesSubject.next([
      { id: 't1', organization_id: 'org-1', branch_id: 'br-1', floor_id: 'f1', table_number: 'T-01', capacity: 4, shape: 'ROUND', status: 'AVAILABLE', pos_x: 0, pos_y: 0, width: 80, height: 80, qr_token: 'q1', is_active: true },
      { id: 't2', organization_id: 'org-1', branch_id: 'br-1', floor_id: 'f1', table_number: 'T-02', capacity: 4, shape: 'ROUND', status: 'OCCUPIED', pos_x: 0, pos_y: 0, width: 80, height: 80, qr_token: 'q2', is_active: true }
    ]);

    ticketsSubject.next([
      { id: 'k1', organization_id: 'org-1', branch_id: 'br-1', order_id: 'o-1', order_number: '101', kot_number: 'KOT-101', table_number: 'T-02', order_type: 'DINE_IN', status: 'PREPARING', items: [], created_at: new Date(Date.now() - 10 * 60000).toISOString() },
      { id: 'k2', organization_id: 'org-1', branch_id: 'br-1', order_id: 'o-2', order_number: '103', kot_number: 'KOT-103', table_number: 'T-03', order_type: 'DINE_IN', status: 'READY', items: [], created_at: today13 }
    ]);

    customersSubject.next([
      { id: 'c1', organization_id: 'org-1', full_name: 'A', phone: '9820011111', total_spent: 500, visit_count: 3, loyalty_points: 100, referral_code: 'A1', membership_tier: 'GOLD', created_at: new Date().toISOString() },
      { id: 'c2', organization_id: 'org-1', full_name: 'B', phone: '9820022222', total_spent: 200, visit_count: 1, loyalty_points: 20, referral_code: 'B1', membership_tier: 'BRONZE', created_at: '2020-01-01T00:00:00Z' }
    ]);

    tick(450);

    let kpis: any, tableBd: any, kitchenBd: any, velocity: any[], retention: any, peaks: any[];
    service.kpis$.subscribe(v => kpis = v);
    service.tableBreakdown$.subscribe(v => tableBd = v);
    service.kitchenBreakdown$.subscribe(v => kitchenBd = v);
    service.salesVelocity$.subscribe(v => velocity = v);
    service.retention$.subscribe(v => retention = v);
    service.peakHours$.subscribe(v => peaks = v);

    expect(kpis.today_sales).toBe(500);
    expect(kpis.cash_in_drawer).toBe(200);
    expect(kpis.upi_sales_collected).toBe(300);
    expect(kpis.today_orders_count).toBe(1);
    expect(kpis.occupancy_rate_pct).toBe(50);
    expect(kpis.pending_kot_count).toBe(1);
    expect(kpis.avg_prep_time_mins).toBeCloseTo(10, 0);

    expect(tableBd.available).toBe(1);
    expect(tableBd.occupied).toBe(1);
    expect(kitchenBd.preparing).toBe(1);
    expect(kitchenBd.ready).toBe(1);

    // Cancelled order excluded from velocity
    expect(velocity!.length).toBe(1);
    expect(velocity![0].quantity_sold).toBe(5);

    expect(retention.total_registered_customers).toBe(2);
    expect(retention.repeat_customers_pct).toBe(50);
    expect(retention.points_redeemed_value).toBe(60); // (100+20)*0.5
    expect(peaks!.find(p => p.hour_label === '12:00 - 14:00')?.order_count).toBe(1);
  }));
});
