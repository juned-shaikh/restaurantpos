import { Component, OnInit } from '@angular/core';
import { ProcurementService } from '../../core/services/procurement.service';
import { InventoryService } from '../../core/services/inventory.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { Supplier, PurchaseOrder, GoodsReceiptNote } from '../../core/models/procurement.model';
import { InventoryItem } from '../../core/models/inventory.model';

@Component({
  selector: 'app-procurement',
  templateUrl: './procurement.component.html',
  styleUrls: ['./procurement.component.scss']
})
export class ProcurementComponent implements OnInit {
  suppliers: Supplier[] = [];
  purchaseOrders: PurchaseOrder[] = [];
  grnList: GoodsReceiptNote[] = [];
  ingredients: InventoryItem[] = [];
  activeTab: 'orders' | 'suppliers' | 'grn' = 'orders';

  // Create PO Modal State
  showPoModal = false;
  selectedSupplierId = '';
  selectedIngredientId = '';
  poQty = 10;
  poAmount = 0;
  poNotes = '';

  // Add Supplier Modal State
  showSupplierModal = false;
  supName = '';
  supContact = '';
  supPhone = '';
  supEmail = '';
  supAddress = '';
  supGstin = '';
  supCreditDays = 15;

  get supplierOptions() {
    return this.suppliers.map(s => ({
      label: `${s.name} (Credit: ${s.payment_terms_days} days)`,
      value: s.id,
      icon: 'ri-building-line'
    }));
  }

  get ingredientOptions() {
    return this.ingredients.map(i => ({
      label: `${i.name} (${i.current_stock} ${i.uom})`,
      value: i.id,
      icon: 'ri-archive-line'
    }));
  }

  constructor(
    public procurementService: ProcurementService,
    private inventoryService: InventoryService,
    private authService: AuthService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.procurementService.suppliers$.subscribe(s => {
      this.suppliers = s;
      if (s.length > 0 && !this.selectedSupplierId) {
        this.selectedSupplierId = s[0].id;
      }
    });

    this.inventoryService.ingredients$.subscribe(ings => {
      this.ingredients = ings;
      if (ings.length > 0 && !this.selectedIngredientId) {
        this.selectedIngredientId = ings[0].id;
      }
    });

    this.procurementService.purchaseOrders$.subscribe(po => this.purchaseOrders = po);
    this.procurementService.grnList$.subscribe(grn => this.grnList = grn);
  }

  saveSupplier(): void {
    if (!this.supName.trim() || !this.supPhone.trim()) {
      this.toast.warning('Please enter supplier name and phone number.');
      return;
    }

    const created = this.procurementService.addSupplier({
      name: this.supName.trim(),
      contact_person: this.supContact.trim() || this.supName.trim(),
      phone: this.supPhone.trim(),
      email: this.supEmail.trim(),
      address: this.supAddress.trim(),
      gstin: this.supGstin.trim().toUpperCase(),
      payment_terms_days: Number(this.supCreditDays) || 15,
      rating: 5
    });

    this.selectedSupplierId = created.id;
    this.showSupplierModal = false;
    this.supName = '';
    this.supContact = '';
    this.supPhone = '';
    this.supEmail = '';
    this.supAddress = '';
    this.supGstin = '';
    this.supCreditDays = 15;
    this.toast.success(`Supplier "${created.name}" added to directory!`, 'Supplier Added');
  }

  createPo(): void {
    const sup = this.suppliers.find(s => s.id === this.selectedSupplierId);
    if (!sup || this.poAmount <= 0) {
      this.toast.warning('Please add/select a supplier and enter a valid amount.');
      return;
    }

    const ing = this.ingredients.find(i => i.id === this.selectedIngredientId);
    const qty = Math.max(1, Number(this.poQty) || 1);
    const unitPrice = Math.round((this.poAmount / qty) * 100) / 100;
    const creatorName = this.authService.currentUser?.full_name || 'Manager';

    this.procurementService.createPurchaseOrder({
      supplier_id: sup.id,
      supplier_name: sup.name,
      po_number: `PO-${new Date().getFullYear()}-${100 + this.purchaseOrders.length + 1}`,
      status: 'SENT',
      expected_delivery: new Date(Date.now() + 4 * 86400000).toISOString().split('T')[0],
      total_amount: this.poAmount,
      items: [
        {
          inventory_item_id: ing?.id || 'inv-01',
          inventory_item_name: ing?.name || 'Raw Cafe Consumables',
          ordered_qty: qty,
          received_qty: 0,
          unit_price: unitPrice,
          total_price: this.poAmount
        }
      ],
      notes: this.poNotes,
      created_by_name: creatorName
    });

    this.showPoModal = false;
    this.poAmount = 0;
    this.poQty = 10;
    this.poNotes = '';
    this.toast.success('Purchase Order created and marked as SENT to vendor!', 'PO Generated');
  }

  receivePo(po: PurchaseOrder): void {
    const receiverName = this.authService.currentUser?.full_name || 'Storekeeper';
    const grn = this.procurementService.receivePurchaseOrder(po.id, `INV-${po.po_number}`, receiverName);
    if (grn) {
      this.toast.success(`GRN ${grn.grn_number} recorded and inventory stock updated!`, 'Stock Received');
    }
  }
}

