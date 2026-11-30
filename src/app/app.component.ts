import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { RealtimeSyncService } from './core/services/realtime-sync.service';
import { SecurityService, SecurityApprovalRequest } from './core/services/security.service';
import { TenantService } from './core/services/tenant.service';
import { AuthService } from './core/services/auth.service';
import { SubscriptionTier } from './core/models/tenant.model';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit, OnDestroy {
  title = 'Restaurant & Cafe POS ERP SaaS';
  isAuthPage = false;

  approvalRequest: SecurityApprovalRequest | null = null;
  enteredPin: string = '';
  pinError: string = '';
  renewalUtr: string = '';
  renewalTier: SubscriptionTier = 'GROWTH';
  renewalSubmitted: boolean = false;
  renewalError: string = '';
  showRenewModal: boolean = false;
  private subs = new Subscription();

  constructor(
    private realtimeSync: RealtimeSyncService,
    private router: Router,
    public securityService: SecurityService,
    public tenantService: TenantService,
    public authService: AuthService
  ) {}

  ngOnInit(): void {
    this.realtimeSync.initRealtimeListeners();

    const isStandaloneRoute = (url: string) => {
      return url.includes('/login') || url.includes('/qr-order');
    };

    this.isAuthPage = isStandaloneRoute(window.location.pathname);

    this.subs.add(
      this.router.events.pipe(
        filter(event => event instanceof NavigationEnd)
      ).subscribe((event: any) => {
        this.isAuthPage = isStandaloneRoute(event.urlAfterRedirects || event.url);
      })
    );

    this.subs.add(
      this.securityService.activeApprovalRequest$.subscribe(req => {
        this.approvalRequest = req;
        this.enteredPin = '';
        this.pinError = '';
      })
    );
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  appendPin(digit: string): void {
    if (this.enteredPin.length < 6) {
      this.enteredPin += digit;
      this.pinError = '';
    }
  }

  backspacePin(): void {
    this.enteredPin = this.enteredPin.slice(0, -1);
    this.pinError = '';
  }

  async submitPin(): Promise<void> {
    if (!this.enteredPin) {
      this.pinError = 'Please enter 4-digit Manager PIN';
      return;
    }

    const isValid = this.securityService.verifyPinCloud
      ? await this.securityService.verifyPinCloud(this.enteredPin)
      : this.securityService.verifyPin(this.enteredPin);

    if (isValid) {
      if (this.approvalRequest) {
        this.approvalRequest.resolve(true);
      }
      this.enteredPin = '';
      this.pinError = '';
    } else {
      this.pinError = '❌ Invalid PIN! Unauthorized attempt logged.';
      this.securityService.logAudit('FAILED_PIN_ATTEMPT', {
        actionRequested: this.approvalRequest?.action,
        attemptedAt: new Date().toISOString()
      });
      this.enteredPin = '';
    }
  }

  cancelPinApproval(): void {
    this.securityService.cancelApprovalRequest();
    this.enteredPin = '';
    this.pinError = '';
  }

  get subscriptionDaysLeft(): number {
    return this.tenantService?.getSubscriptionDaysRemaining?.() ?? 30;
  }

  get showRenewalLock(): boolean {
    if (!this.authService?.isAuthenticated || this.authService?.isSuperAdmin || this.isAuthPage) {
      return false;
    }
    return this.tenantService?.isSubscriptionExpired?.() === true;
  }

  get showExpiringWarning(): boolean {
    if (!this.authService?.isAuthenticated || this.authService?.isSuperAdmin || this.isAuthPage || this.showRenewalLock) {
      return false;
    }
    const days = this.subscriptionDaysLeft;
    return days >= 1 && days <= 5;
  }

  get isOwnerUser(): boolean {
    return this.authService?.currentUser?.role === 'ORG_ADMIN';
  }

  get platformUpiId(): string {
    return this.tenantService?.getPlatformUpiId?.() || '9800000000@upi';
  }

  submitRenewalUtr(): void {
    this.renewalError = '';
    const orgId = this.tenantService?.currentOrg?.id;
    if (!orgId) return;
    if (!this.renewalUtr.trim()) {
      this.renewalError = 'Please enter your UPI Transaction / UTR reference number.';
      return;
    }
    const ok = this.tenantService.submitRenewalRequest(orgId, this.renewalUtr.trim(), this.renewalTier);
    if (ok) {
      this.renewalSubmitted = true;
      this.renewalUtr = '';
    }
  }

  async logoutExpiredSession(): Promise<void> {
    await this.authService.logout();
    this.showRenewModal = false;
    this.router.navigate(['/login']);
  }
}
