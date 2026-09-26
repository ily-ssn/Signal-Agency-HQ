-- ═══════════════════════════════════════════════════════════════════════════
--  055 — What a creator actually needs from Signal (idempotent, additive)
--
--  At the end of the application, in their own words:
--    signal_need         "What is the one thing you need most from Signal right
--                        now?" — REQUIRED to submit (checked here, not only in
--                        the form).
--    support_interests   "What would you most like Signal to help you with?" —
--                        a fixed set of keys, several allowed, no duplicates.
--    support_other       their words when they pick "Other".
--
--  Stored on the APPLICATION (what they said when they applied) and copied to
--  the PROFILE on approval (the living record they can update later). Nothing
--  existing is changed or dropped; old rows simply have no answer.
--
--  The team's side lives in creator_support — STAFF ONLY, because creators
--  can read their own profile row: what we're helping them achieve, their
--  biggest pain point, and what to focus on first.
--
--  "Financial / production support where eligible" is an interest a creator
--  can express. It is not an entitlement, and nothing here grants anything.
-- ═══════════════════════════════════════════════════════════════════════════

-- The allowed interests. Adding one later means updating this and the form.
CREATE OR REPLACE FUNCTION support_interests_ok(p TEXT[])
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
  SELECT p IS NULL OR (
    cardinality(p) <= 16
    AND p <@ ARRAY['brand_deals', 'brand_outreach', 'negotiation', 'contracts', 'content_strategy',
                   'reach', 'engagement', 'analytics', 'video_editing', 'design', 'portfolio',
                   'collaborations', 'campaign_management', 'production_support', 'career_growth', 'other']::TEXT[]
    AND cardinality(p) = (SELECT count(DISTINCT x) FROM unnest(p) AS x)
  );
$$;

-- ── The application ──────────────────────────────────────────────────────────
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS signal_need TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS support_interests TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS support_other TEXT;
ALTER TABLE pending_registrations DROP CONSTRAINT IF EXISTS pending_registrations_needs_check;
ALTER TABLE pending_registrations ADD CONSTRAINT pending_registrations_needs_check CHECK (
  (signal_need IS NULL OR char_length(signal_need) <= 1000)
  AND support_interests_ok(support_interests)
  AND (support_other IS NULL OR char_length(support_other) <= 120)
);

-- 025 narrowed the grants to named columns; new columns are in none of them.
GRANT SELECT (signal_need, support_interests, support_other) ON pending_registrations TO authenticated;
GRANT INSERT (signal_need, support_interests, support_other) ON pending_registrations TO authenticated;
GRANT UPDATE (signal_need, support_interests, support_other) ON pending_registrations TO authenticated;

-- ── The profile (the living record) ──────────────────────────────────────────
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS signal_need TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS support_interests TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS support_other TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS signal_need_updated_at TIMESTAMPTZ;
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_needs_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_needs_check CHECK (
  (signal_need IS NULL OR char_length(signal_need) <= 1000)
  AND support_interests_ok(support_interests)
  AND (support_other IS NULL OR char_length(support_other) <= 120)
);

-- Tidy on the way in, on both tables: trimmed text, blank → NULL, and no
-- stray "Other" text once Other is no longer ticked.
CREATE OR REPLACE FUNCTION tidy_creator_needs() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.signal_need := NULLIF(trim(COALESCE(NEW.signal_need, '')), '');
  NEW.support_other := NULLIF(trim(COALESCE(NEW.support_other, '')), '');
  NEW.support_interests := COALESCE(NEW.support_interests, '{}');
  IF NOT ('other' = ANY (NEW.support_interests)) THEN NEW.support_other := NULL; END IF;
  IF TG_TABLE_NAME = 'profiles' AND (TG_OP = 'INSERT'
       OR NEW.signal_need IS DISTINCT FROM OLD.signal_need
       OR NEW.support_interests IS DISTINCT FROM OLD.support_interests
       OR NEW.support_other IS DISTINCT FROM OLD.support_other) THEN
    NEW.signal_need_updated_at := now();
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS pending_registrations_tidy_needs ON pending_registrations;
CREATE TRIGGER pending_registrations_tidy_needs BEFORE INSERT OR UPDATE OF signal_need, support_interests, support_other
  ON pending_registrations FOR EACH ROW EXECUTE FUNCTION tidy_creator_needs();
