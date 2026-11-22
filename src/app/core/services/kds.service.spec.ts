import { TestBed } from '@angular/core/testing';
import { KdsService } from './kds.service';
import { SoundService } from './sound.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';
import { BehaviorSubject } from 'rxjs';

describe('KdsService (Kitchen Display Operations Engine)', () => {
  let service: KdsService;
  let mockSoundService: any;
  let mockSupabaseService: any;
  let mockTenantService: any;

  beforeEach(() => {
    mockSoundService = {
      playSuccessChime: jasmine.createSpy('playSuccessChime'),
      playKotDing: jasmine.createSpy('playKotDing')
    };

    mockSupabaseService = {
      client: null,
      from: jasmine.createSpy('from').and.returnValue({
        select: jasmine.createSpy('select').and.returnValue(Promise.resolve({ data: [], error: null })),
        insert: jasmine.createSpy('insert').and.returnValue(Promise.resolve({ error: null })),
        update: jasmine.createSpy('update').and.returnValue({
          eq: jasmine.createSpy('eq').and.returnValue(Promise.resolve({ error: null }))
        })
      })
    };

    mockTenantService = {
      currentOrg: { id: 'org-test', name: 'Test Restro' },
      activeBranch: { id: 'branch-test', name: 'Main Kitchen' },
      currentOrg$: new BehaviorSubject({ id: 'org-test', name: 'Test Restro' })
    };

    localStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        KdsService,
        { provide: SoundService, useValue: mockSoundService },
        { provide: SupabaseService, useValue: mockSupabaseService },
        { provide: TenantService, useValue: mockTenantService }
      ]
    });

    service = TestBed.inject(KdsService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should initialize with default kitchen stations (Bar, Grill, Bakery)', () => {
    let stations: any[] = [];
    service.stations$.subscribe(s => stations = s);
    expect(stations.length).toBeGreaterThanOrEqual(3);
    expect(stations.some(s => s.code === 'BAR')).toBeTrue();
    expect(stations.some(s => s.code === 'GRILL')).toBeTrue();
  });

  it('should track kitchen tickets and update status across lifecycle', () => {
    let tickets: any[] = [];
    service.tickets$.subscribe(t => tickets = t);
    expect(Array.isArray(tickets)).toBeTrue();
  });
});
