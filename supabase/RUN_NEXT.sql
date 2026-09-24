-- ═══════════════════════════════════════════════════════════════════════════
--  Signal — every migration the live database has not had: 027 → 036.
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
--       creators only
--  032  bug reports, and a notification to every admin when one arrives
--  033  a media kit handle a creator can say out loud, and the repair of
--       the random-digit ones registration used to invent
--  034  somewhere for the media kit editor to save, so "Publish Changes"
--       writes something
--  035  two people whose email starts with the same word can both sign up
--  036  membership, the agreement per campaign, and growth requests
--
--  031 to 034 MUST be run before deploying the matching build: the app
--  reads staff_campaigns, open_opportunities, bug_reports,
--  handle_available(), claim_username(), profiles.media_kit,
--  profiles.membership and growth_requests, which they create.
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


-- ───────────────────────────────────────────────────────────── 032 ──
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


-- ───────────────────────────────────────────────────────────── 033 ──
-- ═══════════════════════════════════════════════════════════════════════════
--  033 — A handle somebody can say out loud
-- ═══════════════════════════════════════════════════════════════════════════

-- One media kit per name, whatever the case.
DROP INDEX IF EXISTS profiles_username_lower_idx;
CREATE UNIQUE INDEX profiles_username_lower_idx ON profiles (lower(username));

CREATE TABLE IF NOT EXISTS reserved_handles (
  handle TEXT PRIMARY KEY,
  reason TEXT
);

INSERT INTO reserved_handles (handle, reason) VALUES
  ('admin','route'), ('administrator','route'), ('api','route'), ('app','route'),
  ('apps','route'), ('auth','route'), ('billing','route'), ('blog','route'),
  ('brand','route'), ('brands','route'), ('contact','route'), ('dashboard','route'),
  ('docs','route'), ('help','route'), ('home','route'), ('kit','route'),
  ('kits','route'), ('login','route'), ('logout','route'), ('media','route'),
  ('mediakit','route'), ('new','route'), ('privacy','route'), ('root','route'),
  ('settings','route'), ('signal','brand'), ('signin','route'), ('signup','route'),
  ('staff','route'), ('support','route'), ('team','route'), ('terms','route'),
  ('test','route'), ('user','route'), ('users','route'), ('www','route')
ON CONFLICT (handle) DO NOTHING;

ALTER TABLE reserved_handles ENABLE ROW LEVEL SECURITY;
-- Readable by anyone: the form needs to say "that one is reserved" before
-- somebody presses save, and the list is not a secret.
DROP POLICY IF EXISTS "reserved: anyone reads" ON reserved_handles;
CREATE POLICY "reserved: anyone reads" ON reserved_handles
  FOR SELECT TO authenticated, anon USING (true);
REVOKE INSERT, UPDATE, DELETE ON reserved_handles FROM authenticated, anon;

/**
 * Is this handle free, and may it be had?
 *
 * Its own function so the form can ask before the person presses save, with
 * the same rules the write enforces — rather than two implementations that
 * disagree at the worst moment.
 */
