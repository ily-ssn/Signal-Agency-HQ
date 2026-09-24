-- ═══════════════════════════════════════════════════════════════════════════
--  Signal — every migration the live database has not had: 027 → 031.
--
--  Paste the whole file into the Supabase SQL editor and run it once.
--  Supabase runs a pasted script as ONE transaction, so if any part
--  fails nothing is applied and you are exactly where you started.
--  Every part is idempotent — running it twice is safe.
--
--  027  a declined creator can apply again
--  028  a creator with no application row can still be reviewed
--  029  staff can reopen or delete an application
--  030  an applicant can actually save their own application
--  031  confidential columns are staff-only; the feed is for approved
--       creators only   ← the three leaks from the QA audit
--
--  031 MUST be run before deploying the matching build: the app now
--  reads staff_campaigns and open_opportunities, which it creates.
-- ═══════════════════════════════════════════════════════════════════════════


-- ───────────────────────────────────────────────────────────── 027 ──
-- ═══════════════════════════════════════════════════════════════════════════
--  027 — A declined creator can apply again
--        (idempotent — safe to re-run)
--
--  THE CONTRADICTION. The decline email says, in Signal's own words:
--
--      "This is about fit right now, not about the quality of your work, and
--       it is not permanent — you're welcome to apply again as your channels
--       grow or your focus shifts."
--
--  The software did not allow it. A declined account landed on "Not approved
--  — reach out to our team" with no route forward, and approval_status could
--  not be changed by the person it described (007 refuses that, correctly).
--  So the only way back in was to email Shayne and have him edit a row by
--  hand. We were promising something the product could not do.
--
--  WHY A FUNCTION. The applicant genuinely must not set their own
--  approval_status — that is the hole 007 closed and it stays closed. This is
--  a narrow, checked exception: your own row, only from 'rejected', only back
--  to 'pending', and it keeps the history rather than erasing the decision.
--
--  NO COOLDOWN, DELIBERATELY. A creator who reapplies the same day with the
--  same thin application gets declined again in the ten seconds it takes to
--  read it, and the manager can see it is a repeat because the internal notes
--  and the previous review_notes are both still there. A timer would mostly
--  punish the honest case — somebody who was declined, went away, doubled
--  their following and came back.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE pending_registrations
  ADD COLUMN IF NOT EXISTS reapply_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_declined_at TIMESTAMPTZ;

COMMENT ON COLUMN pending_registrations.reapply_count IS
  'How many times this person has come back after a decline. Shown to the '
  'reviewer as context, never used to block automatically.';

-- ── The trigger has to know this transition is legitimate ─────────────────
--
-- reapply_to_signal is SECURITY DEFINER, which changes the EXECUTING role but
-- NOT auth.uid() — so prevent_self_privilege_escalation (007) still sees a
-- non-staff user changing their own approval_status, and refuses. My first
-- version of this migration was blocked by my own guard, which is the guard
-- doing its job.
--
-- Rather than smuggle a flag past it, the one legitimate self-transition is
-- named in the trigger itself: rejected -> pending. That is safe by
-- construction — `pending` grants nothing. It is the state every applicant
-- starts in, and it still takes a manager to move it to `approved`. Every
-- other self-change of role or approval_status is refused exactly as before.

