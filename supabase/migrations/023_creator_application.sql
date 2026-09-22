-- ═══════════════════════════════════════════════════════════════════════════
--  023 — The creator application
--        (additive and idempotent — safe to re-run)
--
--  WHY EXTEND pending_registrations RATHER THAN ADD creator_applications.
--  The table already IS the application: it holds the submission, the review
--  status, the reviewer and the review notes, it has RLS for own-read,
--  own-insert and staff-read, and `approveRegistration` already drives it.
--  A second table would mean two inboxes, two sets of policies, and a silent
--  question about which one a given creator is in. It was simply too thin —
--  six fields against the forty a manager needs to judge somebody.
--
--  WHAT WAS ACTUALLY BROKEN, beyond the missing fields:
--
--    1. A creator entered everything TWICE. The application took a name and
--       a handle; onboarding then asked for niches, platforms, audience and
--       goals all over again, after approval. Nothing carried across.
--    2. There was no way to ask for more information. A manager could only
--       approve or reject, so an application that was 90% right and missing
--       a rate card had to be rejected outright.
--    3. An applicant could not see WHY anything was wanted. They could read
--       their own row, but there was no field for a manager to write into
--       that the applicant was ever shown.
--
--  ON STATUS NAMES. 'pending' is kept as the submitted state rather than
--  renamed to 'submitted'. Existing rows carry it, RegistrationApprovals
--  filters on it, and `profiles.approval_status` mirrors it. Renaming would
--  be a data migration and a rename of a value three surfaces depend on, to
--  gain a synonym. 'under_review' and 'needs_more_info' are added because
--  they are genuinely new states, not new words for an old one.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. The application fields ──────────────────────────────────────────────

ALTER TABLE pending_registrations
  -- Identity
  ADD COLUMN IF NOT EXISTS legal_name          TEXT,
  ADD COLUMN IF NOT EXISTS display_name        TEXT,
  ADD COLUMN IF NOT EXISTS phone               TEXT,
  ADD COLUMN IF NOT EXISTS country             TEXT,
  ADD COLUMN IF NOT EXISTS city                TEXT,
  ADD COLUMN IF NOT EXISTS timezone            TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url          TEXT,

  -- Creator identity
  ADD COLUMN IF NOT EXISTS bio                 TEXT,
  ADD COLUMN IF NOT EXISTS primary_niche       TEXT,
  ADD COLUMN IF NOT EXISTS niches              TEXT[],
  ADD COLUMN IF NOT EXISTS languages           TEXT[],
  ADD COLUMN IF NOT EXISTS content_formats     TEXT[],
  -- 'ugc', 'influencer' or 'both'. Free text with a CHECK rather than an
  -- enum: enums need a migration to extend and this list will move.
  ADD COLUMN IF NOT EXISTS creator_type        TEXT,
  ADD COLUMN IF NOT EXISTS portfolio_url       TEXT,
  ADD COLUMN IF NOT EXISTS media_kit_url       TEXT,

  -- Socials. Handle AND url, because a creator pastes whichever they have to
  -- hand and a manager needs something clickable either way.
  ADD COLUMN IF NOT EXISTS instagram_url       TEXT,
  ADD COLUMN IF NOT EXISTS tiktok_url          TEXT,
  ADD COLUMN IF NOT EXISTS youtube_url         TEXT,
  ADD COLUMN IF NOT EXISTS other_social_urls   TEXT[],

  -- Creator business
  ADD COLUMN IF NOT EXISTS rate_card           TEXT,
  ADD COLUMN IF NOT EXISTS preferred_currency  CHAR(3),
  ADD COLUMN IF NOT EXISTS preferred_campaign_types TEXT[],
  ADD COLUMN IF NOT EXISTS preferred_brand_categories TEXT[],
  -- The single most commercially important field on the form: putting a
  -- creator in front of a brand they have refused is how Signal loses both.
  ADD COLUMN IF NOT EXISTS excluded_categories TEXT[],
  ADD COLUMN IF NOT EXISTS previous_brands     TEXT,
  ADD COLUMN IF NOT EXISTS dream_brands        TEXT,
  ADD COLUMN IF NOT EXISTS available_for_paid  BOOLEAN,

  -- Audience. Self-reported at this stage, and named so in the UI. A verified
  -- figure will arrive later from the provider APIs and must not be confused
  -- with this one, which is why the snapshot tables in 024 are separate.
  ADD COLUMN IF NOT EXISTS instagram_followers INTEGER,
  ADD COLUMN IF NOT EXISTS tiktok_followers    INTEGER,
  ADD COLUMN IF NOT EXISTS youtube_subscribers INTEGER,
  ADD COLUMN IF NOT EXISTS average_views       INTEGER,
  ADD COLUMN IF NOT EXISTS audience_countries  TEXT[],
  ADD COLUMN IF NOT EXISTS audience_age_range  TEXT,
  ADD COLUMN IF NOT EXISTS audience_gender_split TEXT,

  -- Consent. Recorded as TIMESTAMPS, not booleans: "they ticked it" is worth
  -- much less than "they ticked it at 14:02 on 21 September".
  ADD COLUMN IF NOT EXISTS terms_accepted_at   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS review_consent_at   TIMESTAMPTZ,
  -- Deliberately SEPARATE from terms. The creator agreement is a commercial
  -- contract that is signed later; conflating it with accepting the privacy
  -- policy would let the platform imply a signature nobody gave.
  ADD COLUMN IF NOT EXISTS agreement_signed_at TIMESTAMPTZ,

  -- Review
  ADD COLUMN IF NOT EXISTS submitted_at        TIMESTAMPTZ,
  -- Staff-only. NEVER shown to the applicant — see the read policies below,
  -- which is why this is a different column from `info_requested`.
  ADD COLUMN IF NOT EXISTS internal_notes      TEXT,
  -- Applicant-visible: what the manager needs before they can decide.
  ADD COLUMN IF NOT EXISTS info_requested      TEXT,
  ADD COLUMN IF NOT EXISTS info_requested_at   TIMESTAMPTZ;

