-- ═══════════════════════════════════════════════════════════════════════════
--  053 — A warm welcome, a to-do list, and one calendar (idempotent)
--
--  1. WELCOME ONCE PER ACCOUNT. It was remembered in localStorage, so every
--     new browser showed it again. profiles.welcomed_at records it on the
--     account. When an account stops being approved (application reset or
--     deleted), it is cleared, so a returning creator is welcomed again.
--     Existing approved accounts are marked welcomed: they have seen the old
--     one, and this must not greet the whole team again tomorrow.
--
--  2. WHO WELCOMES THEM: the manager who approved the application
--     (pending_registrations.reviewed_by, set by approve_application). Name,
--     photo and title only.
--
--  3. CAMPAIGNS A CREATOR IS ON ARE VISIBLE TO THEM. A campaign created from
--     an agreed Deal Card is 'private', and the creator read policy only
--     allowed published roster/matched/invited campaigns, so the creator's
--     own campaign — and its dates — silently vanished from their pages.
--
--  4. PERSONAL TO-DOS: a few lines anyone can add for themselves, on the
--     account (not the device). The rest of the to-do list is DERIVED from
--     real dates, so it cannot drift from the work.
--
--  5. ONE CALENDAR: signal_calendar(from, to, creator) — every dated thing
--     that books a creator: campaign windows, content deadlines, go-live
--     dates, booked and planned Slots, proposed Deal Card deadlines, and (for
--     staff) payouts due. Creators get their own; staff get everyone's.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Welcome, once per account ─────────────────────────────────────────────
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS welcomed_at TIMESTAMPTZ;

DO $$
BEGIN
  -- Only on the run that adds the column: afterwards NULL means "not yet".
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE welcomed_at IS NOT NULL) THEN
    UPDATE profiles SET welcomed_at = now()
     WHERE approval_status = 'approved' OR role IN ('owner', 'admin', 'ops');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION mark_welcomed()
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE profiles SET welcomed_at = now() WHERE id = auth.uid() AND welcomed_at IS NULL;
$$;
REVOKE ALL ON FUNCTION mark_welcomed() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION mark_welcomed() TO authenticated;

-- Leaving 'approved' (a reset, a deleted application) means the next
-- approval is a new beginning, and gets a welcome.
CREATE OR REPLACE FUNCTION clear_welcome_on_unapprove()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.approval_status = 'approved' AND NEW.approval_status IS DISTINCT FROM 'approved' THEN
    NEW.welcomed_at := NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS profiles_clear_welcome ON profiles;
CREATE TRIGGER profiles_clear_welcome BEFORE UPDATE OF approval_status ON profiles
  FOR EACH ROW EXECUTE FUNCTION clear_welcome_on_unapprove();

