import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { CustomSelectComponent, SelectOption } from './custom-select.component';

describe('CustomSelectComponent', () => {
  let component: CustomSelectComponent;
  let fixture: ComponentFixture<CustomSelectComponent>;

  const sampleOptions: SelectOption[] = [
    { label: 'Espresso', value: 'esp', icon: 'ri-cup-line', subtext: 'Single shot', badge: 'Hot', badgeType: 'warning' },
    { label: 'Cappuccino', value: 'cap', icon: 'ri-cup-fill', subtext: 'Steamed milk' },
    { label: 'Matcha Latte', value: 'mat', subtext: 'Ceremonial grade' },
    { label: 'Cold Brew', value: 'cld', subtext: '12hr steeped' },
    { label: 'Chai Masala', value: 'cha', subtext: 'Spiced tea' }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CustomSelectComponent],
      imports: [FormsModule]
    }).compileComponents();

    fixture = TestBed.createComponent(CustomSelectComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should create with default state', () => {
    expect(component).toBeTruthy();
    expect(component.isOpen).toBeFalse();
    expect(component.selectedValue).toBeNull();
    expect(component.displayLabel).toBe('Select option');
    expect(component.displayIcon).toBe('');
  });

  describe('options normalization and filtering (+ve & -ve)', () => {
    it('should normalize string arrays into SelectOption objects', () => {
      component.options = ['Small', 'Medium', 'Large'];
      expect(component.normalizedOptions).toEqual([
        { label: 'Small', value: 'Small' },
        { label: 'Medium', value: 'Medium' },
        { label: 'Large', value: 'Large' }
      ]);
    });

    it('should handle empty or null options safely without throwing', () => {
      component.options = [];
      expect(component.normalizedOptions).toEqual([]);
      expect(component.filteredOptions).toEqual([]);

      (component as any).options = null;
      expect(component.normalizedOptions).toEqual([]);
    });

    it('should filter options by label and subtext case-insensitively', () => {
      component.options = sampleOptions;
      component.isOpen = true;
      fixture.detectChanges();

      // Search box should appear when > 4 options
      expect(fixture.nativeElement.querySelector('.select-search-box')).toBeTruthy();

      component.searchFilter = 'steeped';
      expect(component.filteredOptions.map(o => o.value)).toEqual(['cld']);

      component.searchFilter = 'ESPRESSO';
      expect(component.filteredOptions.map(o => o.value)).toEqual(['esp']);
    });

    it('should render empty state when search filter matches nothing (-ve)', () => {
      component.options = sampleOptions;
      component.isOpen = true;
      component.searchFilter = 'nonexistent-item';
      fixture.detectChanges();

      expect(component.filteredOptions).toEqual([]);
      expect(fixture.nativeElement.querySelector('.empty-options')).toBeTruthy();
    });
  });

  describe('dropdown toggle and selection flows', () => {
    beforeEach(() => {
      component.options = sampleOptions;
      fixture.detectChanges();
    });

    it('should open dropdown, reset searchFilter, call onTouched, and stop event propagation', () => {
      const touchedSpy = jasmine.createSpy('onTouched');
      component.registerOnTouched(touchedSpy);
      component.searchFilter = 'old';

      const event = new MouseEvent('click');
      spyOn(event, 'stopPropagation');

      component.toggleDropdown(event);

      expect(event.stopPropagation).toHaveBeenCalled();
      expect(component.isOpen).toBeTrue();
      expect(component.searchFilter).toBe('');
      expect(touchedSpy).toHaveBeenCalledTimes(1);
    });

    it('should toggle closed on second call without calling onTouched again', () => {
      const touchedSpy = jasmine.createSpy('onTouched');
      component.registerOnTouched(touchedSpy);

      component.toggleDropdown();
      expect(component.isOpen).toBeTrue();

      component.toggleDropdown();
      expect(component.isOpen).toBeFalse();
      expect(touchedSpy).toHaveBeenCalledTimes(1);
    });

    it('should NOT open or select when disabled (-ve)', () => {
      component.disabled = true;
      const changeSpy = jasmine.createSpy('onChange');
      component.registerOnChange(changeSpy);
      spyOn(component.valueChange, 'emit');
      spyOn(component.change, 'emit');

      component.toggleDropdown();
      expect(component.isOpen).toBeFalse();

      component.selectOption(sampleOptions[0]);
      expect(component.selectedValue).toBeNull();
      expect(changeSpy).not.toHaveBeenCalled();
      expect(component.valueChange.emit).not.toHaveBeenCalled();
      expect(component.change.emit).not.toHaveBeenCalled();
    });

    it('should select option, close menu, clear search, and notify CVA + EventEmitters (+ve)', () => {
      const changeSpy = jasmine.createSpy('onChange');
      component.registerOnChange(changeSpy);
      spyOn(component.valueChange, 'emit');
      spyOn(component.change, 'emit');

      component.isOpen = true;
      component.searchFilter = 'esp';
      const event = new MouseEvent('click');
      spyOn(event, 'stopPropagation');

      component.selectOption(sampleOptions[0], event);

      expect(event.stopPropagation).toHaveBeenCalled();
      expect(component.selectedValue).toBe('esp');
      expect(component.isOpen).toBeFalse();
      expect(component.searchFilter).toBe('');
      expect(component.displayLabel).toBe('Espresso');
      expect(component.displayIcon).toBe('ri-cup-line');
      expect(changeSpy).toHaveBeenCalledWith('esp');
      expect(component.valueChange.emit).toHaveBeenCalledWith('esp');
      expect(component.change.emit).toHaveBeenCalledWith('esp');
    });

    it('should fall back to component icon and placeholder when selectedValue has no match (-ve)', () => {
      component.icon = 'ri-store-line';
      component.placeholder = 'Pick a drink';
      component.selectedValue = 'missing-value';

      expect(component.selectedOption).toBeUndefined();
      expect(component.displayLabel).toBe('Pick a drink');
      expect(component.displayIcon).toBe('ri-store-line');
    });
  });

  describe('host listeners and positioning', () => {
    it('should close dropdown on outside document click and keep open on inside click', () => {
      component.options = sampleOptions;
      component.isOpen = true;
      fixture.detectChanges();

      // Inside click
      const insideEl = fixture.nativeElement as HTMLElement;
      component.onClickOutside({ target: insideEl } as unknown as MouseEvent);
      expect(component.isOpen).toBeTrue();

      // Outside click
      const outsideEl = document.createElement('div');
      component.onClickOutside({ target: outsideEl } as unknown as MouseEvent);
      expect(component.isOpen).toBeFalse();
    });

    it('should close dropdown when Escape key is pressed', () => {
      component.isOpen = true;
      component.onEscape();
      expect(component.isOpen).toBeFalse();
    });

    it('should set openUpwards true when insufficient space below and enough space above', () => {
      spyOn(fixture.nativeElement, 'getBoundingClientRect').and.returnValue({
        bottom: window.innerHeight - 50,
        top: 500
      } as DOMRect);

      component.toggleDropdown();
      expect(component.openUpwards).toBeTrue();
    });

    it('should keep openUpwards false when plenty of space below', () => {
      spyOn(fixture.nativeElement, 'getBoundingClientRect').and.returnValue({
        bottom: 100,
        top: 60
      } as DOMRect);

      component.toggleDropdown();
      expect(component.openUpwards).toBeFalse();
    });
  });

  describe('ControlValueAccessor interface', () => {
    it('should update selectedValue on writeValue including null/undefined', () => {
      component.options = sampleOptions;
      component.writeValue('cap');
      expect(component.selectedValue).toBe('cap');
      expect(component.displayLabel).toBe('Cappuccino');

      component.writeValue(undefined);
      expect(component.selectedValue).toBeUndefined();
      expect(component.displayLabel).toBe('Select option');
    });

    it('should toggle disabled state via setDisabledState', () => {
      component.setDisabledState?.(true);
      expect(component.disabled).toBeTrue();

      component.setDisabledState?.(false);
      expect(component.disabled).toBeFalse();
    });
  });
});
