import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { AccountingComponent } from './accounting.component';
import { FinanceService } from '../../core/services/finance.service';
import { OrderService } from '../../core/services/order.service';
import { InventoryService } from '../../core/services/inventory.service';
import { TenantService } from '../../core/services/tenant.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { CashClosing, Expense, ProfitAndLossSummary, TaxReportSummary } from '../../core/models/finance.model';
import { Order } from '../../core/models/order.model';
import { InventoryItem } from '../../core/models/inventory.model';
import { getLocalDateString } from '../../core/utils/date.util';

describe('AccountingComponent (Financial Governance & Reconciliation)', () => {
  let component: AccountingComponent;
  let fixture: ComponentFixture<AccountingComponent>;
  let cashClosingsSubject: BehaviorSubject<CashClosing[]>;
  let expensesSubject: BehaviorSubject<Expense[]>;
  let activeOrdersSubject: BehaviorSubject<Order[]>;
  let ingredientsSubject: BehaviorSubject<InventoryItem[]>;
  let mockFinanceService: any;
  let mockOrderService: any;
  let mockInventoryService: any;
  let mockAuthService: any;
  let mockToastService: any;

  const getCurrentBusinessDayIso = (): string => {
    const now = new Date();
    const isEarlyMorning = now.getHours() < 5;
    const midday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + (isEarlyMorning ? -1 : 0),
      12, 0, 0, 0
    );
    return midday.toISOString();
  };

  const todayStr = getLocalDateString();

  const mockSettledOrders: Order[] = [
    {
      id: 'ord-1',
      organization_id: 'org-1',
      branch_id: 'br-1',
      order_number: 'ORD-001',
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
      grand_total: 525,
      payment_mode: 'CASH',
      is_settled: true,
      settled_at: getCurrentBusinessDayIso(),
      created_at: getCurrentBusinessDayIso()
    },
    {
      id: 'ord-2',
      organization_id: 'org-1',
      branch_id: 'br-1',
      order_number: 'ORD-002',
      order_type: 'TAKEAWAY',
      status: 'SETTLED',
      items: [],
      subtotal: 400,
      discount_pct: 0,
      discount_amount: 0,
      taxable_amount: 400,
      cgst_amount: 10,
      sgst_amount: 10,
      round_off: 0,
      total_amount: 420,
      grand_total: 420,
      payment_mode: 'SPLIT',
      payments: [
        { order_id: 'ord-2', payment_mode: 'CASH', amount: 120 },
        { order_id: 'ord-2', payment_mode: 'UPI', amount: 300 }
      ],
      is_settled: true,
      settled_at: getCurrentBusinessDayIso(),
      created_at: getCurrentBusinessDayIso()
    }
  ];

  const mockExpenses: Expense[] = [
    {
      id: 'exp-1',
      organization_id: 'org-1',
      branch_id: 'br-1',
      category_name: 'Dairy & Fresh Produce',
      amount: 145,
      payment_mode: 'CASH',
      paid_to: 'Local Dairy',
      description: 'Fresh milk',
      expense_date: todayStr,
      recorded_by_name: 'Manager'
    },
    {
      id: 'exp-2',
      organization_id: 'org-1',
      branch_id: 'br-1',
      category_name: 'Utilities (Electricity & Water)',
      amount: 500,
      payment_mode: 'UPI',
      paid_to: 'Power Corp',
      description: 'Old bill',
      expense_date: '2020-01-10',
      recorded_by_name: 'Manager'
    }
  ];

  const mockIngredients: InventoryItem[] = [
    {
      id: 'ing-milk',
      organization_id: 'org-1',
      branch_id: 'br-1',
      name: 'Full Cream Milk',
      sku: 'MILK-01',
      uom: 'L',
      current_stock: 10,
      reorder_level: 5,
      avg_unit_cost: 60,
      is_active: true,
      created_at: '2026-01-01T00:00:00Z'
    }
  ];

  const mockPnl: ProfitAndLossSummary = {
    period: 'Daily (Today)',
    gross_sales: 945,
    discounts: 0,
    net_sales: 945,
    cost_of_goods_sold: 264.6,
    gross_profit: 680.4,
    gross_margin_pct: 72,
    operating_expenses: [{ category: 'Dairy & Fresh Produce', amount: 145 }],
    total_expenses: 145,
    staff_payroll: 0,
    net_profit_before_tax: 535.4,
    net_profit_margin_pct: 56.66
  };

  const mockTaxSummaries: TaxReportSummary[] = [
    {
      tax_slab: 'GST 5% (2.5% CGST + 2.5% SGST)',
      taxable_sales: 900,
      cgst_collected: 22.5,
      sgst_collected: 22.5,
      total_tax_liability: 45
    }
  ];

  beforeEach(async () => {
    cashClosingsSubject = new BehaviorSubject<CashClosing[]>([]);
    expensesSubject = new BehaviorSubject<Expense[]>(mockExpenses);
    activeOrdersSubject = new BehaviorSubject<Order[]>(mockSettledOrders);
    ingredientsSubject = new BehaviorSubject<InventoryItem[]>(mockIngredients);

    mockFinanceService = {
      isCloudConnected: false,
      cashClosings$: cashClosingsSubject.asObservable(),
      expenses$: expensesSubject.asObservable(),
      budgets$: new BehaviorSubject([]).asObservable(),
      getProfitAndLossSummary: jasmine.createSpy('getProfitAndLossSummary').and.returnValue(mockPnl),
      getTaxReportSummary: jasmine.createSpy('getTaxReportSummary').and.returnValue(mockTaxSummaries),
      recordNightlyCashClose: jasmine.createSpy('recordNightlyCashClose').and.callFake(
        (opening: number, cashSales: number, petty: number, refunds: number, counted: number, notes: string, closedBy: string): CashClosing => {
          const expected = opening + cashSales - petty - refunds;
          return {
            id: 'cc-1',
            organization_id: 'org-1',
            branch_id: 'br-1',
            closed_by_name: closedBy,
            closing_date: todayStr,
            opening_drawer_cash: opening,
            cash_sales_collected: cashSales,
            petty_cash_expenses: petty,
            cash_refunds: refunds,
            expected_drawer_cash: expected,
            actual_counted_cash: counted,
            variance_amount: counted - expected,
            notes,
            verified_by_manager: true,
            created_at: new Date().toISOString()
          };
        }
      ),
      addExpense: jasmine.createSpy('addExpense').and.callFake((exp: any) => {
        expensesSubject.next([{ ...exp, id: 'exp-new', organization_id: 'org-1', branch_id: 'br-1' }, ...expensesSubject.value]);
      }),
      getMonthlyOverheads: jasmine.createSpy('getMonthlyOverheads').and.returnValue({
        store_rent: 30000,
        utilities: 6000,
        staff_payroll: 45000
      }),
      updateMonthlyOverheads: jasmine.createSpy('updateMonthlyOverheads')
    };

    mockOrderService = {
      activeOrders$: activeOrdersSubject.asObservable(),
      loadSettledOrdersForDateRange: jasmine.createSpy('loadSettledOrdersForDateRange').and.returnValue(Promise.resolve(mockSettledOrders))
    };

    mockInventoryService = {
      ingredients$: ingredientsSubject.asObservable(),
      restockIngredient: jasmine.createSpy('restockIngredient')
    };

    mockAuthService = {
      currentUser: { full_name: 'Aarav Sharma', email: 'aarav@test.com' }
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [AccountingComponent, CustomSelectComponent],
      providers: [
        { provide: FinanceService, useValue: mockFinanceService },
        { provide: OrderService, useValue: mockOrderService },
        { provide: InventoryService, useValue: mockInventoryService },
        { provide: TenantService, useValue: { currentOrg: { id: 'org-1', name: 'Test Cafe' } } },
        { provide: AuthService, useValue: mockAuthService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AccountingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('should create and auto-sync cash sales, petty expenses, and P&L/tax statements', () => {
    expect(component).toBeTruthy();
    expect(component.todayPosCashSales).toBe(645);
    expect(component.todayUpiSales).toBe(300);
    expect(component.periodTotalRevenue).toBe(945);
    expect(component.todayPettyExpenses).toBe(145);
    expect(component.computedExpectedCash).toBe(500);
    expect(component.actualCountedCash).toBe(500);
    expect(mockFinanceService.getProfitAndLossSummary).toHaveBeenCalled();
    expect(mockFinanceService.getTaxReportSummary).toHaveBeenCalled();
  });

  it('should compute drawer variance (shortage, surplus, exact tally) and submit nightly cash close', () => {
    component.openingDrawer = 1000;
    component.cashRefunds = 50;
    expect(component.computedExpectedCash).toBe(1450);

    // Shortage
    component.actualCountedCash = 1400;
    component.onCountedCashChanged();
    expect(component.computedVariance).toBe(-50);

    component.cashCloseNotes = 'Short by ₹50';
    component.recordCashClose();

    expect(mockFinanceService.recordNightlyCashClose).toHaveBeenCalledWith(
      1000, 645, 145, 50, 1400, 'Short by ₹50', 'Aarav Sharma'
    );
    expect(mockToastService.success).toHaveBeenCalledWith(
      jasmine.stringContaining('Variance: ₹-50'),
      'Cash Close Saved'
    );
    expect(component.cashCloseNotes).toBe('');

    // Surplus
    component.actualCountedCash = 1525;
    expect(component.computedVariance).toBe(75);
    component.recordCashClose();
    expect(mockToastService.success).toHaveBeenCalledWith(
      jasmine.stringContaining('Variance: +₹75'),
      'Cash Close Saved'
    );

    // Exact tally helper
    component.setCountedToExpected();
    expect(component.actualCountedCash).toBe(1450);
    expect(component.computedVariance).toBe(0);
    expect(component.hasUserEditedCountedCash).toBeTrue();
  });

  it('should preserve manual cash close overrides until syncFromLivePos resets them', async () => {
    component.cashSales = 999;
    component.onSalesChanged();
    component.pettyExpenses = 10;
    component.onExpensesChanged();
    component.actualCountedCash = 888;
    component.onCountedCashChanged();

    // Emitting new expenses and orders should not overwrite manual edits
    expensesSubject.next([
      ...mockExpenses,
      {
        id: 'exp-extra',
        organization_id: 'org-1',
        branch_id: 'br-1',
        category_name: 'Fuel & LPG Cylinder',
        amount: 200,
        payment_mode: 'CASH',
        paid_to: 'Gas Agency',
        description: 'Refill',
        expense_date: todayStr
      }
    ]);
    activeOrdersSubject.next(mockSettledOrders);
    await fixture.whenStable();

    expect(component.cashSales).toBe(999);
    expect(component.pettyExpenses).toBe(10);
    expect(component.actualCountedCash).toBe(888);

    // Re-sync resets manual flags and restores live totals
    component.syncFromLivePos();
    expect(component.hasUserEditedSales).toBeFalse();
    expect(component.hasUserEditedExpenses).toBeFalse();
    expect(component.hasUserEditedCountedCash).toBeFalse();
    expect(component.cashSales).toBe(645);
    expect(component.pettyExpenses).toBe(345);
    expect(component.actualCountedCash).toBe(300);
  });

  it('should fallback to Store Manager / Cashier when authService.currentUser is null', () => {
    mockAuthService.currentUser = null;
    component.recordCashClose();
    expect(mockFinanceService.recordNightlyCashClose).toHaveBeenCalledWith(
      jasmine.any(Number), jasmine.any(Number), jasmine.any(Number), jasmine.any(Number),
      jasmine.any(Number), jasmine.any(String), 'Store Manager'
    );

    component.expAmount = 100;
    component.expVendor = 'Vendor X';
    component.expDescription = '';
    component.saveExpense();
    expect(mockFinanceService.addExpense).toHaveBeenCalledWith(jasmine.objectContaining({
      description: 'Daily operational expense',
      recorded_by_name: 'Cashier'
    }));
  });

  it('should reject invalid expense inputs (zero, negative, NaN, whitespace vendor)', () => {
    const invalidCases = [
      { amount: 0, vendor: 'Dairy' },
      { amount: -50, vendor: 'Dairy' },
      { amount: NaN, vendor: 'Dairy' },
      { amount: 100, vendor: '   ' }
    ];

    for (const c of invalidCases) {
      mockToastService.warning.calls.reset();
      mockFinanceService.addExpense.calls.reset();
      component.expAmount = c.amount;
      component.expVendor = c.vendor;
      component.saveExpense();

      expect(mockToastService.warning).toHaveBeenCalled();
      expect(mockFinanceService.addExpense).not.toHaveBeenCalled();
    }
  });

  it('should save cash expense with auto-restock, and skip restock or petty update when inapplicable', () => {
    // 1. Valid cash expense + auto-restock
    component.showExpenseModal = true;
    component.expCategory = 'Dairy & Fresh Produce';
    component.expAmount = 650;
    component.expPaymentMode = 'CASH';
    component.expVendor = 'Amul Distributor';
    component.expDescription = '10L Milk';
    component.linkInventoryStock = true;
    component.selectedIngredientId = 'ing-milk';
    component.restockQty = 10;
    expect(component.calculatedUnitCost).toBe(65);

    component.saveExpense();

    expect(mockFinanceService.addExpense).toHaveBeenCalledWith(jasmine.objectContaining({
      category_name: 'Dairy & Fresh Produce',
      amount: 650,
      payment_mode: 'CASH',
      paid_to: 'Amul Distributor',
      description: '10L Milk',
      recorded_by_name: 'Aarav Sharma'
    }));
    expect(mockInventoryService.restockIngredient).toHaveBeenCalledWith('ing-milk', 10, 65);
    expect(component.showExpenseModal).toBeFalse();

    // 2. UPI expense with linkInventoryStock=true but restockQty=0 should NOT deduct petty cash or restock
    mockInventoryService.restockIngredient.calls.reset();
    const prevPetty = component.pettyExpenses;
    component.expAmount = 300;
    component.expPaymentMode = 'UPI';
    component.expVendor = 'Vendor UPI';
    component.linkInventoryStock = true;
    component.restockQty = 0;
    expect(component.calculatedUnitCost).toBe(0);

    component.saveExpense();
    expect(component.pettyExpenses).toBe(prevPetty);
    expect(mockInventoryService.restockIngredient).not.toHaveBeenCalled();
  });

  it('should filter displayed expenses between PERIOD and ALL history', () => {
    expect(component.expenseViewFilter).toBe('PERIOD');
    expect(component.displayedExpenses.length).toBe(1);
    expect(component.displayedExpenses[0].id).toBe('exp-1');

    component.expenseViewFilter = 'ALL';
    expect(component.displayedExpenses.length).toBe(2);
  });

  it('should load, validate all negative/NaN fields, and allow zero monthly fixed overheads', () => {
    component.openOverheadsModal();
    expect(component.showOverheadsModal).toBeTrue();
    expect(component.rentInput).toBe(30000);
    expect(component.utilitiesInput).toBe(6000);
    expect(component.payrollInput).toBe(45000);

    const invalidOverheads = [
      { r: -1, u: 100, p: 100 },
      { r: 100, u: -1, p: 100 },
      { r: 100, u: 100, p: -1 },
      { r: NaN, u: 100, p: 100 }
    ];
    for (const o of invalidOverheads) {
      mockToastService.warning.calls.reset();
      mockFinanceService.updateMonthlyOverheads.calls.reset();
      component.rentInput = o.r;
      component.utilitiesInput = o.u;
      component.payrollInput = o.p;
      component.saveOverheads();
      expect(mockToastService.warning).toHaveBeenCalled();
      expect(mockFinanceService.updateMonthlyOverheads).not.toHaveBeenCalled();
    }

    // Zero values are valid non-negative numbers
    component.rentInput = 0;
    component.utilitiesInput = 0;
    component.payrollInput = 0;
    component.saveOverheads();
    expect(mockFinanceService.updateMonthlyOverheads).toHaveBeenCalledWith({
      store_rent: 0,
      utilities: 0,
      staff_payroll: 0
    });
    expect(component.showOverheadsModal).toBeFalse();
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should compute payment mode amounts for CARD, missing grand_total fallback, and unknown modes', () => {
    const cardOrder = {
      ...mockSettledOrders[0],
      id: 'ord-card',
      payment_mode: 'CARD',
      grand_total: undefined,
      total_amount: 850
    } as Order;
    expect(component.getOrderAmountByMode(cardOrder, 'CARD')).toBe(850);
    expect(component.getOrderAmountByMode(cardOrder, 'CASH')).toBe(0);
    expect(component.getOrderAmountByMode(cardOrder, 'UPI')).toBe(0);
  });

  it('should handle onPeriodChange when cloud returns empty orders without wiping local settledOrders', async () => {
    mockOrderService.loadSettledOrdersForDateRange.and.returnValue(Promise.resolve([]));
    await component.onPeriodChange('WEEKLY');

    expect(component.selectedPeriod).toBe('WEEKLY');
    expect(component.settledOrders.length).toBe(2);
    expect(mockFinanceService.getProfitAndLossSummary).toHaveBeenCalledWith(component.settledOrders, 'WEEKLY');
  });

  describe('Period Filtering, Trends & Date Edge Cases', () => {
    beforeEach(() => {
      jasmine.clock().install();
      // Fixed midday on June 15, 2026
      jasmine.clock().mockDate(new Date(2026, 5, 15, 14, 0, 0));
    });

    afterEach(() => {
      jasmine.clock().uninstall();
    });

    it('should reject orders and expenses with missing or invalid dates', () => {
      expect(component.isOrderInPeriod({}, 'DAILY')).toBeFalse();
      expect(component.isOrderInPeriod({ created_at: 'invalid-date' }, 'DAILY')).toBeFalse();
      expect(component.isExpenseInPeriod('', 'DAILY')).toBeFalse();
    });

    it('should filter orders and expenses accurately across YESTERDAY, WEEKLY, MONTHLY, 3M, 6M, and YEARLY', () => {
      const makeOrder = (date: Date): Order => ({
        ...mockSettledOrders[0],
        settled_at: date.toISOString(),
        created_at: date.toISOString()
      });

      const yesterdayOrder = makeOrder(new Date(2026, 5, 14, 15, 0, 0));
      const sixDaysAgoOrder = makeOrder(new Date(2026, 5, 9, 10, 0, 0));
      const mayOrder = makeOrder(new Date(2026, 4, 20, 12, 0, 0));
      const febOrder = makeOrder(new Date(2026, 1, 10, 12, 0, 0));
      const prevYearOrder = makeOrder(new Date(2025, 11, 20, 12, 0, 0));

      expect(component.isOrderInPeriod(yesterdayOrder, 'DAILY')).toBeFalse();
      expect(component.isOrderInPeriod(yesterdayOrder, 'YESTERDAY')).toBeTrue();
      expect(component.isOrderInPeriod(sixDaysAgoOrder, 'WEEKLY')).toBeTrue();
      expect(component.isOrderInPeriod(mayOrder, 'MONTHLY')).toBeFalse();
      expect(component.isOrderInPeriod(mayOrder, 'LAST_3_MONTHS')).toBeTrue();
      expect(component.isOrderInPeriod(febOrder, 'LAST_3_MONTHS')).toBeFalse();
      expect(component.isOrderInPeriod(febOrder, 'LAST_6_MONTHS')).toBeTrue();
      expect(component.isOrderInPeriod(febOrder, 'YEARLY')).toBeTrue();
      expect(component.isOrderInPeriod(prevYearOrder, 'YEARLY')).toBeFalse();

      expect(component.isExpenseInPeriod('2026-06-14', 'YESTERDAY')).toBeTrue();
      expect(component.isExpenseInPeriod('2026-06-10', 'WEEKLY')).toBeTrue();
      expect(component.isExpenseInPeriod('2026-06-01', 'MONTHLY')).toBeTrue();
      expect(component.isExpenseInPeriod('2026-04-15', 'LAST_3_MONTHS')).toBeTrue();
      expect(component.isExpenseInPeriod('2026-01-15', 'LAST_6_MONTHS')).toBeTrue();
      expect(component.isExpenseInPeriod('2026-01-02', 'YEARLY')).toBeTrue();
      expect(component.isExpenseInPeriod('2025-12-31', 'YEARLY')).toBeFalse();
    });

    it('should compute periodMonthlyAverage, periodicComparisonData, and displayedMonthlyTrend fallback/slicing', () => {
      component.settledOrders = [];
      expect(component.displayedMonthlyTrend.length).toBe(1);
      expect(component.displayedMonthlyTrend[0].total).toBe(0);
      expect(component.displayedMonthlyTrend[0].isCurrent).toBeTrue();

      const months = ['2026-06-15T12:00:00Z', '2026-05-15T12:00:00Z', '2026-04-15T12:00:00Z', '2026-03-15T12:00:00Z'];
      component.settledOrders = months.map((iso, idx) => ({
        ...mockSettledOrders[0],
        id: `m-${idx}`,
        grand_total: 300,
        total_amount: 300,
        payment_mode: 'CASH',
        settled_at: iso,
        created_at: iso
      }));

      component.selectedPeriod = 'DAILY';
      expect(component.periodMonthlyAverage).toBe(0);

      component.selectedPeriod = 'LAST_3_MONTHS';
      expect(component.displayedMonthlyTrend.length).toBe(3);
      expect(component.periodMonthlyAverage).toBe(300); // (300*3)/3

      component.selectedPeriod = 'LAST_6_MONTHS';
      expect(component.periodMonthlyAverage).toBe(200); // (300*4)/6
      expect(component.periodicComparisonData.length).toBe(7);
    });
  });
});
