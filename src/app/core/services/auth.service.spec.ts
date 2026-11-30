import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';
import { AppUser } from '../models/auth.model';

describe('AuthService (Multi-Tenant Auth, PIN Verification & Session)', () => {
  let service: AuthService;
  let mockSupabaseService: any;
  let mockTenantService: any;

  const activeStaff: AppUser = {
    id: 'usr-1',
    organization_id: 'org-test',
    branch_id: 'br-1',
    full_name: 'Karan Waiter',
    email: 'karan@cafe.in',
    phone: '9876543210',
    role: 'WAITER',
    pin: '4567',
    manager_pin: '4567',
    hourly_rate: 100,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z'
  };

  const inactiveStaff: AppUser = {
    ...activeStaff,
    id: 'usr-inactive',
    phone: '9000000000',
    pin: '8888',
    manager_pin: '8888',
    is_active: false
  };

  beforeEach(() => {
    localStorage.clear();

    mockSupabaseService = {
      client: null,
      from: jasmine.createSpy('from'),
      rpc: jasmine.createSpy('rpc')
    };

    mockTenantService = {
      currentOrg: { id: 'org-test', name: 'Test Cafe' },
      switchTenant: jasmine.createSpy('switchTenant')
    };

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        { provide: SupabaseService, useValue: mockSupabaseService },
        { provide: TenantService, useValue: mockTenantService }
      ]
    });

    service = TestBed.inject(AuthService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should initialize unauthenticated when no session exists', () => {
    expect(service).toBeTruthy();
    expect(service.isAuthenticated).toBeFalse();
    expect(service.currentUser).toBeNull();
    expect(service.isManager).toBeFalse();
    expect(service.hasRole('CASHIER')).toBeFalse();
  });

  it('should reject empty credentials and invalid offline login attempts', async () => {
    const emptyRes = await service.loginWithCredentials('  ', '  ');
    expect(emptyRes.success).toBeFalse();
    expect(emptyRes.message).toContain('Please enter both');

    const badRes = await service.loginWithCredentials('nobody@cafe.in', 'wrong');
    expect(badRes.success).toBeFalse();
  });

  it('should authenticate local registered active staff via email or phone + PIN and reject inactive staff', async () => {
    localStorage.setItem('orderrestro_staff_members_org-test', JSON.stringify([activeStaff, inactiveStaff]));

    // Inactive rejected
    const inact = await service.loginWithCredentials('9000000000', '8888');
    expect(inact.success).toBeFalse();

    // Active via phone + PIN succeeds and strips sensitive pin fields from currentUser
    const ok = await service.loginWithCredentials('9876543210', '4567');
    expect(ok.success).toBeTrue();
    expect(ok.role).toBe('WAITER');
    expect(ok.route).toBe('/tables');
    expect(service.isAuthenticated).toBeTrue();
    expect((service.currentUser as any).pin).toBeUndefined();
    expect((service.currentUser as any).manager_pin).toBeUndefined();
  });

  it('should authenticate via Supabase Auth email/password when cloud client is available', async () => {
    mockSupabaseService.client = {
      auth: {
        signInWithPassword: jasmine.createSpy('signInWithPassword').and.returnValue(Promise.resolve({
          data: { user: { id: 'sb-1', email: 'owner@cafe.in', user_metadata: { role: 'ORG_ADMIN', organization_id: 'org-sb' } } },
          error: null
        })),
        signOut: jasmine.createSpy('signOut').and.returnValue(Promise.resolve()),
        updateUser: jasmine.createSpy('updateUser').and.returnValue(Promise.resolve({ error: null }))
      }
    };
    mockSupabaseService.from.and.returnValue({
      select: () => ({ or: () => ({ limit: () => Promise.resolve({ data: [{ id: 'sb-1', role: 'ORG_ADMIN', organization_id: 'org-sb', full_name: 'Owner' }] }) }) }),
      update: () => ({ eq: () => Promise.resolve({ error: null }) })
    });

    const res = await service.loginWithCredentials('owner@cafe.in', 'secret123');
    expect(res.success).toBeTrue();
    expect(res.role).toBe('ORG_ADMIN');
    expect(res.route).toBe('/orders');
    expect(service.isManager).toBeTrue();
    expect(service.hasRole('ORG_ADMIN')).toBeTrue();
    expect(service.hasRole('WAITER')).toBeFalse();

    // Password change validation & success
    const shortPwd = await service.changeOwnerPassword('123');
    expect(shortPwd.success).toBeFalse();
    const okPwd = await service.changeOwnerPassword('newpass123');
    expect(okPwd.success).toBeTrue();

    await service.logout();
    expect(service.isAuthenticated).toBeFalse();
    expect(service.currentUser).toBeNull();
  });

  it('should verify PIN login helpers (loginWithPin, loginWithPinCloud, loginWithStaffPin) positive and negative cases', async () => {
    localStorage.setItem('orderrestro_staff_members_org-test', JSON.stringify([activeStaff, inactiveStaff]));

    expect(service.loginWithPin('12')).toBeFalse();
    expect(service.loginWithPin('9999')).toBeFalse();
    expect(service.loginWithPin('8888')).toBeFalse(); // inactive
    expect(service.loginWithPin('4567')).toBeTrue();

    // loginWithPinCloud falls back to local when client is null
    await service.logout();
    expect(await service.loginWithPinCloud('4567')).toBeTrue();

    // loginWithStaffPin
    expect(service.loginWithStaffPin('12', [activeStaff]).success).toBeFalse();
    expect(service.loginWithStaffPin('0000', [activeStaff]).success).toBeFalse();
    const staffPinRes = service.loginWithStaffPin('4567', [activeStaff]);
    expect(staffPinRes.success).toBeTrue();
    expect(staffPinRes.route).toBe('/tables');
  });

  it('should register user locally, switchUserRole, and enforce SUPER_ADMIN hasRole bypass', async () => {
    await service.registerUser(activeStaff, '4567');
    const savedUsers = JSON.parse(localStorage.getItem('orderrestro_registered_users_v3') || '[]');
    expect(savedUsers.length).toBe(1);

    // switchUserRole does nothing when unauthenticated
    service.switchUserRole('CASHIER', 'Nobody');
    expect(service.currentUser).toBeNull();

    service.loginWithStaffPin('4567', [activeStaff]);
    service.switchUserRole('SUPER_ADMIN', 'Root');
    expect(service.isSuperAdmin).toBeTrue();
    expect(service.hasRole('ACCOUNTANT')).toBeTrue(); // SUPER_ADMIN bypasses role check
  });

  it('should block login for suspended tenants and reset owner credentials', async () => {
    await service.registerUser({ ...activeStaff, id: 'u-owner', role: 'ORG_ADMIN', email: 'owner@cafe.in', phone: '9820012345', organization_id: 'org-susp' }, 'OldPass#1');

    // Reset owner credentials (password + 4-digit PIN)
    expect(await service.resetTenantOwnerCredentials('', 'owner@cafe.in', 'Pass', '1234')).toBeFalse();
    expect(await service.resetTenantOwnerCredentials('org-susp', 'owner@cafe.in', 'NewPass#2', '5678')).toBeTrue();
    expect(localStorage.getItem('orderrestro_manager_pin_org-susp')).toBe('5678');

    // Suspended tenant blocks ORG_ADMIN login
    mockTenantService.isTenantActive = jasmine.createSpy('isTenantActive').and.returnValue(false);
    const blocked = await service.loginWithCredentials('owner@cafe.in', '5678');
    expect(blocked.success).toBeFalse();
    expect(blocked.message).toContain('suspended');

    // Active tenant allows login with newly reset PIN
    mockTenantService.isTenantActive.and.returnValue(true);
    const allowed = await service.loginWithCredentials('owner@cafe.in', '5678');
    expect(allowed.success).toBeTrue();
    expect(allowed.role).toBe('ORG_ADMIN');
  });
});
