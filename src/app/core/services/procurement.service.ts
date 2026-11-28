import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Supplier, PurchaseOrder, GoodsReceiptNote } from '../models/procurement.model';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';
import { InventoryService } from './inventory.service';

@Injectable({
  providedIn: 'root'
})
export class ProcurementService {
  private get currentOrgId(): string {
    return this.tenantService?.currentOrg?.id || 'default';
  }

  private get STORAGE_KEY_SUPPLIERS(): string {
    return `orderrestro_suppliers_v1_${this.currentOrgId}`;
  }

  private get STORAGE_KEY_POS(): string {
    return `orderrestro_purchase_orders_v1_${this.currentOrgId}`;
  }

  private get STORAGE_KEY_GRNS(): string {
    return `orderrestro_grns_v1_${this.currentOrgId}`;
  }

  private suppliersSubject = new BehaviorSubject<Supplier[]>([]);
  private purchaseOrdersSubject = new BehaviorSubject<PurchaseOrder[]>([]);
  private grnSubject = new BehaviorSubject<GoodsReceiptNote[]>([]);

  suppliers$: Observable<Supplier[]> = this.suppliersSubject.asObservable();
  purchaseOrders$: Observable<PurchaseOrder[]> = this.purchaseOrdersSubject.asObservable();
  grnList$: Observable<GoodsReceiptNote[]> = this.grnSubject.asObservable();

  constructor(
    private supabaseService: SupabaseService,
    private tenantService: TenantService,
    private inventoryService: InventoryService
  ) {
    this.initInitialState();
    this.initSupabaseSync();

    this.tenantService.currentOrg$.subscribe(org => {
      if (org?.id) {
        this.loadProcurementForOrg(org.id);
      }
    });
  }

  private initInitialState(): void {
    try {
      const savedSup = localStorage.getItem(this.STORAGE_KEY_SUPPLIERS);
      this.suppliersSubject.next(savedSup ? JSON.parse(savedSup) : []);

      const savedPOs = localStorage.getItem(this.STORAGE_KEY_POS);
      this.purchaseOrdersSubject.next(savedPOs ? JSON.parse(savedPOs) : []);

      const savedGrns = localStorage.getItem(this.STORAGE_KEY_GRNS);
      this.grnSubject.next(savedGrns ? JSON.parse(savedGrns) : []);
    } catch {
      this.suppliersSubject.next([]);
      this.purchaseOrdersSubject.next([]);
      this.grnSubject.next([]);
    }
  }

  async loadProcurementForOrg(orgId: string): Promise<void> {
    this.initInitialState();
    if (!this.supabaseService.client) return;

    try {
      const { data: supData } = await this.supabaseService
        .from('suppliers')
        .select('*')
        .eq('organization_id', orgId)
        .order('name', { ascending: true });
      if (supData) this.setSuppliersState(supData);

      const { data: poData } = await this.supabaseService
        .from('purchase_orders')
        .select('*')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false });
      if (poData) this.setPOsState(poData);