CREATE OR REPLACE FUNCTION prevent_self_privilege_escalation()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Only constrain a user editing their OWN row who is not staff.
  IF auth.uid() IS NOT NULL
     AND NEW.id = auth.uid()
     AND NOT EXISTS (
       SELECT 1 FROM profiles
       WHERE id = auth.uid() AND role IN ('owner','admin','ops')
     )
  THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'You cannot change your own role.';
    END IF;
    IF NEW.approval_status IS DISTINCT FROM OLD.approval_status
       -- The single exception: reopening a declined application. Going back
       -- to the queue is not an escalation, and the decline email promises
       -- it in writing.
       AND NOT (OLD.approval_status = 'rejected' AND NEW.approval_status = 'pending')
    THEN
      RAISE EXCEPTION 'You cannot change your own approval status.';
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION reapply_to_signal()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status TEXT;
  v_reg    UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in first.';
  END IF;

  SELECT approval_status INTO v_status FROM profiles WHERE id = auth.uid();
  SELECT id INTO v_reg FROM pending_registrations WHERE user_id = auth.uid();

  -- EITHER side being declined counts.
  --
  -- The profile and the application can disagree — a status reset by hand
  -- touches one and not the other, and the result is a genuinely stuck
  -- account: the profile says pending so the form renders, the application
  -- says rejected so the own-update policy refuses every save, and the
  -- person gets a form that cannot be saved with no way out of it. Treating
  -- either as grounds to reopen makes this the button that unsticks it.
  IF v_status IS DISTINCT FROM 'rejected'
     AND NOT EXISTS (SELECT 1 FROM pending_registrations
                      WHERE id = v_reg AND status = 'rejected')
  THEN
    RAISE EXCEPTION 'Only a declined application can be reopened.';
  END IF;

  -- Guarded: the trigger permits rejected -> pending only, so do not touch a
  -- profile that is already pending.
  IF v_status = 'rejected' THEN
    UPDATE profiles SET approval_status = 'pending' WHERE id = auth.uid();
  END IF;
  IF v_reg IS NOT NULL THEN
    UPDATE pending_registrations SET
      status           = 'draft',
      reapply_count    = reapply_count + 1,
      last_declined_at = COALESCE(reviewed_at, NOW()),
      -- The previous decision stays in internal_notes as history. What is
      -- cleared is only what is SHOWN to the applicant, so they are not
      -- reading last time's decline while writing this time's application.
      review_notes     = NULL,
      info_requested   = NULL,
      info_requested_at = NULL,
      submitted_at     = NULL,
      internal_notes   = COALESCE(internal_notes || E'\n\n', '')
                         || to_char(NOW(), 'YYYY-MM-DD HH24:MI')
                         || ' — reopened by the applicant after a decline'
    WHERE id = v_reg;
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION reapply_to_signal() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION reapply_to_signal() TO authenticated;

-- These two are staff CONTEXT rather than secrets — an applicant plainly
-- knows they reapplied — so they are withheld for tidiness, not safety.
--
-- Worth knowing: 025 grants from the catalog minus a denylist of
-- ['internal_notes'], so re-running 025 AFTER this would hand these two back.
-- That is deliberately not defended against. internal_notes is the column
-- that actually matters and 025 always withholds it; building shared
-- denylist machinery to protect a counter would be more moving parts than
-- the thing it protects.
REVOKE SELECT (reapply_count, last_declined_at) ON pending_registrations FROM authenticated;

