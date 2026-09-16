-- ═══════════════════════════════════════════════════════════════════════════
--  008 — Invite codes: lock the table, validate through functions
--        (idempotent — safe to re-run)
--
--  TWO PROBLEMS WITH THE ORIGINAL SETUP
--  ------------------------------------
--  supabase/invite_codes.sql created the table with no RLS and no policies:
--
--    * RLS OFF  → PostgREST exposes the table, so anyone could list every
--                 valid invite code and walk into the roster.
--    * RLS ON   → no policies exist, so nothing is readable and EVERY code
--                 fails validation, which is what you are seeing now.
--
--  Neither state is acceptable, and the client cannot tell the difference
--  between "wrong code" and "cannot read the table" — both surface as
--  "Invalid or already used invite code".
--
--  FIX
--  ---
--  The table is locked to staff only. Registration goes through two
--  SECURITY DEFINER functions that answer a yes/no question without ever
--  exposing the code list. Consuming a code is a single atomic UPDATE, so
--  two people racing on the same code cannot both win.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Table (created here too, in case invite_codes.sql was never run) ─────

CREATE TABLE IF NOT EXISTS invite_codes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code          TEXT UNIQUE NOT NULL,
  is_used       BOOLEAN NOT NULL DEFAULT FALSE,
  used_by_email TEXT,
  used_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Codes are compared upper-cased and trimmed; index that form so the lookup
-- inside the functions below stays exact.
CREATE UNIQUE INDEX IF NOT EXISTS invite_codes_code_upper_idx
  ON invite_codes (upper(btrim(code)));

-- ── 2. Lock the table down ──────────────────────────────────────────────────
-- No anon or authenticated access at all. Registration never touches the
-- table directly — it calls the functions in section 3, which are SECURITY
-- DEFINER and therefore work even with zero policies on the table.
--
-- The staff policy is a convenience for the Supabase dashboard and is only
-- created when 001 has been applied (it needs is_agency_staff()). This file
-- deliberately has NO other dependency, so it can be run on its own.

ALTER TABLE invite_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "invite_codes: staff read"   ON invite_codes;
DROP POLICY IF EXISTS "invite_codes: staff write"  ON invite_codes;
DROP POLICY IF EXISTS "invite_codes: staff manage" ON invite_codes;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'is_agency_staff') THEN
    CREATE POLICY "invite_codes: staff manage" ON invite_codes
      FOR ALL USING (is_agency_staff());
  ELSE
    RAISE NOTICE
      'is_agency_staff() not found (001 not applied) — skipping the staff policy. Invite validation still works via the functions below.';
  END IF;
END $$;

-- ── 3. The only two operations registration needs ───────────────────────────

-- Answers "is this code usable?" without revealing anything else.
CREATE OR REPLACE FUNCTION validate_invite_code(p_code TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
BEGIN
  IF p_code IS NULL OR btrim(p_code) = '' THEN
    RETURN 'invalid';
  END IF;

  SELECT is_used INTO rec
  FROM invite_codes
  WHERE upper(btrim(code)) = upper(btrim(p_code));

  IF NOT FOUND     THEN RETURN 'invalid'; END IF;
  IF rec.is_used   THEN RETURN 'used';    END IF;
  RETURN 'valid';
END; $$;

-- Claims a code atomically. Returns TRUE only for the caller that won it, so
-- two simultaneous registrations cannot consume the same code.
CREATE OR REPLACE FUNCTION consume_invite_code(p_code TEXT, p_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  claimed INT;
BEGIN
  IF p_code IS NULL OR btrim(p_code) = '' THEN
    RETURN FALSE;
  END IF;

  UPDATE invite_codes
  SET is_used = TRUE,
      used_by_email = p_email,
      used_at = NOW()
  WHERE upper(btrim(code)) = upper(btrim(p_code))
    AND is_used = FALSE;          -- the guard that makes this a race-safe claim

  GET DIAGNOSTICS claimed = ROW_COUNT;
  RETURN claimed = 1;
END; $$;

REVOKE ALL ON FUNCTION validate_invite_code(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION consume_invite_code(TEXT, TEXT) FROM PUBLIC;
-- Registration runs after Google/email sign-in, so the caller is authenticated.
GRANT EXECUTE ON FUNCTION validate_invite_code(TEXT)      TO authenticated;
GRANT EXECUTE ON FUNCTION consume_invite_code(TEXT, TEXT) TO authenticated;

-- ── 4. Seed the current batch of codes ──────────────────────────────────────

INSERT INTO invite_codes (code) VALUES
  ('SIGNAL-57EAA7924FA64FCFACFA2AB0EC8E1F0E'),
  ('SIGNAL-43A2902AB5264EE88C9B23E0723612A5'),
  ('SIGNAL-9B00CF1FB50F4D7681D530C58C43196D'),
  ('SIGNAL-7C9335A1C11C49848A15807ADE06258A'),
  ('SIGNAL-AB2F9F406DFF4DE69D79AB1FB894553D'),
  ('SIGNAL-C912B93FED6F4328B882A9E200DFA5C0'),
  ('SIGNAL-73CB39A597C246419D9DED4B447AB427'),
  ('SIGNAL-38877F19F31747718F6AA66FC057FA37'),
  ('SIGNAL-C682C0EA34414901B81066C023701480'),
  ('SIGNAL-7C73925E18F941FC9B4E2B149879D099')
ON CONFLICT (code) DO NOTHING;

-- ── 5. Self-test ────────────────────────────────────────────────────────────
-- Proves the exact path the app uses actually works, rather than just that
-- the rows were inserted.

SELECT
  'SIGNAL-57EAA7924FA64FCFACFA2AB0EC8E1F0E' AS test_code,
  validate_invite_code('SIGNAL-57EAA7924FA64FCFACFA2AB0EC8E1F0E')      AS exact,
  validate_invite_code('  signal-57eaa7924fa64fcfacfa2ab0ec8e1f0e  ')  AS lowercase_and_padded,
  validate_invite_code('SIGNAL-NOT-A-REAL-CODE')                       AS bogus_should_be_invalid;
-- Expect: valid | valid | invalid
-- Anything else (or an error) means this migration has not taken effect.

-- Confirm the app's caller can actually execute them
SELECT
  p.proname AS function_name,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_call
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('validate_invite_code', 'consume_invite_code');
-- Expect: both true. If a row is missing, the function was not created.

-- ── 6. Report ───────────────────────────────────────────────────────────────

SELECT code,
       CASE WHEN is_used THEN 'used by ' || COALESCE(used_by_email, 'someone')
            ELSE 'available' END AS status,
       created_at
FROM invite_codes
ORDER BY is_used, created_at;
