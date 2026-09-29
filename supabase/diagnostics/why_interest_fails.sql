-- ═══════════════════════════════════════════════════════════════════════════
--  Why does "I'm interested" fail? — read-only diagnostic
--
--  Paste into the Supabase SQL editor and run. It changes NOTHING: the test
--  "I'm interested" below is made as the creator and then rolled back.
--  Send back the table it returns (one row per check).
-- ═══════════════════════════════════════════════════════════════════════════
DROP TABLE IF EXISTS pg_temp.diag;
CREATE TEMP TABLE diag (check_name TEXT, result TEXT);

DO $$
DECLARE
  v_opp     UUID := 'c0edf6ea-b508-4ea2-912d-1e8e80d57f2f';   -- DORSYA London
  v_creator UUID := (SELECT id FROM profiles WHERE email = 'fijiblueee@gmail.com' LIMIT 1);
BEGIN
  INSERT INTO diag VALUES ('067 installed', CASE WHEN to_regclass('public.notification_failures') IS NULL THEN 'NO — run RUN_NEXT.sql' ELSE 'yes' END);
  INSERT INTO diag VALUES ('creator found', COALESCE(v_creator::text, 'NO'));

  -- The real thing, as the creator, then undone.
  BEGIN
    PERFORM set_config('request.jwt.claim.sub', v_creator::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_creator, 'role', 'authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    INSERT INTO opportunity_interests (opportunity_id, creator_id, status)
    VALUES (v_opp, v_creator, 'interested')
    ON CONFLICT (opportunity_id, creator_id) DO UPDATE SET status = 'interested', updated_at = now();
    RAISE EXCEPTION 'DIAG_OK';
  EXCEPTION WHEN others THEN
    EXECUTE 'RESET ROLE';
    INSERT INTO diag VALUES ('test interest',
      CASE WHEN SQLERRM = 'DIAG_OK' THEN 'WORKS (rolled back)' ELSE SQLSTATE || ' ' || SQLERRM END);
  END;
END $$;

INSERT INTO diag
SELECT 'trigger on opportunity_interests', tgname || ' → ' || tgfoid::regproc::text
  FROM pg_trigger WHERE tgrelid = 'opportunity_interests'::regclass AND NOT tgisinternal;

INSERT INTO diag
SELECT 'constraint ' || conrelid::regclass::text || '.' || conname, pg_get_constraintdef(oid)
  FROM pg_constraint
 WHERE conrelid IN ('notifications'::regclass, 'opportunity_interests'::regclass) AND contype = 'c';

DO $$ BEGIN
  IF to_regclass('public.notification_failures') IS NOT NULL THEN
    EXECUTE $q$INSERT INTO diag SELECT 'refused notification', created_at::text || ' ' || error
               FROM notification_failures ORDER BY id DESC LIMIT 5$q$;
  END IF;
END $$;

SELECT * FROM diag;
