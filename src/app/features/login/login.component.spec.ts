import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LoginComponent } from './login.component';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';

describe('LoginComponent (Enterprise Authentication & Terminal Redirect)', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let mockAuthService: any;
  let mockTenantService: any;
  let mockRouter: any;

  const REMEMBER_KEY = 'orderrestro_saved_login_identifier';

  beforeEach(async () => {
    localStorage.clear();

    mockAuthService = {
      isAuthenticated: false,
      isSuperAdmin: false,
      currentUser: null,
      loginWithCredentials: jasmine.createSpy('loginWithCredentials')
    };

    mockTenantService = {
      switchTenant: jasmine.createSpy('switchTenant')
    };

    mockRouter = {
      navigate: jasmine.createSpy('navigate')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        { provide: TenantService, useValue: mockTenantService },
        { provide: Router, useValue: mockRouter }
      ]
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  const createComponent = () => {
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  it('should restore saved identifier from localStorage and stay on login when unauthenticated', () => {
    localStorage.setItem(REMEMBER_KEY, 'cashier@cafe.com');
    createComponent();

    expect(component.email).toBe('cashier@cafe.com');
    expect(component.rememberMe).toBeTrue();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('should redirect authenticated users directly to /super-admin or /orders on init', () => {
    mockAuthService.isAuthenticated = true;
    mockAuthService.currentUser = { id: 'u-1', role: 'SUPER_ADMIN' };
    mockAuthService.isSuperAdmin = true;
    createComponent();
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/super-admin']);

    mockRouter.navigate.calls.reset();
    mockAuthService.isSuperAdmin = false;
    mockAuthService.currentUser = { id: 'u-2', role: 'CASHIER' };
    createComponent();
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/orders']);
  });

  it('should clear errorMessage on input change and focus password field only when email is non-empty', () => {
    createComponent();
    component.errorMessage = 'Bad credentials';
    component.onInputChange();
    expect(component.errorMessage).toBe('');

    const pwdInput = document.createElement('input');
    const focusSpy = spyOn(pwdInput, 'focus');

    component.email = '   ';
    component.onEmailEnter(pwdInput);
    expect(focusSpy).not.toHaveBeenCalled();

    component.email = 'owner@cafe.com';
    component.onEmailEnter(pwdInput);
    expect(focusSpy).toHaveBeenCalled();
  });

  it('should show validation error when identifier or password is empty/whitespace', async () => {
    createComponent();

    component.email = '   ';
    component.password = 'secret';
    await component.submitPasswordLogin();
    expect(component.errorMessage).toContain('Please enter both');
    expect(mockAuthService.loginWithCredentials).not.toHaveBeenCalled();

    component.email = 'owner@cafe.com';
    component.password = '   ';
    await component.submitPasswordLogin();
    expect(component.errorMessage).toContain('Please enter both');
    expect(mockAuthService.loginWithCredentials).not.toHaveBeenCalled();
  });

  it('should authenticate tenant user, switch tenant, save identifier when rememberMe=true, and navigate', async () => {
    createComponent();
    component.email = '  owner@cafe.com  ';
    component.password = '  pass123  ';
    component.rememberMe = true;

    mockAuthService.currentUser = { id: 'u-2', organization_id: 'org-cafe-9' };
    mockAuthService.loginWithCredentials.and.returnValue(Promise.resolve({
      success: true,
      role: 'ORG_ADMIN',
      route: '/orders'
    }));

    await component.submitPasswordLogin();

    expect(component.isLoading).toBeFalse();
    expect(mockAuthService.loginWithCredentials).toHaveBeenCalledWith('owner@cafe.com', 'pass123');
    expect(localStorage.getItem(REMEMBER_KEY)).toBe('owner@cafe.com');
    expect(mockTenantService.switchTenant).toHaveBeenCalledWith('org-cafe-9');
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/orders']);
  });

  it('should route SUPER_ADMIN without switching tenant and remove remembered email when rememberMe=false', async () => {
    localStorage.setItem(REMEMBER_KEY, 'old@cafe.com');
    createComponent();
    component.email = 'admin@saas.com';
    component.password = 'rootpass';
    component.rememberMe = false;

    mockAuthService.loginWithCredentials.and.returnValue(Promise.resolve({
      success: true,
      role: 'SUPER_ADMIN'
    }));

    await component.submitPasswordLogin();

    expect(localStorage.getItem(REMEMBER_KEY)).toBeNull();
    expect(mockTenantService.switchTenant).not.toHaveBeenCalled();
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/super-admin']);
  });

  it('should display error message on failed login response or rejected promise', async () => {
    createComponent();
    component.email = 'owner@cafe.com';
    component.password = 'wrong';

    mockAuthService.loginWithCredentials.and.returnValue(Promise.resolve({
      success: false,
      message: 'Incorrect password'
    }));
    await component.submitPasswordLogin();
    expect(component.isLoading).toBeFalse();
    expect(component.errorMessage).toBe('Incorrect password');

    mockAuthService.loginWithCredentials.and.returnValue(Promise.resolve({ success: false }));
    await component.submitPasswordLogin();
    expect(component.errorMessage).toContain('Invalid email/mobile number or password');

    mockAuthService.loginWithCredentials.and.returnValue(Promise.reject(new Error('Network offline')));
    await component.submitPasswordLogin();
    expect(component.isLoading).toBeFalse();
    expect(component.errorMessage).toBe('Network offline');
  });
});
