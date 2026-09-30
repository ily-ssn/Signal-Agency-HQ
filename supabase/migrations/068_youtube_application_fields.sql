-- ═══════════════════════════════════════════════════════════════════════════
--  068 — Two YouTube answers on the creator application (idempotent, additive)
--
--  · upload_frequency      How often they upload to YouTube. A fixed set, so
--                          the team can sort and compare.
--  · shorts_average_views  Typical views on recent Shorts. average_views stays
--                          the headline (long-form, for a YouTuber); Shorts
--                          perform so differently that one number misleads.
--
--  Both optional and nullable: no existing application changes. The form
--  asks them only of YouTube creators, and saves without them until this
--  has run (db.ts checks), so the order of deploy and SQL doesn't matter.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS upload_frequency TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS shorts_average_views INTEGER;

ALTER TABLE pending_registrations DROP CONSTRAINT IF EXISTS pending_registrations_upload_frequency_check;
ALTER TABLE pending_registrations ADD CONSTRAINT pending_registrations_upload_frequency_check CHECK (
  upload_frequency IS NULL
  OR upload_frequency IN ('several_weekly', 'weekly', 'fortnightly', 'monthly', 'less_than_monthly'));
ALTER TABLE pending_registrations DROP CONSTRAINT IF EXISTS pending_registrations_shorts_views_check;
ALTER TABLE pending_registrations ADD CONSTRAINT pending_registrations_shorts_views_check CHECK (
  shorts_average_views IS NULL OR shorts_average_views BETWEEN 0 AND 2000000000);

-- The applicant reads and writes their own (025 made the table's grants
-- per column, so new columns are unreadable until granted).
GRANT SELECT (upload_frequency, shorts_average_views) ON pending_registrations TO authenticated;
GRANT UPDATE (upload_frequency, shorts_average_views) ON pending_registrations TO authenticated;

-- Views fix their column list when created: re-create both so they carry the
-- new columns. Definitions otherwise identical to 055.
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
    signal_need, support_interests, support_other,
    upload_frequency, shorts_average_views
  FROM pending_registrations
  WHERE user_id = auth.uid();
GRANT SELECT ON my_application TO authenticated;
