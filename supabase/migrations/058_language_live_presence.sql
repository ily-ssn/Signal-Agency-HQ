-- ═══════════════════════════════════════════════════════════════════════════
--  058 — Interface language + live presence (idempotent, additive)
--
--  1. profiles.ui_prefs may now also hold "lang": one of the twelve languages
--     the interface is translated into. Still nothing else can be stored.
--
--  2. Live presence over Supabase Realtime, on PRIVATE channels, so who is
--     where is pushed instantly instead of polled every minute, and the
--     database no longer takes a heartbeat write per person per minute:
--       staff-presence      the team: who is on which page/record, idle or
--                           active, and "just approved this" moments.
--                           Agency staff only.
--       typing:<creator id> "is typing…" in one creator's Support thread.
--                           Agency staff, and that creator — nobody else.
--     Realtime Authorization reads these policies on realtime.messages. The
--     old touch_presence RPC stays as the fallback when Realtime is down.
--     Skipped entirely on a database without the realtime schema (tests).
-- ═══════════════════════════════════════════════════════════════════════════
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_ui_prefs_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_ui_prefs_check CHECK (
  jsonb_typeof(ui_prefs) = 'object'
  AND (ui_prefs - 'accent' - 'font' - 'lang') = '{}'::jsonb
  AND (NOT ui_prefs ? 'accent' OR jsonb_typeof(ui_prefs->'accent') = 'null' OR (ui_prefs->>'accent') ~ '^#[0-9a-fA-F]{6}$')
  AND (NOT ui_prefs ? 'font' OR jsonb_typeof(ui_prefs->'font') = 'null' OR (ui_prefs->>'font') ~ '^[a-z0-9-]{2,24}$')
  AND (NOT ui_prefs ? 'lang' OR jsonb_typeof(ui_prefs->'lang') = 'null'
       OR (ui_prefs->>'lang') IN ('en','es','pt','fr','de','ar','hi','id','zh','ja','ko','nl'))
);
COMMENT ON COLUMN profiles.ui_prefs IS 'The person''s own dashboard settings: {"font": "<id>", "lang": "<code>"}.';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'realtime')
     OR to_regclass('realtime.messages') IS NULL THEN
    RAISE NOTICE '058: no realtime.messages here — live presence policies skipped';
    RETURN;
  END IF;

  EXECUTE 'DROP POLICY IF EXISTS signal_staff_presence_read ON realtime.messages';
  EXECUTE 'DROP POLICY IF EXISTS signal_staff_presence_write ON realtime.messages';
  EXECUTE 'DROP POLICY IF EXISTS signal_typing_read ON realtime.messages';
  EXECUTE 'DROP POLICY IF EXISTS signal_typing_write ON realtime.messages';

  EXECUTE $p$
    CREATE POLICY signal_staff_presence_read ON realtime.messages FOR SELECT TO authenticated
    USING (realtime.topic() = 'staff-presence' AND (SELECT public.is_agency_staff()))
  $p$;
  EXECUTE $p$
    CREATE POLICY signal_staff_presence_write ON realtime.messages FOR INSERT TO authenticated
    WITH CHECK (realtime.topic() = 'staff-presence' AND (SELECT public.is_agency_staff()))
  $p$;
  EXECUTE $p$
    CREATE POLICY signal_typing_read ON realtime.messages FOR SELECT TO authenticated
    USING (realtime.topic() LIKE 'typing:%' AND (
      (SELECT public.is_agency_staff())
      OR realtime.topic() = 'typing:' || (SELECT auth.uid())::text))
  $p$;
  EXECUTE $p$
    CREATE POLICY signal_typing_write ON realtime.messages FOR INSERT TO authenticated
    WITH CHECK (realtime.topic() LIKE 'typing:%' AND (
      (SELECT public.is_agency_staff())
      OR realtime.topic() = 'typing:' || (SELECT auth.uid())::text))
  $p$;
END $$;