CREATE OR REPLACE FUNCTION handle_available(p_handle TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    p_handle ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'
    AND p_handle !~ '^[0-9]+$'
    AND NOT EXISTS (SELECT 1 FROM reserved_handles r WHERE r.handle = lower(p_handle))
    AND NOT EXISTS (
      SELECT 1 FROM profiles p
       WHERE lower(p.username) = lower(p_handle)
         AND p.id IS DISTINCT FROM auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION handle_available(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION handle_available(TEXT) TO authenticated, anon;

/**
 * Take a handle, checking and writing in one statement.
 *
 * SECURITY DEFINER for the check (reserved_handles and other people's rows
 * are not the caller's to read freely), but it only ever writes the CALLER'S
 * row — `WHERE id = auth.uid()` — so it cannot be used to rename anybody
 * else. The unique index is still the final word: if two people race, one
 * gets the constraint and is told plainly.
 */
CREATE OR REPLACE FUNCTION claim_username(p_handle TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_handle TEXT := lower(trim(p_handle));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to change your handle.';
  END IF;

  IF v_handle !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' THEN
    RAISE EXCEPTION 'A handle is 3 to 30 characters: letters, numbers and hyphens.';
  END IF;

  IF v_handle ~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'A handle needs some letters in it.';
  END IF;

  IF EXISTS (SELECT 1 FROM reserved_handles WHERE handle = v_handle) THEN
    RAISE EXCEPTION 'That handle is reserved by Signal. Try another.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM profiles WHERE lower(username) = v_handle AND id <> auth.uid()
  ) THEN
    RAISE EXCEPTION 'Somebody already has that handle.';
  END IF;

  UPDATE profiles SET username = v_handle WHERE id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No profile to update.';
  END IF;

  RETURN v_handle;
EXCEPTION
  WHEN unique_violation THEN
    -- Two people asked for it in the same instant. The index decided; this
    -- says so in words rather than leaking the constraint name.
    RAISE EXCEPTION 'Somebody already has that handle.';
END;
$$;

REVOKE ALL ON FUNCTION claim_username(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION claim_username(TEXT) TO authenticated;

-- ── Repair the handles the old rule invented ────────────────────────────────
--
-- Registration appended four random digits, so `luxenovastudios@gmail.com`
-- became `luxenovastudios4821`. Those handles were NEVER SHOWN ANYWHERE in
-- the product — no screen printed them, no email carried them — so no brand
-- holds one and nothing outside Signal can be broken by taking them off.
-- That is the whole reason this is safe to do automatically: a link nobody
-- was ever given is not a link anyone can lose.
--
-- Deliberately narrow. It only touches a handle that is a name followed by
-- exactly four digits, and only when the name underneath is free, long
-- enough, not reserved and not all digits. Anything it is not sure about it
-- leaves exactly as it is; a handle somebody chose is never rewritten.
DO $$
DECLARE
  r     RECORD;
  base  TEXT;
  moved INT := 0;
BEGIN
  FOR r IN
    SELECT id, username FROM profiles
     WHERE username ~ '^[a-z0-9][a-z0-9-]*[0-9]{4}$'
     ORDER BY created_at NULLS LAST, id   -- oldest account gets first claim
  LOOP
    base := regexp_replace(lower(r.username), '[0-9]{4}$', '');
    base := regexp_replace(base, '-+$', '');

    CONTINUE WHEN base IS NULL
      OR length(base) < 3
      OR length(base) > 30
      OR base ~ '^[0-9]+$'
      OR EXISTS (SELECT 1 FROM reserved_handles WHERE handle = base)
      OR EXISTS (SELECT 1 FROM profiles p WHERE lower(p.username) = base AND p.id <> r.id);

    UPDATE profiles SET username = base WHERE id = r.id;
    moved := moved + 1;
    RAISE NOTICE 'handle: % -> %', r.username, base;
  END LOOP;

  RAISE NOTICE 'handles repaired: %', moved;
END $$;

-- ── Prove it ────────────────────────────────────────────────────────────────
DO $$
DECLARE n INT;
BEGIN
  SELECT count(*) INTO n FROM reserved_handles;
  IF n < 30 THEN RAISE EXCEPTION 'The reserved list did not load.'; END IF;

  IF handle_available('kit') THEN
    RAISE EXCEPTION 'A reserved handle is being offered.';
  END IF;
  IF handle_available('ab') THEN
    RAISE EXCEPTION 'A two-character handle is being offered.';
  END IF;
  IF handle_available('12345') THEN
    RAISE EXCEPTION 'An all-digit handle is being offered.';
  END IF;
  IF NOT handle_available('luxenovastudios') THEN
    RAISE NOTICE 'luxenovastudios is taken already — that is fine, it means somebody has it.';
  END IF;

  RAISE NOTICE 'handles: case-insensitive, reserved list loaded, claim in one statement';
END $$;


-- ───────────────────────────────────────────────────────────── 034 ──
-- ═══════════════════════════════════════════════════════════════════════════
--  034 — The media kit editor actually saves
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS media_kit JSONB;

COMMENT ON COLUMN profiles.media_kit IS
  'What the creator set on their media kit: rates, which platforms and past brands to show. NULL means they have not edited it and the kit falls back to figures derived from their following.';

-- Shape, not contents. A creator can put what they like in their own rates;
-- what they must not do is make it something the kit cannot render — an
-- array or a string where the page expects an object.
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_media_kit_is_object;
ALTER TABLE profiles ADD CONSTRAINT profiles_media_kit_is_object
  CHECK (media_kit IS NULL OR jsonb_typeof(media_kit) = 'object');

-- 010 granted SELECT, INSERT, UPDATE on the TABLE to `authenticated`, so the
-- new column is covered and needs no grant of its own. RLS still decides
-- WHICH row: a creator may only write their own. Checked below rather than
-- assumed, because 031 revoked at the column level and a table-wide grant is
-- exactly the thing that quietly stops being true.

/**
 * The public kit, now carrying what the creator actually set.
 *
 * Replaces the 021 version. Same fixed public column list — email,
 * health_score, manager_id and everything added since are still not in it —
 * plus the one new field. Adding a column to `profiles` does not add it here.
 */
DROP FUNCTION IF EXISTS public_media_kit(TEXT);
CREATE FUNCTION public_media_kit(p_username TEXT)
RETURNS TABLE (
  full_name           TEXT,
  username            TEXT,
  niche               TEXT,
  niches              TEXT[],
  bio                 TEXT,
  location            TEXT,
  avatar_url          TEXT,
  banner_url          TEXT,
  instagram_handle    TEXT,
  tiktok_handle       TEXT,
  youtube_handle      TEXT,
  instagram_followers INTEGER,
  tiktok_followers    INTEGER,
  youtube_subscribers INTEGER,
  engagement_rate     NUMERIC,
  media_kit           JSONB
)
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT
    p.full_name, p.username, p.niche, p.niches, p.bio, p.location,
    p.avatar_url, p.banner_url,
    p.instagram_handle, p.tiktok_handle, p.youtube_handle,
    p.instagram_followers, p.tiktok_followers, p.youtube_subscribers,
    p.engagement_rate, p.media_kit
  FROM profiles p
  WHERE lower(p.username) = lower(trim(p_username))
    AND p.approval_status = 'approved'
    AND p.role = 'creator'
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public_media_kit(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_media_kit(TEXT) TO anon, authenticated;

-- ── Prove it ────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'profiles' AND column_name = 'media_kit'
  ) THEN
    RAISE EXCEPTION 'profiles.media_kit was not added.';
  END IF;

  -- The grant the editor's save depends on. 031 revoked column-level rights
  -- on this table, so "the table grant covers it" is a claim worth checking
  -- rather than repeating.
  IF NOT has_column_privilege('authenticated', 'profiles', 'media_kit', 'UPDATE') THEN
    RAISE EXCEPTION 'A signed-in creator cannot write their own media kit.';
  END IF;

  -- And the one it must NOT have: the public kit is served by the function,
  -- never by a direct read of the table.
  IF has_table_privilege('anon', 'profiles', 'SELECT') THEN
    RAISE EXCEPTION 'Signed-out visitors can read profiles directly.';
  END IF;

  IF (SELECT count(*) FROM information_schema.routines
       WHERE routine_name = 'public_media_kit') <> 1 THEN
    RAISE EXCEPTION 'public_media_kit is missing or duplicated.';
  END IF;

  RAISE NOTICE 'media kit: the editor has somewhere to save, and the public page reads it';
END $$;


-- ───────────────────────────────────────────────────────────── 035 ──
-- ═══════════════════════════════════════════════════════════════════════════
--  035 — Two people with the same email local part can both sign up
-- ═══════════════════════════════════════════════════════════════════════════

/**
 * A username nobody has, derived from what the signup gave us.
 *
 * Deliberately matches lib/handle.ts: the same slug rules, the same reserved
 * list, the same readable `-2` suffix. A creator who signs up and then opens
 * Settings should not find the two disagreeing about what their handle is.
 */
CREATE OR REPLACE FUNCTION allocate_username(p_seed TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  base      TEXT;
  candidate TEXT;
  n         INT := 2;
BEGIN
  base := lower(coalesce(p_seed, ''));
  base := regexp_replace(base, '^@+', '');
  base := regexp_replace(base, '[^a-z0-9]+', '-', 'g');
  base := regexp_replace(base, '^-+|-+$', '', 'g');
  base := left(base, 30);
  base := regexp_replace(base, '-+$', '');

  -- Too short, all digits, or a word the URL space already uses: give it
  -- something of its own rather than refusing the signup. A person cannot
  -- fix this at the moment it happens — they are looking at a sign-up form.
  IF base = '' OR length(base) < 3 OR base ~ '^[0-9]+$'
     OR EXISTS (SELECT 1 FROM reserved_handles WHERE handle = base) THEN
    base := left('creator-' || base, 26);
    base := regexp_replace(base, '-+$', '');
  END IF;

  candidate := base;
  WHILE EXISTS (SELECT 1 FROM profiles WHERE lower(username) = candidate) LOOP
    candidate := left(base, 30 - length(n::text) - 1) || '-' || n;
    n := n + 1;
    -- Five hundred people called the same thing is a bug elsewhere, but a
    -- signup must never hang: fall through to something certainly unique.
    IF n > 500 THEN
      candidate := left(base, 18) || '-' || substr(md5(random()::text), 1, 6);
      EXIT;
    END IF;
  END LOOP;

  RETURN candidate;
END; $$;

REVOKE ALL ON FUNCTION allocate_username(TEXT) FROM PUBLIC, anon, authenticated;

/**
 * The signup trigger, with the collision taken out.
 *
 * Everything else is kept exactly as 007 left it — the role is still
 * hard-coded to 'creator' and the status to 'pending', because both come
 * from whoever called signUp() and neither can be trusted. Only the username
 * changes.
 */
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO profiles (id, username, full_name, email, role, approval_status)
  VALUES (
    NEW.id,
    allocate_username(COALESCE(
      NEW.raw_user_meta_data->>'username',
      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1)
    )),
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1),
      'Signal User'
    ),
    COALESCE(NEW.raw_user_meta_data->>'email', NEW.email, ''),
    -- HARD-CODED, as in 007: never read the role from the signup payload.
    'creator',
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

-- ── Prove it ────────────────────────────────────────────────────────────────
-- The actual reported failure, run for real: two addresses, one local part.
DO $$
DECLARE
  a UUID := gen_random_uuid();
  b UUID := gen_random_uuid();
  ua TEXT; ub TEXT;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (a, 'collide-test-1@example.com');
  UPDATE profiles SET username = 'collidecheck' WHERE id = a;

  -- Before 035 this raised: duplicate key value violates profiles_username_key
  INSERT INTO auth.users (id, email)
  VALUES (b, 'collidecheck@example.com');

  SELECT username INTO ua FROM profiles WHERE id = a;
  SELECT username INTO ub FROM profiles WHERE id = b;

  IF ub IS NULL THEN
    RAISE EXCEPTION 'The second signup created no profile.';
  END IF;
  IF lower(ua) = lower(ub) THEN
    RAISE EXCEPTION 'Two profiles got the same username: %', ub;
  END IF;

  RAISE NOTICE 'signup: % then % — both created, neither refused', ua, ub;

  -- Leave nothing behind: this is run against the live database.
  DELETE FROM auth.users WHERE id IN (a, b);
END $$;

DO $$
BEGIN
  IF allocate_username('kit') = 'kit' THEN
    RAISE EXCEPTION 'A signup can still claim a reserved handle.';
  END IF;
  IF length(allocate_username('ab')) < 3 THEN
    RAISE EXCEPTION 'A signup can still produce a too-short handle.';
  END IF;
  RAISE NOTICE 'signup handles: reserved words and short names handled too';
END $$;


-- ───────────────────────────────────────────────────────────── 036 ──
-- ═══════════════════════════════════════════════════════════════════════════
--  036 — Membership, the agreement per campaign, and growth requests
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Membership ───────────────────────────────────────────────────────────
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS membership TEXT;

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_membership_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_membership_check
  CHECK (membership IS NULL OR membership IN ('network', 'active', 'managed'));

COMMENT ON COLUMN profiles.membership IS
  'What the creator is to Signal, in the creator''s own terms: network (on the books), active (working campaigns), managed (in the Managed Creator programme). Distinct from signal_stage, which is the internal pipeline.';

-- Seeded from what is already known, so nobody opens the dashboard to a
-- blank. Staff move people afterwards; this only fills what is NULL, so a
-- deliberate setting is never overwritten by a re-run.
UPDATE profiles SET membership =
  CASE
    WHEN signal_stage IN ('core', 'recurring') THEN 'managed'
    WHEN signal_stage IN ('trial', 'campaign_candidate') THEN 'active'
    ELSE 'network'
  END
WHERE membership IS NULL AND role = 'creator';

-- ── 2. The agreement, per campaign ──────────────────────────────────────────
ALTER TABLE campaign_creators
  ADD COLUMN IF NOT EXISTS agreement_state TEXT NOT NULL DEFAULT 'not_sent',
  ADD COLUMN IF NOT EXISTS agreement_url TEXT,
  ADD COLUMN IF NOT EXISTS agreement_signed_at TIMESTAMPTZ,
  -- Written out rather than derived, because "30 days from invoice" and "on
  -- publication" are both real and neither is inferable from a number.
  ADD COLUMN IF NOT EXISTS payment_terms TEXT;

ALTER TABLE campaign_creators DROP CONSTRAINT IF EXISTS campaign_creators_agreement_state_check;
ALTER TABLE campaign_creators ADD CONSTRAINT campaign_creators_agreement_state_check
  CHECK (agreement_state IN ('not_sent', 'sent', 'signed', 'not_required'));

-- ── 3. Growth requests ──────────────────────────────────────────────────────
/**
 * What a creator asks Signal for, and what came back.
 *
 * One table rather than four: an editing request, a media kit review, a
 * strategy ask and a Support Fund application are the same shape — a creator
 * asks, staff answer, both can see the thread. Splitting them would mean
 * four sets of policies to keep in step.
 */
CREATE TABLE IF NOT EXISTS growth_requests (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id  UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind        TEXT        NOT NULL CHECK (kind IN
                 ('editing', 'media_kit_review', 'strategy', 'content_ideas',
                  'brand_target', 'support_fund', 'other')),
  message     TEXT        NOT NULL CHECK (char_length(trim(message)) > 0),
  status      TEXT        NOT NULL DEFAULT 'open'
                 CHECK (status IN ('open', 'in_progress', 'answered', 'closed')),
  -- Staff's answer. The creator reads it; only staff write it.
  response    TEXT,
  responded_by UUID       REFERENCES profiles(id) ON DELETE SET NULL,
  responded_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS growth_requests_creator_idx
  ON growth_requests (creator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS growth_requests_open_idx
  ON growth_requests (status, created_at DESC) WHERE status <> 'closed';

ALTER TABLE growth_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "growth: creator reads own"  ON growth_requests;
DROP POLICY IF EXISTS "growth: creator files own"  ON growth_requests;
DROP POLICY IF EXISTS "growth: staff all"          ON growth_requests;

-- A creator sees their own thread and nobody else's.
CREATE POLICY "growth: creator reads own" ON growth_requests
  FOR SELECT TO authenticated USING (creator_id = auth.uid());

-- And files one as themselves. `creator_id = auth.uid()` in WITH CHECK is
-- what stops somebody filing a request in another creator's name.
CREATE POLICY "growth: creator files own" ON growth_requests
  FOR INSERT TO authenticated WITH CHECK (creator_id = auth.uid());

CREATE POLICY "growth: staff all" ON growth_requests
  FOR ALL TO authenticated USING (is_agency_staff()) WITH CHECK (is_agency_staff());

GRANT SELECT, INSERT ON growth_requests TO authenticated;
GRANT UPDATE, DELETE ON growth_requests TO authenticated;  -- gated by the staff policy above
REVOKE ALL ON growth_requests FROM anon;

-- ── Prove it ────────────────────────────────────────────────────────────────
DO $$
DECLARE
  a UUID; b UUID; n INT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name='profiles' AND column_name='membership') THEN
    RAISE EXCEPTION 'profiles.membership was not added.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name='campaign_creators' AND column_name='agreement_state') THEN
    RAISE EXCEPTION 'campaign_creators.agreement_state was not added.';
  END IF;

  -- Every creator has a membership to show. A blank here is a blank on
  -- somebody's dashboard.
  SELECT count(*) INTO n FROM profiles WHERE role='creator' AND membership IS NULL;
  IF n > 0 THEN RAISE EXCEPTION '% creator(s) have no membership.', n; END IF;

  -- The one that matters: a creator must not be able to read, or file, in
  -- somebody else's name. Checked against the real policies.
  SELECT id INTO a FROM profiles WHERE role='creator' ORDER BY created_at LIMIT 1;
  SELECT id INTO b FROM profiles WHERE role='creator' AND id <> a ORDER BY created_at LIMIT 1;

  IF a IS NOT NULL AND b IS NOT NULL THEN
    INSERT INTO growth_requests (creator_id, kind, message)
      VALUES (a, 'strategy', 'probe — 036');

    PERFORM set_config('request.jwt.claim.sub', b::text, true);
    SET LOCAL ROLE authenticated;

    SELECT count(*) INTO n FROM growth_requests WHERE creator_id = a;
    RESET ROLE;
    IF n > 0 THEN
      RAISE EXCEPTION 'A creator can read another creator''s growth requests.';
    END IF;

    DELETE FROM growth_requests WHERE message = 'probe — 036';
  END IF;

  IF has_table_privilege('anon', 'growth_requests', 'SELECT') THEN
    RAISE EXCEPTION 'Signed-out visitors can read growth requests.';
  END IF;

  RAISE NOTICE 'creator OS: membership set, agreements per campaign, growth requests private to their creator';
END $$;