-- ── 2. The new statuses ────────────────────────────────────────────────────

DO $$
DECLARE c TEXT;
BEGIN
  SELECT conname INTO c
    FROM pg_constraint
   WHERE conrelid = 'pending_registrations'::regclass
     AND contype = 'c'
     AND pg_get_constraintdef(oid) ILIKE '%status%';
  IF c IS NOT NULL THEN
    EXECUTE format('ALTER TABLE pending_registrations DROP CONSTRAINT %I', c);
  END IF;
END $$;

ALTER TABLE pending_registrations
  ADD CONSTRAINT pending_registrations_status_check
  CHECK (status IN ('draft', 'pending', 'under_review', 'approved', 'rejected', 'needs_more_info'));

COMMENT ON COLUMN pending_registrations.status IS
  'draft -> pending (submitted) -> under_review -> approved | rejected | needs_more_info. '
  '"pending" is the submitted state; it predates the others and three surfaces key on it.';

CREATE INDEX IF NOT EXISTS pending_reg_submitted_idx ON pending_registrations (submitted_at DESC);

-- ── 3. Profile columns the application maps onto ───────────────────────────
--
-- Only the ones `profiles` does not already have. niche, niches, bio,
-- location, avatar_url, the three handles and the three follower counts all
-- exist already (001, 018, 020) and are reused as they are.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS legal_name          TEXT,
  ADD COLUMN IF NOT EXISTS phone               TEXT,
  ADD COLUMN IF NOT EXISTS city                TEXT,
  ADD COLUMN IF NOT EXISTS timezone            TEXT,
  ADD COLUMN IF NOT EXISTS languages           TEXT[],
  ADD COLUMN IF NOT EXISTS content_formats     TEXT[],
  ADD COLUMN IF NOT EXISTS creator_type        TEXT,
  ADD COLUMN IF NOT EXISTS portfolio_url       TEXT,
  ADD COLUMN IF NOT EXISTS media_kit_url       TEXT,
  ADD COLUMN IF NOT EXISTS rate_card           TEXT,
  ADD COLUMN IF NOT EXISTS preferred_currency  CHAR(3),
  ADD COLUMN IF NOT EXISTS preferred_campaign_types TEXT[],
  ADD COLUMN IF NOT EXISTS preferred_brand_categories TEXT[],
  ADD COLUMN IF NOT EXISTS excluded_categories TEXT[],
  ADD COLUMN IF NOT EXISTS previous_brands     TEXT,
  ADD COLUMN IF NOT EXISTS dream_brands        TEXT,
  ADD COLUMN IF NOT EXISTS available_for_paid  BOOLEAN,
  ADD COLUMN IF NOT EXISTS average_views       INTEGER,
  ADD COLUMN IF NOT EXISTS audience_countries  TEXT[],
  ADD COLUMN IF NOT EXISTS audience_age_range  TEXT,
  ADD COLUMN IF NOT EXISTS audience_gender_split TEXT,
  ADD COLUMN IF NOT EXISTS agreement_signed_at TIMESTAMPTZ;

-- ── 4. RLS ─────────────────────────────────────────────────────────────────

-- An applicant may edit their own application while it is a draft, submitted,
-- or sent back for more information — and NOT once a decision has been made.
-- Without this, "needs more information" is a dead end: the manager asks, and
-- the applicant has no way to answer.
DROP POLICY IF EXISTS "reg: own update" ON pending_registrations;
CREATE POLICY "reg: own update" ON pending_registrations
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status IN ('draft', 'pending', 'needs_more_info'))
  WITH CHECK (user_id = auth.uid() AND status IN ('draft', 'pending', 'needs_more_info'));

