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
      playKotDing: jasmine.createSpy('playKotDing'),
      playNewKotChime: jasmine.createSpy('playNewKotChime'),
      playOrderReadyAlert: jasmine.createSpy('playOrderReadyAlert')  // ✅ new alert for waiter notification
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

  it('should create tickets, merge Round-2 re-orders for same order_id without duplicating old items, and advance full lifecycle', () => {
    service.createTicket({
      organization_id: 'org-test',
      branch_id: 'branch-test',
      order_id: 'ord-101',
      order_number: '101',
      kitchen_station_id: 'st-01',
      kot_number: 'KOT-101',
      table_number: 'T-01',
      order_type: 'DINE_IN',
      status: 'PENDING',
      items: [
        { id: 'ki-1', kot_ticket_id: 'ord-101', order_item_id: 'oi-1', menu_item_id: 'm1', name: 'Chai', quantity: 1, is_struck_through: false, created_at: new Date().toISOString() }
      ]
    });

    expect(service.tickets.length).toBe(1);
    expect(mockSoundService.playNewKotChime).toHaveBeenCalledTimes(1);

    // Advance PENDING -> ACCEPTED -> PREPARING -> READY -> SERVED
    service.advanceTicketStatus('ord-101');
    expect(service.tickets[0].status).toBe('ACCEPTED');

    service.advanceTicketStatus('ord-101');
    expect(service.tickets[0].status).toBe('PREPARING');
    expect(service.tickets[0].prep_started_at).toBeTruthy();

    // Round 2 re-order creates a separate PENDING ticket (KOT-101-R2) with only the new item
    service.createTicket({
      organization_id: 'org-test',
      branch_id: 'branch-test',
      order_id: 'ord-101',
      order_number: '101',
      kitchen_station_id: 'st-01',
      kot_number: 'KOT-101-R2',
      table_number: 'T-01',
      order_type: 'DINE_IN',
      status: 'PENDING',
      items: [
        { id: 'ki-2', kot_ticket_id: 'ord-101', order_item_id: 'oi-2', menu_item_id: 'm2', name: 'Samosa', quantity: 2, is_struck_through: false, created_at: new Date().toISOString() }
      ]
    });
    expect(service.tickets.length).toBe(2);
    const r1 = service.tickets.find(t => t.id === 'ord-101')!;
    const r2 = service.tickets.find(t => t.id === 'ord-101-R2')!;
    expect(r1.status).toBe('PREPARING');
    expect(r1.items.length).toBe(1);
    expect(r2.status).toBe('PENDING');
    expect(r2.items.map(i => i.name)).toEqual(['Samosa']);

    // Toggle item strike-through on Round 1
    service.toggleItemStrikeThrough('ord-101', 'ki-1');
    expect(service.tickets.find(t => t.id === 'ord-101')!.items[0].is_struck_through).toBeTrue();

    service.advanceTicketStatus('ord-101'); // READY
    expect(service.tickets.find(t => t.id === 'ord-101')!.status).toBe('READY');
    // ✅ Verify waiter alert fires when order becomes READY
    expect(mockSoundService.playOrderReadyAlert).toHaveBeenCalled();
    service.advanceTicketStatus('ord-101'); // SERVED
    expect(service.tickets.find(t => t.id === 'ord-101')!.status).toBe('SERVED');

    // Advancing unknown ticket id is safe no-op
    expect(() => service.advanceTicketStatus('unknown-ticket')).not.toThrow();
  });

  it('should bump, reject, and cancel tickets for orders cleanly', () => {
    service.createTicket({
      organization_id: 'org-test',
      branch_id: 'branch-test',
      order_id: 'ord-a',
      order_number: '201',
      kitchen_station_id: 'st-01',
      kot_number: 'KOT-201',
      table_number: 'T-02',
      order_type: 'DINE_IN',
      status: 'READY',
      items: []
    });
    service.createTicket({
      organization_id: 'org-test',
      branch_id: 'branch-test',
      order_id: 'ord-b',
      order_number: '202',
      kitchen_station_id: 'st-02',
      kot_number: 'KOT-202',
      table_number: 'T-03',
      order_type: 'DINE_IN',
      status: 'PENDING',
      items: []
    });

    service.bumpTicket('ord-a');
    expect(service.tickets.some(t => t.id === 'ord-a')).toBeFalse();

    service.rejectTicket('ord-b', 'Out of stock');
    expect(service.tickets.length).toBe(0);

    // Cancelling non-existent order ticket is safe no-op
    expect(() => service.cancelTicketForOrder('non-existent')).not.toThrow();
  });

  it('should compute station performance metrics including late tickets (> 20 mins)', () => {
    const oldCreated = new Date(Date.now() - 25 * 60000).toISOString();
    service.createTicket({
      organization_id: 'org-test',
      branch_id: 'branch-test',
      order_id: 'ord-late',
      order_number: '301',
      kitchen_station_id: 'st-01',
      kot_number: 'KOT-301',
      table_number: 'T-05',
      order_type: 'DINE_IN',
      status: 'PENDING',
      items: []
    });
    (service as any).ticketsSubject.next([{ ...service.tickets[0], created_at: oldCreated }]);

    const metrics = service.getStationPerformanceMetrics();
    const bar = metrics.find(m => m.station_name.includes('Coffee'))!;
    expect(bar.total_kots).toBe(1);
    expect(bar.late_tickets_count).toBe(1);
  });

  it('should create a separate PENDING ticket with only new items when previous round is already READY', () => {
    service.createTicket({
      organization_id: 'org-test',
      branch_id: 'branch-test',
      order_id: 'ord-7',
      order_number: '701',
      kitchen_station_id: 'st-02',
      kot_number: 'KOT-701',
      table_number: 'T-07',
      order_type: 'DINE_IN',
      status: 'PENDING',
      items: [
        { id: 'ki-pt', kot_ticket_id: 'ord-7', order_item_id: 'oi-pt', menu_item_id: 'm1', name: 'Paneer Tikka', quantity: 1, is_struck_through: false, created_at: new Date().toISOString() }
      ]
    });

    // Advance Round 1 to READY
    service.advanceTicketStatus('ord-7'); // ACCEPTED
    service.advanceTicketStatus('ord-7'); // PREPARING
    service.advanceTicketStatus('ord-7'); // READY
    expect(service.tickets[0].status).toBe('READY');

    // Round 2: Naan ordered after Paneer Tikka is READY
    service.createTicket({
      organization_id: 'org-test',
      branch_id: 'branch-test',
      order_id: 'ord-7',
      order_number: '701',
      kitchen_station_id: 'st-02',
      kot_number: 'KOT-701-R2',
      table_number: 'T-07',
      order_type: 'DINE_IN',
      status: 'PENDING',
      items: [
        { id: 'ki-naan', kot_ticket_id: 'ord-7', order_item_id: 'oi-naan', menu_item_id: 'm2', name: 'Naan', quantity: 2, is_struck_through: false, created_at: new Date().toISOString() }
      ]
    });

    expect(service.tickets.length).toBe(2);
    const round2 = service.tickets.find(t => t.kot_number === 'KOT-701-R2')!;
    const round1 = service.tickets.find(t => t.kot_number === 'KOT-701')!;
    expect(round1.status).toBe('READY');
    expect(round1.items.map(i => i.name)).toEqual(['Paneer Tikka']);
    expect(round2.status).toBe('PENDING');
    expect(round2.items.map(i => i.name)).toEqual(['Naan']);
  });
});
