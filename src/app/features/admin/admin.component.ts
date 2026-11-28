import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { TenantService } from '../../core/services/tenant.service';
import { SecurityService } from '../../core/services/security.service';
import { ToastService } from '../../core/services/toast.service';
import { Organization, Branch, BranchFeatureFlags } from '../../core/models/tenant.model';
import { SelectOption } from '../../shared/components/custom-select/custom-select.component';

@Component({
  selector: 'app-admin',
  templateUrl: './admin.component.html',
  styleUrls: ['./admin.component.scss']
})
export class AdminComponent implements OnInit, OnDestroy {
  org!: Organization;
  branch!: Branch;
  private subs = new Subscription();

  taxRegimeOptions: SelectOption[] = [
    { label: 'India GST (CGST 2.5% + SGST 2.5% = 5%)', value: 'INDIA_GST', icon: 'ri-flag-line', subtext: 'Standard restaurant GST regime' },
    { label: 'Composite Flat GST (5.0%)', value: 'CUSTOM', icon: 'ri-percent-line', subtext: 'Single flat composite rate' }
  ];

  // Form editable copies
  branchName: string = '';
  gstin: string = '';
  upiVpa: string = '';
  upiPayee: string = '';
  taxRegime: 'INDIA_GST' | 'CUSTOM' = 'INDIA_GST';
  isTaxInclusive: boolean = false;
  cgstPct: number = 2.5;
  sgstPct: number = 2.5;
  managerPin: string = '';

  // Dynamic Module Toggles (For Simple Cafe vs Full Restaurant)
  featureFlags: BranchFeatureFlags = {
    enable_tables: true,
    enable_kds: true,
    enable_inventory: true,
    enable_staff: true,
    enable_crm: true,
    enable_qr: true,
    enable_accounting: true
  };

  constructor(
    public tenantService: TenantService,
    public securityService: SecurityService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.managerPin = this.securityService.currentManagerPin;
    this.subs.add(this.tenantService.currentOrg$.subscribe(o => this.org = o));
    this.subs.add(this.tenantService.activeBranch$.subscribe(b => {
      this.branch = b;
      this.branchName = b.name;
      this.gstin = b.gstin || '';
      this.upiVpa = b.upi_vpa || '';
      this.upiPayee = b.upi_payee_name || '';
      this.taxRegime = (b.tax_regime as any) || 'INDIA_GST';
      this.isTaxInclusive = b.is_tax_inclusive;
      this.cgstPct = b.default_cgst_pct;
      this.sgstPct = b.default_sgst_pct;
      if (b.feature_flags) {
        this.featureFlags = { ...b.feature_flags };
      }
    }));
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  onRegimeChange(): void {
    if (this.taxRegime === 'INDIA_GST') {
      this.cgstPct = 2.5;
      this.sgstPct = 2.5;
      this.isTaxInclusive = false;
    } else {
      this.cgstPct = 5.0;
      this.sgstPct = 0;
      this.isTaxInclusive = false;
    }
  }

  toggleModule(key: keyof BranchFeatureFlags): void {
    this.featureFlags[key] = !this.featureFlags[key];
    this.tenantService.updateFeatureFlags({ [key]: this.featureFlags[key] });
  }

  saveBranchSettings(): void {
    if (this.managerPin && this.managerPin.length >= 4) {
      this.securityService.setManagerPin(this.managerPin);
    }

    this.tenantService.updateBranchSettings({
      name: this.branchName,
      gstin: this.gstin,
      upi_vpa: this.upiVpa,
      upi_payee_name: this.upiPayee,
      tax_regime: this.taxRegime,
      is_tax_inclusive: this.isTaxInclusive,
      default_cgst_pct: Number(this.cgstPct),
      default_sgst_pct: Number(this.sgstPct)
    });
    this.tenantService.updateFeatureFlags(this.featureFlags);

    this.toast.success('Settings saved! Manager PIN & active modules updated.', 'Settings Saved');
  }
}
