import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { SidebarComponent } from './sidebar.component';
import { CustomSelectComponent } from '../custom-select/custom-select.component';
import { TenantService } from '../../../core/services/tenant.service';
import { AuthService } from '../../../core/services/auth.service';
import { UiService } from '../../../core/services/ui.service';

describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;
  let router: Router;

  let currentOrg$: BehaviorSubject<any>;
  let activeBranch$: BehaviorSubject<any>;
  let branches$: BehaviorSubject<any[]>;
  let currentUser$: BehaviorSubject<any>;
  let sidebarOpen$: BehaviorSubject<boolean>;

  let tenantSpy: any;
  let authSpy: any;
  let uiSpy: any;

  beforeEach(async () => {
    currentOrg$ = new BehaviorSubject<any>({
      id: 'org-1',
      name: 'Bistro POS'
    });
    activeBranch$ = new BehaviorSubject<any>({
      id: 'br-1',
      name: 'Main Branch',
      feature_flags: {}
    });
    branches$ = new BehaviorSubject<any[]>([
      { id: 'br-1', name: 'Main Branch' },
      { id: 'br-2', name: 'Downtown' }
    ]);
    currentUser$ = new BehaviorSubject<any>({
      id: 'u-1',
      full_name: 'Admin User',
      role: 'ORG_ADMIN'
    });
    sidebarOpen$ = new BehaviorSubject<boolean>(false);

    tenantSpy = {
      currentOrg$: currentOrg$.asObservable(),
      activeBranch$: activeBranch$.asObservable(),
      branches$: branches$.asObservable(),
      setActiveBranch: jasmine.createSpy('setActiveBranch')
    };

    authSpy = {
      currentUser$: currentUser$.asObservable(),
      logout: jasmine.createSpy('logout')
    };

    uiSpy = {
      sidebarOpen$: sidebarOpen$.asObservable(),
      closeSidebar: jasmine.createSpy('closeSidebar')
    };

    await TestBed.configureTestingModule({
      declarations: [SidebarComponent, CustomSelectComponent],
      imports: [FormsModule, RouterTestingModule],
      providers: [
        { provide: TenantService, useValue: tenantSpy },
        { provide: AuthService, useValue: authSpy },
        { provide: UiService, useValue: uiSpy }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should create and map branchOptions for CustomSelectComponent (+ve)', () => {
    expect(component).toBeTruthy();
    expect(component.branchOptions).toEqual([
      { label: 'Main Branch', value: 'br-1', icon: 'ri-building-line' },
      { label: 'Downtown', value: 'br-2', icon: 'ri-building-line' }
    ]);
  });

  describe('filteredNavItems (+ve & -ve)', () => {
    it('should return empty array when currentUser is null or missing role (-ve)', () => {
      currentUser$.next(null);
      expect(component.filteredNavItems).toEqual([]);

      currentUser$.next({ id: 'u-2', full_name: 'No Role' });
      expect(component.filteredNavItems).toEqual([]);
    });

    it('should return empty array for an unrecognized role (-ve)', () => {
      currentUser$.next({ id: 'u-3', role: 'UNKNOWN_ROLE' });
      expect(component.filteredNavItems).toEqual([]);
    });

    it('should filter navItems strictly by user role (+ve)', () => {
      currentUser$.next({ id: 'u-4', role: 'KITCHEN_CHEF' });
      const items = component.filteredNavItems;
      expect(items.length).toBeGreaterThan(0);
      expect(items.every(i => i.roles.includes('KITCHEN_CHEF'))).toBeTrue();
    });

    it('should hide navItems whose feature flag is explicitly false on activeBranch (-ve)', () => {
      const flaggedItem = component.navItems.find(i => !!i.flag);
      expect(flaggedItem).toBeDefined();

      const roleWithFlag = flaggedItem!.roles[0];
      currentUser$.next({ id: 'u-5', role: roleWithFlag });

      // When flag is true (or absent), item is visible
      activeBranch$.next({
        id: 'br-1',
        name: 'Main Branch',
        feature_flags: { [flaggedItem!.flag!]: true }
      });
      expect(component.filteredNavItems).toContain(flaggedItem!);

      // When flag is false, item is excluded
      activeBranch$.next({
        id: 'br-1',
        name: 'Main Branch',
        feature_flags: { [flaggedItem!.flag!]: false }
      });
      expect(component.filteredNavItems).not.toContain(flaggedItem!);
    });
  });

  describe('branch selection, sidebar closing, responsive nav click, and lockTerminal', () => {
    it('should forward onBranchSelect to TenantService.setActiveBranch', () => {
      component.onBranchSelect('br-2');
      expect(tenantSpy.setActiveBranch).toHaveBeenCalledWith('br-2');
    });

    it('should close sidebar when closeSidebar is called', () => {
      component.closeSidebar();
      expect(uiSpy.closeSidebar).toHaveBeenCalledTimes(1);
    });

    it('should close sidebar on nav click only when viewport width <= 900', () => {
      spyOnProperty(window, 'innerWidth', 'get').and.returnValue(1200);
      component.onNavClick();
      expect(uiSpy.closeSidebar).not.toHaveBeenCalled();

      (Object.getOwnPropertyDescriptor(window, 'innerWidth')!.get as jasmine.Spy).and.returnValue(800);
      component.onNavClick();
      expect(uiSpy.closeSidebar).toHaveBeenCalledTimes(1);
    });

    it('should close mobile nav if narrow, logout, and navigate to /login on lockTerminal', () => {
      spyOnProperty(window, 'innerWidth', 'get').and.returnValue(600);
      component.lockTerminal();

      expect(uiSpy.closeSidebar).toHaveBeenCalledTimes(1);
      expect(authSpy.logout).toHaveBeenCalledTimes(1);
      expect(router.navigate).toHaveBeenCalledWith(['/login']);
    });
  });
});
