-- ═══════════════════════════════════════════════════════════════════════════
--  066 — Every notification Signal sends is allowed to be saved (idempotent)
--
--  THE BUG. The live database carries a CHECK constraint on notifications.type
--  ("notifications_type_check") that no migration created and that doesn't
--  list every type Signal uses. So "I'm interested" failed with
--  'violates check constraint "notifications_type_check"' — the staff alert
--  it raises was refused, and took the creator's action down with it.
--
--  THE FIX. Replace it with one that allows every type Signal writes, plus
--  anything already stored (so no existing row can break it).
-- ═══════════════════════════════════════════════════════════════════════════
DO $$
DECLARE allowed TEXT;
BEGIN
  ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
  -- Only a TEXT column needs a list; the notif_type enum already constrains itself.
  IF (SELECT data_type FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'type') IN ('text', 'character varying') THEN
    SELECT string_agg(DISTINCT quote_literal(v), ', ') INTO allowed FROM (
      SELECT unnest(ARRAY['deal','payment','content','training','growth','negotiation','info','warning','success','ai',
                          'opportunity','deal_update','profile','message','support','system']) AS v
      UNION SELECT DISTINCT type::text FROM notifications WHERE type IS NOT NULL
    ) x;
    EXECUTE format('ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK (type IN (%s))', allowed);
  END IF;
END $$;

-- And the enum (where the column uses it) gains the types the app writes.
DO $$
DECLARE v TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notif_type') THEN
    FOREACH v IN ARRAY ARRAY['opportunity','deal_update','profile','message','support','system'] LOOP
      BEGIN
        EXECUTE format('ALTER TYPE notif_type ADD VALUE IF NOT EXISTS %L', v);
      EXCEPTION WHEN others THEN NULL;
      END;
    END LOOP;
  END IF;
END $$;
