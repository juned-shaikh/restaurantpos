import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { StaffComponent } from './staff.component';
import { StaffService } from '../../core/services/staff.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { AppUser } from '../../core/models/auth.model';

describe('StaffComponent (Staff Directory, Enrollment & PIN Management)', () => {
  let component: StaffComponent;
  let fixture: ComponentFixture<StaffComponent>;
  let staffSubject: BehaviorSubject<AppUser[]>;
  let mockStaffService: any;
  let mockToastService: any;

  const mockStaff: AppUser[] = [
    {
      id: 'stf-1',
      organization_id: 'org-1',
      branch_id: 'br-1',
      full_name: 'Ramesh Kulkarni',
      phone: '9820012345',
      role: 'WAITER',
      manager_pin: '1122',
      hourly_rate: 0,
      is_active: true,
      created_at: '2026-01-01T00:00:00Z'
    },
    {
      id: 'stf-2',
      organization_id: 'org-1',
      branch_id: 'br-1',
      full_name: 'Priya Nair',
      phone: '9811122233',
      role: 'KITCHEN_CHEF',
      pin: '3344',
      hourly_rate: 0,
      is_active: true,
      created_at: '2026-01-01T00:00:00Z'
    }
  ];

  beforeEach(async () => {
    staffSubject = new BehaviorSubject<AppUser[]>(mockStaff);

    mockStaffService = {
      staffMembers$: staffSubject.asObservable(),
      addStaffMember: jasmine.createSpy('addStaffMember').and.returnValue(Promise.resolve({ success: true })),
      updateStaffMember: jasmine.createSpy('updateStaffMember').and.returnValue(Promise.resolve({ success: true })),
      deleteStaffMember: jasmine.createSpy('deleteStaffMember').and.returnValue(Promise.resolve({ success: true }))
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [StaffComponent, CustomSelectComponent],
      providers: [
        { provide: StaffService, useValue: mockStaffService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(StaffComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load staff directory and filter by name, role, and phone', () => {
    expect(component).toBeTruthy();
    expect(component.filteredStaff.length).toBe(2);

    component.searchQuery = '   ';
    expect(component.filteredStaff.length).toBe(2);

    component.searchQuery = 'ramesh';
    expect(component.filteredStaff.length).toBe(1);
    expect(component.filteredStaff[0].id).toBe('stf-1');

    component.searchQuery = 'chef';
    expect(component.filteredStaff.length).toBe(1);
    expect(component.filteredStaff[0].id).toBe('stf-2');

    component.searchQuery = '98111';
    expect(component.filteredStaff.length).toBe(1);
    expect(component.filteredStaff[0].id).toBe('stf-2');

    component.searchQuery = 'nonexistent';
    expect(component.filteredStaff.length).toBe(0);
  });

  it('should sanitize non-digits and cap phone input to 10 digits on add and edit', () => {
    const addInput = document.createElement('input');
    addInput.value = '+91-98765abc4321099';
    component.onPhoneInput({ target: addInput } as any);
    expect(addInput.value).toBe('9198765432');
    expect(component.newStaffPhone).toBe('9198765432');

    const editInput = document.createElement('input');
    editInput.value = '998877665544';
    component.onEditPhoneInput({ target: editInput } as any);
    expect(editInput.value).toBe('9988776655');
    expect(component.editStaffPhone).toBe('9988776655');
  });

  it('should validate add-staff form for missing name or invalid mobile number', async () => {
    component.openAddStaff();
    expect(component.showAddStaffModal).toBeTrue();

    // Blank name
    component.newStaffName = '   ';
    component.newStaffPhone = '9876543210';
    await component.saveNewStaff();
    expect(mockToastService.warning).toHaveBeenCalledWith('Please enter staff full name.');
    expect(mockStaffService.addStaffMember).not.toHaveBeenCalled();

    // Short / invalid phone
    for (const badPhone of ['', '12345', '123456789']) {
      mockToastService.warning.calls.reset();
      component.newStaffName = 'Vikram';
      component.newStaffPhone = badPhone;
      await component.saveNewStaff();
      expect(mockToastService.warning).toHaveBeenCalledWith('Please enter a valid 10-digit mobile number.');
      expect(mockStaffService.addStaffMember).not.toHaveBeenCalled();
    }
  });

  it('should enroll new staff with explicit or auto-generated PIN and handle duplicate errors', async () => {
    component.openAddStaff();
    component.newStaffName = 'Vikram Singh';
    component.newStaffRole = 'CASHIER';
    component.newStaffPhone = '9876543210';
    component.newStaffPin = '';

    // Duplicate error from service
    mockStaffService.addStaffMember.and.returnValue(Promise.resolve({ success: false, message: 'Duplicate phone' }));
    await component.saveNewStaff();
    expect(mockToastService.error).toHaveBeenCalledWith('Duplicate phone', 'Duplicate Staff Error');
    expect(component.showAddStaffModal).toBeTrue();

    // Success with auto-generated 4-digit PIN
    mockStaffService.addStaffMember.and.returnValue(Promise.resolve({ success: true }));
    await component.saveNewStaff();
    expect(mockStaffService.addStaffMember).toHaveBeenCalledWith(jasmine.objectContaining({
      full_name: 'Vikram Singh',
      role: 'CASHIER',
      phone: '9876543210',
      manager_pin: jasmine.stringMatching(/^\d{4}$/),
      pin: jasmine.stringMatching(/^\d{4}$/)
    }));
    expect(component.showAddStaffModal).toBeFalse();
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should open edit modal, validate edits, and handle update success and failure', async () => {
    component.openEditStaff(mockStaff[1]);
    expect(component.showEditStaffModal).toBeTrue();
    expect(component.editingStaffId).toBe('stf-2');
    expect(component.editStaffPin).toBe('3344');

    // Invalid name
    component.editStaffName = ' ';
    await component.saveEditStaff();
    expect(mockToastService.warning).toHaveBeenCalledWith('Please enter staff full name.');

    // Invalid phone
    component.editStaffName = 'Priya Updated';
    component.editStaffPhone = '123';
    await component.saveEditStaff();
    expect(mockToastService.warning).toHaveBeenCalledWith('Please enter a valid 10-digit mobile number.');

    // Service error
    component.editStaffPhone = '9811122233';
    mockStaffService.updateStaffMember.and.returnValue(Promise.resolve({ success: false }));
    await component.saveEditStaff();
    expect(mockToastService.error).toHaveBeenCalledWith('Could not update staff member.', 'Update Error');
    expect(component.showEditStaffModal).toBeTrue();

    // Service success
    mockStaffService.updateStaffMember.and.returnValue(Promise.resolve({ success: true }));
    await component.saveEditStaff();
    expect(mockStaffService.updateStaffMember).toHaveBeenCalledWith('stf-2', {
      full_name: 'Priya Updated',
      role: 'KITCHEN_CHEF',
      phone: '9811122233',
      manager_pin: '3344'
    });
    expect(component.showEditStaffModal).toBeFalse();
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should confirm before deleting staff and handle delete success and error', async () => {
    const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
    await component.confirmDeleteStaff(mockStaff[0]);
    expect(mockStaffService.deleteStaffMember).not.toHaveBeenCalled();

    confirmSpy.and.returnValue(true);
    mockStaffService.deleteStaffMember.and.returnValue(Promise.resolve({ success: false, message: 'Cannot delete' }));
    await component.confirmDeleteStaff(mockStaff[0]);
    expect(mockToastService.error).toHaveBeenCalledWith('Cannot delete', 'Delete Error');

    mockStaffService.deleteStaffMember.and.returnValue(Promise.resolve({ success: true }));
    await component.confirmDeleteStaff(mockStaff[0]);
    expect(mockStaffService.deleteStaffMember).toHaveBeenCalledWith('stf-1');
    expect(mockToastService.info).toHaveBeenCalled();
  });
});
