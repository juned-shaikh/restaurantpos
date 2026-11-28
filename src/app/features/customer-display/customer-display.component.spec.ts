import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { CustomerDisplayComponent } from './customer-display.component';
import { OrderService } from '../../core/services/order.service';
import { TenantService } from '../../core/services/tenant.service';
import { TaxCalculatorService } from '../../core/services/tax-calculator.service';
import { QrCodeService } from '../../core/services/qr-code.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { Order } from '../../core/models/order.model';
import { Branch } from '../../core/models/tenant.model';

describe('CustomerDisplayComponent (Dual-Screen Live Sync, QR & Celebration)', () => {
  let component: CustomerDisplayComponent;
  let fixture: ComponentFixture<CustomerDisplayComponent>;
  let activeBranchSubject: BehaviorSubject<Branch>;
  let liveTillSubject: BehaviorSubject<Partial<Order> | null>;
  let orderSettledSubject: BehaviorSubject<{ amount: number; mode: string; orderNo?: string } | null>;
  let mockOrderService: any;
  let mockQrCodeService: any;

  const mockBranch: Branch = {
    id: 'br-1',
    organization_id: 'org-1',
    name: 'Udaipur Lounge',
    code: 'UDR-1',
    address: 'Lake Road',
    city: 'Udaipur',
    state: 'RJ',
    postal_code: '313001',
    phone: '9820012345',
    email: 'lounge@test.com',
    tax_regime: 'INDIA_GST',
    is_tax_inclusive: false,
    default_cgst_pct: 2.5,
    default_sgst_pct: 2.5,
    upi_vpa: 'lounge@icici',
    upi_payee_name: 'Udaipur Lounge',
    currency: 'INR',
    currency_symbol: '₹',
    timezone: 'Asia/Kolkata',
    feature_flags: {
      enable_tables: true,
      enable_kds: true,
      enable_inventory: true,
      enable_staff: true,
      enable_crm: true,
      enable_qr: true,
      enable_accounting: true
    },
    is_active: true,
    created_at: '2026-01-01T00:00:00Z'
  };

  const sampleLiveOrder: Partial<Order> = {
    id: 'live-1',
    order_number: 'ORD-501',
    table_number: 'T-03',
    items: [
      {
        menu_item_id: 'm-1',
        name: 'Cold Coffee',
        quantity: 2,
        unit_price: 150,
        total_price: 300,
        is_veg: true,
        modifiers: []
      }
    ],
    subtotal: 300,
    discount_pct: 0,
    discount_amount: 0,
    cgst_amount: 7.5,
    sgst_amount: 7.5,
    total_amount: 315
  };

  beforeEach(async () => {
    activeBranchSubject = new BehaviorSubject<Branch>(mockBranch);
    liveTillSubject = new BehaviorSubject<Partial<Order> | null>(null);
    orderSettledSubject = new BehaviorSubject<{ amount: number; mode: string; orderNo?: string } | null>(null);

    mockOrderService = {
      liveTillOrder$: liveTillSubject.asObservable(),
      orderSettled$: orderSettledSubject.asObservable(),
      requestLiveCartSync: jasmine.createSpy('requestLiveCartSync'),
      getLiveTillOrderValue: jasmine.createSpy('getLiveTillOrderValue').and.returnValue(null)
    };

    mockQrCodeService = {
      generateDataUrl: jasmine.createSpy('generateDataUrl').and.returnValue(Promise.resolve('data:image/png;base64,DISPLAYQR'))
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [CustomerDisplayComponent, CustomSelectComponent],
      providers: [
        { provide: OrderService, useValue: mockOrderService },
        { provide: TenantService, useValue: { activeBranch$: activeBranchSubject.asObservable(), activeBranch: mockBranch } },
        { provide: TaxCalculatorService, useValue: {} },
        { provide: QrCodeService, useValue: mockQrCodeService }
      ]
    }).compileComponents();
  });

  const createComp = () => {
    fixture = TestBed.createComponent(CustomerDisplayComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  afterEach(() => {
    if (fixture) {
      fixture.destroy();
    }
  });

  it('should show idle standby screen on init when no live till cart exists', () => {
    createComp();
    expect(mockOrderService.requestLiveCartSync).toHaveBeenCalled();
    expect(component.activeOrder).toBeNull();
    expect(component.isLiveCart).toBeFalse();
    expect(component.upiQrUri).toBe('');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Welcome to Udaipur Lounge!');
  });

  it('should load initial live till order and generate dynamic UPI QR on init', async () => {
    mockOrderService.getLiveTillOrderValue.and.returnValue(sampleLiveOrder);
    liveTillSubject.next(sampleLiveOrder);
    createComp();
    await fixture.whenStable();

    expect(component.activeOrder).toEqual(sampleLiveOrder);
    expect(component.isLiveCart).toBeTrue();
    expect(component.upiQrUri).toContain('pa=lounge@icici');
    expect(component.upiQrUri).toContain('am=315.00');
    expect(component.upiQrDataUrl).toBe('data:image/png;base64,DISPLAYQR');
  });

  it('should sync liveTillOrder$ updates, clear when LIVE_TILL cleared, and ignore empty emission in SIMULATE mode', () => {
    createComp();

    liveTillSubject.next(sampleLiveOrder);
    expect(component.activeOrder?.order_number).toBe('ORD-501');
    expect(component.isLiveCart).toBeTrue();

    // Clearing till in LIVE_TILL mode returns to idle
    liveTillSubject.next(null);
    expect(component.activeOrder).toBeNull();
    expect(component.isLiveCart).toBeFalse();

    // Empty emission while in SIMULATE mode does not wipe simulation
    component.simulateLiveBilling();
    liveTillSubject.next(null);
    expect(component.selectedDisplayMode).toBe('SIMULATE');
    expect(component.activeOrder).toBeTruthy();
  });

  it('should step through simulateLiveBilling and clear interval when switching display mode', fakeAsync(() => {
    createComp();
    component.simulateLiveBilling();
    expect(component.selectedDisplayMode).toBe('SIMULATE');
    expect(component.activeOrder?.items?.length).toBe(1);

    tick(1800);
    expect(component.activeOrder?.items?.length).toBe(2);

    tick(1800);
    expect(component.activeOrder?.items?.length).toBe(3);

    tick(1800); // Completes and clears timer
    expect(component.demoSimulationTimer).toBeNull();

    // Mode change to IDLE clears activeOrder; LIVE_TILL restores current value
    component.onDisplayModeChange('IDLE');
    expect(component.activeOrder).toBeNull();
    expect(component.isLiveCart).toBeFalse();

    mockOrderService.getLiveTillOrderValue.and.returnValue(sampleLiveOrder);
    component.onDisplayModeChange('LIVE_TILL');
    expect(component.activeOrder).toEqual(sampleLiveOrder);
    expect(component.isLiveCart).toBeTrue();
  }));

  it('should trigger payment success overlay on orderSettled$ and auto-dismiss after 4.5s', fakeAsync(() => {
    createComp();
    liveTillSubject.next(sampleLiveOrder);

    orderSettledSubject.next({ amount: 315, mode: 'UPI', orderNo: 'ORD-501' });
    expect(component.showPaymentSuccess).toBeTrue();
    expect(component.paymentSuccessDetails).toEqual({ amount: 315, mode: 'UPI', orderNo: 'ORD-501' });

    // Re-trigger resets timer without stacking
    orderSettledSubject.next({ amount: 500, mode: 'CASH', orderNo: 'ORD-502' });
    tick(4499);
    expect(component.showPaymentSuccess).toBeTrue();

    tick(1);
    expect(component.showPaymentSuccess).toBeFalse();
    expect(component.paymentSuccessDetails).toBeNull();
    expect(component.activeOrder).toBeNull();
    expect(component.isLiveCart).toBeFalse();
    expect(component.selectedDisplayMode).toBe('IDLE');
  }));

  it('should handle zero-amount order, missing VPA fallback, and QR generation failure gracefully', async () => {
    createComp();
    component.activeBranch = { ...mockBranch, upi_vpa: '', upi_payee_name: '', name: '' };

    // Zero total amount clears QR
    component.activeOrder = { ...sampleLiveOrder, total_amount: 0 };
    component.updateUpiString();
    expect(component.upiQrUri).toBe('');
    expect(component.upiQrDataUrl).toBe('');

    // QR generation promise rejection falls back cleanly
    mockQrCodeService.generateDataUrl.and.returnValue(Promise.reject(new Error('QR failed')));
    component.activeOrder = { ...sampleLiveOrder, total_amount: 100 };
    component.updateUpiString();
    await fixture.whenStable();

    expect(component.upiQrUri).toContain('pa=restaurant@upi');
    expect(component.upiQrDataUrl).toBe('');
  });

  it('should open POS till window and handle fullscreen toggle enter/exit/error', async () => {
    createComp();
    const openSpy = spyOn(window, 'open');
    component.openPosTill();
    expect(openSpy).toHaveBeenCalledWith('/orders', '_blank');

    // Enter fullscreen
    const reqFsSpy = spyOn(document.documentElement, 'requestFullscreen').and.returnValue(Promise.resolve());
    component.toggleFullscreen();
    await fixture.whenStable();
    expect(reqFsSpy).toHaveBeenCalled();
    expect(component.isFullscreen).toBeTrue();

    // Fullscreen failure handled gracefully
    reqFsSpy.and.returnValue(Promise.reject(new Error('Blocked')));
    component.isFullscreen = false;
    component.toggleFullscreen();
    await fixture.whenStable();
    expect(component.isFullscreen).toBeFalse();

    // Exit fullscreen when fullscreenElement exists
    spyOnProperty(document, 'fullscreenElement', 'get').and.returnValue(document.documentElement);
    const exitFsSpy = spyOn(document, 'exitFullscreen').and.returnValue(Promise.resolve());
    component.isFullscreen = true;
    component.toggleFullscreen();
    await fixture.whenStable();
    expect(exitFsSpy).toHaveBeenCalled();
    expect(component.isFullscreen).toBeFalse();
  });
});