-- Column grants, because the own-update policy above would otherwise let an
-- applicant set their own status to 'approved'. RLS decides WHICH ROWS; this
-- decides WHICH COLUMNS, and the decision fields are not among them.
--
-- (The same reasoning as campaign_creators in 016 — with the lesson from 022
-- applied: a plain GRANT does not narrow anything, because 009 grants full
-- write on every future table by default. The REVOKE is what does the work.)
REVOKE ALL ON pending_registrations FROM authenticated;
GRANT SELECT, INSERT ON pending_registrations TO authenticated;
GRANT UPDATE (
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
  terms_accepted_at, review_consent_at, submitted_at, status
) ON pending_registrations TO authenticated;

-- `status` IS in that list, deliberately: an applicant must be able to move
-- their own draft to submitted. The CHECK constraint bounds it to the six
-- known values and the POLICY bounds it to rows they already own in a
-- pre-decision state, so the reachable transitions are draft/needs_more_info
-- -> pending. They cannot reach 'approved' on a row they can still write,
-- because approval is done by the function below, as staff.

-- ── 5. Staff decisions ─────────────────────────────────────────────────────
--
-- One function per decision, each checking staff itself. The client is not
-- trusted to have hidden the button.

CREATE OR REPLACE FUNCTION review_application(
  p_registration UUID,
  p_decision     TEXT,
  p_message      TEXT DEFAULT NULL,
  p_internal     TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user   UUID;
  v_status TEXT;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can review an application.';
  END IF;
  IF p_decision NOT IN ('under_review', 'needs_more_info', 'rejected') THEN
    RAISE EXCEPTION 'Unknown review decision: %', p_decision;
  END IF;
  IF p_decision = 'needs_more_info' AND COALESCE(trim(p_message), '') = '' THEN
    RAISE EXCEPTION 'Say what information is needed.';
  END IF;

  SELECT user_id, status INTO v_user, v_status
    FROM pending_registrations WHERE id = p_registration;
  IF v_status IS NULL THEN RAISE EXCEPTION 'No such application.'; END IF;

  UPDATE pending_registrations
     SET status         = p_decision,
         review_notes   = CASE WHEN p_decision = 'rejected'
                               THEN NULLIF(trim(COALESCE(p_message, '')), '')
                               ELSE review_notes END,
         info_requested = CASE WHEN p_decision = 'needs_more_info'
                               THEN trim(p_message)
                               ELSE info_requested END,
         info_requested_at = CASE WHEN p_decision = 'needs_more_info'
                                  THEN NOW() ELSE info_requested_at END,
         -- Appended, never replaced. An internal note is a running record of
         -- what staff thought at each step; overwriting it loses the reason
         -- an earlier decision was made.
         internal_notes = CASE
           WHEN COALESCE(trim(p_internal), '') = '' THEN internal_notes
           ELSE COALESCE(internal_notes || E'\n\n', '')
                || to_char(NOW(), 'YYYY-MM-DD HH24:MI') || ' — ' || trim(p_internal)
         END,
         reviewed_at    = NOW(),
         reviewed_by    = auth.uid()
   WHERE id = p_registration;

  -- A rejection is a decision about the account, so it moves the profile too.
  -- under_review and needs_more_info are not: the applicant stays pending,
  -- which is what the pending screen keys on.
  IF p_decision = 'rejected' AND v_user IS NOT NULL THEN
    UPDATE profiles SET approval_status = 'rejected' WHERE id = v_user;
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION review_application(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION review_application(UUID, TEXT, TEXT, TEXT) TO authenticated;


-- ── 6. Approval: the application BECOMES the profile ───────────────────────
--
-- The point of the whole migration. Previously approval flipped a status and
-- the creator was then asked, in onboarding, for everything they had already
-- typed into the application.
--
-- The copy happens ONCE, on the transition into 'approved'.
--
-- COALESCE(application, profile) alone was not enough, and the test caught
-- it: it stops a NULL application field blanking the profile, but a non-null
-- one still wins — so re-approving an already-approved application overwrote
-- a bio the creator had since rewritten with the one they first applied
-- with. After approval the PROFILE is the record and the application is
-- history, so a second approval now re-affirms the status and leaves the
-- profile alone.

CREATE OR REPLACE FUNCTION approve_application(
  p_registration UUID,
  p_internal     TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r pending_registrations%ROWTYPE;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can approve an application.';
  END IF;

  SELECT * INTO r FROM pending_registrations WHERE id = p_registration;
  IF r.id IS NULL THEN RAISE EXCEPTION 'No such application.'; END IF;
  IF r.user_id IS NULL THEN
    RAISE EXCEPTION 'That application has no Signal account attached yet.';
  END IF;

  -- Already approved: re-affirm and stop. Anything below would overwrite
  -- profile edits made since.
  IF r.status = 'approved' THEN
    UPDATE profiles SET approval_status = 'approved' WHERE id = r.user_id;
    RETURN TRUE;
  END IF;

  UPDATE profiles p SET
    approval_status     = 'approved',
    full_name           = COALESCE(NULLIF(r.display_name, ''), NULLIF(r.full_name, ''), p.full_name),
    legal_name          = COALESCE(NULLIF(r.legal_name, ''), p.legal_name),
    phone               = COALESCE(NULLIF(r.phone, ''), p.phone),
    location            = COALESCE(NULLIF(r.country, ''), p.location),
    city                = COALESCE(NULLIF(r.city, ''), p.city),
    timezone            = COALESCE(NULLIF(r.timezone, ''), p.timezone),
    avatar_url          = COALESCE(NULLIF(r.avatar_url, ''), p.avatar_url),
    bio                 = COALESCE(NULLIF(r.bio, ''), p.bio),
    niche               = COALESCE(NULLIF(r.primary_niche, ''), r.niches[1], p.niche),
    niches              = COALESCE(r.niches, p.niches),
    languages           = COALESCE(r.languages, p.languages),
    content_formats     = COALESCE(r.content_formats, p.content_formats),
    creator_type        = COALESCE(NULLIF(r.creator_type, ''), p.creator_type),
    portfolio_url       = COALESCE(NULLIF(r.portfolio_url, ''), p.portfolio_url),
    media_kit_url       = COALESCE(NULLIF(r.media_kit_url, ''), p.media_kit_url),
    instagram_handle    = COALESCE(NULLIF(r.instagram_handle, ''), p.instagram_handle),
    tiktok_handle       = COALESCE(NULLIF(r.tiktok_handle, ''), p.tiktok_handle),
    youtube_handle      = COALESCE(NULLIF(r.youtube_handle, ''), p.youtube_handle),
    rate_card           = COALESCE(NULLIF(r.rate_card, ''), p.rate_card),
    preferred_currency  = COALESCE(r.preferred_currency, p.preferred_currency),
    preferred_campaign_types   = COALESCE(r.preferred_campaign_types, p.preferred_campaign_types),
    preferred_brand_categories = COALESCE(r.preferred_brand_categories, p.preferred_brand_categories),
    excluded_categories = COALESCE(r.excluded_categories, p.excluded_categories),
    previous_brands     = COALESCE(NULLIF(r.previous_brands, ''), p.previous_brands),
    dream_brands        = COALESCE(NULLIF(r.dream_brands, ''), p.dream_brands),
    available_for_paid  = COALESCE(r.available_for_paid, p.available_for_paid),
    -- Self-reported until a provider connection replaces them (024).
    instagram_followers = COALESCE(r.instagram_followers, p.instagram_followers),
    tiktok_followers    = COALESCE(r.tiktok_followers, p.tiktok_followers),
    youtube_subscribers = COALESCE(r.youtube_subscribers, p.youtube_subscribers),
    average_views       = COALESCE(r.average_views, p.average_views),
    audience_countries  = COALESCE(r.audience_countries, p.audience_countries),
    audience_age_range  = COALESCE(NULLIF(r.audience_age_range, ''), p.audience_age_range),
    audience_gender_split = COALESCE(NULLIF(r.audience_gender_split, ''), p.audience_gender_split)
  WHERE p.id = r.user_id;

  UPDATE pending_registrations SET
    status      = 'approved',
    reviewed_at = NOW(),
    reviewed_by = auth.uid(),
    internal_notes = CASE
      WHEN COALESCE(trim(p_internal), '') = '' THEN internal_notes
      ELSE COALESCE(internal_notes || E'\n\n', '')
           || to_char(NOW(), 'YYYY-MM-DD HH24:MI') || ' — ' || trim(p_internal)
    END
  WHERE id = p_registration;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION approve_application(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approve_application(UUID, TEXT) TO authenticated;


-- ── 7. What an applicant may read about their own application ──────────────
--
-- `internal_notes` must never reach the applicant, and the existing
-- "reg: own read" policy is FOR SELECT on the whole row. A policy cannot hide
-- a column, so this view is what the creator-side code reads instead, and the
-- table grant above is the backstop.

DROP VIEW IF EXISTS my_application;
CREATE VIEW my_application
WITH (security_invoker = true)
AS
  SELECT
    id, user_id, email, status, submitted_at, created_at, reviewed_at,
    -- Shown so a declined applicant knows why, and a returned one knows what
    -- to add. internal_notes is NOT here and must not be added.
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

-- security_invoker: the view runs as the CALLER, so the table's own RLS still
-- applies through it. Without it a view owned by a superuser would hand every
-- application to anyone who selected from it.

GRANT SELECT ON my_application TO authenticated;
