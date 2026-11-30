import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { AppComponent } from './app.component';
import { RealtimeSyncService } from './core/services/realtime-sync.service';
import { SecurityService } from './core/services/security.service';
import { TenantService } from './core/services/tenant.service';
import { AuthService } from './core/services/auth.service';
import { QrCodeService } from './core/services/qr-code.service';
import { TaxCalculatorService } from './core/services/tax-calculator.service';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

describe('AppComponent', () => {
  let mockTenantService: any;
  let mockAuthService: any;

  beforeEach(async () => {
    const mockRealtimeSync = {
      initRealtimeListeners: jasmine.createSpy('initRealtimeListeners')
    };

    const mockSecurityService = {
      activeApprovalRequest$: of(null),
      verifyPin: jasmine.createSpy('verifyPin').and.returnValue(true)
    };

    mockTenantService = {
      currentOrg: { id: 'org-1', name: 'Test Cafe' },
      getPlatformUpiId: jasmine.createSpy('getPlatformUpiId').and.returnValue('9800000000@upi'),
      getSubscriptionDaysRemaining: jasmine.createSpy('getSubscriptionDaysRemaining').and.returnValue(20),
      isSubscriptionExpired: jasmine.createSpy('isSubscriptionExpired').and.returnValue(false),
      submitRenewalRequest: jasmine.createSpy('submitRenewalRequest').and.returnValue(true)
    };

    mockAuthService = {
      isAuthenticated: true,
      isSuperAdmin: false,
      currentUser: { id: 'u1', role: 'ORG_ADMIN', organization_id: 'org-1' },
      logout: jasmine.createSpy('logout').and.returnValue(Promise.resolve())
    };

    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, FormsModule],
      declarations: [AppComponent],
      providers: [
        { provide: RealtimeSyncService, useValue: mockRealtimeSync },
        { provide: SecurityService, useValue: mockSecurityService },
        { provide: TenantService, useValue: mockTenantService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: QrCodeService, useValue: { generateDataUrl: jasmine.createSpy('generateDataUrl').and.returnValue(Promise.resolve('data:image/png;base64,QR')) } },
        { provide: TaxCalculatorService, useValue: { generateUpiIntentString: jasmine.createSpy('generateUpiIntentString').and.returnValue('upi://pay?pa=9800000000@upi&am=2999') } }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have valid app title`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toContain('POS');
  });

  it('should show expiring warning, enforce subscription lock for expired cafes, and submit UTR renewal', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    app.isAuthPage = false;

    // Expiring soon (3 days left)
    mockTenantService.getSubscriptionDaysRemaining.and.returnValue(3);
    expect(app.showExpiringWarning).toBeTrue();
    expect(app.showRenewalLock).toBeFalse();

    // Expired locks non-SUPER_ADMIN
    mockTenantService.isSubscriptionExpired.and.returnValue(true);
    expect(app.showRenewalLock).toBeTrue();
    expect(app.showExpiringWarning).toBeFalse();

    // SUPER_ADMIN bypasses lock
    mockAuthService.isSuperAdmin = true;
    expect(app.showRenewalLock).toBeFalse();
    mockAuthService.isSuperAdmin = false;

    // UTR validation & submission
    app.renewalUtr = '';
    app.submitRenewalUtr();
    expect(app.renewalError).toContain('UTR');
    expect(mockTenantService.submitRenewalRequest).not.toHaveBeenCalled();

    app.renewalUtr = 'UTR123456';
    app.submitRenewalUtr();
    expect(mockTenantService.submitRenewalRequest).toHaveBeenCalledWith('org-1', 'UTR123456', 'GROWTH');
    expect(app.renewalSubmitted).toBeTrue();
  });
});
