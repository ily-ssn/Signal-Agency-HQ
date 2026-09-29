-- ═══════════════════════════════════════════════════════════════════════════
--  031 — Columns a creator must not read, and a feed they must not see
--        (idempotent — safe to re-run)
--
--  THREE FINDINGS FROM THE AUDIT, one root cause between the first two.
--
--  SEC-001. `opportunities.internal_notes`, `budget_total` and
--  `brand_approver_email` were readable by every signed-in creator. Read
--  back verbatim during testing, as an ordinary approved creator:
--
--      notes=[Brand will go to 25k, start at 12k] budget=25000.00
--      approver=cmo@brand.com
--
--  SEC-003. `campaign_creators.internal_notes` was readable by the creator
--  the row is about:
--
--      [she accepted 1500, brand budget 2500]
--
--  WHY BOTH. 009 sets ALTER DEFAULT PRIVILEGES ... GRANT SELECT ... TO
--  authenticated, so every table arrives fully readable and narrowing takes
--  an explicit REVOKE. 025 did exactly that for pending_registrations.
--  These two tables were never given the same treatment. An RLS policy
--  decides which ROWS you see; it cannot hide a COLUMN. Both tables had
--  correct policies and wide-open grants, which reads as safe and is not.
--
--  SEC-002. The opportunities read policy tested that the caller's ROLE is
--  'creator'. It never tested that they were APPROVED — so a pending or
--  declined account, holding a perfectly valid token, could read the whole
--  published feed through the API. The app shows them a "pending" screen;
--  the database did not agree with the app.
--
--  THE GRANTS ARE BUILT FROM THE CATALOG, not typed out. A hand-written
--  column list is a list that goes stale the next time a column is added —
--  and stale here means either a leak or a form that cannot save.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 0. THE TRAP THIS MIGRATION HAS TO AVOID ────────────────────────────────
--  Staff and creators are the SAME Postgres role: `authenticated`. Only RLS
--  tells them apart. So a column grant cannot be narrowed "for creators" —
--  narrowing it takes the column away from staff too. Worse, a column the
--  caller cannot read makes `select('*')` fail for EVERYONE, which is how
--  016/017 once stopped staff running the campaign flow at all.
--
--  025 solved this exact shape: revoke on the TABLE, and give staff a
--  SECURITY DEFINER view that checks is_agency_staff() itself. That pattern
--  is repeated here, with one addition — a `security_invoker` view of the
--  safe columns for creators, so the creator-facing code keeps its simple
--  `select('*')` and RLS still decides which rows it returns.

-- ── 1. opportunities: everything except the three confidential columns ──────
DO $$
DECLARE cols TEXT;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'opportunities'
     AND column_name NOT IN ('internal_notes', 'budget_total', 'brand_approver_email');

  REVOKE SELECT ON opportunities FROM authenticated;
  EXECUTE format('GRANT SELECT (%s) ON opportunities TO authenticated', cols);

  -- INSERT and UPDATE are deliberately left alone. Only staff and brand
  -- members can write an opportunity at all (the policies say so), and
  -- narrowing the write grant here would stop a manager saving the internal
  -- note and the budget on their own brief.
END $$;

-- What a creator reads. `security_invoker` matters: without it a view runs as
-- its OWNER and quietly bypasses the row policies underneath, which would
-- turn a column fix into a row leak.
-- Dropped first: 063 appends columns, and a re-run of this file must be able
-- to recreate the original shape (the bundle then runs 063 again).
DROP VIEW IF EXISTS open_opportunities;
CREATE OR REPLACE VIEW open_opportunities WITH (security_invoker = true) AS
  SELECT
    id, brand_id, brand_name, title, description, platform, pay_min, pay_max,
    required_niche, required_tier, deadline, spots_available, spots_taken,
    created_by, created_at, updated_at, currency, created_by_role,
    created_on_behalf_of_brand_id, status, visibility, published_at,
    campaign_start, campaign_end, category, campaign_type, compensation_type,
    deliverables_json, content_deadline, expected_live_date, location,
    usage_organic, usage_paid_media, usage_whitelisting, usage_raw_files,
    usage_editing, usage_duration, usage_territory,
    exclusivity_category, exclusivity_duration, exclusivity_territory,
    stage, objective, target_audience, target_market, product_service,
    required_messages, prohibited_claims, reporting_expected,
    brand_approver_name, cancelled_reason
  FROM opportunities;

