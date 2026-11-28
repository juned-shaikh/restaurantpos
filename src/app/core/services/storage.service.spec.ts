import { TestBed } from '@angular/core/testing';
import { StorageService } from './storage.service';

describe('StorageService (IndexedDB + LocalStorage Fallback & Migration)', () => {
  let service: StorageService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [StorageService] });
    service = TestBed.inject(StorageService);
  });

  afterEach(async () => {
    await service.clearAll();
    localStorage.clear();
  });

  it('should return null or defaultValue when key does not exist', async () => {
    expect(await service.getItem('missing_key_1')).toBeNull();
    expect(await service.getItem('missing_key_2', { ok: true })).toEqual({ ok: true });
  });

  it('should store, retrieve, list keys, remove, and clear via localStorage fallback when IndexedDB is disabled', async () => {
    (service as any).isIndexedDbAvailable = false;

    await service.setItem('test_items', [{ id: 1, name: 'Chai' }]);
    const loaded = await service.getItem<any[]>('test_items');
    expect(loaded).toEqual([{ id: 1, name: 'Chai' }]);

    // getAllKeys returns [] when IndexedDB unavailable
    const allKeys: any[] = await service.getAllKeys();
    expect(allKeys).toEqual([]);

    await service.removeItem('test_items');
    expect(await service.getItem('test_items')).toBeNull();
    expect(localStorage.getItem('test_items')).toBeNull();
  });

  it('should handle malformed JSON in localStorage gracefully without throwing', async () => {
    (service as any).isIndexedDbAvailable = false;
    localStorage.setItem('corrupt_key', '{not-valid-json');

    const res = await service.getItem('corrupt_key', 'fallback');
    expect(res).toBe('fallback');
  });

  it('should migrate legacy orderrestro_* keys from localStorage to IndexedDB and remove them from localStorage', async () => {
    localStorage.setItem('orderrestro_accounting_expenses_org1', JSON.stringify([{ id: 'exp-1', amount: 100 }]));
    localStorage.setItem('unrelated_key', 'keep-me');

    (service as any).migrationDone = false;
    await service.migrateLegacyLocalStorage();

    expect(localStorage.getItem('unrelated_key')).toBe('keep-me');
    // If IndexedDB is available in headless Chrome, the migrated key is removed from localStorage and readable via getItem
    if ((service as any).isIndexedDbAvailable) {
      expect(localStorage.getItem('orderrestro_accounting_expenses_org1')).toBeNull();
      const migrated = await service.getItem<any[]>('orderrestro_accounting_expenses_org1');
      expect(migrated).toEqual([{ id: 'exp-1', amount: 100 }]);
    }
  });
});
