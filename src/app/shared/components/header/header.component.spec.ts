import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { HeaderComponent } from './header.component';
import { TenantService } from '../../../core/services/tenant.service';
import { AuthService } from '../../../core/services/auth.service';
import { OrderService } from '../../../core/services/order.service';
import { StaffService } from '../../../core/services/staff.service';
import { SupabaseService } from '../../../core/services/supabase.service';
import { UiService } from '../../../core/services/ui.service';
import { OfflineSyncService } from '../../../core/services/offline-sync.service';
import { ToastService } from '../../../core/services/toast.service';

describe('HeaderComponent', () => {
  let component: HeaderComponent;
  let fixture: ComponentFixture<HeaderComponent>;
  let router: Router;

  let currentOrg$: BehaviorSubject<any>;
  let activeBranch$: BehaviorSubject<any>;
  let branches$: BehaviorSubject<any[]>;
  let currentUser$: BehaviorSubject<any>;
  let guestRequests$: BehaviorSubject<any[]>;
  let isOnline$: BehaviorSubject<boolean>;
  let queuedCount$: BehaviorSubject<number>;

  let tenantSpy: any;
  let authSpy: any;
  let orderSpy: any;
  let staffSpy: any;
  let supabaseStub: any;
  let uiSpy: any;
  let offlineSpy: any;
  let toastSpy: any;

  beforeEach(async () => {
    currentOrg$ = new BehaviorSubject<any>({ id: 'org-1', name: 'Bistro POS' });
    activeBranch$ = new BehaviorSubject<any>({ id: 'br-1', name: 'Main Street' });
    branches$ = new BehaviorSubject<any[]>([
      { id: 'br-1', name: 'Main Street' },
      { id: 'br-2', name: 'Airport' }
    ]);
    currentUser$ = new BehaviorSubject<any>({
      id: 'user-1',
      full_name: 'Alice Manager',
      role: 'ORG_ADMIN'
    });
    guestRequests$ = new BehaviorSubject<any[]>([
      { id: 'req-1', tableNumber: 'T2', type: 'Water', status: 'PENDING' }
    ]);
    isOnline$ = new BehaviorSubject<boolean>(true);
    queuedCount$ = new BehaviorSubject<number>(0);

    tenantSpy = {
      currentOrg: { id: 'org-1', name: 'Bistro POS' },
      currentOrg$: currentOrg$.asObservable(),
      activeBranch$: activeBranch$.asObservable(),
      branches$: branches$.asObservable(),
      setActiveBranch: jasmine.createSpy('setActiveBranch'),
      switchTenant: jasmine.createSpy('switchTenant')
    };

    authSpy = {
      currentUser$: currentUser$.asObservable(),
      hasRole: jasmine.createSpy('hasRole').and.returnValue(true),
      switchUserRole: jasmine.createSpy('switchUserRole'),
      logout: jasmine.createSpy('logout')
    };

    orderSpy = {
      guestRequests$: guestRequests$.asObservable(),
      resolveGuestRequest: jasmine.createSpy('resolveGuestRequest')
    };

    staffSpy = {
      clockInStaff: jasmine.createSpy('clockInStaff')
    };

    supabaseStub = {
      isConnected: true
    };

    uiSpy = {
      toggleSidebar: jasmine.createSpy('toggleSidebar')
    };

    offlineSpy = {
      isOnline$: isOnline$.asObservable(),
      queuedCount$: queuedCount$.asObservable(),
      autoSync: jasmine.createSpy('autoSync').and.returnValue(Promise.resolve(2))
    };

    toastSpy = {
      success: jasmine.createSpy('success'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error'),
      warning: jasmine.createSpy('warning')
    };

    await TestBed.configureTestingModule({
      declarations: [HeaderComponent],
      imports: [RouterTestingModule],
      providers: [
        { provide: TenantService, useValue: tenantSpy },
        { provide: AuthService, useValue: authSpy },
        { provide: OrderService, useValue: orderSpy },
        { provide: StaffService, useValue: staffSpy },
        { provide: SupabaseService, useValue: supabaseStub },
        { provide: UiService, useValue: uiSpy },
        { provide: OfflineSyncService, useValue: offlineSpy },
        { provide: ToastService, useValue: toastSpy }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    fixture = TestBed.createComponent(HeaderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should create and subscribe to tenant, auth, and guest request streams (+ve)', () => {
    expect(component).toBeTruthy();
    expect(component.currentOrg.name).toBe('Bistro POS');
    expect(component.activeBranch.id).toBe('br-1');
    expect(component.branches.length).toBe(2);
    expect(component.currentUser?.full_name).toBe('Alice Manager');
    expect(component.guestRequests.length).toBe(1);
    expect(component.currentTimeString).toBeTruthy();
  });

  it('should update clock on interval and clear timer on destroy', fakeAsync(() => {
    fixture.destroy();
    const localFixture = TestBed.createComponent(HeaderComponent);
    const localComp = localFixture.componentInstance;
    spyOn<any>(localComp, 'updateClock').and.callThrough();

    localFixture.detectChanges();
    expect((localComp as any).updateClock).toHaveBeenCalledTimes(1);

    tick(2000);
    expect((localComp as any).updateClock).toHaveBeenCalledTimes(3);

    localFixture.destroy();
    tick(2000);
    expect((localComp as any).updateClock).toHaveBeenCalledTimes(3);
  }));

  describe('offline sync (+ve & -ve)', () => {
    it('should show success toast when autoSync syncs > 0 items (+ve)', async () => {
      offlineSpy.autoSync.and.returnValue(Promise.resolve(3));
      await component.syncOfflineOrders();

      expect(offlineSpy.autoSync).toHaveBeenCalled();
      expect(toastSpy.success).toHaveBeenCalled();
      expect(toastSpy.info).not.toHaveBeenCalled();
    });

    it('should show info toast when autoSync syncs 0 items (-ve)', async () => {
      offlineSpy.autoSync.and.returnValue(Promise.resolve(0));
      await component.syncOfflineOrders();

      expect(offlineSpy.autoSync).toHaveBeenCalled();
      expect(toastSpy.info).toHaveBeenCalled();
      expect(toastSpy.success).not.toHaveBeenCalled();
    });
  });

  describe('UI and branch actions', () => {
    it('should delegate toggleSidebar to UiService', () => {
      component.toggleSidebar();
      expect(uiSpy.toggleSidebar).toHaveBeenCalled();
    });

    it('should set active branch on onBranchChange', () => {
      component.onBranchChange({ target: { value: 'br-2' } } as unknown as Event);
      expect(tenantSpy.setActiveBranch).toHaveBeenCalledWith('br-2');
    });

    it('should toggle requests dropdown and resolve guest request', () => {
      expect(component.showRequestsDropdown).toBeFalse();
      component.toggleRequests();
      expect(component.showRequestsDropdown).toBeTrue();

      component.resolveRequest('req-1');
      expect(orderSpy.resolveGuestRequest).toHaveBeenCalledWith('req-1');
    });
  });

  describe('quickClockIn (+ve & -ve)', () => {
    it('should clock in current user, close modal, and show success toast (+ve)', () => {
      component.showClockInModal = true;
      component.quickClockIn();

      expect(staffSpy.clockInStaff).toHaveBeenCalledWith('user-1');
      expect(component.showClockInModal).toBeFalse();
      expect(toastSpy.success).toHaveBeenCalled();
    });

    it('should guard against missing currentUser and do nothing (-ve)', () => {
      currentUser$.next(null);
      component.showClockInModal = true;

      component.quickClockIn();

      expect(staffSpy.clockInStaff).not.toHaveBeenCalled();
      expect(component.showClockInModal).toBeTrue();
      expect(toastSpy.success).not.toHaveBeenCalled();
    });
  });

  describe('user dropdown, role switching, cafe switching, and logout', () => {
    it('should toggle user dropdown', () => {
      expect(component.showUserDropdown).toBeFalse();
      component.toggleUserDropdown();
      expect(component.showUserDropdown).toBeTrue();
      component.toggleUserDropdown();
      expect(component.showUserDropdown).toBeFalse();
    });

    it('should switch roles and navigate to corresponding route (+ve)', () => {
      const cases: Array<{ role: string; expectedRoute: string }> = [
        { role: 'KITCHEN_CHEF', expectedRoute: '/kds' },
        { role: 'WAITER', expectedRoute: '/tables' },
        { role: 'SUPER_ADMIN', expectedRoute: '/super-admin' },
        { role: 'STORE_KEEPER', expectedRoute: '/inventory' },
        { role: 'ACCOUNTANT', expectedRoute: '/accounting' },
        { role: 'CASHIER', expectedRoute: '/orders' }
      ];

      for (const c of cases) {
        component.showUserDropdown = true;
        component.switchRole(c.role as any, 'Tester');
        expect(authSpy.switchUserRole).toHaveBeenCalledWith(c.role, 'Tester');
        expect(component.showUserDropdown).toBeFalse();
        expect(router.navigate).toHaveBeenCalledWith([c.expectedRoute]);
        expect(toastSpy.info).toHaveBeenCalled();
      }
    });

    it('should switch cafe tenant, close dropdown, and toast success', () => {
      component.showUserDropdown = true;
      component.switchCafe('org-2');

      expect(tenantSpy.switchTenant).toHaveBeenCalledWith('org-2');
      expect(component.showUserDropdown).toBeFalse();
      expect(toastSpy.success).toHaveBeenCalled();
    });

    it('should close dropdown, logout, and navigate to /login', () => {
      component.showUserDropdown = true;
      component.logout();

      expect(component.showUserDropdown).toBeFalse();
      expect(authSpy.logout).toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/login']);
    });
  });
});
