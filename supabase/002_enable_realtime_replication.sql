-- ==============================================================================
-- RESTAURANT POS & ERP: MULTI-TERMINAL REALTIME REPLICATION & IDENTITY
-- Execute in Supabase Dashboard -> SQL Editor (https://supabase.com/dashboard)
-- This enables instantaneous cross-device sync between Waiter Phone, KDS Tablet,
-- and Cashier Counter POS.
-- ==============================================================================

-- 1. Ensure Full Replica Identity so UPDATE/DELETE events carry complete row state
ALTER TABLE IF EXISTS public.orders REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.kot_tickets REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.tables REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.table_guest_requests REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.menu_items REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.inventory_items REPLICA IDENTITY FULL;

-- 2. Add Tables to Supabase Realtime Publication
DO $$
BEGIN
  -- orders
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;

  -- kot_tickets
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'kot_tickets'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.kot_tickets;
  END IF;

  -- tables
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'tables'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tables;
  END IF;

  -- table_guest_requests
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'table_guest_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.table_guest_requests;
  END IF;

  -- menu_items (instant out-of-stock sync)
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'menu_items'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.menu_items;
  END IF;
END $$;

-- 3. Verify Publication Status
SELECT pubname, schemaname, tablename 
FROM pg_publication_tables 
WHERE pubname = 'supabase_realtime';
