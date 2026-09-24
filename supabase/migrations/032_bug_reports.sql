-- ═══════════════════════════════════════════════════════════════════════════
--  032 — Bug reports, and a way to file one from inside a crash
--        (idempotent — safe to re-run)
--
--  WHY. A creator who hits a fault currently sees the fault: the error
--  boundary printed `err.message` on screen, so a database refusal, a column
--  name or a stack frame was shown to the person least able to do anything
--  with it and most likely to be alarmed by it. Meanwhile nobody at Signal
--  finds out at all unless that creator happens to say something.
--
--  Both halves are wrong and this fixes the second: somewhere for the report
--  to go, and everyone who can act on it told.
--
--  ANYONE CAN FILE ONE, INCLUDING A SIGNED-OUT VISITOR, because the public
--  site can break too and the person sitting in front of it is the only
--  witness. That is a spam surface, so: no SELECT for anybody but staff, a
--  bounded payload, and the whole thing goes through one SECURITY DEFINER
--  function rather than a writable table.
--
--  A REPORT IS NOT A NOTIFICATION. The report holds the stack and the log;
--  the notification is the nudge that one exists. Staff get one each, which
--  is what "notify every admin" means.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS bug_reports (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- NULL for a signed-out visitor. Not a foreign key to profiles on purpose:
  -- deleting an account must not delete the evidence of what it hit.
  user_id         UUID,
  user_email      TEXT,
  user_role       TEXT,
  -- 'crash'    the app threw and the screen was replaced
  -- 'error'    something failed but the app carried on
  -- 'feedback' a person pressed the button on purpose
  kind            TEXT NOT NULL DEFAULT 'crash',
  message         TEXT NOT NULL,
  stack           TEXT,
  component_stack TEXT,
  url             TEXT,
  user_agent      TEXT,
  -- What the person typed, if anything. Their words, kept separate from the
  -- machine's.
  note            TEXT,
  context         JSONB NOT NULL DEFAULT '{}'::jsonb,
  status          TEXT NOT NULL DEFAULT 'new',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  seen_at         TIMESTAMPTZ,
  resolved_at     TIMESTAMPTZ,
  resolved_by     UUID REFERENCES profiles(id) ON DELETE SET NULL,
  resolution      TEXT
);

