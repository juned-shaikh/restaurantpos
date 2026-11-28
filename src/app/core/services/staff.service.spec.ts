import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { StaffService } from './staff.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';

describe('StaffService (Roster CRUD, PIN Uniqueness, Attendance & Payroll)', () => {
  let service: StaffService;

  beforeEach(() => {
    localStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        StaffService,
        { provide: SupabaseService, useValue: { client: null, from: () => ({}) } },
        {
          provide: TenantService,
          useValue: {
            currentOrg: { id: 'org-stf', name: 'Staff Cafe' },
            currentOrg$: new BehaviorSubject({ id: 'org-stf', name: 'Staff Cafe' }).asObservable()
          }
        }
      ]
    });

    service = TestBed.inject(StaffService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should reject invalid phone, duplicate phone, and duplicate active PIN during enrollment', async () => {
    const badPhone = await service.addStaffMember({ full_name: 'A', phone: '12345' });
    expect(badPhone.success).toBeFalse();

    const ok = await service.addStaffMember({
      full_name: 'Ramesh',
      phone: '9820012345',
      role: 'WAITER',
      manager_pin: '1122',
      monthly_salary: 18000
    });
    expect(ok.success).toBeTrue();
    expect(service.staffMembers.length).toBe(1);

    // Duplicate phone rejected
    const dupPhone = await service.addStaffMember({ full_name: 'Copy', phone: '+91 98200-12345', manager_pin: '3344' });
    expect(dupPhone.success).toBeFalse();

    // Duplicate PIN rejected
    const dupPin = await service.addStaffMember({ full_name: 'Copy2', phone: '9820099999', manager_pin: '1122' });
    expect(dupPin.success).toBeFalse();
  });

  it('should verifyPin, updateStaffMember (with guards), and deleteStaffMember cleanly', async () => {
    const added = await service.addStaffMember({
      full_name: 'Priya',
      phone: '9811122233',
      role: 'CASHIER',
      manager_pin: '4455'
    });
    const id = added.user!.id;

    expect(service.verifyPin(id, '4455')).toBeTrue();
    expect(service.verifyPin(id, '   ')).toBeFalse();
    expect(service.verifyPin('missing', '4455')).toBeFalse();

    // Update guards
    expect((await service.updateStaffMember(id, { full_name: 'P', role: 'CASHIER', phone: '123' })).success).toBeFalse();
    expect((await service.updateStaffMember('missing', { full_name: 'P', role: 'CASHIER', phone: '9811122233' })).success).toBeFalse();

    // Valid update
    const upd = await service.updateStaffMember(id, {
      full_name: 'Priya Senior',
      role: 'BRANCH_MANAGER',
      phone: '9811122233',
      manager_pin: '6677',
      monthly_salary: 25000
    });
    expect(upd.success).toBeTrue();
    expect(upd.user?.role).toBe('BRANCH_MANAGER');

    // Delete unknown vs valid
    expect((await service.deleteStaffMember('missing')).success).toBeFalse();
    expect((await service.deleteStaffMember(id)).success).toBeTrue();
    expect(service.staffMembers.length).toBe(0);
  });

  it('should track clockInStaff, clockOutStaff overtime calculation, and payroll adjustments', async () => {
    const added = await service.addStaffMember({
      full_name: 'Chef Arjun',
      phone: '9876543210',
      role: 'KITCHEN_CHEF',
      monthly_salary: 30000
    });
    const id = added.user!.id;

    // Clock in 10 hours ago -> clockOut computes 10 hrs total and 2 hrs overtime
    const att = service.clockInStaff(id);
    att.clock_in = new Date(Date.now() - 10 * 3600000).toISOString();
    service.clockOutStaff(att.id);

    let logs: any[] = [];
    service.attendanceLogs$.subscribe(l => logs = l);
    expect(logs[0].total_hours).toBeCloseTo(10, 0);
    expect(logs[0].overtime_hours).toBeCloseTo(2, 0);

    // Payroll calculations
    const month = new Date().toISOString().slice(0, 7);
    const payroll = service.getPayrollRecords(month);
    expect(payroll.length).toBe(1);
    expect(payroll[0].per_day_rate).toBe(1000);

    service.updateStaffSalaryAndLeaves(payroll[0].id, 30000, 2, 500);
    expect(service.getCurrentMonthNetPayrollTotal(month)).toBe(28500); // 30000 - 2000 + 500

    service.markSalaryPaid(payroll[0].id, 'UPI');
    expect(service.getPayrollRecords(month)[0].status).toBe('PAID');
  });
});
