import { TestBed } from '@angular/core/testing';
import { TableService } from './table.service';
import { SoundService } from './sound.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';
import { of, BehaviorSubject } from 'rxjs';

describe('TableService (Floor & Table Management Engine)', () => {
  let service: TableService;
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
        }),
        delete: jasmine.createSpy('delete').and.returnValue({
          eq: jasmine.createSpy('eq').and.returnValue(Promise.resolve({ error: null }))
        })
      })
    };

    mockTenantService = {
      currentOrg: { id: 'org-test', name: 'Test Restro' },
      currentBranch: { id: 'branch-test', name: 'Main Branch' },
      activeBranch: { id: 'branch-test', name: 'Main Branch' },
      currentOrg$: new BehaviorSubject({ id: 'org-test', name: 'Test Restro' })
    };

    localStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        TableService,
        { provide: SoundService, useValue: mockSoundService },
        { provide: SupabaseService, useValue: mockSupabaseService },
        { provide: TenantService, useValue: mockTenantService }
      ]
    });

    service = TestBed.inject(TableService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should initialize and support adding a table', () => {
    const table = service.addTable({
      table_number: 'T-01',
      floor_id: 'floor-01',
      capacity: 4,
      shape: 'RECTANGLE'
    });

    expect(table).toBeTruthy();
    expect(table.table_number).toBe('T-01');
    expect(table.status).toBe('AVAILABLE');

    let currentTables: any[] = [];
    service.tables$.subscribe(t => currentTables = t);
    expect(currentTables.some(t => t.table_number === 'T-01')).toBeTrue();
  });

  it('should update table status (AVAILABLE -> OCCUPIED -> AVAILABLE)', () => {
    const table = service.addTable({
      table_number: 'T-02',
      floor_id: 'floor-01',
      capacity: 2,
      shape: 'ROUND'
    });

    service.updateTableStatus(table.id, 'OCCUPIED');
    let updated = service.getTableById(table.id);
    expect(updated?.status).toBe('OCCUPIED');

    service.updateTableStatus(table.id, 'AVAILABLE');
    updated = service.getTableById(table.id);
    expect(updated?.status).toBe('AVAILABLE');
  });

  it('should auto-generate tables in bulk without overlapping', () => {
    service.bulkCreateTables({
      prefix: 'VIP-',
      startNumber: 1,
      count: 5,
      capacity: 6,
      shape: 'RECTANGLE',
      floorId: 'floor-01'
    });

    let currentTables: any[] = [];
    service.tables$.subscribe(t => currentTables = t);
    const vipTables = currentTables.filter(t => t.table_number.startsWith('VIP-'));

    expect(vipTables.length).toBe(5);
    expect(vipTables[0].table_number).toBe('VIP-01');
    expect(vipTables[4].table_number).toBe('VIP-05');
    expect(vipTables[0].capacity).toBe(6);
  });

  it('should delete a table by id', () => {
    const table = service.addTable({
      table_number: 'T-DEL',
      floor_id: 'floor-01',
      capacity: 4,
      shape: 'RECTANGLE'
    });

    expect(service.getTableById(table.id)).toBeTruthy();
    service.deleteTable(table.id);
    expect(service.getTableById(table.id)).toBeUndefined();
  });
});
