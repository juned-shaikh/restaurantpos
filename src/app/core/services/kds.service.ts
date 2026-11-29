import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { KotTicket, KitchenStation, KdsPerformanceMetric, KotStatus } from '../models/kds.model';
import { SoundService } from './sound.service';
import { SupabaseService } from './supabase.service';
import { TenantService } from './tenant.service';

@Injectable({
  providedIn: 'root'
})
export class KdsService {
  private get currentOrgId(): string {
    return this.tenantService?.currentOrg?.id || 'default';
  }

  private get currentBranchId(): string {
    return this.tenantService?.activeBranch?.id || 'branch-01';
  }

  private stationsSubject = new BehaviorSubject<KitchenStation[]>([
    {
      id: 'st-01',
      organization_id: 'org-default',
      branch_id: 'branch-01',
      name: 'Coffee & Beverage Bar',
      code: 'BAR',
      color_code: '#0284C7', // Sky Blue
      is_active: true
    },
    {
      id: 'st-02',
      organization_id: 'org-default',
      branch_id: 'branch-01',
      name: 'Hot Kitchen & Grill',
      code: 'GRILL',
      color_code: '#EA580C', // Orange
      is_active: true
    },
    {
      id: 'st-03',
      organization_id: 'org-default',
      branch_id: 'branch-01',
      name: 'Bakery & Dessert Section',
      code: 'BAKERY',
      color_code: '#9333EA', // Purple
      is_active: true
    }
  ]);

  private ticketsSubject = new BehaviorSubject<KotTicket[]>([]);

  stations$: Observable<KitchenStation[]> = this.stationsSubject.asObservable();
  tickets$: Observable<KotTicket[]> = this.ticketsSubject.asObservable();

  private get STORAGE_KEY_TICKETS(): string {
    return `orderrestro_kot_tickets_v1_${this.currentOrgId}`;
  }

  constructor(
    private soundService: SoundService,
    private supabaseService: SupabaseService,
    private tenantService: TenantService
  ) {
    this.initInitialState();
    this.initSupabaseSync();

    this.tenantService.currentOrg$.subscribe(org => {
      if (org?.id) {
        this.loadTicketsForOrg(org.id);
      }
    });
  }