-- ── 2. Who welcomes them ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION my_welcome()
RETURNS TABLE (approver_name TEXT, approver_avatar TEXT, approver_title TEXT, approved_at TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT NULLIF(trim(s.full_name), ''), s.avatar_url,
         COALESCE(NULLIF(trim(s.staff_title), ''), 'Manager'), r.reviewed_at
    FROM pending_registrations r
    JOIN profiles s ON s.id = r.reviewed_by AND s.role IN ('owner', 'admin', 'ops')
   WHERE r.user_id = auth.uid() AND r.status = 'approved'
   LIMIT 1;
$$;
REVOKE ALL ON FUNCTION my_welcome() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION my_welcome() TO authenticated;

-- ── 3. A creator can read the campaigns they are on ──────────────────────────
-- A SECURITY DEFINER check, so this policy does not recurse through
-- campaign_creators' own policies.
CREATE OR REPLACE FUNCTION is_on_campaign(p_opportunity UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM campaign_creators cc
                  WHERE cc.opportunity_id = p_opportunity AND cc.creator_id = auth.uid()
                    AND cc.state NOT IN ('shortlisted', 'declined_by_brand'));
$$;
REVOKE ALL ON FUNCTION is_on_campaign(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION is_on_campaign(UUID) TO authenticated;

DROP POLICY IF EXISTS "opportunities: creator on campaign" ON opportunities;
CREATE POLICY "opportunities: creator on campaign" ON opportunities
  FOR SELECT TO authenticated USING (is_on_campaign(id));

-- ── 4. Personal to-dos ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS todos (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  body       TEXT        NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 200),
  due_on     DATE,
  done_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS todos_user_idx ON todos (user_id, done_at, due_on);
ALTER TABLE todos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "todos: own" ON todos;
CREATE POLICY "todos: own" ON todos FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
REVOKE ALL ON todos FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON todos TO authenticated;

-- ── 5. One calendar ──────────────────────────────────────────────────────────
-- kind: campaign (a window), content_due, goes_live, slot_booked, slot_planned,
--       proposal (a Deal Card deadline not yet agreed), payout_due (staff only)
-- booked: whether the day is spoken for — what "don't book them then" reads.
CREATE OR REPLACE FUNCTION signal_calendar(p_from DATE, p_to DATE, p_creator UUID DEFAULT NULL)
RETURNS TABLE (kind TEXT, starts_on DATE, ends_on DATE, creator_id UUID, creator_name TEXT,
               title TEXT, detail TEXT, booked BOOLEAN, page TEXT, ref_id UUID)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  staff BOOLEAN := is_agency_staff();
  who   UUID := CASE WHEN is_agency_staff() THEN p_creator ELSE auth.uid() END;
  cpage TEXT := CASE WHEN is_agency_staff() THEN 'campaigns' ELSE 'deals' END;
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  IF p_to < p_from OR p_to - p_from > 400 THEN
    RAISE EXCEPTION 'Ask for at most a year at a time.';
  END IF;

  -- Campaigns the creator is actually on.
  RETURN QUERY
  WITH live AS (
    SELECT cc.id, cc.creator_id, p.full_name, o.title, o.brand_name, o.campaign_start, o.campaign_end,
           cc.content_deadline, cc.live_date, cc.state
      FROM campaign_creators cc
      JOIN opportunities o ON o.id = cc.opportunity_id
      JOIN profiles p ON p.id = cc.creator_id
     WHERE cc.state IN ('selected', 'in_production', 'delivered', 'live')
       AND (who IS NULL OR cc.creator_id = who)
  )
  SELECT 'campaign', l.campaign_start, l.campaign_end, l.creator_id, l.full_name,
         l.brand_name || ' — ' || l.title, 'On campaign', true, cpage, l.id
    FROM live l
   WHERE l.campaign_start IS NOT NULL AND l.campaign_end IS NOT NULL
     AND l.campaign_start <= p_to AND l.campaign_end >= p_from
  UNION ALL
  SELECT 'content_due', l.content_deadline, l.content_deadline, l.creator_id, l.full_name,
         l.brand_name || ' — ' || l.title,
         CASE WHEN l.state IN ('delivered', 'live') THEN 'Content delivered' ELSE 'Content due' END,
         true, cpage, l.id
    FROM live l WHERE l.content_deadline BETWEEN p_from AND p_to
  UNION ALL
  SELECT 'goes_live', l.live_date, l.live_date, l.creator_id, l.full_name,
         l.brand_name || ' — ' || l.title, 'Goes live', true, cpage, l.id
    FROM live l WHERE l.live_date BETWEEN p_from AND p_to;

  -- Slots: booked ones book the day; planned ones are the creator's own plan.
  RETURN QUERY
  SELECT CASE WHEN s.status = 'booked' THEN 'slot_booked' ELSE 'slot_planned' END,
         s.goes_live_on, s.goes_live_on, s.creator_id, p.full_name, s.concept,
         CASE s.status WHEN 'booked' THEN 'Booked slot' WHEN 'planned' THEN 'Open slot' ELSE 'Posted' END,
         s.status = 'booked', CASE WHEN staff THEN 'slot-inventory' ELSE 'slots' END, s.id
    FROM content_slots s JOIN profiles p ON p.id = s.creator_id
   WHERE s.status IN ('planned', 'booked', 'posted')
     AND s.goes_live_on BETWEEN p_from AND p_to
     AND (who IS NULL OR s.creator_id = who);

  -- Deal Cards still being agreed: a date on the table, not yet a booking.
  RETURN QUERY
  SELECT 'proposal', (c.terms->>'deadline')::date, (c.terms->>'deadline')::date, c.creator_id, p.full_name,
         c.brand_company || ' — ' || c.title, 'Proposed deadline', false,
         CASE WHEN staff THEN 'deal-cards' ELSE 'proposals' END, c.id
    FROM deal_cards c JOIN profiles p ON p.id = c.creator_id
   WHERE c.status IN ('proposed', 'countered')
     AND (c.terms->>'deadline') ~ '^\d{4}-\d{2}-\d{2}$'
     AND (c.terms->>'deadline')::date BETWEEN p_from AND p_to
     AND (who IS NULL OR c.creator_id = who);

  -- Payouts due: staff only, and only where the money layer (022) exists.
  IF staff AND to_regclass('public.creator_payouts') IS NOT NULL THEN
    RETURN QUERY EXECUTE
      'SELECT ''payout_due''::text, cp.due_on, cp.due_on, cp.creator_id, p.full_name,
              ''Payout'', ''Payout due'', false, ''payouts''::text, cp.id
         FROM creator_payouts cp JOIN profiles p ON p.id = cp.creator_id
        WHERE cp.status IN (''owed'', ''scheduled'', ''failed'')
          AND cp.due_on BETWEEN $1 AND $2
          AND ($3 IS NULL OR cp.creator_id = $3)'
      USING p_from, p_to, who;
  END IF;
END $$;
REVOKE ALL ON FUNCTION signal_calendar(DATE, DATE, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION signal_calendar(DATE, DATE, UUID) TO authenticated;
