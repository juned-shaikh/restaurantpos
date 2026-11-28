import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { InventoryComponent } from './inventory.component';
import { InventoryService } from '../../core/services/inventory.service';
import { ProcurementService } from '../../core/services/procurement.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { InventoryItem } from '../../core/models/inventory.model';
import { Supplier } from '../../core/models/procurement.model';

describe('InventoryComponent (Stock, Waste Logging & Purchase Orders)', () => {
  let component: InventoryComponent;
  let fixture: ComponentFixture<InventoryComponent>;
  let ingredientsSubject: BehaviorSubject<InventoryItem[]>;
  let suppliersSubject: BehaviorSubject<Supplier[]>;
  let mockInventoryService: any;
  let mockProcurementService: any;
  let mockToastService: any;

  const mockIngredients: InventoryItem[] = [
    {
      id: 'ing-1',
      organization_id: 'org-1',
      branch_id: 'br-1',
      name: 'Espresso Beans',
      sku: 'ESP-100',
      uom: 'KG',
      current_stock: 12,
      reorder_level: 5,
      avg_unit_cost: 900,
      is_active: true,
      created_at: '2026-01-01T00:00:00Z'
    },
    {
      id: 'ing-2',
      organization_id: 'org-1',
      branch_id: 'br-1',
      name: 'Full Cream Milk',
      sku: 'MLK-200',
      uom: 'L',
      current_stock: 3,
      reorder_level: 5,
      avg_unit_cost: 65,
      is_active: true,
      created_at: '2026-01-01T00:00:00Z'
    }
  ];

  const mockSuppliers: Supplier[] = [
    {
      id: 'sup-1',
      organization_id: 'org-1',
      name: 'Fresh Dairy Co',
      contact_person: 'Mahesh',
      phone: '9820011111',
      email: 'mahesh@dairy.in',
      payment_terms_days: 15,
      rating: 5,
      is_active: true,
      created_at: '2026-01-01T00:00:00Z'
    }
  ];

  beforeEach(async () => {
    ingredientsSubject = new BehaviorSubject<InventoryItem[]>(mockIngredients);
    suppliersSubject = new BehaviorSubject<Supplier[]>(mockSuppliers);

    mockInventoryService = {
      ingredients$: ingredientsSubject.asObservable(),
      recipes$: new BehaviorSubject([]).asObservable(),
      wasteLogs$: new BehaviorSubject([]).asObservable(),
      logWaste: jasmine.createSpy('logWaste'),
      addIngredient: jasmine.createSpy('addIngredient'),
      refreshFromSupabase: jasmine.createSpy('refreshFromSupabase')
    };

    mockProcurementService = {
      suppliers$: suppliersSubject.asObservable(),
      purchaseOrders$: new BehaviorSubject([]).asObservable(),
      createPurchaseOrder: jasmine.createSpy('createPurchaseOrder')
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [InventoryComponent, CustomSelectComponent],
      providers: [
        { provide: InventoryService, useValue: mockInventoryService },
        { provide: ProcurementService, useValue: mockProcurementService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(InventoryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize ingredients, suppliers, dropdown options, and low stock badge', () => {
    expect(component).toBeTruthy();
    expect(component.selectedItemId).toBe('ing-1');
    expect(component.selectedSupplierId).toBe('sup-1');
    expect(component.ingredientOptions.length).toBe(2);
    expect(component.supplierOptions.length).toBe(1);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Low stock');
  });

  it('should filter ingredients by name and SKU case-insensitively', () => {
    expect(component.filteredIngredients.length).toBe(2);

    component.searchQuery = 'milk';
    expect(component.filteredIngredients.length).toBe(1);
    expect(component.filteredIngredients[0].id).toBe('ing-2');

    component.searchQuery = 'esp-100';
    expect(component.filteredIngredients.length).toBe(1);
    expect(component.filteredIngredients[0].id).toBe('ing-1');

    component.searchQuery = 'nonexistent';
    expect(component.filteredIngredients.length).toBe(0);
  });

  it('should validate waste log inputs and submit valid disposal with rounded cost', () => {
    component.openWasteModal();
    expect(component.showWasteModal).toBeTrue();
    expect(component.wasteQty).toBe(0);

    // Qty <= 0 warns
    component.submitWasteLog();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockInventoryService.logWaste).not.toHaveBeenCalled();

    // Missing selected item warns
    mockToastService.warning.calls.reset();
    component.selectedItemId = 'missing-id';
    component.wasteQty = 2;
    component.submitWasteLog();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockInventoryService.logWaste).not.toHaveBeenCalled();

    // Valid disposal
    component.selectedItemId = 'ing-2';
    component.wasteQty = 1.5;
    component.wasteReason = 'EXPIRED';
    component.submitWasteLog();

    expect(mockInventoryService.logWaste).toHaveBeenCalledWith(jasmine.objectContaining({
      inventory_item_id: 'ing-2',
      inventory_item_name: 'Full Cream Milk',
      quantity_wasted: 1.5,
      uom: 'L',
      unit_cost: 65,
      total_loss_cost: 97.5,
      reason: 'EXPIRED'
    }));
    expect(component.showWasteModal).toBeFalse();
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should validate and save a new ingredient and reset form defaults', () => {
    component.showAddIngredientModal = true;
    component.newIngName = '   ';
    component.saveIngredient();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockInventoryService.addIngredient).not.toHaveBeenCalled();

    component.newIngName = 'Paneer Blocks';
    component.newIngUnit = 'KG';
    component.newIngStock = 0;
    component.newIngReorder = 2;
    component.newIngCost = 340;
    component.saveIngredient();

    expect(mockInventoryService.addIngredient).toHaveBeenCalledWith({
      name: 'Paneer Blocks',
      uom: 'KG',
      current_stock: 0,
      reorder_level: 2,
      avg_unit_cost: 340
    });
    expect(component.showAddIngredientModal).toBeFalse();
    expect(component.newIngName).toBe('');
    expect(component.newIngStock).toBe(10);
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should guard missing supplier and create purchase order with fallback item name', () => {
    suppliersSubject.next([]);
    component.selectedSupplierId = '';
    component.savePurchaseOrder();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockProcurementService.createPurchaseOrder).not.toHaveBeenCalled();

    suppliersSubject.next(mockSuppliers);
    component.showPoModal = true;
    component.selectedSupplierId = 'sup-1';
    component.poItemName = '  ';
    component.poItemQty = 4;
    component.poItemPrice = 150;
    component.savePurchaseOrder();

    expect(mockProcurementService.createPurchaseOrder).toHaveBeenCalledWith(jasmine.objectContaining({
      supplier_id: 'sup-1',
      supplier_name: 'Fresh Dairy Co',
      status: 'SENT',
      total_amount: 600,
      items: [jasmine.objectContaining({
        inventory_item_name: 'Assorted Raw Stock',
        ordered_qty: 4,
        unit_price: 150,
        total_price: 600
      })]
    }));
    expect(component.showPoModal).toBeFalse();
    expect(component.poItemQty).toBe(10);
    expect(component.poItemPrice).toBe(250);
  });
});
