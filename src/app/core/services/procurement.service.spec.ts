import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { ProcurementService } from './procurement.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';
import { InventoryService } from './inventory.service';
import { PurchaseOrder } from '../models/procurement.model';

describe('ProcurementService (Suppliers, Purchase Orders & GRN Inventory Restock)', () => {
  let service: ProcurementService;
  let mockInventoryService: any;

  beforeEach(() => {
    localStorage.clear();
    mockInventoryService = {
      restockIngredient: jasmine.createSpy('restockIngredient')
    };

    TestBed.configureTestingModule({
      providers: [
        ProcurementService,
        { provide: SupabaseService, useValue: { client: null, from: () => ({ insert: () => Promise.resolve({ error: null }) }) } },
        {
          provide: TenantService,
          useValue: {
            currentOrg: { id: 'org-proc', name: 'Proc Cafe' },
            activeBranch: { id: 'br-1', name: 'Main' },
            currentOrg$: new BehaviorSubject({ id: 'org-proc', name: 'Proc Cafe' }).asObservable()
          }
        },
        { provide: InventoryService, useValue: mockInventoryService }
      ]
    });

    service = TestBed.inject(ProcurementService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should add supplier, create purchase order, and receive PO into GRN + restock InventoryService', () => {
    const sup = service.addSupplier({
      name: 'Green Valley Farms',
      contact_person: 'Suresh',
      phone: '9876543210',
      email: 'suresh@farms.in',
      payment_terms_days: 30,
      rating: 5
    });
    expect(sup.id).toBeTruthy();
    expect(sup.is_active).toBeTrue();

    service.createPurchaseOrder({
      supplier_id: sup.id,
      supplier_name: sup.name,
      po_number: 'PO-2026-101',
      status: 'SENT',
      total_amount: 1200,
      items: [
        { inventory_item_id: 'ing-milk', inventory_item_name: 'Milk', ordered_qty: 20, received_qty: 0, unit_price: 60, total_price: 1200 }
      ]
    });

    let pos: PurchaseOrder[] = [];
    service.purchaseOrders$.subscribe(p => pos = p);
    expect(pos.length).toBe(1);

    const grn = service.receivePurchaseOrder(pos[0].id, '   ', '');
    expect(grn).toBeTruthy();
    expect(grn?.supplier_invoice_no).toBe('INV-PO-2026-101');
    expect(grn?.received_by_name).toBe('Store Manager');
    expect(pos[0].status).toBe('COMPLETED');
    expect(mockInventoryService.restockIngredient).toHaveBeenCalledWith('ing-milk', 20, 60);

    // Re-receiving COMPLETED PO or unknown PO returns null (idempotency guard)
    expect(service.receivePurchaseOrder(pos[0].id, 'INV-2', 'User')).toBeNull();
    expect(service.receivePurchaseOrder('missing-po', 'INV-2', 'User')).toBeNull();
  });
});
