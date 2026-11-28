import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MenuService } from '../../core/services/menu.service';
import { OrderService } from '../../core/services/order.service';
import { TableService } from '../../core/services/table.service';
import { TenantService } from '../../core/services/tenant.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { MenuItem, MenuCategory } from '../../core/models/menu.model';
import { OrderItem, Order } from '../../core/models/order.model';
import { Table } from '../../core/models/table.model';

export type LangCode = 'EN' | 'HI';

@Component({
  selector: 'app-qr-order',
  templateUrl: './qr-order.component.html',
  styleUrls: ['./qr-order.component.scss']
})
export class QrOrderComponent implements OnInit {
  categories: MenuCategory[] = [];
  items: MenuItem[] = [];
  tables: Table[] = [];
  currentTable: Table | null = null;
  selectedTableId: string = '';
  activeTableOrder: Order | null = null;
  private qrTokenParam: string = '';

  get tableOptions(): { label: string; value: string; icon: string }[] {
    return this.tables.map(tbl => ({
      label: `Table ${tbl.table_number}`,
      value: tbl.id,
      icon: 'ri-layout-grid-line'
    }));
  }

  guestCart: OrderItem[] = [];
  selectedCatId: string = 'ALL';
  guestName: string = '';
  guestPhone: string = '';
  guestNotes: string = '';
  isSubmitting: boolean = false;
  private lastOrderTimestamp: number = 0;

  // Language Switcher (EN, HI)
  selectedLang: LangCode = 'EN';
  translations = {
    EN: {
      callWaiter: 'Call Waiter',
      requestBill: 'Request Bill',
      yourOrder: 'Your Order',
      placeOrder: 'Send Order to Kitchen',
      sendingOrder: 'Sending to Kitchen...',
      emptyCart: 'Your cart is empty',
      tableMenu: 'Guest Table Menu',
      allItems: 'All Items',
      viewOrder: 'View Order',
      toPayOnBill: 'To Pay on Bill:',
      namePlaceholder: 'Your Name (Optional)',
      phonePlaceholder: 'Mobile Number (Optional)',
      notesPlaceholder: 'Cooking Note (e.g. Less spicy, No onion)',
      orderSentTitle: 'Order Sent to Kitchen!',
      orderSentMsg: 'Our chefs have received your order on the Kitchen Display and are preparing your fresh food right away.',
      orderMore: 'Order More Dishes',
      runningBill: 'Running Table Bill',
      statusInKitchen: 'Sent to Kitchen',
      statusPreparing: 'Chef Preparing',
      statusReady: 'Ready to Serve'
    },
    HI: {
      callWaiter: 'वेटर को बुलाएं',
      requestBill: 'बिल मंगाएं',
      yourOrder: 'आपका ऑर्डर',
      placeOrder: 'किचन में ऑर्डर भेजें',
      sendingOrder: 'किचन में भेजा जा रहा है...',
      emptyCart: 'आपकी कार्ट खाली है',
      tableMenu: 'टेबल मेन्यू',
      allItems: 'सभी व्यंजन',
      viewOrder: 'ऑर्डर देखें',
      toPayOnBill: 'कुल बिल राशि:',
      namePlaceholder: 'आपका नाम (वैकल्पिक)',
      phonePlaceholder: 'मोबाइल नंबर (वैकल्पिक)',
      notesPlaceholder: 'खास निर्देश (जैसे कम तीखा, बिना प्याज़)',
      orderSentTitle: 'ऑर्डर किचन में भेज दिया गया!',
      orderSentMsg: 'हमारे शेफ को आपका ऑर्डर मिल गया है और ताज़ा खाना तैयार किया जा रहा है।',
      orderMore: 'और व्यंजन ऑर्डर करें',
      runningBill: 'टेबल का कुल बिल',
      statusInKitchen: 'किचन में भेजा गया',
      statusPreparing: 'खाना बन रहा है',
      statusReady: 'परोसने के लिए तैयार'
    }
  };

  isDirectScan: boolean = false;
  orderPlacedSuccess: boolean = false;
  showCartReviewDrawer: boolean = false;

  constructor(
    public menuService: MenuService,
    public orderService: OrderService,
    public tableService: TableService,
    public tenantService: TenantService,
    public authService: AuthService,
    private route: ActivatedRoute,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.isDirectScan = window.innerWidth <= 768 || !this.authService.isAuthenticated;

    this.route.queryParams.subscribe(params => {
      const orgId = params['orgId'] || params['org'];
      if (orgId) {
        try {
          sessionStorage.setItem('orderrestro_qr_session_org_id', orgId);
        } catch (e) {}

        // For unauthenticated guests on QR order, switch in-memory ONLY
        // (Do NOT mutate persistent POS master terminal localStorage)
        if (!this.authService.isAuthenticated) {
          this.tenantService.switchTenant(orgId, false);
          this.menuService.loadMenuForOrg(orgId);
          this.tableService.loadTablesForOrg(orgId);
        }
      }
      const tableParam = params['tableId'] || params['table'];
      this.qrTokenParam = params['token'] || params['qrToken'] || '';
      if (this.qrTokenParam || tableParam) {
        this.isDirectScan = true;
        if (tableParam) this.selectedTableId = tableParam;
        if (this.tables.length > 0) {
          this.resolveCurrentTable();
        }
      }
    });

    this.menuService.categories$.subscribe(c => this.categories = c);
    this.menuService.items$.subscribe(i => this.items = i.filter(item => item.is_available));
    this.tableService.tables$.subscribe(t => {
      this.tables = t;
      this.resolveCurrentTable();
      this.refreshActiveTableOrder();
    });

    this.orderService.activeOrders$.subscribe(() => {
      this.refreshActiveTableOrder();
    });
  }

