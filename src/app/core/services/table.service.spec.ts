import { TestBed } from '@angular/core/testing';
import { TableService } from './table.service';
import { SoundService } from './sound.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';
import { BehaviorSubject } from 'rxjs';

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

  it('should initialize and support adding a table with auto-created default floor', () => {
    const table = service.addTable({
      table_number: 'T-01',
      floor_id: 'floor-01',
      capacity: 4,
      shape: 'RECTANGLE'
    });

    expect(table).toBeTruthy();
    expect(table.table_number).toBe('T-01');
    expect(table.status).toBe('AVAILABLE');
    expect(service.getTableByQrToken(table.qr_token)?.id).toBe(table.id);

    let currentTables: any[] = [];
    service.tables$.subscribe(t => currentTables = t);
    expect(currentTables.some(t => t.table_number === 'T-01')).toBeTrue();
  });

  it('should update table status (AVAILABLE -> OCCUPIED -> AVAILABLE) and clear bill/order on AVAILABLE', () => {
    const table = service.addTable({
      table_number: 'T-02',
      floor_id: 'floor-01',
      capacity: 2,
      shape: 'ROUND'
    });

    service.updateTableStatus(table.id, 'OCCUPIED', 750, 'ord-55');
    let updated = service.getTableById(table.id);
    expect(updated?.status).toBe('OCCUPIED');
    expect(updated?.active_bill_amount).toBe(750);
    expect(updated?.current_order_id).toBe('ord-55');

    service.updateTableStatus(table.id, 'AVAILABLE');
    updated = service.getTableById(table.id);
    expect(updated?.status).toBe('AVAILABLE');
    expect(updated?.active_bill_amount).toBe(0);
    expect(updated?.current_order_id).toBeUndefined();
  });

  it('should transfer table when target is AVAILABLE and reject missing or occupied target tables', async () => {
    const t1 = service.addTable({ table_number: 'T-01', capacity: 4, shape: 'RECTANGLE' });
    const t2 = service.addTable({ table_number: 'T-02', capacity: 4, shape: 'RECTANGLE' });
    const t3 = service.addTable({ table_number: 'T-03', capacity: 4, shape: 'RECTANGLE' });

    service.updateTableStatus(t1.id, 'OCCUPIED', 500, 'ord-1');
    service.updateTableStatus(t3.id, 'OCCUPIED', 200, 'ord-3');

    // Missing table -> false
    expect(await service.transferTable({ fromTableId: 'missing', toTableId: t2.id, orderId: 'ord-1' })).toBeFalse();
    // Occupied target -> false
    expect(await service.transferTable({ fromTableId: t1.id, toTableId: t3.id, orderId: 'ord-1' })).toBeFalse();

    // Valid transfer -> true
    let transferredReq: any = null;
    service.tableTransferred$.subscribe(r => transferredReq = r);
    expect(await service.transferTable({ fromTableId: t1.id, toTableId: t2.id, orderId: 'ord-1' })).toBeTrue();
    expect(service.getTableById(t1.id)?.status).toBe('AVAILABLE');
    expect(service.getTableById(t2.id)?.status).toBe('OCCUPIED');
    expect(service.getTableById(t2.id)?.active_bill_amount).toBe(500);
    expect(transferredReq?.toTableId).toBe(t2.id);
  });

  it('should auto-generate tables in bulk, add floors, update position, and seed starter tables', async () => {
    const floor = service.addFloor('  Rooftop  ');
    expect(floor.name).toBe('Rooftop');

    service.bulkCreateTables({
      prefix: 'VIP-',
      startNumber: 1,
      count: 5,
      capacity: 6,
      shape: 'RECTANGLE',
      floorId: floor.id
    });

    const vipTables = service.tables.filter(t => t.table_number.startsWith('VIP-'));
    expect(vipTables.length).toBe(5);
    expect(vipTables[0].table_number).toBe('VIP-01');
    expect(vipTables[4].table_number).toBe('VIP-05');

    service.updateTablePosition(vipTables[0].id, 42, 64);
    expect(service.getTableById(vipTables[0].id)?.pos_x).toBe(42);
    expect(service.getTableById(vipTables[0].id)?.pos_y).toBe(64);

    await service.seedStarterTablesForTenant('org-test', 'branch-test');
    expect(service.tables.length).toBe(6);
  });

  it('should delete a table by id and return false for unknown id', () => {
    const table = service.addTable({
      table_number: 'T-DEL',
      floor_id: 'floor-01',
      capacity: 4,
      shape: 'RECTANGLE'
    });

    expect(service.getTableById(table.id)).toBeTruthy();
    expect(service.deleteTable(table.id)).toBeTrue();
    expect(service.getTableById(table.id)).toBeUndefined();
    expect(service.deleteTable('non-existent-id')).toBeFalse();
  });
});
