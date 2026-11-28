import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TablesComponent } from './tables.component';
import { TableService } from '../../core/services/table.service';
import { OrderService } from '../../core/services/order.service';
import { PrintService } from '../../core/services/print.service';
import { TenantService } from '../../core/services/tenant.service';
import { TaxCalculatorService } from '../../core/services/tax-calculator.service';
import { ToastService } from '../../core/services/toast.service';
import { QrCodeService } from '../../core/services/qr-code.service';
import { AuthService } from '../../core/services/auth.service';
import { CrmService } from '../../core/services/crm.service';
import { Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { Floor, Table } from '../../core/models/table.model';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';

describe('TablesComponent (Visual Floor & Contextual Quick-Action Dock)', () => {
  let component: TablesComponent;
  let fixture: ComponentFixture<TablesComponent>;
  let floorsSubject: BehaviorSubject<Floor[]>;
  let tablesSubject: BehaviorSubject<Table[]>;
  let mockTableService: any;
  let mockOrderService: any;
  let mockPrintService: any;
  let mockTenantService: any;
  let mockTaxCalculator: any;
  let mockToastService: any;
  let mockQrCodeService: any;
  let mockCrmService: any;
  let mockRouter: any;

  const mockAvailableTable: Table = {
    id: 'tbl-01',
    organization_id: 'org-1',
    branch_id: 'br-1',
    floor_id: 'floor-01',
    table_number: 'T-01',
    capacity: 4,
    shape: 'RECTANGLE',
    status: 'AVAILABLE',
    pos_x: 20,
    pos_y: 30,
    width: 100,
    height: 100,
    qr_token: 'qr-tbl-01',
    is_active: true
  };

  const mockOccupiedTable: Table = {
    id: 'tbl-02',
    organization_id: 'org-1',
    branch_id: 'br-1',
    floor_id: 'floor-01',
    table_number: 'T-02',
    capacity: 2,
    shape: 'ROUND',
    status: 'OCCUPIED',
    current_order_id: 'ord-101',
    pos_x: 50,
    pos_y: 50,
    width: 100,
    height: 100,
    qr_token: 'qr-tbl-02',
    current_bill_amount: 1250,
    is_active: true,
    seated_at: new Date().toISOString()
  };

  const mockOccupiedOrder = {
    id: 'ord-101',
    order_number: 'ORD-101',
    table_id: 'tbl-02',
    table_number: 'T-02',
    total_amount: 1250,
    status: 'PREPARING',
    customer_name: 'Kabir',
    customer_phone: '9876543210',
    is_settled: false,
    items: []
  };

  beforeEach(async () => {
    floorsSubject = new BehaviorSubject<Floor[]>([
      { id: 'floor-01', name: 'Main Hall', organization_id: 'org-1', branch_id: 'br-1', display_order: 1, is_active: true }
    ]);
    tablesSubject = new BehaviorSubject<Table[]>([mockAvailableTable, mockOccupiedTable]);

    mockTableService = {
      floors$: floorsSubject.asObservable(),
      tables$: tablesSubject.asObservable(),
      updateTableStatus: jasmine.createSpy('updateTableStatus'),
      addTable: jasmine.createSpy('addTable'),
      bulkCreateTables: jasmine.createSpy('bulkCreateTables'),
      deleteTable: jasmine.createSpy('deleteTable'),
      transferTable: jasmine.createSpy('transferTable').and.returnValue(Promise.resolve(true)),
      addFloor: jasmine.createSpy('addFloor').and.callFake((name: string): Floor => ({
        id: 'floor-new',
        organization_id: 'org-1',
        branch_id: 'br-1',
        name,
        display_order: 2,
        is_active: true
      }))
    };

    mockOrderService = {
      getOrderByTableId: jasmine.createSpy('getOrderByTableId').and.callFake((tableId: string) => {
        if (tableId === 'tbl-02') {
          return { ...mockOccupiedOrder };
        }
        return undefined;
      }),
      settleOrder: jasmine.createSpy('settleOrder'),
      getOrderById: jasmine.createSpy('getOrderById').and.returnValue(undefined),
      cancelUnsettledOrderForTable: jasmine.createSpy('cancelUnsettledOrderForTable'),
      resolveGuestRequest: jasmine.createSpy('resolveGuestRequest'),
      guestRequests$: new BehaviorSubject([]).asObservable()
    };

    mockPrintService = {
      printOrderReceipt: jasmine.createSpy('printOrderReceipt'),
      printTableTentCard: jasmine.createSpy('printTableTentCard')
    };

    mockTenantService = {
      currentOrg: { id: 'org-1', name: 'Test Restro' },
      activeBranch: { id: 'br-1', name: 'Main Branch', upi_vpa: 'test@upi' }
    };

    mockTaxCalculator = {
      generateUpiIntentString: jasmine.createSpy('generateUpiIntentString').and.returnValue('upi://pay?test')
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      info: jasmine.createSpy('info'),
      warning: jasmine.createSpy('warning'),
      error: jasmine.createSpy('error')
    };

    mockQrCodeService = {
      generateDataUrl: jasmine.createSpy('generateDataUrl').and.returnValue(Promise.resolve('data:image/png;base64,...'))
    };

    mockCrmService = {
      recordOrderVisit: jasmine.createSpy('recordOrderVisit')
    };

    mockRouter = {
      navigate: jasmine.createSpy('navigate')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule, RouterTestingModule],
      declarations: [TablesComponent, CustomSelectComponent],
      providers: [
        { provide: TableService, useValue: mockTableService },
        { provide: OrderService, useValue: mockOrderService },
        { provide: PrintService, useValue: mockPrintService },
        { provide: TenantService, useValue: mockTenantService },
        { provide: TaxCalculatorService, useValue: mockTaxCalculator },
        { provide: ToastService, useValue: mockToastService },
        { provide: QrCodeService, useValue: mockQrCodeService },
        { provide: AuthService, useValue: { isManager: true, isAuthenticated: true } },
        { provide: CrmService, useValue: mockCrmService },
        { provide: Router, useValue: mockRouter }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(TablesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize floor and load tables list', () => {
    expect(component).toBeTruthy();
    expect(component.selectedFloorId).toBe('floor-01');
    expect(component.filteredTables.length).toBe(2);
    expect(component.getTableCountForFloor('floor-01')).toBe(2);
    expect(component.availableTables.length).toBe(1);
  });

  describe('Contextual Quick Action Dock (Zero Decision Paralysis)', () => {
    it('should open quick dock when an AVAILABLE table is clicked', () => {
      expect(component.selectedTable).toBeNull();
      component.selectTable(mockAvailableTable);
      fixture.detectChanges();

      expect(component.selectedTable).toEqual(mockAvailableTable);
      const compiled = fixture.nativeElement as HTMLElement;
      const dock = compiled.querySelector('.table-quick-dock');
      expect(dock).toBeTruthy();
      expect(dock?.textContent).toContain('Table T-01');
      expect(dock?.textContent).toContain('AVAILABLE');
      expect(dock?.textContent).toContain('Take Order & Occupy');
    });

    it('should navigate to /orders WITHOUT pre-occupying the table when taking order on AVAILABLE table', () => {
      component.selectTable(mockAvailableTable);
      component.takeOrderForTable(mockAvailableTable);

      // ✅ FIX: table must NOT be marked OCCUPIED here — occupation happens only when first KOT is dispatched
      expect(mockTableService.updateTableStatus).not.toHaveBeenCalled();
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/orders'], { queryParams: { tableId: 'tbl-01' } });
      expect(component.selectedTable).toBeNull();
    });

    it('should display running bill amount and 2 primary buttons on OCCUPIED table', () => {
      component.selectTable(mockOccupiedTable);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      const dock = compiled.querySelector('.table-quick-dock');
      expect(dock).toBeTruthy();
      expect(dock?.textContent).toContain('T-02');
      expect(dock?.textContent).toContain('₹1,250.00');
      expect(dock?.textContent).toContain('+ Add Items / KOT');
      expect(dock?.textContent).toContain('Settle Bill');
      expect(dock?.textContent).toContain('Pre-Bill');
    });

    it('should trigger Pre-Bill printing for occupied table and warn if no active order', () => {
      component.selectTable(mockOccupiedTable);
      component.printPreBillForTable(mockOccupiedTable);

      expect(mockPrintService.printOrderReceipt).toHaveBeenCalled();
      expect(mockToastService.info).toHaveBeenCalled();

      mockPrintService.printOrderReceipt.calls.reset();
      component.printPreBillForTable(mockAvailableTable);
      expect(mockToastService.warning).toHaveBeenCalled();
      expect(mockPrintService.printOrderReceipt).not.toHaveBeenCalled();
    });

    it('should toggle secondary actions dropdown menu on More button click', () => {
      component.selectTable(mockOccupiedTable);
      expect(component.showMoreTableActions).toBeFalse();

      component.showMoreTableActions = true;
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      const dropdown = compiled.querySelector('.dock-dropdown-menu');
      expect(dropdown).toBeTruthy();
      expect(dropdown?.textContent).toContain('Transfer to Another Table');
      expect(dropdown?.textContent).toContain('View QR Code');
    });

    it('should dismiss quick dock when closeTableSheet is called', () => {
      component.selectTable(mockAvailableTable);
      expect(component.selectedTable).toBeTruthy();

      component.closeTableSheet();
      expect(component.selectedTable).toBeNull();
    });
  });

  describe('Table Operations, Quick Settle, Transfer, QR & Setup Edge Cases', () => {
    it('should navigate to billing on goToBilling and compute bill fallbacks safely', () => {
      expect(component.getTableOrder(null)).toBeUndefined();
      expect(component.getTableBillAmount(null)).toBe(0);
      // ✅ FIX: AVAILABLE table must return 0 even if active_bill_amount is set (no phantom bill)
      expect(component.getTableBillAmount({ ...mockAvailableTable, active_bill_amount: 450 } as any)).toBe(0);

      component.selectTable(mockOccupiedTable);
      component.goToBilling(mockOccupiedTable);
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/orders'], { queryParams: { tableId: 'tbl-02', settle: 'true' } });
      expect(component.selectedTable).toBeNull();
    });

    it('should guard openQuickSettle on missing order and complete settlement when active', async () => {
      component.openQuickSettle(mockAvailableTable);
      expect(mockToastService.warning).toHaveBeenCalled();
      expect(component.showTableSettleModal).toBeFalse();

      component.selectTable(mockOccupiedTable);
      component.openQuickSettle(mockOccupiedTable);
      await fixture.whenStable();

      expect(component.showTableSettleModal).toBeTrue();
      expect(component.tableSettleQrDataUrl).toBe('data:image/png;base64,...');

      component.tableSettleMode = 'CASH';
      component.confirmTableSettlement();

      expect(mockOrderService.settleOrder).toHaveBeenCalledWith('ord-101', 'CASH', 1250);
      expect(mockPrintService.printOrderReceipt).toHaveBeenCalled();
      expect(mockCrmService.recordOrderVisit).toHaveBeenCalledWith('Kabir', '9876543210', 1250);
      expect(component.showTableSettleModal).toBeFalse();
      expect(component.selectedTable).toBeNull();
    });

    it('should guard confirmTableSettlement when already settled or missing order', () => {
      component.tableSettlingOrder = null;
      component.confirmTableSettlement();
      expect(mockOrderService.settleOrder).not.toHaveBeenCalled();

      component.selectedTable = mockOccupiedTable;
      component.tableSettlingOrder = { ...mockOccupiedOrder, is_settled: true } as any;
      component.confirmTableSettlement();
      expect(mockOrderService.settleOrder).not.toHaveBeenCalled();
    });

    it('should occupy, free (cancelling unsettled order), and resolve guest requests', () => {
      component.occupyTable(mockAvailableTable);
      expect(mockTableService.updateTableStatus).toHaveBeenCalledWith('tbl-01', 'OCCUPIED');

      component.freeTable(mockOccupiedTable);
      expect(mockOrderService.cancelUnsettledOrderForTable).toHaveBeenCalledWith('tbl-02');
      expect(mockTableService.updateTableStatus).toHaveBeenCalledWith('tbl-02', 'AVAILABLE', 0);

      component.resolveGuestRequest('req-1');
      expect(mockOrderService.resolveGuestRequest).toHaveBeenCalledWith('req-1');
      expect(mockToastService.info).toHaveBeenCalled();
    });

    it('should handle table transfer guards, success, and failure', async () => {
      component.selectedTable = null;
      await component.executeTransfer();
      expect(mockTableService.transferTable).not.toHaveBeenCalled();

      component.openTransferModal(mockOccupiedTable);
      expect(component.showTransferModal).toBeTrue();
      component.transferTargetTableId = 'tbl-01';

      mockTableService.transferTable.and.returnValue(Promise.resolve(false));
      await component.executeTransfer();
      expect(mockToastService.error).toHaveBeenCalled();
      expect(component.showTransferModal).toBeTrue();

      mockTableService.transferTable.and.returnValue(Promise.resolve(true));
      await component.executeTransfer();
      expect(mockToastService.success).toHaveBeenCalled();
      expect(component.showTransferModal).toBeFalse();
      expect(component.transferTargetTableId).toBe('');
    });

    it('should map CSS status classes, generate QR links, and print tent card with fallback', async () => {
      expect(component.getTableClass(null)).toBe('');
      expect(component.getTableClass(mockAvailableTable)).toBe('table-available');
      expect(component.getTableClass(mockOccupiedTable)).toBe('table-occupied');
      expect(component.getTableClass({ ...mockAvailableTable, status: 'RESERVED' })).toBe('table-reserved');
      expect(component.getTableClass({ ...mockAvailableTable, status: 'BILL_REQUESTED' })).toBe('table-bill-requested');
      expect(component.getTableStatusClass('BILL_REQUESTED')).toBe('badge-bill-requested');

      expect(component.getTableQrLink(null)).toBe('');
      expect(component.getTableQrLink(mockAvailableTable)).toContain('tableId=tbl-01');
      expect(component.getTableQrLink(mockAvailableTable)).toContain('token=qr-tbl-01');
      expect(component.getTableQrImageUrl(null)).toBe('');

      component.showQrForTable(mockAvailableTable);
      expect(component.showQrModal).toBeTrue();

      // Fallback when local QR generation throws
      mockQrCodeService.generateDataUrl.and.returnValue(Promise.reject(new Error('QR fail')));
      await component.printTentCard();
      expect(mockPrintService.printTableTentCard).toHaveBeenCalledWith(
        'T-01',
        jasmine.stringContaining('api.qrserver.com'),
        'Main Branch'
      );
    });

    it('should validate and create single table, bulk tables, and new floor', () => {
      component.openAddTableModal();
      expect(component.newTableNumber).toBe('T-03');
      component.newTableNumber = '  ';
      component.saveSingleTable();
      expect(mockToastService.warning).toHaveBeenCalled();
      expect(mockTableService.addTable).not.toHaveBeenCalled();

      component.newTableNumber = 'T-09';
      component.saveSingleTable();
      expect(mockTableService.addTable).toHaveBeenCalledWith(jasmine.objectContaining({ table_number: 'T-09' }));
      expect(component.showAddTableModal).toBeFalse();

      // Bulk validation
      component.openBulkModal();
      component.bulkCount = 0;
      component.executeBulkCreation();
      expect(mockTableService.bulkCreateTables).not.toHaveBeenCalled();
      component.bulkCount = 61;
      component.executeBulkCreation();
      expect(mockTableService.bulkCreateTables).not.toHaveBeenCalled();

      component.bulkCount = 10;
      component.executeBulkCreation();
      expect(mockTableService.bulkCreateTables).toHaveBeenCalledWith(jasmine.objectContaining({ count: 10 }));
      expect(component.showBulkModal).toBeFalse();

      // Add floor
      component.openAddFloorModal();
      component.newFloorName = ' ';
      component.saveNewFloor();
      expect(mockTableService.addFloor).not.toHaveBeenCalled();

      component.newFloorName = 'Rooftop';
      component.saveNewFloor();
      expect(mockTableService.addFloor).toHaveBeenCalledWith('Rooftop');
      expect(component.selectedFloorId).toBe('floor-new');
      expect(component.showAddFloorModal).toBeFalse();
    });

    it('should block deleting OCCUPIED/BILL_REQUESTED tables and respect confirm on AVAILABLE tables', () => {
      component.deleteTable(mockOccupiedTable);
      component.deleteTable({ ...mockAvailableTable, status: 'BILL_REQUESTED' });
      expect(mockToastService.error).toHaveBeenCalledTimes(2);
      expect(mockTableService.deleteTable).not.toHaveBeenCalled();

      const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
      component.deleteTable(mockAvailableTable);
      expect(mockTableService.deleteTable).not.toHaveBeenCalled();

      confirmSpy.and.returnValue(true);
      component.selectTable(mockAvailableTable);
      component.deleteTable(mockAvailableTable);
      expect(mockTableService.deleteTable).toHaveBeenCalledWith('tbl-01');
      expect(component.selectedTable).toBeNull();
    });
  });
});