      const { data: grnData } = await this.supabaseService
        .from('goods_receipt_notes')
        .select('*')
        .eq('organization_id', orgId)
        .order('received_date', { ascending: false });
      if (grnData) this.setGrnsState(grnData);
    } catch (e) {}
  }

  private async initSupabaseSync(): Promise<void> {
    const client = this.supabaseService.client;
    if (!client) return;

    const orgId = this.tenantService.currentOrg?.id;

    // 1. Fetch Suppliers
    try {
      let query = this.supabaseService.from('suppliers').select('*');
      if (orgId) {
        query = query.eq('organization_id', orgId);
      }
      const { data, error } = await query.order('name', { ascending: true });

      if (!error && data && data.length > 0) {
        console.log(`🤝 [Procurement] Loaded ${data.length} suppliers from Supabase.`);
        this.setSuppliersState(data);
      }
    } catch (err) {
      console.warn('Procurement suppliers fetch warning:', err);
    }

    // 2. Fetch Purchase Orders
    try {
      let poQuery = this.supabaseService.from('purchase_orders').select('*');
      if (orgId) {
        poQuery = poQuery.eq('organization_id', orgId);
      }
      const { data: poData, error: poErr } = await poQuery.order('created_at', { ascending: false });

      if (!poErr && poData && poData.length > 0) {
        console.log(`📋 [Procurement] Loaded ${poData.length} purchase orders from Supabase.`);
        this.setPOsState(poData);
      }
    } catch (err) {
      console.warn('Procurement PO fetch warning:', err);
    }

    // 3. Realtime subscription
    try {
      this.supabaseService.subscribeToTableChanges('purchase_orders', (payload: any) => {
        const po = payload.new as PurchaseOrder;
        if (!po) return;
        const currentOrg = this.tenantService.currentOrg?.id;
        if (currentOrg && po.organization_id && po.organization_id !== currentOrg) return;

        if (payload.eventType === 'INSERT') {
          const exists = this.purchaseOrdersSubject.value.some(p => p.id === po.id);
          if (!exists) {
            this.setPOsState([po, ...this.purchaseOrdersSubject.value]);
          }
        }
      });
    } catch {}
  }

  private setSuppliersState(s: Supplier[]): void {
    this.suppliersSubject.next(s);
    try { localStorage.setItem(this.STORAGE_KEY_SUPPLIERS, JSON.stringify(s)); } catch {}
  }

  private setPOsState(p: PurchaseOrder[]): void {
    this.purchaseOrdersSubject.next(p);
    try { localStorage.setItem(this.STORAGE_KEY_POS, JSON.stringify(p)); } catch {}
  }

  private setGrnsState(g: GoodsReceiptNote[]): void {
    this.grnSubject.next(g);
    try { localStorage.setItem(this.STORAGE_KEY_GRNS, JSON.stringify(g)); } catch {}
  }

  addSupplier(sup: Omit<Supplier, 'id' | 'created_at' | 'organization_id' | 'is_active'>): Supplier {
    const orgId = this.tenantService.currentOrg?.id || 'org-default';
    const newSup: Supplier = {
      ...sup,
      id: `sup-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      organization_id: orgId,
      is_active: true,
      created_at: new Date().toISOString()
    };
    this.setSuppliersState([...this.suppliersSubject.value, newSup]);
    if (this.supabaseService.client) {
      this.supabaseService.from('suppliers').insert([newSup]).then().catch();
    }
    return newSup;
  }

  createPurchaseOrder(po: Omit<PurchaseOrder, 'id' | 'created_at' | 'organization_id' | 'branch_id'>): void {
    const orgId = this.tenantService.currentOrg?.id || 'org-default';
    const branchId = this.tenantService.activeBranch?.id || 'branch-01';

    const newPo: PurchaseOrder = {
      ...po,
      id: `po-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      organization_id: orgId,
      branch_id: branchId,
      created_at: new Date().toISOString()
    };

    // 1. Optimistic update
    this.setPOsState([newPo, ...this.purchaseOrdersSubject.value]);

    // 2. Persist to Supabase
    this.supabaseService
      .from('purchase_orders')
      .insert([newPo])
      .then((res: any) => {
        if (res?.error) console.warn('Supabase PO insert warning:', res.error);
      })
      .catch((err: any) => console.error(err));
  }

  /**
   * Converts a SENT Purchase Order into a Goods Receipt Note (GRN) and automatically restocks InventoryService
   */
  receivePurchaseOrder(poId: string, supplierInvoiceNo: string, receivedByName: string): GoodsReceiptNote | null {
    const po = this.purchaseOrdersSubject.value.find(p => p.id === poId);
    if (!po || po.status === 'COMPLETED' || po.status === 'CANCELLED') return null;

    const updatedItems = (po.items || []).map(it => ({ ...it, received_qty: it.ordered_qty }));
    const updatedPOs = this.purchaseOrdersSubject.value.map(p =>
      p.id === poId ? { ...p, status: 'COMPLETED' as const, items: updatedItems } : p
    );
    this.setPOsState(updatedPOs);

    if (this.supabaseService.client) {
      this.supabaseService.from('purchase_orders')
        .update({ status: 'COMPLETED', items: updatedItems })
        .eq('id', poId)
        .then()
        .catch();
    }

    // Restock each matched raw ingredient in InventoryService
    for (const line of updatedItems) {
      if (line.inventory_item_id && line.ordered_qty > 0) {
        this.inventoryService.restockIngredient(line.inventory_item_id, line.ordered_qty, line.unit_price);
      }
    }

    const grn: GoodsReceiptNote = {
      id: `grn-${Date.now()}`,
      organization_id: po.organization_id,
      branch_id: po.branch_id,
      purchase_order_id: po.id,
      supplier_id: po.supplier_id,
      supplier_name: po.supplier_name,
      grn_number: `GRN-${new Date().getFullYear()}-${100 + this.grnSubject.value.length + 1}`,
      supplier_invoice_no: supplierInvoiceNo.trim() || `INV-${po.po_number}`,
      received_date: new Date().toISOString(),
      total_value: po.total_amount,
      received_by_name: receivedByName || 'Store Manager'
    };

    this.setGrnsState([grn, ...this.grnSubject.value]);
    if (this.supabaseService.client) {
      this.supabaseService.from('goods_receipt_notes').insert([grn]).then().catch();
    }
    return grn;
  }
}
