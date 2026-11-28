import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { MenuService } from './menu.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';

describe('MenuService (Categories, Items, Starter Seeding & Tenant Isolation)', () => {
  let service: MenuService;
  let currentOrgSubject: BehaviorSubject<any>;
  let mockSupabaseService: any;

  beforeEach(() => {
    localStorage.clear();
    currentOrgSubject = new BehaviorSubject<any>({ id: 'org-menu', name: 'Menu Cafe' });
    mockSupabaseService = {
      client: null,
      from: jasmine.createSpy('from')
    };

    TestBed.configureTestingModule({
      providers: [
        MenuService,
        { provide: SupabaseService, useValue: mockSupabaseService },
        {
          provide: TenantService,
          useValue: {
            currentOrg: { id: 'org-menu', name: 'Menu Cafe' },
            currentOrg$: currentOrgSubject.asObservable()
          }
        }
      ]
    });

    service = TestBed.inject(MenuService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should add categories, save new items, update existing items, toggle availability, and delete items', () => {
    const cat = service.addCategory('  Cold Brews  ');
    expect(cat.name).toBe('Cold Brews');
    expect(service.categories.length).toBe(1);

    // Create new item (empty id)
    service.saveMenuItem({
      id: '',
      organization_id: 'org-menu',
      category_id: cat.id,
      name: 'Nitro Brew',
      price: 200,
      cost_price: 50,
      tax_rate: 5,
      is_veg: true,
      is_available: true,
      prep_time_mins: 5,
      display_order: 1,
      is_combo: false
    });
    expect(service.items.length).toBe(1);
    const createdId = service.items[0].id;
    expect(createdId).toBeTruthy();

    // Update existing item
    service.saveMenuItem({ ...service.items[0], price: 220 });
    expect(service.items.length).toBe(1);
    expect(service.items[0].price).toBe(220);

    // Toggle availability
    service.toggleItemAvailability(createdId);
    expect(service.items[0].is_available).toBeFalse();
    // Non-existent id toggle is safe no-op
    expect(() => service.toggleItemAvailability('missing-id')).not.toThrow();

    // Delete item
    service.deleteMenuItem(createdId);
    expect(service.items.length).toBe(0);
  });

  it('should seed starter menu for tenant and clearAllMenuForTenant cleanly', async () => {
    await service.seedStarterMenuForTenant('org-menu');
    expect(service.categories.length).toBe(4);
    expect(service.items.length).toBe(8);

    service.clearAllMenuForTenant('org-menu');
    expect(service.categories.length).toBe(0);
    expect(service.items.length).toBe(0);
    expect(localStorage.getItem('orderrestro_menu_items_org-menu')).toBeNull();
  });
});