-- ───────────────────────────────────────────────────────────── 028 ──
-- ═══════════════════════════════════════════════════════════════════════════
--  028 — A creator with no application row can still be reviewed
--        (idempotent — safe to re-run)
--
--  THE DEFECT. Requesting more information failed with
--
--      invalid input syntax for type uuid: "profile-39b1bb75-…"
--
--  getPendingRegistrations synthesises a placeholder for any creator who has
--  a PROFILE but no pending_registrations row, so they still appear in the
--  queue rather than vanishing. The placeholder's id is `profile-<uuid>` —
--  deliberately not a real id, because there is no real row behind it. The
--  review panel then handed that straight to review_application, which wants
--  an application UUID.
--
--  So the queue showed somebody a manager could open, read and not decide on.
--
--  WHY THOSE ROWS EXIST AT ALL. RegistrationForm creates the application row
--  with `.catch(() => null)` — non-blocking, on the reasoning that the audit
--  row must not fail a registration. Reasonable, and it means any hiccup
--  leaves a creator with a profile and no application, permanently and
--  silently.
--
--  THE FIX. Rather than teach every decision function to accept a user id,
--  the missing row is MATERIALISED from the profile on demand. After that
--  there is one kind of application and one code path, and the data is
--  repaired rather than worked around.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION ensure_application_for_user(p_user UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
  p    profiles%ROWTYPE;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can do this.';
  END IF;

  SELECT id INTO v_id FROM pending_registrations WHERE user_id = p_user;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;

  SELECT * INTO p FROM profiles WHERE id = p_user;
  IF p.id IS NULL THEN RAISE EXCEPTION 'No such creator.'; END IF;

  -- Built from what the profile actually holds. Nothing is invented: a field
  -- the profile does not have stays NULL, and the manager sees "Not given"
  -- rather than a plausible-looking blank that was filled in by software.
  INSERT INTO pending_registrations (
    user_id, email, full_name, display_name, status, oauth_provider,
    bio, country, avatar_url, primary_niche, niches,
    instagram_handle, tiktok_handle, youtube_handle,
    instagram_followers, tiktok_followers, youtube_subscribers,
    created_at, submitted_at
  )
  VALUES (
    p.id, COALESCE(p.email, ''), COALESCE(p.full_name, 'Creator'), p.full_name,
    -- Mirrors where the ACCOUNT already is, so materialising cannot change
    -- anyone's standing: an approved creator's row is created approved.
    CASE p.approval_status
      WHEN 'approved' THEN 'approved'
      WHEN 'rejected' THEN 'rejected'
      ELSE 'pending'
    END,
    'email',
    p.bio, p.location, p.avatar_url, p.niche, p.niches,
    p.instagram_handle, p.tiktok_handle, p.youtube_handle,
    p.instagram_followers, p.tiktok_followers, p.youtube_subscribers,
    COALESCE(p.joined_at, NOW()), COALESCE(p.joined_at, NOW())
  )
  ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
  RETURNING id INTO v_id;

  UPDATE pending_registrations
     SET internal_notes = COALESCE(internal_notes || E'\n\n', '')
         || to_char(NOW(), 'YYYY-MM-DD HH24:MI')
         || ' — application record rebuilt from the profile; this creator '
         || 'registered without one being saved, so the fields below are '
         || 'what the profile holds rather than what they typed.'
   WHERE id = v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION ensure_application_for_user(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ensure_application_for_user(UUID) TO authenticated;

-- Repair the ones already out there, so the queue stops containing rows that
-- cannot be decided on. Runs as the migration owner, hence no staff check.
INSERT INTO pending_registrations (
  user_id, email, full_name, display_name, status, oauth_provider,
  bio, country, avatar_url, primary_niche, niches,
  instagram_handle, tiktok_handle, youtube_handle,
  instagram_followers, tiktok_followers, youtube_subscribers,
  created_at, submitted_at, internal_notes
)
SELECT
  p.id, COALESCE(p.email, ''), COALESCE(p.full_name, 'Creator'), p.full_name,
  CASE p.approval_status
    WHEN 'approved' THEN 'approved'
    WHEN 'rejected' THEN 'rejected'
    ELSE 'pending'
  END,
  'email',
  p.bio, p.location, p.avatar_url, p.niche, p.niches,
  p.instagram_handle, p.tiktok_handle, p.youtube_handle,
  p.instagram_followers, p.tiktok_followers, p.youtube_subscribers,
  COALESCE(p.joined_at, NOW()), COALESCE(p.joined_at, NOW()),
  to_char(NOW(), 'YYYY-MM-DD HH24:MI')
    || ' — application record rebuilt from the profile (backfill).'
FROM profiles p
WHERE p.role = 'creator'
  AND NOT EXISTS (SELECT 1 FROM pending_registrations r WHERE r.user_id = p.id)
  -- An email collision would abort the whole backfill, and one odd row is
  -- not worth failing a migration over. Those keep their placeholder and the
  -- on-demand function handles them when a manager opens one.
  AND NOT EXISTS (SELECT 1 FROM pending_registrations r WHERE r.email = p.email)
ON CONFLICT DO NOTHING;

-- ───────────────────────────────────────────────────────────── 029 ──
-- ═══════════════════════════════════════════════════════════════════════════
--  029 — Staff can put an application back in the queue, or remove it
--        (idempotent — safe to re-run)
--
--  WHY. A decided application cannot be edited by the person who submitted
--  it (023, correctly — you should not be able to rewrite an application
--  after it has been judged). 027 gave a DECLINED creator a way back. It did
--  not cover an APPROVED one, or the everyday case of a manager who simply
--  wants somebody to start again: a test account, a duplicate, an application
--  filled in wrongly, somebody who asked to redo it.
--
--  Until now the only route was editing rows by hand in the SQL editor, which
--  is how two accounts in testing ended up half-reset — profile saying one
--  thing and application saying another, which is its own stuck state.
--
--  TWO ACTIONS, because they are different intentions:
--
--    reset  — put it back to a draft they can edit and resubmit. The normal
--             one. Keeps every internal note, so the history of what was
--             decided and why survives.
--
--    delete — remove the application entirely. For a row that should not
--             exist at all: a test, a duplicate, a mistake. The PROFILE and
--             the account are untouched; they simply become someone with no
--             application, and the next thing they see is a blank one.
--
--  Reset is the one to reach for. Delete is offered because "this row should
--  never have existed" is a real situation and editing rows by hand is worse.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION staff_reset_application(p_user UUID, p_reason TEXT DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_reg UUID;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can reset an application.';
  END IF;

  SELECT id INTO v_reg FROM pending_registrations WHERE user_id = p_user;
  IF v_reg IS NULL THEN RAISE EXCEPTION 'That creator has no application.'; END IF;

  -- BOTH sides, together. Resetting one and not the other is exactly how an
  -- account becomes unusable: the profile decides whether the form renders,
  -- the application decides whether it can be saved, and a disagreement
  -- between them shows a form that refuses every write.
  UPDATE profiles SET approval_status = 'pending' WHERE id = p_user;

  UPDATE pending_registrations SET
    status            = 'draft',
    submitted_at      = NULL,
    -- Cleared because they are messages about a decision that no longer
    -- stands. The decision itself stays in internal_notes.
    review_notes      = NULL,
    info_requested    = NULL,
    info_requested_at = NULL,
    reviewed_at       = NULL,
    reviewed_by       = NULL,
    -- So a later approval copies the application onto the profile again
    -- rather than treating it as already activated (026).
    activated_at      = NULL,
    internal_notes    = COALESCE(internal_notes || E'\n\n', '')
                        || to_char(NOW(), 'YYYY-MM-DD HH24:MI')
                        || ' — reset to a draft by staff'
                        || COALESCE(': ' || NULLIF(trim(p_reason), ''), '')
  WHERE id = v_reg;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION staff_reset_application(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_reset_application(UUID, TEXT) TO authenticated;


CREATE OR REPLACE FUNCTION staff_delete_application(p_user UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can delete an application.';
  END IF;

  -- The account survives. Deleting the profile would orphan campaigns,
  -- payouts and content that reference it, and none of that is what
  -- "remove this application" means.
  UPDATE profiles SET approval_status = 'pending' WHERE id = p_user;

  DELETE FROM pending_registrations WHERE user_id = p_user;
  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION staff_delete_application(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_delete_application(UUID) TO authenticated;

-- ───────────────────────────────────────────────────────────── 030 ──
-- ═══════════════════════════════════════════════════════════════════════════
--  030 — An applicant can actually save their own application
--        (idempotent — safe to re-run)
--
--  THE DEFECT. Nothing got past step 1. Every save was refused, whatever the
--  application's status, whatever the person typed.
--
--  023 granted UPDATE on an explicit column list so an applicant could not
--  write the decision fields. Right idea. But the list left out `email` — a
--  field the form SHOWS and invites them to edit — and Postgres refuses an
--  UPDATE naming any column outside the grant, whatever the values are. So
--  the form offered a field that made every save fail.
--
--  Reproduced on a real database with status = needs_more_info, which the
--  policy plainly allows:
--
--      SET display_name='njd'                          -> OK
--      SET display_name='njd', email='njd@x.com'       -> permission denied
--      SET display_name='njd', user_id=auth.uid()      -> permission denied
--
--  `user_id` is the other half, fixed in the client: saveApplication upserted
--  with user_id in the payload, so it was named on the UPDATE path too. It
--  stays OUT of this grant deliberately — being able to rewrite user_id is
--  being able to hand your application to somebody else, or take theirs.
--
--  WHY THIS WAS NOT CAUGHT. The browser test that "passed" mocked PostgREST
--  and never touched a database, so it proved the form's behaviour and
--  nothing about whether the write was allowed. The column grants were only
--  ever exercised through the review functions, which are SECURITY DEFINER
--  and bypass them entirely.
-- ═══════════════════════════════════════════════════════════════════════════

-- `email` is the applicant's own contact address, editable on step 1, and the
-- address every decision is sent to. There is no reason to withhold it and a
-- very good one to grant it: the form asks for it.
GRANT UPDATE (email) ON pending_registrations TO authenticated;

-- Still withheld, and named here so the intent is on the record rather than
-- implied by absence:
--
--   user_id            — reassigning an application to another account
--   status             -- see below; granted, but bounded by the policy
--   internal_notes     — staff only (025)
--   review_notes       — the decision, written by staff
--   info_requested     — what staff asked for
--   reviewed_at/_by    — who decided and when
--   activated_at       — whether the profile was built from it (026)
--   reapply_count      — staff context (027)
--
-- A quick assertion, so this migration fails loudly rather than leaving the
-- form broken in a subtler way if the grant did not take.
DO $$
DECLARE missing TEXT[];
BEGIN
  SELECT array_agg(c) INTO missing
    FROM unnest(ARRAY['email', 'display_name', 'legal_name', 'bio', 'status',
                      'country', 'city', 'avatar_url', 'primary_niche', 'niches',
                      'submitted_at']) AS c
   WHERE NOT EXISTS (
     SELECT 1 FROM information_schema.column_privileges
      WHERE table_name = 'pending_registrations'
        AND grantee = 'authenticated'
        AND privilege_type = 'UPDATE'
        AND column_name = c
   );
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'An applicant still cannot write: %', missing;
  END IF;
  RAISE NOTICE 'applicant can write every field the form offers';
END $$;

-- ───────────────────────────────────────────────────────────── 031 ──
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
