import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { CrmService } from './crm.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';

describe('CrmService (Customer Profiles, Loyalty Points & Feedback)', () => {
  let service: CrmService;
  let currentOrgSubject: BehaviorSubject<any>;
  let mockSupabaseService: any;

  beforeEach(() => {
    localStorage.clear();
    currentOrgSubject = new BehaviorSubject<any>({ id: 'org-crm', name: 'CRM Cafe' });

    mockSupabaseService = {
      client: null,
      from: jasmine.createSpy('from')
    };

    TestBed.configureTestingModule({
      providers: [
        CrmService,
        { provide: SupabaseService, useValue: mockSupabaseService },
        {
          provide: TenantService,
          useValue: {
            currentOrg: { id: 'org-crm', name: 'CRM Cafe' },
            activeBranch: { id: 'br-1', name: 'Main' },
            currentOrg$: currentOrgSubject.asObservable()
          }
        }
      ]
    });

    service = TestBed.inject(CrmService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should add a customer with 50 welcome points and lookup by phone suffix', () => {
    const cust = service.addCustomer({ full_name: 'Neha Verma', phone: '+91 98765 43210', email: 'neha@test.com' });

    expect(cust.loyalty_points).toBe(50);
    expect(cust.membership_tier).toBe('BRONZE');
    expect(cust.referral_code.startsWith('NEHA')).toBeTrue();
    expect(service.getCustomerByPhone('9876543210')?.id).toBe(cust.id);
    expect(service.getCustomerByPhone('0000000000')).toBeUndefined();
  });

  it('should ignore recordOrderVisit for invalid/short phone numbers and reward points for new & repeat guests', () => {
    service.recordOrderVisit('Walk-in', '12345', 500);
    expect(service.customers.length).toBe(0);

    // New customer: 50 welcome + floor(450/20)=22 = 72 points
    service.recordOrderVisit('  ', '+91-9820012345', 450);
    expect(service.customers.length).toBe(1);
    expect(service.customers[0].full_name).toBe('Guest 2345');
    expect(service.customers[0].visit_count).toBe(1);
    expect(service.customers[0].loyalty_points).toBe(72);

    // Repeat visit: +floor(200/20)=10 points, total_spent=650, visit_count=2
    service.recordOrderVisit('Amit', '9820012345', 200);
    expect(service.customers.length).toBe(1);
    expect(service.customers[0].full_name).toBe('Amit');
    expect(service.customers[0].visit_count).toBe(2);
    expect(service.customers[0].total_spent).toBe(650);
    expect(service.customers[0].loyalty_points).toBe(82);
  });

  it('should submit and persist customer feedback', () => {
    let feedback: any[] = [];
    service.feedbackList$.subscribe(f => feedback = f);

    service.submitFeedback({
      customer_name: 'Riya',
      phone: '9988776655',
      rating: 5,
      food_rating: 5,
      service_rating: 5,
      ambience_rating: 4,
      comments: 'Loved the ambiance!'
    });

    expect(feedback.length).toBe(1);
    expect(feedback[0].organization_id).toBe('org-crm');
    expect(feedback[0].branch_id).toBe('br-1');
  });
});
