import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { KdsComponent } from './kds.component';
import { KdsService } from '../../core/services/kds.service';
import { PrintService } from '../../core/services/print.service';
import { ToastService } from '../../core/services/toast.service';
import { SecurityService } from '../../core/services/security.service';
import { CustomSelectComponent } from '../../shared/components/custom-select/custom-select.component';
import { KitchenStation, KotTicket } from '../../core/models/kds.model';

describe('KdsComponent (Kitchen Display System Kanban Board)', () => {
  let component: KdsComponent;
  let fixture: ComponentFixture<KdsComponent>;
  let stationsSubject: BehaviorSubject<KitchenStation[]>;
  let ticketsSubject: BehaviorSubject<KotTicket[]>;
  let mockKdsService: any;
  let mockPrintService: any;
  let mockToastService: any;

  const now = Date.now();
  const minsAgoIso = (mins: number) => new Date(now - mins * 60000).toISOString();

  const mockStations: KitchenStation[] = [
    { id: 'st-bar', organization_id: 'org-1', branch_id: 'br-1', name: 'Coffee Bar', code: 'BAR', color_code: '#3B82F6', is_active: true },
    { id: 'st-grill', organization_id: 'org-1', branch_id: 'br-1', name: 'Grill Station', code: 'GRILL', color_code: '#EF4444', is_active: true },
    { id: 'st-bakery', organization_id: 'org-1', branch_id: 'br-1', name: 'Bakery', code: 'BAKERY', color_code: '#F59E0B', is_active: true }
  ];

  const mockTickets: KotTicket[] = [
    {
      id: 'kot-1',
      organization_id: 'org-1',
      branch_id: 'br-1',
      order_id: 'ord-1',
      order_number: '101',
      kitchen_station_id: 'st-bar',
      kitchen_station_name: 'Coffee Bar',
      kot_number: 'KOT-101',
      table_number: 'T-01',
      order_type: 'DINE_IN',
      status: 'PENDING',
      items: [{ id: 'ki-1', kot_ticket_id: 'kot-1', order_item_id: 'oi-1', menu_item_id: 'm-1', name: 'Cappuccino', quantity: 2, is_struck_through: false, created_at: minsAgoIso(5) }],
      created_at: minsAgoIso(5)
    },
    {
      id: 'kot-2',
      organization_id: 'org-1',
      branch_id: 'br-1',
      order_id: 'ord-2',
      order_number: '102',
      kitchen_station_id: 'st-grill',
      kitchen_station_name: 'Grill Station',
      kot_number: 'KOT-102',
      table_number: 'T-02',
      order_type: 'DINE_IN',
      status: 'ACCEPTED',
      items: [],
      created_at: minsAgoIso(12)
    },
    {
      id: 'kot-3',
      organization_id: 'org-1',
      branch_id: 'br-1',
      order_id: 'ord-3',
      order_number: '103',
      kitchen_station_id: 'st-grill',
      kitchen_station_name: 'Grill Station',
      kot_number: 'KOT-103',
      table_number: 'T-03',
      order_type: 'TAKEAWAY',
      status: 'PREPARING',
      items: [],
      created_at: minsAgoIso(22)
    },
    {
      id: 'kot-4',
      organization_id: 'org-1',
      branch_id: 'br-1',
      order_id: 'ord-4',
      order_number: '104',
      kitchen_station_id: 'st-bar',
      kitchen_station_name: 'Coffee Bar',
      kot_number: 'KOT-104',
      table_number: 'T-04',
      order_type: 'DINE_IN',
      status: 'READY',
      items: [],
      created_at: minsAgoIso(8)
    }
  ];

  beforeEach(async () => {
    stationsSubject = new BehaviorSubject<KitchenStation[]>(mockStations);
    ticketsSubject = new BehaviorSubject<KotTicket[]>(mockTickets.map(t => ({ ...t })));

    mockKdsService = {
      stations$: stationsSubject.asObservable(),
      tickets$: ticketsSubject.asObservable(),
      getStationPerformanceMetrics: jasmine.createSpy('getStationPerformanceMetrics').and.returnValue([
        { station_name: 'Coffee Bar', total_kots: 10, avg_prep_time_mins: 6, fastest_ticket_mins: 3, slowest_ticket_mins: 11, late_tickets_count: 0 }
      ]),
      toggleItemStrikeThrough: jasmine.createSpy('toggleItemStrikeThrough'),
      advanceTicketStatus: jasmine.createSpy('advanceTicketStatus'),
      bumpTicket: jasmine.createSpy('bumpTicket'),
      rejectTicket: jasmine.createSpy('rejectTicket')
    };

    mockPrintService = {
      printKotTicket: jasmine.createSpy('printKotTicket')
    };

    mockToastService = {
      info: jasmine.createSpy('info'),
      success: jasmine.createSpy('success'),
      warning: jasmine.createSpy('warning'),
      error: jasmine.createSpy('error')
    };

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [KdsComponent, CustomSelectComponent],
      providers: [
        { provide: KdsService, useValue: mockKdsService },
        { provide: PrintService, useValue: mockPrintService },
        { provide: ToastService, useValue: mockToastService },
        { provide: SecurityService, useValue: {} }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(KdsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should load stations, tickets, metrics, and compute elapsed minutes', () => {
    expect(component).toBeTruthy();
    expect(component.stations.length).toBe(3);
    expect(component.tickets.length).toBe(4);
    expect(component.metrics.length).toBe(1);
    expect(component.pendingTickets.length).toBe(1);
    expect(component.acceptedTickets.length).toBe(1);
    expect(component.preparingTickets.length).toBe(1);
    expect(component.readyTickets.length).toBe(1);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Live Kitchen Feed (4 active)');
  });

  it('should filter tickets by selected station and handle stations with zero tickets', () => {
    component.selectedStationId = 'st-bar';
    expect(component.filteredTickets.length).toBe(2);
    expect(component.pendingTickets.length).toBe(1);
    expect(component.preparingTickets.length).toBe(0);
    expect(component.readyTickets.length).toBe(1);

    component.selectedStationId = 'st-bakery';
    fixture.detectChanges();
    expect(component.filteredTickets.length).toBe(0);
    expect(component.pendingTickets.length).toBe(0);
    expect(component.acceptedTickets.length).toBe(0);
    expect(component.preparingTickets.length).toBe(0);
    expect(component.readyTickets.length).toBe(0);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No tickets');
  });

  it('should exclude SERVED, BUMPED, and CANCELLED tickets from all Kanban columns', () => {
    ticketsSubject.next([
      { ...mockTickets[0], id: 'kot-served', status: 'SERVED' },
      { ...mockTickets[0], id: 'kot-bumped', status: 'BUMPED' },
      { ...mockTickets[0], id: 'kot-cancelled', status: 'CANCELLED' }
    ]);

    expect(component.pendingTickets.length).toBe(0);
    expect(component.acceptedTickets.length).toBe(0);
    expect(component.preparingTickets.length).toBe(0);
    expect(component.readyTickets.length).toBe(0);
  });

  it('should delegate advance, bump, strike-through, reprintKot, and printTicket actions', () => {
    const ticket = component.pendingTickets[0];
    component.advanceTicket(ticket);
    expect(mockKdsService.advanceTicketStatus).toHaveBeenCalledWith('kot-1');

    component.advanceTicket('kot-2');
    expect(mockKdsService.advanceTicketStatus).toHaveBeenCalledWith('kot-2');

    component.bumpTicket('kot-3');
    expect(mockKdsService.bumpTicket).toHaveBeenCalledWith('kot-3');

    component.toggleStrike('kot-1', 'ki-1');
    expect(mockKdsService.toggleItemStrikeThrough).toHaveBeenCalledWith('kot-1', 'ki-1');

    component.reprintKot(ticket);
    expect(mockPrintService.printKotTicket).toHaveBeenCalledWith(ticket, true);

    mockPrintService.printKotTicket.calls.reset();
    component.printTicket(ticket);
    expect(mockPrintService.printKotTicket).toHaveBeenCalledWith(ticket, true);
  });

  it('should guard confirmRejectTicket when no ticket is selected and support modal cancel', () => {
    component.ticketToReject = null;
    component.confirmRejectTicket();
    expect(mockKdsService.rejectTicket).not.toHaveBeenCalled();
    expect(mockToastService.info).not.toHaveBeenCalled();

    const ticket = component.pendingTickets[0];
    component.openRejectModal(ticket);
    expect(component.showRejectModal).toBeTrue();
    expect(component.ticketToReject as KotTicket | null).toEqual(ticket);
    expect(component.rejectReason).toBe('Ingredient Out of Stock');

    // Dismissing modal without confirming
    component.showRejectModal = false;
    expect(mockKdsService.rejectTicket).not.toHaveBeenCalled();

    // Confirming rejection
    component.openRejectModal(ticket);
    component.rejectReason = 'Kitchen Overloaded';
    component.confirmRejectTicket();

    expect(mockKdsService.rejectTicket).toHaveBeenCalledWith('kot-1', 'Kitchen Overloaded');
    expect(mockToastService.info).toHaveBeenCalled();
    expect(component.showRejectModal).toBeFalse();
    expect(component.ticketToReject).toBeNull();
  });

  it('should classify ticket urgency and timer badge boundaries accurately', () => {
    expect(component.getTimerClass({} as KotTicket)).toBe('green');
    expect(component.getTimerClass({ elapsed_mins: 0 } as KotTicket)).toBe('green');
    expect(component.getTimerClass({ elapsed_mins: 9 } as KotTicket)).toBe('green');
    expect(component.getTimerClass({ elapsed_mins: 10 } as KotTicket)).toBe('amber');
    expect(component.getTimerClass({ elapsed_mins: 19 } as KotTicket)).toBe('amber');
    expect(component.getTimerClass({ elapsed_mins: 20 } as KotTicket)).toBe('red');

    expect(component.isUrgent({} as KotTicket)).toBeFalse();
    expect(component.isUrgent({ elapsed_mins: 15 } as KotTicket)).toBeFalse();
    expect(component.isUrgent({ elapsed_mins: 16 } as KotTicket)).toBeTrue();
  });

  it('should refresh elapsed minutes on 15s interval and clear timer on destroy', fakeAsync(() => {
    const timedFixture = TestBed.createComponent(KdsComponent);
    const timedComp = timedFixture.componentInstance;
    timedFixture.detectChanges();

    const spy = spyOn(timedComp, 'recalculateElapsedMinutes').and.callThrough();
    tick(15000);
    expect(spy).toHaveBeenCalledTimes(1);

    timedFixture.destroy();
    tick(30000);
    expect(spy).toHaveBeenCalledTimes(1);
  }));
});
