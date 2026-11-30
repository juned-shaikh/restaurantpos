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
      switchTenant: jasmine.createSpy('switchTenant'),
      updateTenant: jasmine.createSpy('updateTenant').and.returnValue(mockTenants[0]),
      deleteTenant: jasmine.createSpy('deleteTenant').and.returnValue(true),
      getPlatformUpiId: jasmine.createSpy('getPlatformUpiId').and.returnValue('9800000000@upi'),
      setPlatformUpiId: jasmine.createSpy('setPlatformUpiId'),
      isSubscriptionExpired: jasmine.createSpy('isSubscriptionExpired').and.returnValue(false),
      getSubscriptionDaysRemaining: jasmine.createSpy('getSubscriptionDaysRemaining').and.returnValue(25),
      getRenewalRequest: jasmine.createSpy('getRenewalRequest').and.returnValue(null),
      activateForOneMonth: jasmine.createSpy('activateForOneMonth').and.returnValue(mockTenants[0])
    };

    mockAuthService = {
      registerUser: jasmine.createSpy('registerUser'),
      resetTenantOwnerCredentials: jasmine.createSpy('resetTenantOwnerCredentials').and.returnValue(Promise.resolve(true))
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

  it('should filter tenants by searchQuery and statusFilter (ALL, ACTIVE, TRIAL, SUSPENDED)', () => {
    expect(component.filteredTenants.length).toBe(3);

    component.statusFilter = 'ACTIVE';
    expect(component.filteredTenants.map(t => t.id)).toEqual(['org-1', 'org-2']);

    component.statusFilter = 'SUSPENDED';
    expect(component.filteredTenants.map(t => t.id)).toEqual(['org-3']);

    component.statusFilter = 'TRIAL';
    expect(component.filteredTenants.map(t => t.id)).toEqual(['org-2']);

    component.statusFilter = 'ALL';
    component.searchQuery = 'pune';
    expect(component.filteredTenants.map(t => t.id)).toEqual(['org-2']);

    component.searchQuery = 'nonexistent-cafe';
    expect(component.filteredTenants.length).toBe(0);
  });

  it('should open tenant POS via openTenantPos and edit tenant plan/expiry via edit modal', () => {
    component.openTenantPos(mockTenants[0]);
    expect(mockTenantService.switchTenant).toHaveBeenCalledWith('org-1');
    expect(mockToastService.info).toHaveBeenCalled();
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/orders']);

    // Guard: saveTenantEdits without editingTenant is a safe no-op
    component.editingTenant = null;
    component.saveTenantEdits();
    expect(mockTenantService.updateTenant).not.toHaveBeenCalled();

    component.openEditModal(mockTenants[0]);
    expect(component.showEditModal).toBeTrue();
    expect(component.editExpiryDate).toBe('2026-12-31');
    component.editTier = 'ENTERPRISE';
    component.editMaxBranches = 10;
    component.editExpiryDate = '2027-01-31';
    component.editExtendDays = 30;
    component.saveTenantEdits();

    expect(mockTenantService.updateTenant).toHaveBeenCalledWith('org-1', jasmine.objectContaining({
      tier: 'ENTERPRISE',
      max_branches: 10,
      expiryDate: '2027-01-31',
      extendDays: 30
    }));
    expect(component.showEditModal).toBeFalse();
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should validate and reset owner credentials and guard deleteTenant on org-default', async () => {
    // Guard: confirmResetCredentials with no target
    component.resetTargetTenant = null;
    await component.confirmResetCredentials();
    expect(mockAuthService.resetTenantOwnerCredentials).not.toHaveBeenCalled();

    // Negative: invalid PIN / empty password warns
    component.openResetCredsModal(mockTenants[0]);
    expect(component.showResetCredsModal).toBeTrue();
    component.resetPassword = '';
    component.resetPin = '12';
    await component.confirmResetCredentials();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockAuthService.resetTenantOwnerCredentials).not.toHaveBeenCalled();

    // Positive: valid reset
    component.resetPassword = 'NewPass#99';
    component.resetPin = '7788';
    await component.confirmResetCredentials();
    expect(mockAuthService.resetTenantOwnerCredentials).toHaveBeenCalledWith('org-1', 'sameer@lagoon.in', 'NewPass#99', '7788');
    expect(component.showResetCredsModal).toBeFalse();
    expect(component.showCredentialsModal).toBeTrue();
    expect(component.createdCredentials?.managerPin).toBe('7788');

    // Negative: org-default cannot be deleted
    component.openDeleteModal({ ...mockTenants[0], id: 'org-default' });
    expect(component.showDeleteModal).toBeFalse();
    expect(mockToastService.warning).toHaveBeenCalled();

    // Guard: confirmDeleteTenant with no target
    component.deleteTargetTenant = null;
    component.confirmDeleteTenant();
    expect(mockTenantService.deleteTenant).not.toHaveBeenCalled();

    // Positive: delete tenant & failure branch
    component.openDeleteModal(mockTenants[1]);
    expect(component.showDeleteModal).toBeTrue();
    component.confirmDeleteTenant();
    expect(mockTenantService.deleteTenant).toHaveBeenCalledWith('org-2');
    expect(component.showDeleteModal).toBeFalse();

    mockTenantService.deleteTenant.and.returnValue(false);
    component.openDeleteModal(mockTenants[2]);
    component.confirmDeleteTenant();
    expect(mockToastService.warning).toHaveBeenCalled();
  });

  it('should save platform UPI and activate expired/pending-renewal tenant for 1 month', () => {
    component.platformUpiInput = '   ';
    component.savePlatformUpi();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockTenantService.setPlatformUpiId).not.toHaveBeenCalled();

    component.platformUpiInput = 'juned@upi';
    component.savePlatformUpi();
    expect(mockTenantService.setPlatformUpiId).toHaveBeenCalledWith('juned@upi');
    expect(mockToastService.success).toHaveBeenCalled();

    mockTenantService.getRenewalRequest.and.returnValue({ utrRef: 'UTR111', planTier: 'ENTERPRISE', requestedAt: '2026-11-30' });
    component.activateOneMonth(mockTenants[2]);
    expect(mockTenantService.activateForOneMonth).toHaveBeenCalledWith('org-3', 'ENTERPRISE');
    expect(mockToastService.success).toHaveBeenCalled();
  });
});
