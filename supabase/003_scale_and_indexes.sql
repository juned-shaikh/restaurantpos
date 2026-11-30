-- ==============================================================================
-- 003_SCALE_AND_INDEXES.SQL
-- Multi-Tenant Performance Indexes & Schema Sync for 100+ Restaurants
-- Safe & Idempotent: Run in Supabase Dashboard -> SQL Editor
-- ==============================================================================

-- 1. Schema Sync: Portion Variants (Quarter / Half / Full) & Subscription/UPI Fields
ALTER TABLE IF EXISTS public.menu_items
  ADD COLUMN IF NOT EXISTS variants JSONB;

ALTER TABLE IF EXISTS public.organizations
  ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pending_renewal_utr TEXT,
  ADD COLUMN IF NOT EXISTS pending_renewal_plan TEXT,
  ADD COLUMN IF NOT EXISTS pending_renewal_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS pending_renewal_at TIMESTAMPTZ;

ALTER TABLE IF EXISTS public.branches
  ADD COLUMN IF NOT EXISTS upi_vpa TEXT;

-- 2. Composite Multi-Tenant Indexes (Prevents Full Table Scans Across 100+ Tenants)
-- Guarded with to_regclass() so optional modules never cause migration errors.

DO $$
BEGIN
  -- Orders: fast per-tenant active/recent order loading & P&L date filtering
  IF to_regclass('public.orders') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_orders_org_created
      ON public.orders (organization_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_org_status
      ON public.orders (organization_id, status);
    CREATE INDEX IF NOT EXISTS idx_orders_org_table
      ON public.orders (organization_id, table_id);
  END IF;

  -- KOT Tickets: fast KDS kitchen queue lookups
  IF to_regclass('public.kot_tickets') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_kot_org_status
      ON public.kot_tickets (organization_id, status);
    CREATE INDEX IF NOT EXISTS idx_kot_org_order
      ON public.kot_tickets (organization_id, order_id);
  END IF;

  -- Menu Categories & Items
  IF to_regclass('public.menu_categories') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_menu_categories_org_order
      ON public.menu_categories (organization_id, display_order);
  END IF;

  IF to_regclass('public.menu_items') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_menu_items_org_cat
      ON public.menu_items (organization_id, category_id);
    CREATE INDEX IF NOT EXISTS idx_menu_items_org_avail
      ON public.menu_items (organization_id, is_available);
  END IF;

  -- Floors & Tables
  IF to_regclass('public.floors') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_floors_org_order
      ON public.floors (organization_id, display_order);
  END IF;

  IF to_regclass('public.tables') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_tables_org_status
      ON public.tables (organization_id, status);
  END IF;

  -- Staff / Auth Users
  IF to_regclass('public.app_users') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_app_users_org_role
      ON public.app_users (organization_id, role);
    CREATE INDEX IF NOT EXISTS idx_app_users_email
      ON public.app_users (email);
  END IF;

  -- Accounting: Expenses & Cash Closings
  IF to_regclass('public.expenses') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_expenses_org_created
      ON public.expenses (organization_id, created_at DESC);
  END IF;

  IF to_regclass('public.cash_closings') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_cash_closings_org_created
      ON public.cash_closings (organization_id, created_at DESC);
  END IF;

  -- Inventory & Waste Logs
  IF to_regclass('public.inventory_items') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_inventory_org
      ON public.inventory_items (organization_id);
  END IF;

  IF to_regclass('public.waste_logs') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_waste_logs_org_created
      ON public.waste_logs (organization_id, created_at DESC);
  END IF;

  -- Guest Requests & Audit Logs
  IF to_regclass('public.guest_requests') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_guest_requests_org_status
      ON public.guest_requests (organization_id, status);
  END IF;

  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created
      ON public.audit_logs (organization_id, created_at DESC);
  END IF;
END $$;