DROP TRIGGER IF EXISTS profiles_tidy_needs ON profiles;
CREATE TRIGGER profiles_tidy_needs BEFORE INSERT OR UPDATE OF signal_need, support_interests, support_other
  ON profiles FOR EACH ROW EXECUTE FUNCTION tidy_creator_needs();

-- Required to SUBMIT — the applicant's own submission only, exactly like the
-- 18+ confirmation (040). Drafts save without it; staff-created rows, and
-- everything already submitted before this existed, are untouched.
CREATE OR REPLACE FUNCTION require_signal_need() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'pending'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'pending')
     AND COALESCE(auth.role(), '') = 'authenticated'
     AND NOT is_agency_staff()
  THEN
    IF char_length(trim(COALESCE(NEW.signal_need, ''))) < 10 THEN
      RAISE EXCEPTION 'signal_need: tell us, in a sentence, the one thing you need most from Signal.'
        USING ERRCODE = 'check_violation';
    END IF;
    IF 'other' = ANY (COALESCE(NEW.support_interests, '{}')) AND NULLIF(trim(COALESCE(NEW.support_other, '')), '') IS NULL THEN
      RAISE EXCEPTION 'support_other: you ticked Other — tell us briefly what it is.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS require_signal_need ON pending_registrations;
CREATE TRIGGER require_signal_need BEFORE INSERT OR UPDATE OF status ON pending_registrations
  FOR EACH ROW EXECUTE FUNCTION require_signal_need();

-- On approval the answers become part of their profile. A profile that
-- already has its own answer keeps it (it's newer).
CREATE OR REPLACE FUNCTION copy_needs_on_approval() RETURNS TRIGGER LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' AND NEW.user_id IS NOT NULL
     AND (NEW.signal_need IS NOT NULL OR cardinality(NEW.support_interests) > 0) THEN
    UPDATE profiles p SET
      signal_need       = COALESCE(p.signal_need, NEW.signal_need),
      support_interests = CASE WHEN cardinality(p.support_interests) = 0 THEN NEW.support_interests ELSE p.support_interests END,
      support_other     = CASE WHEN cardinality(p.support_interests) = 0 THEN NEW.support_other ELSE p.support_other END
    WHERE p.id = NEW.user_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS copy_needs_on_approval ON pending_registrations;
CREATE TRIGGER copy_needs_on_approval AFTER UPDATE OF status ON pending_registrations
  FOR EACH ROW EXECUTE FUNCTION copy_needs_on_approval();

-- ── The views: `*` and column lists are fixed when a view is created ────────
DROP VIEW IF EXISTS staff_applications;
CREATE VIEW staff_applications AS
  SELECT * FROM pending_registrations WHERE is_agency_staff();
GRANT SELECT ON staff_applications TO authenticated;

DROP VIEW IF EXISTS my_application;
CREATE VIEW my_application WITH (security_invoker = true) AS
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
    terms_accepted_at, review_consent_at, agreement_signed_at,
    signal_need, support_interests, support_other
  FROM pending_registrations
  WHERE user_id = auth.uid();
GRANT SELECT ON my_application TO authenticated;

-- ── The team's side: staff only ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS creator_support (
  creator_id  UUID        PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  goal        TEXT        CHECK (goal IS NULL OR char_length(goal) <= 600),        -- what we're helping them achieve
  pain_point  TEXT        CHECK (pain_point IS NULL OR char_length(pain_point) <= 600), -- their biggest current pain point
  focus       TEXT        CHECK (focus IS NULL OR char_length(focus) <= 600),      -- what we focus on first
  updated_by  UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE creator_support ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "creator support: staff" ON creator_support;
CREATE POLICY "creator support: staff" ON creator_support FOR ALL TO authenticated
  USING (is_agency_staff()) WITH CHECK (is_agency_staff());
REVOKE ALL ON creator_support FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON creator_support TO authenticated;

CREATE OR REPLACE FUNCTION creator_support_stamp() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by);
  NEW.goal := NULLIF(trim(COALESCE(NEW.goal, '')), '');
  NEW.pain_point := NULLIF(trim(COALESCE(NEW.pain_point, '')), '');
  NEW.focus := NULLIF(trim(COALESCE(NEW.focus, '')), '');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS creator_support_stamp ON creator_support;
CREATE TRIGGER creator_support_stamp BEFORE INSERT OR UPDATE ON creator_support
  FOR EACH ROW EXECUTE FUNCTION creator_support_stamp();
