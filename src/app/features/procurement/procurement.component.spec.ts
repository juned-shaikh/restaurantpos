import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { ProcurementComponent } from './procurement.component';
import { ProcurementService } from '../../core/services/procurement.service';
import { InventoryService } from '../../core/services/inventory.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { Supplier, PurchaseOrder, GoodsReceiptNote } from '../../core/models/procurement.model';
import { InventoryItem } from '../../core/models/inventory.model';

describe('ProcurementComponent (Suppliers, Purchase Orders & GRN Receiving)', () => {
  let component: ProcurementComponent;
  let fixture: ComponentFixture<ProcurementComponent>;
  let suppliersSubject: BehaviorSubject<Supplier[]>;
  let ingredientsSubject: BehaviorSubject<InventoryItem[]>;
  let poSubject: BehaviorSubject<PurchaseOrder[]>;
  let grnSubject: BehaviorSubject<GoodsReceiptNote[]>;

  let mockProcurementService: any;
  let mockAuthService: any;
  let mockToastService: any;

  const mockSuppliers: Supplier[] = [
    {
      id: 'sup-1',
      organization_id: 'org-1',
      name: 'Fresh Harvest Dairy',
      contact_person: 'Ramesh',
      phone: '9876543210',
      email: 'ramesh@dairy.in',
      payment_terms_days: 15,
      rating: 5,
      is_active: true,
      created_at: '2026-01-01T00:00:00Z'
    }
  ];

  const mockIngredients: InventoryItem[] = [
    {
      id: 'ing-1',
      organization_id: 'org-1',
      branch_id: 'br-1',
      name: 'Full Cream Milk',
      sku: 'MLK-01',
      uom: 'L',
      current_stock: 20,
      reorder_level: 5,
      avg_unit_cost: 60,
      is_active: true,
      created_at: '2026-01-01T00:00:00Z'
    }
  ];

  const mockPo: PurchaseOrder = {
    id: 'po-1',
    organization_id: 'org-1',
    branch_id: 'br-1',
    supplier_id: 'sup-1',
    supplier_name: 'Fresh Harvest Dairy',
    po_number: 'PO-2026-101',
    status: 'SENT',
    expected_delivery: '2026-06-20',
    total_amount: 1500,
    items: [],
    created_by_name: 'Manager',
    created_at: '2026-06-15T10:00:00Z'
  };

  beforeEach(async () => {
    suppliersSubject = new BehaviorSubject<Supplier[]>(mockSuppliers);
    ingredientsSubject = new BehaviorSubject<InventoryItem[]>(mockIngredients);
    poSubject = new BehaviorSubject<PurchaseOrder[]>([mockPo]);
    grnSubject = new BehaviorSubject<GoodsReceiptNote[]>([]);

    mockProcurementService = {
      suppliers$: suppliersSubject.asObservable(),
      purchaseOrders$: poSubject.asObservable(),
      grnList$: grnSubject.asObservable(),
      addSupplier: jasmine.createSpy('addSupplier').and.callFake((s: any): Supplier => ({
        ...s,
        id: 'sup-new',
        organization_id: 'org-1',
        is_active: true,
        created_at: new Date().toISOString()
      })),
      createPurchaseOrder: jasmine.createSpy('createPurchaseOrder'),
      receivePurchaseOrder: jasmine.createSpy('receivePurchaseOrder').and.returnValue({
        id: 'grn-1',
        organization_id: 'org-1',
        branch_id: 'br-1',
        purchase_order_id: 'po-1',
        supplier_id: 'sup-1',
        grn_number: 'GRN-101',
        supplier_invoice_no: 'INV-PO-2026-101',
        received_date: '2026-06-16',
        total_value: 1500
      })
    };

    mockAuthService = {
      currentUser: { full_name: 'Zuber Patel' }
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [ProcurementComponent, CustomSelectComponent],
      providers: [
        { provide: ProcurementService, useValue: mockProcurementService },
        { provide: InventoryService, useValue: { ingredients$: ingredientsSubject.asObservable() } },
        { provide: AuthService, useValue: mockAuthService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ProcurementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize suppliers, ingredients, POs, GRNs, and dropdown options', () => {
    expect(component).toBeTruthy();
    expect(component.selectedSupplierId).toBe('sup-1');
    expect(component.selectedIngredientId).toBe('ing-1');
    expect(component.purchaseOrders.length).toBe(1);
    expect(component.supplierOptions.length).toBe(1);
    expect(component.ingredientOptions.length).toBe(1);
  });

  it('should validate mandatory supplier name & phone and save supplier with normalized GSTIN and defaults', () => {
    component.showSupplierModal = true;

    // Missing name or phone
    component.supName = '  ';
    component.supPhone = '9876543210';
    component.saveSupplier();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockProcurementService.addSupplier).not.toHaveBeenCalled();

    mockToastService.warning.calls.reset();
    component.supName = 'Metro Foods';
    component.supPhone = '   ';
    component.saveSupplier();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockProcurementService.addSupplier).not.toHaveBeenCalled();

    // Valid save with blank contact & lowercased GSTIN & 0 credit days fallback
    component.supName = 'Metro Foods';
    component.supContact = '';
    component.supPhone = '9900112233';
    component.supGstin = '27aaaaa0000a1z5';
    component.supCreditDays = 0;
    component.saveSupplier();

    expect(mockProcurementService.addSupplier).toHaveBeenCalledWith(jasmine.objectContaining({
      name: 'Metro Foods',
      contact_person: 'Metro Foods',
      phone: '9900112233',
      gstin: '27AAAAA0000A1Z5',
      payment_terms_days: 15
    }));
    expect(component.selectedSupplierId).toBe('sup-new');
    expect(component.showSupplierModal).toBeFalse();
    expect(component.supName).toBe('');
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should guard invalid PO creation and create PO with rounded unit price and fallbacks', () => {
    component.showPoModal = true;

    // Amount <= 0 warns
    component.poAmount = 0;
    component.createPo();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockProcurementService.createPurchaseOrder).not.toHaveBeenCalled();

    // Unknown supplier warns
    mockToastService.warning.calls.reset();
    component.selectedSupplierId = 'unknown-sup';
    component.poAmount = 1000;
    component.createPo();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockProcurementService.createPurchaseOrder).not.toHaveBeenCalled();

    // Valid PO with missing ingredient and null auth user fallback
    mockAuthService.currentUser = null;
    component.selectedSupplierId = 'sup-1';
    component.selectedIngredientId = 'missing-ing';
    component.poQty = 3;
    component.poAmount = 1000;
    component.poNotes = 'Deliver early';
    component.createPo();

    expect(mockProcurementService.createPurchaseOrder).toHaveBeenCalledWith(jasmine.objectContaining({
      supplier_id: 'sup-1',
      supplier_name: 'Fresh Harvest Dairy',
      status: 'SENT',
      total_amount: 1000,
      notes: 'Deliver early',
      created_by_name: 'Manager',
      items: [jasmine.objectContaining({
        inventory_item_id: 'inv-01',
        inventory_item_name: 'Raw Cafe Consumables',
        ordered_qty: 3,
        unit_price: 333.33,
        total_price: 1000
      })]
    }));
    expect(component.showPoModal).toBeFalse();
    expect(component.poAmount).toBe(0);
    expect(component.poQty).toBe(10);
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should receive purchase order into GRN and handle null GRN return or missing user gracefully', () => {
    component.receivePo(mockPo);
    expect(mockProcurementService.receivePurchaseOrder).toHaveBeenCalledWith('po-1', 'INV-PO-2026-101', 'Zuber Patel');
    expect(mockToastService.success).toHaveBeenCalled();

    // Null user fallback + null GRN does not trigger success toast
    mockAuthService.currentUser = null;
    mockToastService.success.calls.reset();
    mockProcurementService.receivePurchaseOrder.and.returnValue(null);
    component.receivePo(mockPo);
    expect(mockProcurementService.receivePurchaseOrder).toHaveBeenCalledWith('po-1', 'INV-PO-2026-101', 'Storekeeper');
    expect(mockToastService.success).not.toHaveBeenCalled();
  });
});