  private resolveCurrentTable(): void {
    if (this.qrTokenParam) {
      const byToken = this.tableService.getTableByQrToken(this.qrTokenParam);
      if (byToken) {
        this.currentTable = byToken;
        this.selectedTableId = byToken.id;
        return;
      }
    }
    if (this.selectedTableId) {
      this.currentTable = this.tables.find(item => item.id === this.selectedTableId || item.table_number === this.selectedTableId) || this.tables[0] || null;
    } else {
      this.currentTable = this.tables[0] || null;
      if (this.currentTable) {
        this.selectedTableId = this.currentTable.id;
      }
    }
  }

  private refreshActiveTableOrder(): void {
    if (!this.currentTable) {
      this.activeTableOrder = null;
      return;
    }
    this.activeTableOrder = this.orderService.getOrderByTableId(this.currentTable.id) || null;
  }

  get activeOrderStatusLabel(): string {
    if (!this.activeTableOrder) return '';
    switch (this.activeTableOrder.status) {
      case 'PREPARING': return this.t.statusPreparing;
      case 'READY': return this.t.statusReady;
      default: return this.t.statusInKitchen;
    }
  }

  get t() {
    return this.translations[this.selectedLang];
  }

  setLang(lang: LangCode): void {
    this.selectedLang = lang;
  }

  onTableSwitch(): void {
    this.currentTable = this.tables.find(t => t.id === this.selectedTableId) || null;
  }

  get filteredDishes(): MenuItem[] {
    if (this.selectedCatId === 'ALL') return this.items;
    return this.items.filter(i => i.category_id === this.selectedCatId);
  }

  addToGuestCart(dish: MenuItem): void {
    const existing = this.guestCart.find(i => i.menu_item_id === dish.id);
    if (existing) {
      existing.quantity++;
      existing.total_price = existing.quantity * existing.unit_price;
    } else {
      this.guestCart.push({
        menu_item_id: dish.id,
        name: dish.name,
        quantity: 1,
        unit_price: dish.price,
        total_price: dish.price,
        is_veg: dish.is_veg,
        modifiers: []
      });
    }
  }

  getCartItemQty(dishId: string): number {
    const item = this.guestCart.find(i => i.menu_item_id === dishId);
    return item ? item.quantity : 0;
  }

  incrementDish(dish: MenuItem): void {
    this.addToGuestCart(dish);
  }

  decrementDish(dishId: string): void {
    const item = this.guestCart.find(i => i.menu_item_id === dishId);
    if (item) {
      this.updateQty(item, -1);
    }
  }

  get totalGuestItemCount(): number {
    return this.guestCart.reduce((sum, item) => sum + item.quantity, 0);
  }

  updateQty(item: OrderItem, delta: number): void {
    item.quantity += delta;
    if (item.quantity <= 0) {
      this.guestCart = this.guestCart.filter(i => i !== item);
    } else {
      item.total_price = item.quantity * item.unit_price;
    }
  }

  get guestCartTotal(): number {
    return this.guestCart.reduce((sum, item) => sum + item.total_price, 0);
  }

  callWaiter(): void {
    if (!this.currentTable) return;
    this.orderService.submitGuestRequest(
      this.currentTable.id,
      this.currentTable.table_number,
      'CALL_WAITER',
      'Guest requested captain assistance'
    );
    this.toast.success(`Captain alerted! A waiter is on their way to Table ${this.currentTable.table_number}.`, 'Waiter Called');
  }

  requestBill(): void {
    if (!this.currentTable) return;
    this.orderService.submitGuestRequest(
      this.currentTable.id,
      this.currentTable.table_number,
      'REQUEST_BILL',
      'Guest requested printed bill and payment'
    );
    this.toast.info(`Bill requested for Table ${this.currentTable.table_number}! Cashier notified.`, 'Bill Requested');
  }

  async submitGuestOrder(): Promise<void> {
    if (this.isSubmitting) return;

    if (this.guestCart.length === 0 || !this.currentTable) {
      this.toast.warning('Please add at least one item to your cart.');
      return;
    }

    const now = Date.now();
    if (now - this.lastOrderTimestamp < 10000) {
      this.toast.warning('Your order was just submitted. Please wait 10 seconds before placing another order.', 'Please Wait');
      return;
    }

    // Sanity check: valid quantities & non-negative prices
    const invalidItem = this.guestCart.find(i => !i.quantity || i.quantity <= 0 || i.quantity > 50 || i.unit_price < 0);
    if (invalidItem) {
      this.toast.error('Invalid quantity or price detected in cart.', 'Order Error');
      return;
    }

    this.isSubmitting = true;
    const cleanNote = this.guestNotes?.trim();
    const itemsWithNotes: OrderItem[] = cleanNote
      ? this.guestCart.map((it, idx) => idx === 0 ? { ...it, notes: cleanNote } : it)
      : this.guestCart;

    try {
      await this.orderService.createOrder(
        this.currentTable.id,
        this.currentTable.table_number,
        'QR_ORDER',
        itemsWithNotes,
        this.guestName?.trim() || 'Self-Order Guest',
        this.guestPhone?.trim() || ''
      );

      this.lastOrderTimestamp = Date.now();
      this.guestCart = [];
      this.guestNotes = '';
      this.showCartReviewDrawer = false;
      this.orderPlacedSuccess = true;
      this.refreshActiveTableOrder();
      this.toast.success(`Thank you! Your order has been placed directly with the kitchen for Table ${this.currentTable.table_number}.`, 'Order Placed');
    } finally {
      this.isSubmitting = false;
    }
  }
}
