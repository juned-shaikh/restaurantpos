import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { AdminComponent } from './admin.component';
import { TenantService } from '../../core/services/tenant.service';
import { SecurityService } from '../../core/services/security.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { Branch, Organization } from '../../core/models/tenant.model';

describe('AdminComponent (Outlet Settings & Module Governance)', () => {
  let component: AdminComponent;
  let fixture: ComponentFixture<AdminComponent>;
  let activeBranchSubject: BehaviorSubject<Branch>;
  let mockTenantService: any;
  let mockSecurityService: any;
  let mockToastService: any;

  const mockOrg: Organization = {
    id: 'org-1',
    name: 'Spice Garden',
    slug: 'spice-garden',
    owner_name: 'Owner',
    owner_email: 'owner@spice.com',
    owner_phone: '9876543210',
    tier: 'GROWTH',
    subscription_status: 'ACTIVE',
    max_branches: 3,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z'
  };

  const mockBranch: Branch = {
    id: 'branch-01',
    organization_id: 'org-1',
    name: 'Udaipur Flagship',
    code: 'UDR-01',
    address: 'City Palace Road',
    city: 'Udaipur',
    state: 'RJ',
    postal_code: '313001',
    phone: '9876543210',
    email: 'udaipur@spice.com',
    gstin: '08AABCU9603R1ZM',
    tax_regime: 'INDIA_GST',
    is_tax_inclusive: false,
    default_cgst_pct: 2.5,
    default_sgst_pct: 2.5,
    upi_vpa: 'spice@icici',
    upi_payee_name: 'Spice Garden',
    currency: 'INR',
    currency_symbol: '₹',
    timezone: 'Asia/Kolkata',
    feature_flags: {
      enable_tables: true,
      enable_kds: true,
      enable_inventory: true,
      enable_staff: true,
      enable_crm: true,
      enable_qr: false,
      enable_accounting: true
    },
    is_active: true,
    created_at: '2026-01-01T00:00:00Z'
  };

  beforeEach(async () => {
    activeBranchSubject = new BehaviorSubject<Branch>(mockBranch);

    mockTenantService = {
      currentOrg$: new BehaviorSubject<Organization>(mockOrg).asObservable(),
      activeBranch$: activeBranchSubject.asObservable(),
      updateFeatureFlags: jasmine.createSpy('updateFeatureFlags'),
      updateBranchSettings: jasmine.createSpy('updateBranchSettings')
    };

    mockSecurityService = {
      currentManagerPin: '1234',
      setManagerPin: jasmine.createSpy('setManagerPin')
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      error: jasmine.createSpy('error'),
      info: jasmine.createSpy('info')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [AdminComponent, CustomSelectComponent],
      providers: [
        { provide: TenantService, useValue: mockTenantService },
        { provide: SecurityService, useValue: mockSecurityService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize branch settings, feature flags, and manager PIN', () => {
    expect(component).toBeTruthy();
    expect(component.branchName).toBe('Udaipur Flagship');
    expect(component.gstin).toBe('08AABCU9603R1ZM');
    expect(component.upiVpa).toBe('spice@icici');
    expect(component.taxRegime).toBe('INDIA_GST');
    expect(component.cgstPct).toBe(2.5);
    expect(component.sgstPct).toBe(2.5);
    expect(component.featureFlags.enable_qr).toBeFalse();
    expect(component.managerPin).toBe('1234');

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Branch Outlet & Tax Settings (Udaipur Flagship)');
  });

  it('should fallback cleanly when optional branch fields and feature_flags are undefined', () => {
    activeBranchSubject.next({
      ...mockBranch,
      name: 'Minimal Kiosk',
      gstin: undefined,
      upi_vpa: undefined,
      upi_payee_name: undefined,
      tax_regime: undefined as any,
      feature_flags: undefined as any
    });
    fixture.detectChanges();

    expect(component.branchName).toBe('Minimal Kiosk');
    expect(component.gstin).toBe('');
    expect(component.upiVpa).toBe('');
    expect(component.upiPayee).toBe('');
    expect(component.taxRegime).toBe('INDIA_GST');
  });

  it('should update tax split percentages and disable secondary SGST input in DOM for CUSTOM regime', async () => {
    component.taxRegime = 'CUSTOM';
    component.onRegimeChange();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.cgstPct).toBe(5.0);
    expect(component.sgstPct).toBe(0);
    expect(component.isTaxInclusive).toBeFalse();

    const numberInputs = fixture.nativeElement.querySelectorAll('input[type="number"]');
    expect((numberInputs[1] as HTMLInputElement).disabled).toBeTrue();

    component.taxRegime = 'INDIA_GST';
    component.onRegimeChange();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.cgstPct).toBe(2.5);
    expect(component.sgstPct).toBe(2.5);
    expect((numberInputs[1] as HTMLInputElement).disabled).toBeFalse();
  });

  it('should toggle feature flags both off and back on via TenantService', () => {
    expect(component.featureFlags.enable_kds).toBeTrue();
    component.toggleModule('enable_kds');
    expect(component.featureFlags.enable_kds).toBeFalse();
    expect(mockTenantService.updateFeatureFlags).toHaveBeenCalledWith({ enable_kds: false });

    expect(component.featureFlags.enable_qr).toBeFalse();
    component.toggleModule('enable_qr');
    expect(component.featureFlags.enable_qr).toBeTrue();
    expect(mockTenantService.updateFeatureFlags).toHaveBeenCalledWith({ enable_qr: true });
  });

  it('should save branch settings, coerce numeric tax rates, and accept exact 4-digit PIN', () => {
    component.branchName = 'Lakeside Cafe';
    component.upiVpa = 'lakeside@hdfc';
    component.cgstPct = '2.5' as any;
    component.sgstPct = '2.5' as any;
    component.managerPin = '0000';

    component.saveBranchSettings();

    expect(mockSecurityService.setManagerPin).toHaveBeenCalledWith('0000');
    expect(mockTenantService.updateBranchSettings).toHaveBeenCalledWith(jasmine.objectContaining({
      name: 'Lakeside Cafe',
      upi_vpa: 'lakeside@hdfc',
      tax_regime: 'INDIA_GST',
      default_cgst_pct: 2.5,
      default_sgst_pct: 2.5
    }));
    expect(mockTenantService.updateFeatureFlags).toHaveBeenCalledWith(component.featureFlags);
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should not update manager PIN when empty or shorter than 4 characters', () => {
    for (const invalidPin of ['', '1', '123']) {
      mockSecurityService.setManagerPin.calls.reset();
      component.managerPin = invalidPin;
      component.saveBranchSettings();
      expect(mockSecurityService.setManagerPin).not.toHaveBeenCalled();
    }
    expect(mockTenantService.updateBranchSettings).toHaveBeenCalledTimes(3);
  });
});
