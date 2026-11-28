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
import { of, BehaviorSubject } from 'rxjs';
import { Table } from '../../core/models/table.model';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';

describe('TablesComponent (Visual Floor & Contextual Quick-Action Dock)', () => {
  let component: TablesComponent;
  let fixture: ComponentFixture<TablesComponent>;
  let mockTableService: any;
  let mockOrderService: any;
  let mockPrintService: any;
  let mockTenantService: any;
  let mockTaxCalculator: any;
  let mockToastService: any;
  let mockQrCodeService: any;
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
    pos_x: 50,
    pos_y: 50,
    width: 100,
    height: 100,
    qr_token: 'qr-tbl-02',
    current_bill_amount: 1250,
    is_active: true,
    seated_at: new Date().toISOString()
  };

  beforeEach(async () => {
    mockTableService = {
      floors$: of([{ id: 'floor-01', name: 'Main Hall', organization_id: 'org-1', branch_id: 'br-1', display_order: 1 }]),
      tables$: of([mockAvailableTable, mockOccupiedTable]),
      updateTableStatus: jasmine.createSpy('updateTableStatus'),
      addTable: jasmine.createSpy('addTable'),
      deleteTable: jasmine.createSpy('deleteTable')
    };

    mockOrderService = {
      getOrderByTableId: jasmine.createSpy('getOrderByTableId').and.callFake((tableId: string) => {
        if (tableId === 'tbl-02') {
          return {
            id: 'ord-101',
            order_number: 'ORD-101',
            table_id: 'tbl-02',
            table_number: 'T-02',
            total_amount: 1250,
            status: 'PREPARING',
            items: []
          };
        }
        return undefined;
      }),
      settleOrder: jasmine.createSpy('settleOrder'),
      getOrderById: jasmine.createSpy('getOrderById').and.returnValue(undefined),
      cancelUnsettledOrderForTable: jasmine.createSpy('cancelUnsettledOrderForTable'),
      resolveGuestRequest: jasmine.createSpy('resolveGuestRequest'),
      guestRequests$: of([])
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

    mockRouter = {
      navigate: jasmine.createSpy('navigate')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule, RouterTestingModule],
      declarations: [TablesComponent],
      providers: [
        { provide: TableService, useValue: mockTableService },
        { provide: OrderService, useValue: mockOrderService },
        { provide: PrintService, useValue: mockPrintService },
        { provide: TenantService, useValue: mockTenantService },
        { provide: TaxCalculatorService, useValue: mockTaxCalculator },
        { provide: ToastService, useValue: mockToastService },
        { provide: QrCodeService, useValue: mockQrCodeService },
        { provide: AuthService, useValue: { isManager: true, isAuthenticated: true } },
        { provide: CrmService, useValue: { recordOrderVisit: jasmine.createSpy('recordOrderVisit') } },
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
      // Should show the 1 main primary button
      expect(dock?.textContent).toContain('Take Order & Occupy');
    });

    it('should 1-tap auto-occupy and navigate to /orders when taking order on AVAILABLE table', () => {
      component.selectTable(mockAvailableTable);
      component.takeOrderForTable(mockAvailableTable);

      expect(mockTableService.updateTableStatus).toHaveBeenCalledWith('tbl-01', 'OCCUPIED');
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
      // Primary 1: Add Items / KOT
      expect(dock?.textContent).toContain('+ Add Items / KOT');
      // Primary 2: Settle Bill
      expect(dock?.textContent).toContain('Settle Bill');
      // Secondary: Pre-Bill button
      expect(dock?.textContent).toContain('Pre-Bill');
    });

    it('should trigger Pre-Bill printing for occupied table without closing table', () => {
      component.selectTable(mockOccupiedTable);
      component.printPreBillForTable(mockOccupiedTable);

      expect(mockPrintService.printOrderReceipt).toHaveBeenCalled();
      expect(mockToastService.info).toHaveBeenCalled();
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
});