GRANT SELECT ON open_opportunities TO authenticated;

-- What staff read: the whole row, with the staff check inside the view.
CREATE OR REPLACE VIEW staff_campaigns AS
  SELECT * FROM opportunities WHERE is_agency_staff();

GRANT SELECT ON staff_campaigns TO authenticated;

-- ── 2. campaign_creators: the deal, without Signal's notes on it ────────────
-- The UPDATE grant here is already narrow (016/017) and deliberately left
-- alone; it was only SELECT that was wide.
DO $$
DECLARE cols TEXT;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'campaign_creators'
     AND column_name <> 'internal_notes';

  REVOKE SELECT ON campaign_creators FROM authenticated;
  EXECUTE format('GRANT SELECT (%s) ON campaign_creators TO authenticated', cols);
END $$;

CREATE OR REPLACE VIEW staff_campaign_creators AS
  SELECT * FROM campaign_creators WHERE is_agency_staff();

GRANT SELECT ON staff_campaign_creators TO authenticated;

-- `commission_pct` stays readable ON PURPOSE. A creator seeing Signal's cut
-- of their own fee is a transparency decision, not an oversight, and the rate
-- is frozen on the deal at selection so there is nothing to renegotiate by
-- reading it. Noted here so the next person does not "fix" it by accident.

-- ── 3. Being approved is a database rule, not a screen ──────────────────────
CREATE OR REPLACE FUNCTION is_approved_creator()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
     WHERE id = auth.uid()
       AND role = 'creator'
       AND approval_status = 'approved'
  );
$$;

REVOKE ALL ON FUNCTION is_approved_creator() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_approved_creator() TO authenticated, anon;

DROP POLICY IF EXISTS "opportunities: creator read visible" ON opportunities;
CREATE POLICY "opportunities: creator read visible" ON opportunities
  FOR SELECT TO authenticated
  USING (
    is_approved_creator()
    AND status = 'published'
    AND (
      visibility IN ('roster', 'matched')
      OR (visibility = 'invited' AND EXISTS (
            SELECT 1 FROM opportunity_invitations i
             WHERE i.opportunity_id = opportunities.id
               AND i.creator_id = auth.uid()))
    )
  );

-- ── 4. Prove it, rather than assume it ──────────────────────────────────────
DO $$
DECLARE leaked TEXT[];
BEGIN
  SELECT array_agg(t || '.' || c) INTO leaked FROM (
    VALUES ('opportunities','internal_notes'), ('opportunities','budget_total'),
           ('opportunities','brand_approver_email'), ('campaign_creators','internal_notes')
  ) AS v(t, c)
  WHERE has_column_privilege('authenticated', t, c, 'SELECT');

  IF leaked IS NOT NULL THEN
    RAISE EXCEPTION 'Still readable by every creator: %', leaked;
  END IF;

  -- And the other direction: a revoke that took too much is a product that
  -- stops working, so check the columns creators genuinely need.
  IF NOT has_column_privilege('authenticated', 'opportunities', 'title', 'SELECT')
     OR NOT has_column_privilege('authenticated', 'opportunities', 'pay_min', 'SELECT')
     OR NOT has_column_privilege('authenticated', 'campaign_creators', 'fee_pence', 'SELECT')
  THEN
    RAISE EXCEPTION 'The revoke went too far — creators can no longer read their own work.';
  END IF;

  -- Staff must still be able to write a brief's internal note and budget.
  -- Taking that away would be a quieter outage than the leak it fixed.
  IF NOT has_column_privilege('authenticated', 'opportunities', 'internal_notes', 'UPDATE')
     OR NOT has_column_privilege('authenticated', 'opportunities', 'budget_total', 'INSERT')
  THEN
    RAISE EXCEPTION 'Staff can no longer save a brief — the write grants were narrowed too.';
  END IF;

  -- And the staff views have to exist, or the manager screens go blank.
  IF to_regclass('public.staff_campaigns') IS NULL
     OR to_regclass('public.staff_campaign_creators') IS NULL
     OR to_regclass('public.open_opportunities') IS NULL
  THEN
    RAISE EXCEPTION 'A view this migration depends on was not created.';
  END IF;

  RAISE NOTICE 'confidential columns are staff-only; the feed is approved-creators-only';
END $$;