  private initInitialState(): void {
    try {
      const saved = localStorage.getItem(this.STORAGE_KEY_TICKETS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          this.ticketsSubject.next(parsed);
          return;
        }
      }
    } catch (e) {}
    this.ticketsSubject.next([]);
  }

  private persistTicketsLocally(): void {
    try {
      localStorage.setItem(this.STORAGE_KEY_TICKETS, JSON.stringify(this.ticketsSubject.value));
    } catch (e) {}
  }

  private mapOrderToKotTicket(order: any): KotTicket {
    const rawItems = Array.isArray(order.items) ? order.items : [];
    const kitchenItems = rawItems.filter((i: any) => i.is_sent_to_kitchen !== false);
    const itemsToUse = kitchenItems.length > 0 ? kitchenItems : rawItems;

    // If order has multiple KOT rounds (kot_round > 1), only surface the latest round's items
    // as the active kitchen ticket so earlier already-ready/bumped rounds are not shown again.
    const maxRound = itemsToUse.reduce((max: number, i: any) => Math.max(max, Number(i.kot_round) || 1), 1);
    const roundItems = maxRound > 1
      ? itemsToUse.filter((i: any) => (Number(i.kot_round) || 1) === maxRound)
      : itemsToUse;
    const finalItems = roundItems.length > 0 ? roundItems : itemsToUse;
    const orderNum = order.order_number || String(order.id).slice(-4);
    const ticketId = maxRound > 1 ? `${order.id}-R${maxRound}` : order.id;
    const kotNum = maxRound > 1 ? `KOT-${orderNum}-R${maxRound}` : `KOT-${orderNum}`;

    let ticketStatus: KotStatus = 'PENDING';
    // 'IN_KITCHEN' and 'OPEN' are newly sent orders waiting in the "New" (PENDING) column
    // until the chef explicitly clicks Accept (which sets orders.status = 'ACCEPTED').
    if (order.status === 'ACCEPTED') ticketStatus = 'ACCEPTED';
    else if (order.status === 'PREPARING') ticketStatus = 'PREPARING';
    else if (order.status === 'READY') ticketStatus = 'READY';
    else if (order.status === 'SERVED' || order.status === 'SETTLED' || order.status === 'CANCELLED') ticketStatus = 'BUMPED';

    return {
      id: ticketId,
      organization_id: order.organization_id || this.currentOrgId,
      branch_id: order.branch_id || this.currentBranchId,
      order_id: order.id,
      order_number: orderNum,
      kot_number: kotNum,
      table_number: order.table_number || (order.order_type === 'TAKEAWAY' ? 'Takeaway' : 'Counter'),
      order_type: order.order_type || 'DINE_IN',
      status: ticketStatus,
      items: finalItems.map((it: any, idx: number) => ({
        id: it.id || `kot-item-${idx}`,
        kot_ticket_id: ticketId,
        order_item_id: it.id || `oi-${idx}`,
        menu_item_id: it.menu_item_id || '',
        name: it.name || 'Dish',
        quantity: Number(it.quantity) || 1,
        modifiers_summary: it.modifiers?.map((m: any) => m.name).join(', ') || it.modifiers_summary || '',
        is_struck_through: !!it.is_struck_through,
        notes: it.notes || '',
        created_at: order.created_at || new Date().toISOString()
      })),
      created_at: order.created_at || new Date().toISOString()
    };
  }

  async loadTicketsForOrg(orgId: string): Promise<void> {
    this.initInitialState();
    if (!this.supabaseService.client) return;

    try {
      // 1. Fetch active kitchen orders directly from Supabase 'orders' table
      const { data: ordersData, error: ordersErr } = await this.supabaseService
        .from('orders')
        .select('*')
        .eq('organization_id', orgId)
        .in('status', ['OPEN', 'IN_KITCHEN', 'ACCEPTED', 'PREPARING', 'READY'])
        .order('created_at', { ascending: false });

      if (!ordersErr && ordersData) {
        if ((this.tenantService.currentOrg?.id || this.currentOrgId) !== orgId) return;
        console.log(`☁️ [KdsService] Loaded ${ordersData.length} live kitchen orders from Supabase orders table.`);
        const orderTickets = ordersData.map((o: any) => this.mapOrderToKotTicket(o));
        const orderIds = new Set(orderTickets.map((t: any) => t.order_id || t.id));
        const remainingLocal = this.ticketsSubject.value.filter(
          (t: any) => (!t.organization_id || t.organization_id === orgId) && !orderIds.has(t.order_id) && !orderIds.has(t.id)
        );
        this.ticketsSubject.next([...orderTickets, ...remainingLocal]);
        this.persistTicketsLocally();
      }

      // 2. Also try fetching from kot_tickets if it exists (legacy / future schema)
      const { data: kotData, error: kotErr } = await this.supabaseService
        .from('kot_tickets')
        .select('*')
        .eq('organization_id', orgId)
        .neq('status', 'BUMPED')
        .order('created_at', { ascending: false });

      if (!kotErr && kotData && kotData.length > 0) {
        const existingIds = new Set(this.ticketsSubject.value.map(t => t.id));
        const newKot = kotData.filter((t: any) => !existingIds.has(t.id));
        if (newKot.length > 0) {
          this.ticketsSubject.next([...this.ticketsSubject.value, ...newKot]);
          this.persistTicketsLocally();
        }
      }
    } catch (e) {
      console.warn('⚠️ [KdsService] Notice loading kitchen tickets:', e);
    }
  }

  private async initSupabaseSync(): Promise<void> {
    try {
      const client = this.supabaseService.client;
      if (!client) {
        console.log('ℹ️ [KdsService] Supabase not connected. Operating in local mode.');
        return;
      }

      const orgId = this.tenantService.currentOrg?.id || this.currentOrgId;
      await this.loadTicketsForOrg(orgId);

      // Realtime subscription on 'orders' table (Cross-terminal Live Sync from Waiter to Chef!)
      this.supabaseService.subscribeToTableChanges('orders', (payload: any) => {
        const order = payload.new;
        if (!order) return;

        const currentOrg = this.tenantService.currentOrg?.id || this.currentOrgId;
        if (order.organization_id && order.organization_id !== currentOrg) {
          return;
        }

        if (payload.eventType === 'INSERT') {
          if (['IN_KITCHEN', 'ACCEPTED', 'PREPARING', 'READY', 'OPEN'].includes(order.status)) {
            const ticket = this.mapOrderToKotTicket(order);
            const exists = this.ticketsSubject.value.some(t => t.id === ticket.id || t.order_id === ticket.order_id);
            if (!exists) {
              console.log('⚡ [KDS Realtime] New live order received for kitchen:', order.order_number);
              this.ticketsSubject.next([ticket, ...this.ticketsSubject.value]);
              this.persistTicketsLocally();
              this.soundService.playNewKotChime();
            }
          }
        } else if (payload.eventType === 'UPDATE') {
          if (['SETTLED', 'CANCELLED', 'SERVED'].includes(order.status)) {
            // Remove bumped / served / settled order from kitchen Kanban
            this.ticketsSubject.next(this.ticketsSubject.value.filter(t => t.id !== order.id && t.order_id !== order.id));
            this.persistTicketsLocally();
          } else if (['IN_KITCHEN', 'PREPARING', 'READY', 'ACCEPTED'].includes(order.status)) {
            const updatedTicket = this.mapOrderToKotTicket(order);
            const orderTickets = this.ticketsSubject.value.filter(t => t.id === order.id || t.order_id === order.id);

            if (orderTickets.length > 0) {
              // Check if there are brand-new items not yet present on any ticket for this order
              const trackedItemIds = new Set<string>();
              orderTickets.forEach(t => t.items.forEach(it => trackedItemIds.add(it.order_item_id || it.id)));
              const brandNewItems = updatedTicket.items.filter(it => !trackedItemIds.has(it.order_item_id || it.id));

              const unfinishedIdx = this.ticketsSubject.value.findIndex(
                t => (t.id === order.id || t.order_id === order.id) &&
                  t.status !== 'READY' && t.status !== 'SERVED' && t.status !== 'BUMPED'
              );

              if (brandNewItems.length > 0 && unfinishedIdx < 0) {
                // Previous round is already READY/SERVED: spawn a separate PENDING ticket for ONLY the new items
                const roundNum = order.kot_count || (orderTickets.length + 1);
                const newRoundTicket: KotTicket = {
                  ...updatedTicket,
                  id: `${order.id}-R${roundNum}`,
                  kot_number: `KOT-${order.order_number}-R${roundNum}`,
                  status: 'PENDING',
                  items: brandNewItems.map(it => ({ ...it, kot_ticket_id: `${order.id}-R${roundNum}` }))
                };
                this.ticketsSubject.next([newRoundTicket, ...this.ticketsSubject.value]);
                this.soundService.playNewKotChime();
              } else {
                const targetIdx = unfinishedIdx >= 0
                  ? unfinishedIdx
                  : this.ticketsSubject.value.findIndex(t => t.id === order.id || t.order_id === order.id);
                const existingTicket = this.ticketsSubject.value[targetIdx];
                const statusRank: Record<string, number> = { PENDING: 0, ACCEPTED: 1, PREPARING: 2, READY: 3, SERVED: 4, BUMPED: 5 };
                const localRank = statusRank[existingTicket.status] ?? 0;
                const incomingRank = statusRank[updatedTicket.status] ?? 0;
                const mergedStatus = localRank >= incomingRank ? existingTicket.status : updatedTicket.status;
                const merged = {
                  ...updatedTicket,
                  id: existingTicket.id,
                  kot_number: existingTicket.kot_number,
                  items: brandNewItems.length > 0 ? [...existingTicket.items, ...brandNewItems] : existingTicket.items,
                  status: mergedStatus
                };
                const arr = [...this.ticketsSubject.value];
                arr[targetIdx] = merged;
                this.ticketsSubject.next(arr);
              }
            } else {
              this.ticketsSubject.next([updatedTicket, ...this.ticketsSubject.value]);
              this.soundService.playNewKotChime();
            }
            this.persistTicketsLocally();
          }
        } else if (payload.eventType === 'DELETE' && payload.old?.id) {
          this.ticketsSubject.next(this.ticketsSubject.value.filter(t => t.id !== payload.old.id && t.order_id !== payload.old.id));
          this.persistTicketsLocally();
        }
      });

      // Also listen to 'kot_tickets' in case it's created or used
      this.supabaseService.subscribeToTableChanges('kot_tickets', (payload: any) => {
        const ticket = payload.new as KotTicket;
        if (!ticket) return;

        const currentOrg = this.tenantService.currentOrg?.id || this.currentOrgId;
        if (currentOrg && ticket.organization_id && ticket.organization_id !== currentOrg) {
          return;
        }

        if (payload.eventType === 'INSERT') {
          if (!this.ticketsSubject.value.some(t => t.id === ticket.id)) {
            this.ticketsSubject.next([ticket, ...this.ticketsSubject.value]);
            this.persistTicketsLocally();
            this.soundService.playNewKotChime();
          }
        } else if (payload.eventType === 'UPDATE') {
          if (ticket.status === 'BUMPED') {
            this.ticketsSubject.next(this.ticketsSubject.value.filter(t => t.id !== ticket.id));
          } else {
            this.ticketsSubject.next(this.ticketsSubject.value.map(t => t.id === ticket.id ? { ...t, ...ticket } : t));
          }
          this.persistTicketsLocally();
        } else if (payload.eventType === 'DELETE' && payload.old?.id) {
          this.ticketsSubject.next(this.ticketsSubject.value.filter(t => t.id !== payload.old.id));
          this.persistTicketsLocally();
        }
      });
    } catch (err) {
      console.warn('⚠️ [KdsService] Supabase sync notice:', err);
    }
  }

  private async saveTicketToSupabase(ticket: KotTicket): Promise<void> {
    try {
      if (this.supabaseService.client) {
        await this.supabaseService.from('kot_tickets').upsert({
          id: ticket.id,
          organization_id: ticket.organization_id || this.currentOrgId,
          branch_id: ticket.branch_id || this.currentBranchId,
          order_id: ticket.order_id,
          order_number: ticket.order_number,
          kot_number: ticket.kot_number,
          kitchen_station_id: ticket.kitchen_station_id || 'st-01',
          kitchen_station_name: ticket.kitchen_station_name || '',
          table_number: ticket.table_number || 'Counter',
          order_type: ticket.order_type || 'DINE_IN',
          status: ticket.status,
          items: ticket.items,
          prep_started_at: ticket.prep_started_at || null,
          ready_at: ticket.ready_at || null,
          created_at: ticket.created_at || new Date().toISOString()
        });
      }
    } catch (e) {}
  }

  private async updateTicketInSupabase(ticketId: string, fields: Partial<KotTicket>): Promise<void> {
    try {
      if (this.supabaseService.client) {
        await this.supabaseService.from('kot_tickets').update(fields).eq('id', ticketId);
      }
    } catch (e) {}
  }

  private async updateOrderInSupabaseKitchen(orderId: string, status: string, items?: any[]): Promise<void> {
    const client = this.supabaseService.client;
    if (!client) return;
    try {
      const payload: any = { status };
      if (items) {
        payload.items = items;
      }
      await this.supabaseService.from('orders').update(payload).eq('id', orderId);
      console.log(`☁️ [KdsService] Updated order ${orderId} status to ${status} in Supabase orders.`);
    } catch (e) {}
  }

  get tickets(): KotTicket[] {
    return this.ticketsSubject.value;
  }

  createTicket(ticket: Omit<KotTicket, 'id' | 'created_at'>): void {
    const newTicket: KotTicket = {
      ...ticket,
      id: ticket.order_id || `kot-${Date.now()}`,
      organization_id: ticket.organization_id || this.currentOrgId,
      branch_id: ticket.branch_id || this.currentBranchId,
      created_at: new Date().toISOString()
    };
    
    // Check if an UNFINISHED ticket already exists for this order (e.g. Round 2 while still cooking).
    // If previous round is already READY / SERVED / BUMPED, create a separate ticket for ONLY the new items
    // so already-cooked dishes (e.g. Paneer Tikka) are not shown again to the chef.
    const existing = this.ticketsSubject.value;
    const idx = existing.findIndex(
      t => (t.id === newTicket.id || (t.order_id && t.order_id === newTicket.order_id)) &&
        t.status !== 'READY' && t.status !== 'SERVED' && t.status !== 'BUMPED'
    );
    if (idx >= 0) {
      // PRESERVE previous items and append newly ordered dishes (Round N KOT merge)
      const prevTicket = existing[idx];
      const existingItemIds = new Set(prevTicket.items.map(i => i.order_item_id || i.id));
      const newItemsToAppend = newTicket.items.filter(i => !existingItemIds.has(i.order_item_id || i.id));

      const mergedTicket: KotTicket = {
        ...prevTicket,
        ...newTicket,
        id: prevTicket.id,
        kot_number: newTicket.kot_number || prevTicket.kot_number,
        items: [...prevTicket.items, ...newItemsToAppend],
        status: newItemsToAppend.length > 0
          ? 'PENDING'
          : (prevTicket.status || 'PENDING')
      };

      const updated = [...existing];
      updated[idx] = mergedTicket;
      this.ticketsSubject.next(updated);
      this.persistTicketsLocally();
      this.saveTicketToSupabase(mergedTicket);
      this.soundService.playNewKotChime();
      return;
    } else {
      const hasAnyTicketForOrder = existing.some(t => t.id === newTicket.id || (t.order_id && t.order_id === newTicket.order_id));
      const finalTicket: KotTicket = hasAnyTicketForOrder
        ? {
            ...newTicket,
            id: ticket.kot_number || `${newTicket.id}-R${Date.now()}`
          }
        : newTicket;
      this.ticketsSubject.next([finalTicket, ...existing]);
      this.persistTicketsLocally();
      this.saveTicketToSupabase(finalTicket);
      this.soundService.playNewKotChime();
      return;
    }
  }

  toggleItemStrikeThrough(ticketId: string, itemId: string): void {
    let updatedTicket: KotTicket | undefined;
    const hasExactId = this.tickets.some(t => t.id === ticketId);
    const updated = this.tickets.map(t => {
      if (hasExactId ? t.id === ticketId : (t.id === ticketId || t.order_id === ticketId)) {
        updatedTicket = {
          ...t,
          items: t.items.map(item => item.id === itemId ? { ...item, is_struck_through: !item.is_struck_through } : item)
        };
        return updatedTicket;
      }
      return t;
    });
    this.ticketsSubject.next(updated);
    this.persistTicketsLocally();
    if (updatedTicket) {
      this.updateTicketInSupabase(ticketId, { items: updatedTicket.items });
      const targetOrderId = updatedTicket.order_id || updatedTicket.id;
      this.updateOrderInSupabaseKitchen(
        targetOrderId,
        updatedTicket.status === 'READY' ? 'READY'
        : updatedTicket.status === 'PREPARING' ? 'PREPARING'
        : updatedTicket.status === 'ACCEPTED' ? 'ACCEPTED'
        : 'IN_KITCHEN'
      );
    }
  }

  advanceTicketStatus(ticketId: string): void {
    let updatedFields: Partial<KotTicket> = {};
    let targetOrderId: string = ticketId;
    let targetItems: any[] | undefined;

    const hasExactId = this.tickets.some(t => t.id === ticketId);
    const updated = this.tickets.map(t => {
      if (hasExactId ? t.id === ticketId : (t.id === ticketId || t.order_id === ticketId)) {
        targetOrderId = t.order_id || t.id;
        targetItems = t.items;
        if (t.status === 'PENDING') {
          updatedFields = { status: 'ACCEPTED' as const };
          return { ...t, ...updatedFields };
        } else if (t.status === 'ACCEPTED') {
          updatedFields = { status: 'PREPARING' as const, prep_started_at: new Date().toISOString() };
          return { ...t, ...updatedFields };
        } else if (t.status === 'PREPARING') {
          updatedFields = { status: 'READY' as const, ready_at: new Date().toISOString() };
          return { ...t, ...updatedFields };
        } else if (t.status === 'READY') {
          updatedFields = { status: 'SERVED' as const, bumped_at: new Date().toISOString() };
          return { ...t, ...updatedFields };
        }
      }
      return t;
    });

    this.ticketsSubject.next(updated);
    this.persistTicketsLocally();

    if (Object.keys(updatedFields).length > 0) {
      const { bumped_at, ...dbFields } = updatedFields;
      this.updateTicketInSupabase(ticketId, dbFields);
      const dbStatus =
        updatedFields.status === 'READY' ? 'READY'
        : updatedFields.status === 'PREPARING' ? 'PREPARING'
        : updatedFields.status === 'ACCEPTED' ? 'ACCEPTED'
        : 'SERVED';
      this.updateOrderInSupabaseKitchen(targetOrderId, dbStatus);

      // ✅ FIX: Alert the waiter with a distinct sound when order is marked READY.
      // Previously no notification was fired at this transition point.
      if (updatedFields.status === 'READY') {
        this.soundService.playOrderReadyAlert();
        console.log(`🔔 [KDS] Order ${targetOrderId} is READY — waiter alert fired.`);
      }
    }
  }

  bumpTicket(ticketId: string): void {
    let targetOrderId = ticketId;
    const ticket = this.tickets.find(t => t.id === ticketId || t.order_id === ticketId);
    if (ticket) targetOrderId = ticket.order_id || ticket.id;

    const updated = this.tickets.map(t => (t.id === ticketId || t.order_id === ticketId) ? { ...t, status: 'BUMPED' as const, bumped_at: new Date().toISOString() } : t);
    this.ticketsSubject.next(updated.filter(t => t.status !== 'BUMPED'));
    this.persistTicketsLocally();

    this.updateTicketInSupabase(ticketId, { status: 'BUMPED' });
    this.updateOrderInSupabaseKitchen(targetOrderId, 'SERVED');
  }

  /**
   * Properly rejects a kitchen ticket (marks order CANCELLED instead of SERVED)
   */
  rejectTicket(ticketId: string, reason: string): void {
    const ticket = this.tickets.find(t => t.id === ticketId || t.order_id === ticketId);
    const targetOrderId = ticket?.order_id || ticketId;

    this.ticketsSubject.next(this.tickets.filter(t => t.id !== ticketId && t.order_id !== targetOrderId));
    this.persistTicketsLocally();

    this.updateTicketInSupabase(ticketId, { status: 'CANCELLED' });
    if (this.supabaseService.client) {
      this.supabaseService.from('orders')
        .update({ status: 'CANCELLED', special_notes: `KOT Rejected: ${reason}` })
        .eq('id', targetOrderId)
        .then()
        .catch();
    }
  }

  /**
   * Removes active KDS ticket when an unsettled table order is cleared/cancelled
   */
  cancelTicketForOrder(orderId: string): void {
    const hasTicket = this.tickets.some(t => t.order_id === orderId || t.id === orderId);
    if (!hasTicket) return;
    this.ticketsSubject.next(this.tickets.filter(t => t.order_id !== orderId && t.id !== orderId));
    this.persistTicketsLocally();
    this.updateTicketInSupabase(orderId, { status: 'CANCELLED' });
  }

  getStationPerformanceMetrics(): KdsPerformanceMetric[] {
    const currentTickets = this.ticketsSubject.value;
    const stations = this.stationsSubject.value;
    const now = Date.now();

    return stations.map(station => {
      const stationTickets = currentTickets.filter(t => 
        !station.id || station.id === 'ALL' || t.kitchen_station_id === station.id || t.kitchen_station_name === station.name
      );

      // Dynamically calculate actual prep durations from ticket timestamps
      const prepDurations: number[] = [];
      let lateCount = 0;

      for (const t of stationTickets) {
        const createdMs = new Date(t.created_at).getTime() || now;
        const elapsedMins = Math.max(0, Math.floor((now - createdMs) / 60000));

        if (t.ready_at && t.prep_started_at) {
          const readyMs = new Date(t.ready_at).getTime();
          const prepMs = new Date(t.prep_started_at).getTime();
          const duration = Math.max(1, Math.round((readyMs - prepMs) / 60000));
          prepDurations.push(duration);
        } else if (t.status === 'READY' || t.status === 'SERVED') {
          const readyMs = t.ready_at ? new Date(t.ready_at).getTime() : now;
          const duration = Math.max(1, Math.round((readyMs - createdMs) / 60000));
          prepDurations.push(duration);
        } else if (t.status === 'PENDING' || t.status === 'PREPARING') {
          if (elapsedMins > 20) {
            lateCount++;
          }
        }
      }

      let avgPrep = 0;
      let fastest = 0;
      let slowest = 0;

      if (prepDurations.length > 0) {
        const sum = prepDurations.reduce((a, b) => a + b, 0);
        avgPrep = Number((sum / prepDurations.length).toFixed(1));
        fastest = Math.min(...prepDurations);
        slowest = Math.max(...prepDurations);
      }

      return {
        station_name: station.name,
        total_kots: stationTickets.length,
        avg_prep_time_mins: avgPrep,
        fastest_ticket_mins: fastest,
        slowest_ticket_mins: slowest,
        late_tickets_count: lateCount
      };
    });
  }
}

