import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { InventoryService } from './inventory.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';
import { OfflineSyncService } from './offline-sync.service';
import { StorageService } from './storage.service';

describe('InventoryService (Stock, Restock, Waste & Recipe BOM Deduction)', () => {
  let service: InventoryService;
  let mockOfflineSync: any;
  let mockStorageService: any;

  beforeEach(() => {
    mockOfflineSync = {
      queueInventoryUpdate: jasmine.createSpy('queueInventoryUpdate')
    };

    mockStorageService = {
      getItem: jasmine.createSpy('getItem').and.returnValue(Promise.resolve(null)),
      setItem: jasmine.createSpy('setItem').and.returnValue(Promise.resolve())
    };

    TestBed.configureTestingModule({
      providers: [
        InventoryService,
        {
          provide: SupabaseService,
          useValue: {
            client: null,
            from: () => ({
              insert: () => Promise.resolve({ error: null }),
              update: () => ({ eq: () => Promise.resolve({ error: null }) })
            })
          }
        },
        {
          provide: TenantService,
          useValue: {
            currentOrg: { id: 'org-inv', name: 'Inv Cafe' },
            activeBranch: { id: 'br-1', name: 'Main' },
            currentOrg$: new BehaviorSubject({ id: 'org-inv', name: 'Inv Cafe' }).asObservable()
          }
        },
        { provide: OfflineSyncService, useValue: mockOfflineSync },
        { provide: StorageService, useValue: mockStorageService }
      ]
    });

    service = TestBed.inject(InventoryService);
  });

  it('should add ingredient, set low-stock flag accurately, and restock positive quantities only', () => {
    const milk = service.addIngredient({
      name: 'Full Cream Milk',
      uom: 'L',
      current_stock: 4,
      reorder_level: 5,
      avg_unit_cost: 60
    });
    expect(milk.is_low_stock).toBeTrue();
    expect(milk.sku).toContain('RAW-FULLCR');

    // Invalid restocks return false
    expect(service.restockIngredient('missing-id', 5)).toBeFalse();
    expect(service.restockIngredient(milk.id, 0)).toBeFalse();
    expect(service.restockIngredient(milk.id, -3)).toBeFalse();

    // Valid restock clears low-stock flag and updates unit cost
    expect(service.restockIngredient(milk.id, 6, 65)).toBeTrue();
    const updated = service.ingredients.find(i => i.id === milk.id)!;
    expect(updated.current_stock).toBe(10);
    expect(updated.is_low_stock).toBeFalse();
    expect(updated.avg_unit_cost).toBe(65);
    expect(mockOfflineSync.queueInventoryUpdate).toHaveBeenCalledWith(milk.id, 10, false, 65);
  });

  it('should log waste and clamp stock at 0, and updateStock safely', () => {
    const beans = service.addIngredient({
      name: 'Coffee Beans',
      uom: 'KG',
      current_stock: 3,
      reorder_level: 2,
      avg_unit_cost: 800
    });

    service.logWaste({
      inventory_item_id: beans.id,
      inventory_item_name: beans.name,
      quantity_wasted: 5, // exceeds stock -> clamps to 0
      uom: 'KG',
      unit_cost: 800,
      total_loss_cost: 4000,
      reason: 'EXPIRED'
    });

    const afterWaste = service.ingredients.find(i => i.id === beans.id)!;
    expect(afterWaste.current_stock).toBe(0);
    expect(afterWaste.is_low_stock).toBeTrue();
    expect(service.wasteLogs.length).toBe(1);

    // updateStock negative input clamps to 0
    service.updateStock(beans.id, -10);
    expect(service.ingredients.find(i => i.id === beans.id)!.current_stock).toBe(0);
    service.updateStock(beans.id, 8);
    expect(service.ingredients.find(i => i.id === beans.id)!.current_stock).toBe(8);
    expect(service.ingredients.find(i => i.id === beans.id)!.is_low_stock).toBeFalse();
  });

  it('should deduct stock via Recipe BOM and strict direct item match without loose substring corruption', () => {
    const chicken = service.addIngredient({
      name: 'Chicken',
      uom: 'KG',
      current_stock: 10,
      reorder_level: 2,
      avg_unit_cost: 250
    });
    const cola = service.addIngredient({
      name: 'Cola Can',
      sku: 'COLA-01',
      uom: 'PCS',
      current_stock: 12,
      reorder_level: 4,
      avg_unit_cost: 40
    });

    (service as any).recipesSubject.next([
      {
        id: 'rec-1',
        menu_item_id: 'dish-latte',
        menu_item_name: 'Latte',
        yield_quantity: 2,
        total_recipe_cost: 50,
        ingredients: [{ inventory_item_id: chicken.id, quantity_required: 1, uom: 'KG', cost_contribution: 50 }]
      }
    ]);

    // Empty items list is a no-op
    service.deductStockForOrderItems([]);

    // "Chicken Biryani" must NOT loosely match raw "Chicken"; "Cola Can" matches strictly; "Latte" uses Recipe BOM (1*2/2 = 1)
    service.deductStockForOrderItems([
      { name: 'Chicken Biryani', quantity: 3 },
      { menu_item_id: 'COLA-01', name: 'Cola Can', quantity: 2 },
      { menu_item_id: 'dish-latte', name: 'Latte', quantity: 2 }
    ]);

    expect(service.ingredients.find(i => i.id === cola.id)!.current_stock).toBe(10);
    expect(service.ingredients.find(i => i.id === chicken.id)!.current_stock).toBe(9);
  });
});
