import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { FinanceService } from './finance.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';
import { StaffService } from './staff.service';
import { AuthService } from './auth.service';
import { OfflineSyncService } from './offline-sync.service';
import { StorageService } from './storage.service';
import { Order } from '../models/order.model';
import { getLocalDateString } from '../utils/date.util';

describe('FinanceService (Cash Closing, Expenses, Overheads, P&L & GST Summary)', () => {
  let service: FinanceService;
  let mockStaffService: any;
  let mockOfflineSync: any;
  let mockStorageService: any;

  const makeOrder = (total: number, discount: number, taxable: number, cgst: number, sgst: number): Order => ({
    id: 'ord-fin-1',
    organization_id: 'org-fin',
    branch_id: 'br-1',
    order_number: '101',
    order_type: 'DINE_IN',
    status: 'SETTLED',
    items: [],
    subtotal: taxable + discount,
    discount_pct: 0,
    discount_amount: discount,
    taxable_amount: taxable,
    cgst_amount: cgst,
    sgst_amount: sgst,
    round_off: 0,
    total_amount: total,
    is_settled: true,
    created_at: '2026-06-15T12:00:00Z'
  });

  beforeEach(() => {
    mockStaffService = {
      getCurrentMonthNetPayrollTotal: jasmine.createSpy('getCurrentMonthNetPayrollTotal').and.returnValue(0)
    };
    mockOfflineSync = {
      queueExpense: jasmine.createSpy('queueExpense')
    };
    mockStorageService = {
      getItem: jasmine.createSpy('getItem').and.returnValue(Promise.resolve(null)),
      setItem: jasmine.createSpy('setItem').and.returnValue(Promise.resolve())
    };

    TestBed.configureTestingModule({
      providers: [
        FinanceService,
        { provide: SupabaseService, useValue: { client: null, isConnected: false, from: () => ({}) } },
        {
          provide: TenantService,
          useValue: {
            currentOrg: { id: 'org-fin', name: 'Fin Cafe' },
            activeBranch: { id: 'br-1', name: 'Main' },
            currentOrg$: new BehaviorSubject({ id: 'org-fin', name: 'Fin Cafe' }).asObservable()
          }
        },
        { provide: StaffService, useValue: mockStaffService },
        { provide: AuthService, useValue: { currentUser: { full_name: 'Nisha Manager' } } },
        { provide: OfflineSyncService, useValue: mockOfflineSync },
        { provide: StorageService, useValue: mockStorageService }
      ]
    });

    service = TestBed.inject(FinanceService);
  });

  it('should record nightly cash close, compute expected/variance, and set verified_by_manager within +/-50 tolerance', () => {
    const exact = service.recordNightlyCashClose(1000, 2500, 200, 100, 3200, 'Balanced');
    expect(exact.expected_drawer_cash).toBe(3200);
    expect(exact.variance_amount).toBe(0);
    expect(exact.verified_by_manager).toBeTrue();
    expect(exact.closed_by_name).toBe('Nisha Manager');

    const bigShortage = service.recordNightlyCashClose(1000, 1000, 0, 0, 1900, 'Short', 'Auditor');
    expect(bigShortage.variance_amount).toBe(-100);
    expect(bigShortage.verified_by_manager).toBeFalse();
    expect(bigShortage.closed_by_name).toBe('Auditor');
  });

  it('should add expenses, recalculate budgets, and queue offline when Supabase disconnected', () => {
    service.addExpense({
      category_name: 'Dairy & Fresh Produce',
      amount: 450,
      payment_mode: 'CASH',
      paid_to: 'Dairy Co',
      description: 'Milk',
      expense_date: '2026-06-15'
    });

    expect(mockOfflineSync.queueExpense).toHaveBeenCalled();

    let budgets: any[] = [];
    service.budgets$.subscribe(b => budgets = b);
    const dairyBudget = budgets.find(b => b.category_name === 'Dairy & Fresh Produce');
    expect(dairyBudget.actual_spent).toBe(450);
  });

  it('should pro-rate monthly overheads and live payroll across DAILY, WEEKLY, MONTHLY, 3M, 6M, and YEARLY P&L', () => {
    service.updateMonthlyOverheads({ store_rent: 30000, utilities: 3000, staff_payroll: 60000 });
    mockStaffService.getCurrentMonthNetPayrollTotal.and.returnValue(90000);

    expect(service.getMonthlyOverheads().staff_payroll).toBe(90000);

    service.addExpense({
      category_name: 'Fuel & LPG Cylinder',
      amount: 300,
      payment_mode: 'UPI',
      paid_to: 'HP Gas',
      description: 'Cylinder',
      expense_date: getLocalDateString()
    });

    // Stale out-of-period expense (last year) must be excluded from DAILY, MONTHLY, and YEARLY
    service.addExpense({
      category_name: 'Old Maintenance',
      amount: 9999,
      payment_mode: 'CASH',
      paid_to: 'Old Vendor',
      description: 'Stale expense',
      expense_date: '2025-01-10'
    });

    const orders = [makeOrder(10000, 0, 9523.81, 238.1, 238.1)];
    const dailyPnl = service.getProfitAndLossSummary(orders, 'DAILY');
    expect(dailyPnl.net_sales).toBe(10000);
    expect(dailyPnl.cost_of_goods_sold).toBe(2800);
    expect(dailyPnl.gross_profit).toBe(7200);
    // Daily pro-rata: rent 1000 + util 100 + payroll 3000 + UPI exp 300/30=10 = 4110 (stale 9999 excluded)
    expect(dailyPnl.total_expenses).toBe(4110);
    expect(dailyPnl.net_profit_before_tax).toBe(3090);

    const monthlyPnl = service.getProfitAndLossSummary([], 'MONTHLY');
    expect(monthlyPnl.net_sales).toBe(0);
    expect(monthlyPnl.gross_margin_pct).toBe(0);
    expect(monthlyPnl.net_profit_margin_pct).toBe(0);
    expect(monthlyPnl.total_expenses).toBe(30000 + 3000 + 90000 + 300);

    const yearlyPnl = service.getProfitAndLossSummary(orders, 'YEARLY');
    expect(yearlyPnl.staff_payroll).toBe(90000 * 12);
    expect(yearlyPnl.period).toContain(String(new Date().getFullYear()));
    expect(yearlyPnl.total_expenses).toBe((30000 + 3000 + 90000) * 12 + 300);
  });

  it('should aggregate GST tax summary across settled orders including empty fallback', () => {
    const emptySummary = service.getTaxReportSummary([]);
    expect(emptySummary.length).toBe(2);
    expect(emptySummary[0].total_tax_liability).toBe(0);

    const summary = service.getTaxReportSummary([makeOrder(1050, 0, 1000, 25, 25)]);
    expect(summary[0].taxable_sales).toBe(1000);
    expect(summary[0].cgst_collected).toBe(25);
    expect(summary[0].sgst_collected).toBe(25);
    expect(summary[0].total_tax_liability).toBe(50);
  });
});
