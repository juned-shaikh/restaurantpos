import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { SuperAdminComponent } from './super-admin.component';
import { TenantService } from '../../core/services/tenant.service';
import { AuthService } from '../../core/services/auth.service';
import { MenuService } from '../../core/services/menu.service';
import { TableService } from '../../core/services/table.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { SaasTenantSummary } from '../../core/models/tenant.model';

describe('SuperAdminComponent (SaaS Tenant Onboarding & Subscription Control)', () => {
  let component: SuperAdminComponent;
  let fixture: ComponentFixture<SuperAdminComponent>;
  let tenantsSubject: BehaviorSubject<SaasTenantSummary[]>;

  let mockTenantService: any;
  let mockAuthService: any;
  let mockMenuService: any;
  let mockTableService: any;
  let mockRouter: any;
  let mockToastService: any;

  const mockTenants: SaasTenantSummary[] = [
    {
      id: 'org-1',
      name: 'Lagoon Cafe',
      slug: 'lagoon-cafe',
      owner_name: 'Sameer',
      owner_email: 'sameer@lagoon.in',
      owner_phone: '9820012345',
      tier: 'GROWTH',
      subscription_status: 'ACTIVE',
      subscription_ends_at: '2026-12-31T00:00:00Z',
      max_branches: 3,
      is_active: true,
      active_outlets: 2,
      monthly_revenue: 2999,
      city: 'Mumbai',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z'
    },
    {
      id: 'org-2',
      name: 'Trial Bistro',
      slug: 'trial-bistro',
      owner_name: 'Neha',
      owner_email: 'neha@trial.in',
      owner_phone: '9820099999',
      tier: 'TRIAL',
      subscription_status: 'ACTIVE',
      trial_ends_at: '2026-07-01T00:00:00Z',
      max_branches: 1,
      is_active: true,
      active_outlets: 1,
      monthly_revenue: 0,
      city: 'Pune',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z'
    },
    {
      id: 'org-3',
      name: 'Suspended Diner',
      slug: 'suspended-diner',
      owner_name: 'Raj',
      owner_email: 'raj@diner.in',
      owner_phone: '9820088888',
      tier: 'ENTERPRISE',
      subscription_status: 'PAST_DUE',
      max_branches: 5,
      is_active: false,
      active_outlets: 0,
      monthly_revenue: 4999,
      city: 'Delhi',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z'
    }
  ];

  beforeEach(async () => {
    tenantsSubject = new BehaviorSubject<SaasTenantSummary[]>(mockTenants);

    mockTenantService = {
      tenants$: tenantsSubject.asObservable(),
      toggleTenantStatus: jasmine.createSpy('toggleTenantStatus'),
      addTenant: jasmine.createSpy('addTenant'),
      switchTenant: jasmine.createSpy('switchTenant')
    };

    mockAuthService = {
      registerUser: jasmine.createSpy('registerUser')
    };

    mockMenuService = {
      seedStarterMenuForTenant: jasmine.createSpy('seedStarterMenuForTenant')
    };

    mockTableService = {
      seedStarterTablesForTenant: jasmine.createSpy('seedStarterTablesForTenant')
    };

    mockRouter = {
      navigate: jasmine.createSpy('navigate')
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [SuperAdminComponent, CustomSelectComponent],
      providers: [
        { provide: TenantService, useValue: mockTenantService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: MenuService, useValue: mockMenuService },
        { provide: TableService, useValue: mockTableService },
        { provide: Router, useValue: mockRouter },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SuperAdminComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should compute SaaS MRR (active only), outlet counts, trials, and expiry dates', () => {
    expect(component.totalCafes).toBe(3);
    expect(component.totalOutlets).toBe(4); // 2 + 1 + (0 || 1)
    expect(component.mrrAmount).toBe(2999); // suspended org-3 excluded
    expect(component.activeTrialsCount).toBe(1);

    expect(component.getTenantExpiry(mockTenants[0])).toBe('2026-12-31T00:00:00Z');
    expect(component.getTenantExpiry(mockTenants[1])).toBe('2026-07-01T00:00:00Z');
    expect(component.getTenantExpiry(mockTenants[2])).toBeUndefined();
  });

  it('should delegate toggleTenantStatus and generate password with sanitized prefix', () => {
    component.toggleTenantStatus(mockTenants[0]);
    expect(mockTenantService.toggleTenantStatus).toHaveBeenCalledWith('org-1');

    component.newCafeName = 'blue lagoon';
    component.generateRandomPassword();
    expect(component.newPassword).toMatch(/^Blue#[A-Za-z0-9]{4}$/);

    component.newCafeName = 'ab';
    component.generateRandomPassword();
    expect(component.newPassword).toMatch(/^Cafe#[A-Za-z0-9]{4}$/);
  });

  it('should validate required fields when onboarding a new cafe', () => {
    component.openOnboardModal();
    expect(component.showOnboardModal).toBeTrue();
    expect(component.seedStarterMenu).toBeFalse();
    expect(component.seedStarterTables).toBeFalse();

    component.newCafeName = '   ';
    component.newOwnerName = 'Owner';
    component.newPhone = '9820012345';
    component.onboardNewCafe();

    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockTenantService.addTenant).not.toHaveBeenCalled();
  });

  it('should onboard paid cafe with starter menu & tables and auto-generate missing email/password', () => {
    component.openOnboardModal();
    component.newCafeName = 'Royal Chai House';
    component.newOwnerName = 'Zuber Khan';
    component.newPhone = '9820011223';
    component.newEmail = '';
    component.newPassword = '';
    component.newTier = 'ENTERPRISE';
    component.newMaxBranches = 5;
    component.seedStarterMenu = true;
    component.seedStarterTables = true;

    component.onboardNewCafe();

    expect(mockTenantService.addTenant).toHaveBeenCalledWith(jasmine.objectContaining({
      name: 'Royal Chai House',
      slug: 'royal-chai-house',
      owner_email: 'royal-chai-house@cafeclient.com',
      tier: 'ENTERPRISE',
      monthly_revenue: 4999,
      max_branches: 5,
      trial_ends_at: undefined,
      subscription_ends_at: jasmine.any(String)
    }));
    expect(mockAuthService.registerUser).toHaveBeenCalledWith(
      jasmine.objectContaining({ role: 'ORG_ADMIN', email: 'royal-chai-house@cafeclient.com' }),
      jasmine.stringMatching(/^Cafe#\d{6}$/)
    );
    expect(mockTableService.seedStarterTablesForTenant).toHaveBeenCalled();
    expect(mockMenuService.seedStarterMenuForTenant).toHaveBeenCalled();
    expect(component.showOnboardModal).toBeFalse();
    expect(component.showCredentialsModal).toBeTrue();
    expect(component.createdCredentials?.cafeName).toBe('Royal Chai House');
  });

  it('should onboard TRIAL cafe without starter templates when unchecked', () => {
    component.openOnboardModal();
    component.newCafeName = 'Blank Trial Cafe';
    component.newOwnerName = 'Anita';
    component.newPhone = '9811111111';
    component.newEmail = 'ANITA@TRIAL.COM';
    component.newPassword = 'MySecret#1';
    component.newTier = 'TRIAL';
    component.seedStarterMenu = false;
    component.seedStarterTables = false;

    component.onboardNewCafe();

    expect(mockTenantService.addTenant).toHaveBeenCalledWith(jasmine.objectContaining({
      owner_email: 'anita@trial.com',
      tier: 'TRIAL',
      monthly_revenue: 0,
      trial_ends_at: jasmine.any(String),
      subscription_ends_at: undefined
    }));
    expect(mockTableService.seedStarterTablesForTenant).not.toHaveBeenCalled();
    expect(mockMenuService.seedStarterMenuForTenant).not.toHaveBeenCalled();
  });

  it('should copy credentials via clipboard or fallback toast, and switch to created cafe', fakeAsync(() => {
    // Guard when createdCredentials is null
    component.createdCredentials = null;
    component.copyCredentialsToClipboard();
    expect(mockToastService.success).not.toHaveBeenCalled();

    component.createdCredentials = {
      cafeName: 'Lagoon',
      ownerName: 'Sameer',
      email: 'sameer@lagoon.in',
      phone: '9820012345',
      password: 'Pass#123',
      managerPin: '4321',
      loginUrl: 'http://localhost/login',
      tier: 'GROWTH',
      tenantId: 'org-new'
    };

    const clipboardSpy = navigator.clipboard
      ? spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve())
      : null;

    if (clipboardSpy) {
      component.copyCredentialsToClipboard();
      tick();
      expect(clipboardSpy).toHaveBeenCalledWith(jasmine.stringContaining('Pass#123'));
      expect(component.copiedNotice).toBeTrue();
      expect(mockToastService.success).toHaveBeenCalled();

      tick(3500);
      expect(component.copiedNotice).toBeFalse();
    }

    // Switch to cafe
    component.showCredentialsModal = true;
    component.switchToCreatedCafe('org-new');
    expect(component.showCredentialsModal).toBeFalse();
    expect(mockTenantService.switchTenant).toHaveBeenCalledWith('org-new');
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/orders']);
  }));
});