DO $$ BEGIN
  ALTER TABLE bug_reports ADD CONSTRAINT bug_reports_kind_ck
    CHECK (kind IN ('crash', 'error', 'feedback'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE bug_reports ADD CONSTRAINT bug_reports_status_ck
    CHECK (status IN ('new', 'seen', 'resolved', 'wont_fix'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS bug_reports_new_idx ON bug_reports (created_at DESC)
  WHERE status IN ('new', 'seen');

ALTER TABLE bug_reports ENABLE ROW LEVEL SECURITY;

-- Staff only, for everything. There is no "read your own": a report can carry
-- another person's email from a shared device, and nobody outside Signal has
-- a reason to read the log.
DROP POLICY IF EXISTS "bugs: staff all" ON bug_reports;
CREATE POLICY "bugs: staff all" ON bug_reports
  FOR ALL TO authenticated
  USING (is_agency_staff())
  WITH CHECK (is_agency_staff());

-- 009 grants every new table to `authenticated` by default, which would let a
-- creator read every report. Narrow it: the write happens through the
-- function below, which is SECURITY DEFINER and needs no grant at all.
REVOKE ALL ON bug_reports FROM authenticated, anon;
GRANT SELECT, UPDATE ON bug_reports TO authenticated;  -- policy still applies

/**
 * File a report, and tell everyone who can act on it.
 *
 * SECURITY DEFINER because the caller may be a signed-out visitor with no
 * rights to anything, and because writing a notification per staff member is
 * not something a creator should be able to do directly.
 */
CREATE OR REPLACE FUNCTION report_bug(
  p_kind            TEXT,
  p_message         TEXT,
  p_stack           TEXT DEFAULT NULL,
  p_component_stack TEXT DEFAULT NULL,
  p_url             TEXT DEFAULT NULL,
  p_user_agent      TEXT DEFAULT NULL,
  p_note            TEXT DEFAULT NULL,
  p_context         JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id    UUID;
  v_email TEXT;
  v_role  TEXT;
  v_who   TEXT;
  v_kind  TEXT := COALESCE(NULLIF(trim(p_kind), ''), 'crash');
  v_recent INT;
BEGIN
  IF v_kind NOT IN ('crash', 'error', 'feedback') THEN v_kind := 'crash'; END IF;

  IF auth.uid() IS NOT NULL THEN
    SELECT email, role::text INTO v_email, v_role FROM profiles WHERE id = auth.uid();
  END IF;

  -- A crash loop can fire this on every render. One report is evidence; two
  -- hundred is a denial of service against our own notifications.
  SELECT count(*) INTO v_recent
    FROM bug_reports
   WHERE created_at > NOW() - INTERVAL '5 minutes'
     AND (
       (auth.uid() IS NOT NULL AND user_id = auth.uid())
       OR (auth.uid() IS NULL AND user_id IS NULL AND message = left(COALESCE(p_message, ''), 2000))
     );
  IF v_recent >= 5 THEN
    RETURN NULL;
  END IF;

  INSERT INTO bug_reports (
    user_id, user_email, user_role, kind, message, stack, component_stack,
    url, user_agent, note, context
  )
  VALUES (
    auth.uid(), v_email, v_role, v_kind,
    -- Bounded: a stack can be enormous and a report is not a log drain.
    left(COALESCE(NULLIF(trim(p_message), ''), 'No message'), 2000),
    left(p_stack, 8000), left(p_component_stack, 8000),
    left(p_url, 500), left(p_user_agent, 500), left(p_note, 4000),
    COALESCE(p_context, '{}'::jsonb)
  )
  RETURNING id INTO v_id;

  v_who := COALESCE(NULLIF(v_email, ''), 'Someone signed out');

  -- One per staff member. `notify_staff` is not a thing that exists, so this
  -- is written plainly rather than through a helper that hides the fan-out.
  INSERT INTO notifications (user_id, title, message, type, subtype, priority, action_label, action_page, metadata)
  SELECT
    p.id,
    CASE v_kind
      WHEN 'feedback' THEN 'Feedback from a creator'
      WHEN 'error'    THEN 'Something failed for a creator'
      ELSE 'Signal crashed for a creator'
    END,
    v_who || ' — ' || left(COALESCE(p_message, ''), 160),
    'warning'::notif_type,
    'bug_report',
    CASE WHEN v_kind = 'crash' THEN 'urgent'::priority_level ELSE 'high'::priority_level END,
    'Read the report',
    'bugs',
    jsonb_build_object('bug_report_id', v_id, 'kind', v_kind)
  FROM profiles p
  WHERE p.role IN ('owner', 'admin', 'ops');

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION report_bug(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION report_bug(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated, anon;

/** Staff: mark a report seen, resolved, or not worth fixing. */
CREATE OR REPLACE FUNCTION set_bug_status(p_id UUID, p_status TEXT, p_resolution TEXT DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can change a report.';
  END IF;
  IF p_status NOT IN ('new', 'seen', 'resolved', 'wont_fix') THEN
    RAISE EXCEPTION 'Unknown status: %', p_status;
  END IF;

  UPDATE bug_reports SET
    status      = p_status,
    seen_at     = COALESCE(seen_at, NOW()),
    resolved_at = CASE WHEN p_status IN ('resolved', 'wont_fix') THEN NOW() ELSE NULL END,
    resolved_by = CASE WHEN p_status IN ('resolved', 'wont_fix') THEN auth.uid() ELSE NULL END,
    resolution  = COALESCE(NULLIF(trim(p_resolution), ''), resolution)
  WHERE id = p_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION set_bug_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_bug_status(UUID, TEXT, TEXT) TO authenticated;

-- ── Prove it ────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.bug_reports') IS NULL THEN
    RAISE EXCEPTION 'bug_reports was not created.';
  END IF;
  -- A creator must not be able to read other people's reports. The policy
  -- says staff only; this checks the grant did not quietly stay wide.
  IF has_table_privilege('anon', 'bug_reports', 'SELECT') THEN
    RAISE EXCEPTION 'Signed-out visitors can read bug reports.';
  END IF;
  RAISE NOTICE 'bug reports: staff-only to read, anyone to file';
END $$;
