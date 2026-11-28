import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { CrmComponent } from './crm.component';
import { CrmService } from '../../core/services/crm.service';
import { ToastService } from '../../core/services/toast.service';
import { Customer, LoyaltyTransaction, CustomerFeedback } from '../../core/models/crm.model';

describe('CrmComponent (Customers Directory & Profile Creation)', () => {
  let component: CrmComponent;
  let fixture: ComponentFixture<CrmComponent>;
  let customersSubject: BehaviorSubject<Customer[]>;
  let mockCrmService: any;
  let mockToastService: any;

  const mockCustomers: Customer[] = [
    {
      id: 'cust-1',
      organization_id: 'org-1',
      full_name: 'Priya Sharma',
      phone: '9876543210',
      email: 'priya@example.com',
      total_spent: 2400,
      visit_count: 4,
      loyalty_points: 120,
      referral_code: 'PRIYA10',
      membership_tier: 'GOLD',
      created_at: '2026-01-01T00:00:00Z'
    },
    {
      id: 'cust-2',
      organization_id: 'org-1',
      full_name: 'Arjun Mehta',
      phone: '9123456789',
      email: undefined,
      total_spent: 600,
      visit_count: 1,
      loyalty_points: 30,
      referral_code: 'ARJUN10',
      membership_tier: 'BRONZE',
      created_at: '2026-02-01T00:00:00Z'
    }
  ];

  const mockTxns: LoyaltyTransaction[] = [
    {
      id: 'ltx-1',
      customer_id: 'cust-1',
      points: 50,
      type: 'EARNED',
      description: 'Order #101',
      created_at: '2026-03-01T00:00:00Z'
    }
  ];

  const mockFeedback: CustomerFeedback[] = [
    {
      id: 'fb-1',
      organization_id: 'org-1',
      branch_id: 'br-1',
      customer_name: 'Priya Sharma',
      rating: 5,
      food_rating: 5,
      service_rating: 5,
      ambience_rating: 5,
      comments: 'Great coffee!',
      created_at: '2026-03-01T00:00:00Z'
    }
  ];

  beforeEach(async () => {
    customersSubject = new BehaviorSubject<Customer[]>(mockCustomers);

    mockCrmService = {
      customers$: customersSubject.asObservable(),
      loyaltyTxns$: new BehaviorSubject<LoyaltyTransaction[]>(mockTxns).asObservable(),
      feedbackList$: new BehaviorSubject<CustomerFeedback[]>(mockFeedback).asObservable(),
      addCustomer: jasmine.createSpy('addCustomer').and.callFake((payload: any) => {
        customersSubject.next([
          {
            id: 'cust-new',
            organization_id: 'org-1',
            full_name: payload.full_name,
            phone: payload.phone,
            email: payload.email,
            total_spent: 0,
            visit_count: 1,
            loyalty_points: 0,
            referral_code: 'NEW10',
            membership_tier: 'BRONZE',
            created_at: new Date().toISOString()
          },
          ...customersSubject.value
        ]);
      })
    };

    mockToastService = {
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      info: jasmine.createSpy('info'),
      error: jasmine.createSpy('error')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [CrmComponent],
      providers: [
        { provide: CrmService, useValue: mockCrmService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CrmComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load customers, loyalty transactions, and feedback on init', () => {
    expect(component).toBeTruthy();
    expect(component.customers.length).toBe(2);
    expect(component.loyaltyTxns.length).toBe(1);
    expect(component.feedbackList.length).toBe(1);
  });

  it('should filter customers by name, phone, and optional email without crashing when email is undefined', () => {
    expect(component.filteredCustomers.length).toBe(2);

    component.searchQuery = 'priya';
    expect(component.filteredCustomers.length).toBe(1);
    expect(component.filteredCustomers[0].id).toBe('cust-1');

    component.searchQuery = '91234';
    expect(component.filteredCustomers.length).toBe(1);
    expect(component.filteredCustomers[0].id).toBe('cust-2');

    component.searchQuery = 'example.com';
    expect(component.filteredCustomers.length).toBe(1);
    expect(component.filteredCustomers[0].id).toBe('cust-1');

    component.searchQuery = 'no-match-xyz';
    expect(component.filteredCustomers.length).toBe(0);
  });

  it('should warn when mandatory name or phone is missing in createCustomer/saveCustomer', () => {
    component.showCustomerModal = true;

    // Both missing
    component.newCustName = '';
    component.newCustPhone = '';
    component.saveCustomer();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockCrmService.addCustomer).not.toHaveBeenCalled();

    // Name only
    mockToastService.warning.calls.reset();
    component.newCustName = 'Rohan';
    component.newCustPhone = '';
    component.createCustomer();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockCrmService.addCustomer).not.toHaveBeenCalled();

    // Phone only
    mockToastService.warning.calls.reset();
    component.newCustName = '';
    component.newCustPhone = '9876500000';
    component.createCustomer();
    expect(mockToastService.warning).toHaveBeenCalled();
    expect(mockCrmService.addCustomer).not.toHaveBeenCalled();
    expect(component.showCustomerModal).toBeTrue();
  });

  it('should save valid customer profile via alias setters, reset modal fields, and show toast', () => {
    component.showCustomerModal = true;
    component.newCustName = 'Meera Joshi';
    component.newCustPhone = '9988776655';
    component.newCustEmail = 'meera@cafe.in';

    component.saveCustomer();

    expect(mockCrmService.addCustomer).toHaveBeenCalledWith({
      full_name: 'Meera Joshi',
      phone: '9988776655',
      email: 'meera@cafe.in'
    });
    expect(component.showCustomerModal).toBeFalse();
    expect(component.newName).toBe('');
    expect(component.newPhone).toBe('');
    expect(component.newEmail).toBe('');
    expect(mockToastService.success).toHaveBeenCalled();
  });

  it('should return lowercase tier CSS class and handle empty tier safely', () => {
    expect(component.getTierClass('GOLD')).toBe('badge-gold');
    expect(component.getTierClass('PLATINUM')).toBe('badge-platinum');
    expect(component.getTierClass('')).toBe('badge-');
  });
});
