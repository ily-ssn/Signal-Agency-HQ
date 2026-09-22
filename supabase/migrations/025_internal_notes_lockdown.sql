-- ═══════════════════════════════════════════════════════════════════════════
--  025 — Internal notes must not be readable by the applicant
--        (idempotent — safe to re-run)
--
--  THE DEFECT, and it is a real one. 023 put staff-only notes on
--  pending_registrations and relied on two things to keep them private:
--
--    1. `my_application`, a view that omits the column, and
--    2. "the column grants are the backstop"
--
--  The second was simply not true. 023 issued
--
--      GRANT SELECT, INSERT ON pending_registrations TO authenticated;
--
--  and a SELECT grant with no column list is a grant on EVERY column. The
--  "reg: own read" policy lets an applicant read their own row, so their own
--  row included internal_notes. A creator did not need the UI to see what
--  their manager had written about them — this was enough:
--
--      GET /rest/v1/pending_registrations?select=internal_notes
--
--  Caught by querying the column directly as the creator role, rather than
--  only checking that the view omitted it. Testing the view proved the view;
--  it did not prove the table.
--
--  THE FIX has two halves, because both roles are `authenticated`:
--
--    - the table's SELECT *and INSERT* grants are narrowed to a column list
--      that excludes internal_notes, so nobody reads it through the table and
--      no applicant can plant one on the way in
--    - staff read it through `staff_applications`, a view that runs as its
--      owner and checks is_agency_staff() in its own WHERE clause
--
--  A creator calling the staff view gets zero rows; a creator calling the
--  table cannot name the column. There is no longer a path that depends on
--  the client having hidden a field.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Narrow the table's SELECT grant ─────────────────────────────────────
--
-- REVOKE first. A plain GRANT does not narrow anything — 009 grants full
-- privileges on every future table by default, and 022 learned the same
-- lesson on creator_payouts. The REVOKE is what does the work.

REVOKE SELECT ON pending_registrations FROM authenticated;

-- Granted from the CATALOG rather than a hand-written list.
--
-- The first version of this named four columns that live on `profiles` but
-- not here (twitter_handle, threads_handle, linkedin_handle, website_url).
-- Postgres aborted the statement — AFTER the REVOKE above had already taken
-- effect — leaving the table readable by nobody, staff included. A grant that
-- can half-apply and lock everyone out is worse than the hole it closes.
--
-- Everything except the denylist below is granted, so a column added later is
-- visible by default and a STAFF-ONLY column must be added to DENY explicitly.
REVOKE INSERT ON pending_registrations FROM authenticated;

DO $$
DECLARE
  deny TEXT[] := ARRAY['internal_notes'];
  cols TEXT;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ')
    INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'pending_registrations'
     AND NOT (column_name = ANY (deny));
  EXECUTE format('GRANT SELECT (%s) ON pending_registrations TO authenticated', cols);
  -- INSERT is narrowed for the same reason, and it is a SEPARATE hole.
  --
  -- Withholding SELECT stops a creator READING the notes. It does not stop
  -- them WRITING one: 023's `GRANT SELECT, INSERT` covered every column on
  -- the insert path too, so an applicant could create their own application
  -- with internal_notes already filled in — "Fast-track this one — Shayne" —
  -- and a manager would read it in the staff-only panel as something a
  -- colleague had written. Demonstrated against a real database before this
  -- line was added. UPDATE was already column-scoped by 023 and is untouched.
  EXECUTE format('GRANT INSERT (%s) ON pending_registrations TO authenticated', cols);
  RAISE NOTICE 'granted SELECT+INSERT on % columns, withholding %', array_length(string_to_array(cols, ','), 1), deny;
END $$;

-- The original explicit list, kept only as documentation of what that means
-- in practice at the time of writing:
--
-- GRANT SELECT (
--   id, user_id, email, full_name, oauth_provider, status, created_at,
--   reviewed_at, reviewed_by, submitted_at,
  -- Shown to the applicant on purpose: why they were declined, and what is
  -- still needed. These are MESSAGES to them, unlike internal_notes.
--   review_notes, info_requested, info_requested_at,
--   legal_name, display_name, phone, country, city, timezone, avatar_url,
--   bio, primary_niche, niches, languages, content_formats, creator_type,
--   portfolio_url, media_kit_url,
--   instagram_handle, tiktok_handle, youtube_handle, primary_platform,
--   instagram_url, tiktok_url, youtube_url, other_social_urls,
--   rate_card, preferred_currency, preferred_campaign_types,
--   preferred_brand_categories, excluded_categories,
--   previous_brands, dream_brands, available_for_paid,
--   instagram_followers, tiktok_followers, youtube_subscribers, average_views,
--   audience_countries, audience_age_range, audience_gender_split,
--   terms_accepted_at, review_consent_at, agreement_signed_at
-- ) ON pending_registrations TO authenticated;

-- internal_notes is absent from that list, deliberately and permanently.
-- Adding a staff-only column to this table in future means adding it to
-- `staff_applications` below, NOT to the grant above.

-- ── 2. The staff inbox ─────────────────────────────────────────────────────
--
-- security_invoker is NOT set, so the view runs as its owner and is not
-- bound by the caller's column grants. That is the point: it is the one path
-- to internal_notes, and it gates itself.

DROP VIEW IF EXISTS staff_applications;
CREATE VIEW staff_applications AS
  SELECT * FROM pending_registrations WHERE is_agency_staff();

GRANT SELECT ON staff_applications TO authenticated;

COMMENT ON VIEW staff_applications IS
  'The manager inbox. Runs as owner and checks is_agency_staff() itself, so it '
  'is the only route to internal_notes. A creator selecting from it gets zero rows.';

-- ── 3. my_application must not depend on the caller''s table grants ────────
--
-- It was created WITH (security_invoker = true), which means it needs the
-- CALLER to hold SELECT on every column it names. That worked only because
-- the grant was wide. Now that the grant is narrow, the view keeps working
-- because it names no forbidden column — but pinning it as a definer view
-- would silently re-open the hole if someone later added internal_notes to
-- it, so it deliberately stays an INVOKER view: the narrowed grant is then a
-- second lock on the same door.
--
-- Recreated here only so a database that ran 023 and not 025 ends up in the
-- same place as one that ran both.

DROP VIEW IF EXISTS my_application;
CREATE VIEW my_application
WITH (security_invoker = true)
AS
  SELECT
    id, user_id, email, status, submitted_at, created_at, reviewed_at,
    review_notes, info_requested, info_requested_at,
    legal_name, display_name, full_name, phone, country, city, timezone, avatar_url,
    bio, primary_niche, niches, languages, content_formats, creator_type,
    portfolio_url, media_kit_url,
    instagram_handle, tiktok_handle, youtube_handle, primary_platform,
    instagram_url, tiktok_url, youtube_url, other_social_urls,
    rate_card, preferred_currency, preferred_campaign_types,
    preferred_brand_categories, excluded_categories,
    previous_brands, dream_brands, available_for_paid,
    instagram_followers, tiktok_followers, youtube_subscribers, average_views,
    audience_countries, audience_age_range, audience_gender_split,
    terms_accepted_at, review_consent_at, agreement_signed_at
  FROM pending_registrations
  WHERE user_id = auth.uid();

GRANT SELECT ON my_application TO authenticated;
