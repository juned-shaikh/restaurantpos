import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MenuService } from '../../core/services/menu.service';
import { OrderService } from '../../core/services/order.service';
import { TableService } from '../../core/services/table.service';
import { TenantService } from '../../core/services/tenant.service';
import { AuthService } from '../../core/services/auth.service';
import { MenuItem, MenuCategory } from '../../core/models/menu.model';
import { Order } from '../../core/models/order.model';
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

  selectedCatId: string = 'ALL';
  searchQuery: string = '';

  // Language Switcher (EN, HI)
  selectedLang: LangCode = 'EN';
  translations = {
    EN: {
      tableMenu: 'Digital Table Menu',
      allItems: 'All Items',
      viewOnlyNotice: 'Browse our menu — please place your order with our waiter.',
      searchPlaceholder: 'Search dishes...',
      runningBill: 'Running Table Bill',
      statusInKitchen: 'Sent to Kitchen',
      statusPreparing: 'Chef Preparing',
      statusReady: 'Ready to Serve'
    },
    HI: {
      tableMenu: 'डिजिटल टेबल मेन्यू',
      allItems: 'सभी व्यंजन',
      viewOnlyNotice: 'मेन्यू देखें — ऑर्डर देने के लिए कृपया हमारे वेटर को बताएं।',
      searchPlaceholder: 'व्यंजन खोजें...',
      runningBill: 'टेबल का कुल बिल',
      statusInKitchen: 'किचन में भेजा गया',
      statusPreparing: 'खाना बन रहा है',
      statusReady: 'परोसने के लिए तैयार'
    }
  };

  isDirectScan: boolean = false;

  constructor(
    public menuService: MenuService,
    public orderService: OrderService,
    public tableService: TableService,
    public tenantService: TenantService,
    public authService: AuthService,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.isDirectScan = window.innerWidth <= 768 || !this.authService.isAuthenticated;

    this.route.queryParams.subscribe(params => {
      const orgId = params['orgId'] || params['org'];
      if (orgId) {
        try {
          sessionStorage.setItem('orderrestro_qr_session_org_id', orgId);
        } catch (e) {}

        // For unauthenticated guests on QR menu, switch in-memory ONLY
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
    this.refreshActiveTableOrder();
  }

  get filteredDishes(): MenuItem[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.items.filter(i => {
      const matchCat = this.selectedCatId === 'ALL' || i.category_id === this.selectedCatId;
      const matchQuery = !q || i.name.toLowerCase().includes(q) || (i.description || '').toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }
}
