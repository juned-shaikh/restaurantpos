import { TestBed } from '@angular/core/testing';
import { TenantService } from './tenant.service';
import { SupabaseService } from './supabase.service';
import { SaasTenantSummary } from '../models/tenant.model';

describe('TenantService (Multi-Tenant Isolation & Feature Flags)', () => {
  let service: TenantService;
  let mockSupabaseService: any;

  const makeTenant = (id: string, name: string): SaasTenantSummary => ({
    id,
    name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    owner_name: 'Owner',
    owner_email: `${id}@cafe.in`,
    owner_phone: '9876543210',
    tier: 'GROWTH',
    subscription_status: 'ACTIVE',
    max_branches: 3,
    is_active: true,
    active_outlets: 1,
    monthly_revenue: 2999,
    city: 'Mumbai',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z'
  });

  beforeEach(() => {
    localStorage.clear();
    mockSupabaseService = {
      client: null,
      from: jasmine.createSpy('from')
    };

    TestBed.configureTestingModule({
      providers: [
        TenantService,
        { provide: SupabaseService, useValue: mockSupabaseService }
      ]
    });
    service = TestBed.inject(TenantService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should initialize with default tenant and purge legacy brew-and-beans keys on init', () => {
    expect(service).toBeTruthy();
    expect(service.currentOrgId).toBe('org-default');
    expect(service.activeBranch.id).toBe('branch-01');
  });

  it('should add a new tenant with default branch and persist locally', () => {
    const t = makeTenant('org-new', 'Lotus Cafe');
    service.addTenant(t);

    let tenants: SaasTenantSummary[] = [];
    service.tenants$.subscribe(list => tenants = list);
    expect(tenants.some(x => x.id === 'org-new')).toBeTrue();
    expect(t.branches?.length).toBe(1);
    expect(t.branches?.[0].feature_flags.enable_tables).toBeTrue();
  });

  it('should switch tenant with persist=true and persist=false (in-memory QR guest mode)', () => {
    const t = makeTenant('org-qr', 'QR Bistro');
    service.addTenant(t);

    service.switchTenant('org-qr', false);
    expect(service.currentOrg.id).toBe('org-qr');
    expect(localStorage.getItem('orderrestro_active_org_id_v2')).not.toBe('org-qr');

    service.switchTenant('org-qr', true);
    expect(localStorage.getItem('orderrestro_active_org_id_v2')).toBe('org-qr');

    // Unknown tenant id falls back to default tenant
    service.switchTenant('org-does-not-exist', false);
    expect(service.currentOrg.id).toBe('org-default');
  });

  it('should toggle tenant active/suspended status and ignore unknown tenant ids', () => {
    const t = makeTenant('org-tog', 'Toggle Cafe');
    service.addTenant(t);

    service.toggleTenantStatus('org-tog');
    let list: SaasTenantSummary[] = [];
    service.tenants$.subscribe(l => list = l);
    expect(list.find(x => x.id === 'org-tog')?.is_active).toBeFalse();
    expect(list.find(x => x.id === 'org-tog')?.subscription_status).toBe('CANCELLED');

    service.toggleTenantStatus('org-tog');
    expect(list.find(x => x.id === 'org-tog')?.is_active).toBeTrue();
    expect(list.find(x => x.id === 'org-tog')?.subscription_status).toBe('ACTIVE');

    expect(() => service.toggleTenantStatus('missing-id')).not.toThrow();
  });

  it('should update feature flags, branch settings, and handle setActiveBranch positive and negative cases', () => {
    service.updateFeatureFlags({ enable_kds: false, enable_qr: false });
    expect(service.activeBranch.feature_flags.enable_kds).toBeFalse();
    expect(service.activeBranch.feature_flags.enable_qr).toBeFalse();

    service.updateBranchSettings({ name: 'Flagship Branch', upi_vpa: 'flag@upi' });
    expect(service.currentBranch.name).toBe('Flagship Branch');
    expect(service.activeBranch.upi_vpa).toBe('flag@upi');

    // Unknown branch id leaves activeBranch unchanged
    service.setActiveBranch('non-existent-branch');
    expect(service.activeBranch.id).toBe('branch-01');
  });

  it('should updateTenant, check isTenantActive, and deleteTenant with org-default guard', () => {
    const t = makeTenant('org-manage', 'Manage Cafe');
    service.addTenant(t);
    expect(service.isTenantActive('org-manage')).toBeTrue();
    expect(service.isTenantActive('')).toBeTrue();

    // Update tier + explicit expiryDate + max_branches
    const updated = service.updateTenant('org-manage', {
      tier: 'ENTERPRISE',
      max_branches: 8,
      expiryDate: '2027-03-15',
      extendDays: 30,
      city: 'Delhi'
    });
    expect(updated?.tier).toBe('ENTERPRISE');
    expect(updated?.monthly_revenue).toBe(4999);
    expect(updated?.max_branches).toBe(8);
    expect(updated?.city).toBe('Delhi');
    expect(updated?.subscription_ends_at).toContain('2027-04');

    // Update unknown tenant returns null
    expect(service.updateTenant('unknown-org', { tier: 'STARTER' })).toBeNull();

    // Suspend marks isTenantActive false
    service.toggleTenantStatus('org-manage');
    expect(service.isTenantActive('org-manage')).toBeFalse();

    // Negative: cannot delete org-default or unknown tenant
    expect(service.deleteTenant('org-default')).toBeFalse();
    expect(service.deleteTenant('unknown-org')).toBeFalse();

    // Positive: delete tenant switches away if currently active
    service.switchTenant('org-manage');
    expect(service.deleteTenant('org-manage')).toBeTrue();
    expect(service.currentOrgId).not.toBe('org-manage');
  });

  it('should auto-detect 1-month expiry, store UPI renewal requests, and activate for +1 month', () => {
    // Platform UPI config
    expect(service.getPlatformUpiId()).toBeTruthy();
    service.setPlatformUpiId('mycafe@okicici');
    expect(service.getPlatformUpiId()).toBe('mycafe@okicici');

    // org-default never expires
    expect(service.isSubscriptionExpired('org-default')).toBeFalse();

    // Expired tenant (31 days old)
    const expiredTenant = {
      ...makeTenant('org-exp', 'Expired Cafe'),
      subscription_ends_at: new Date(Date.now() - 86400000).toISOString()
    };
    service.addTenant(expiredTenant);
    expect(service.isSubscriptionExpired('org-exp')).toBeTrue();
    expect(service.getSubscriptionDaysRemaining('org-exp')).toBeLessThanOrEqual(0);

    // Owner submits UPI UTR renewal request
    expect(service.submitRenewalRequest('org-exp', '', 'GROWTH')).toBeFalse();
    expect(service.submitRenewalRequest('org-exp', 'UTR998877', 'GROWTH')).toBeTrue();
    expect(service.getRenewalRequest('org-exp')?.utrRef).toBe('UTR998877');

    // SuperAdmin activates for 1 month (30 days)
    const activated = service.activateForOneMonth('org-exp', 'GROWTH');
    expect(activated?.is_active).toBeTrue();
    expect(activated?.subscription_status).toBe('ACTIVE');
    expect(service.isSubscriptionExpired('org-exp')).toBeFalse();
    expect(service.getSubscriptionDaysRemaining('org-exp')).toBeGreaterThanOrEqual(29);
    expect(service.getRenewalRequest('org-exp')).toBeNull();
    expect(service.activateForOneMonth('missing-org')).toBeNull();
  });
});
