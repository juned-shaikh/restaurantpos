import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { MenuComponent } from './menu.component';
import { MenuService } from '../../core/services/menu.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { MenuCategory, MenuItem } from '../../core/models/menu.model';

describe('MenuComponent (Menu Categories & Items Management)', () => {
  let component: MenuComponent;
  let fixture: ComponentFixture<MenuComponent>;
  let categoriesSubject: BehaviorSubject<MenuCategory[]>;
  let itemsSubject: BehaviorSubject<MenuItem[]>;
  let mockMenuService: any;
  let mockToastService: any;

  const mockCategories: MenuCategory[] = [
    { id: 'cat-bev', organization_id: 'org-1', name: 'Beverages', slug: 'beverages', display_order: 1, is_active: true },
    { id: 'cat-mains', organization_id: 'org-1', name: 'Mains', slug: 'mains', display_order: 2, is_active: true }
  ];

  const mockItems: MenuItem[] = [
    {
      id: 'item-1',
      organization_id: 'org-1',
      category_id: 'cat-bev',
      category_name: 'Beverages',
      name: 'Masala Chai',
      price: 40,
      cost_price: 10,
      tax_rate: 5,
      is_veg: true,
      is_available: true,
      prep_time_mins: 5,
      display_order: 1,
      is_combo: false
    },
    {
      id: 'item-2',
      organization_id: 'org-1',
      category_id: 'cat-mains',
      category_name: 'Mains',
      name: 'Butter Chicken',
      price: 320,
      cost_price: 120,
      tax_rate: 5,
      is_veg: false,
      is_available: true,
      prep_time_mins: 18,
      display_order: 2,
      is_combo: false
    }
  ];

  beforeEach(async () => {
    categoriesSubject = new BehaviorSubject<MenuCategory[]>(mockCategories);
    itemsSubject = new BehaviorSubject<MenuItem[]>(mockItems);

    mockMenuService = {
      currentOrgId: 'org-1',
      categories$: categoriesSubject.asObservable(),
      items$: itemsSubject.asObservable(),
      toggleItemAvailability: jasmine.createSpy('toggleItemAvailability'),
      saveMenuItem: jasmine.createSpy('saveMenuItem'),
      deleteMenuItem: jasmine.createSpy('deleteMenuItem'),
      clearAllMenuForTenant: jasmine.createSpy('clearAllMenuForTenant'),
      addCategory: jasmine.createSpy('addCategory').and.callFake((name: string): MenuCategory => ({
        id: 'cat-new',
        organization_id: 'org-1',
        name,
        slug: name.toLowerCase().replace(/\s+/g, '-'),
        display_order: 3,
        is_active: true
      }))
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [MenuComponent, CustomSelectComponent],
      providers: [
        { provide: MenuService, useValue: mockMenuService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(MenuComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load categories and items and only auto-default category when ALL is selected', () => {
    expect(component).toBeTruthy();
    expect(component.categories.length).toBe(2);
    expect(component.items.length).toBe(2);
    expect(component.editingItem.category_id).toBe('cat-bev');

    component.selectedCategoryId = 'cat-mains';
    component.editingItem.category_id = 'cat-mains';
    categoriesSubject.next([...mockCategories]);
    expect(component.editingItem.category_id).toBe('cat-mains');
  });

  it('should filter items by category, search query, and combined no-match filter', () => {
    expect(component.filteredItems.length).toBe(2);

    component.selectedCategoryId = 'cat-mains';
    expect(component.filteredItems.length).toBe(1);
    expect(component.filteredItems[0].name).toBe('Butter Chicken');

    // Combined filter matching zero items
    component.searchQuery = 'chai';
    expect(component.filteredItems.length).toBe(0);

    component.selectedCategoryId = 'ALL';
    expect(component.filteredItems.length).toBe(1);
    expect(component.filteredItems[0].id).toBe('item-1');
  });

  it('should toggle item availability via MenuService', () => {
    component.toggleAvailability(mockItems[0]);
    expect(mockMenuService.toggleItemAvailability).toHaveBeenCalledWith('item-1');
  });

  it('should reject saving item when name or price is missing/zero', () => {
    component.openAddItemModal();
    expect(component.showAddModal).toBeTrue();

    // Missing both
    component.saveItem();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockMenuService.saveMenuItem).not.toHaveBeenCalled();

    // Name only, price = 0
    mockToastService.warning.calls.reset();
    component.newItemName = 'Cold Coffee';
    component.newItemPrice = 0;
    component.saveItem();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockMenuService.saveMenuItem).not.toHaveBeenCalled();

    // Price only, empty name
    mockToastService.warning.calls.reset();
    component.newItemName = '';
    component.newItemPrice = 150;
    component.saveItem();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockMenuService.saveMenuItem).not.toHaveBeenCalled();
  });

  it('should save a new item, preserve id when editing existing item, and handle empty categories fallback', () => {
    component.openAddItemModal();
    component.newItemName = 'Cold Coffee';
    component.newItemPrice = 150;
    component.newItemCost = 45;
    component.newItemCategoryId = 'cat-bev';
    component.newItemIsVeg = true;

    component.saveNewItem();

    expect(mockMenuService.saveMenuItem).toHaveBeenCalledWith(jasmine.objectContaining({
      id: '',
      organization_id: 'org-1',
      name: 'Cold Coffee',
      price: 150,
      cost_price: 45,
      category_id: 'cat-bev',
      category_name: 'Beverages',
      is_veg: true,
      is_available: true
    }));
    expect(component.showItemModal).toBeFalse();
    expect(mockToastService.success).toHaveBeenCalled();

    // Editing existing item with empty categories falls back to 'Beverages'
    categoriesSubject.next([]);
    component.editingItem = { id: 'item-existing', name: 'Latte', price: 180 };
    component.saveItem();
    expect(mockMenuService.saveMenuItem).toHaveBeenCalledWith(jasmine.objectContaining({
      id: 'item-existing',
      category_id: '',
      category_name: 'Beverages',
      cost_price: 0,
      prep_time_mins: 5
    }));
  });

  it('should validate and create a new category', () => {
    component.openAddCategoryModal();
    expect(component.showAddCategoryModal).toBeTrue();

    component.newCategoryName = '   ';
    component.saveCategory();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockMenuService.addCategory).not.toHaveBeenCalled();

    component.newCategoryName = 'Desserts';
    component.saveCategory();

    expect(mockMenuService.addCategory).toHaveBeenCalledWith('Desserts');
    expect(component.selectedCategoryId).toBe('cat-new');
    expect(component.showAddCategoryModal).toBeFalse();
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should delete item or clear all menu only when confirmed', () => {
    const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
    component.deleteItem('item-1');
    component.clearAllMenu();
    expect(mockMenuService.deleteMenuItem).not.toHaveBeenCalled();
    expect(mockMenuService.clearAllMenuForTenant).not.toHaveBeenCalled();

    confirmSpy.and.returnValue(true);
    component.deleteItem('item-1');
    expect(mockMenuService.deleteMenuItem).toHaveBeenCalledWith('item-1');
    expect(mockToastService.info).toHaveBeenCalled();

    component.clearAllMenu();
    expect(mockMenuService.clearAllMenuForTenant).toHaveBeenCalledWith('org-1');
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should calculate item profit margin percentage including zero-cost, zero-price, and loss edges', () => {
    expect(component.calculateMargin(100, 25)).toBe(75);
    expect(component.calculateMargin(100, 0)).toBe(100);
    expect(component.calculateMargin(100, 120)).toBe(-20);
    expect(component.calculateMargin(0, 10)).toBe(0);
    expect(component.calculateMargin(-50, 10)).toBe(0);
  });
});
