-- ═══════════════════════════════════════════════════════════════════════════
--  "Signal could not save that" — which of the two possible causes is it?
--
--  Paste into the Supabase SQL editor and run. It changes NOTHING; it only
--  reports. Three answers, and each one says what to do next.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Has the database had the migrations the app expects? ────────────────
SELECT
  CASE WHEN has_column_privilege('authenticated', 'pending_registrations', 'email', 'UPDATE')
       THEN '030 HAS run — an applicant can write their email'
       ELSE '➜ 030 HAS NOT RUN. This is the cause: the form sends `email`, the '
            || 'database refuses any update that names it, so EVERY save fails. '
            || 'Run RUN_NEXT.sql.'
  END AS migration_030,
  CASE WHEN to_regclass('public.staff_campaigns') IS NOT NULL
       THEN '031 has run — the staff views exist'
       ELSE '➜ 031 HAS NOT RUN. Campaigns and the staff lineup will read empty. '
            || 'Run RUN_NEXT.sql.'
  END AS migration_031;

-- ── 2. Exactly which fields the form sends are NOT writable ────────────────
-- Empty result = the grants are complete and the cause is elsewhere.
SELECT c AS column_the_form_sends_but_cannot_write
  FROM unnest(ARRAY[
    'audience_age_range','audience_countries','audience_gender_split',
    'available_for_paid','avatar_url','average_views','bio','city',
    'content_formats','country','creator_type','display_name','dream_brands',
    'email','excluded_categories','full_name','instagram_followers',
    'instagram_handle','instagram_url','languages','legal_name',
    'media_kit_url','niches','other_social_urls','phone','portfolio_url',
    'preferred_brand_categories','preferred_campaign_types','preferred_currency',
    'previous_brands','primary_niche','primary_platform','rate_card',
    'review_consent_at','status','submitted_at','terms_accepted_at',
    'tiktok_followers','tiktok_handle','tiktok_url','timezone',
    'youtube_handle','youtube_subscribers','youtube_url'
  ]) AS c
 WHERE NOT has_column_privilege('authenticated', 'pending_registrations', c, 'UPDATE');

-- ── 3. If the grants are fine, it is the application's STATE ───────────────
-- A decided application cannot be edited by the person who submitted it, by
-- design. Reopen it from Applications → their row → "Let them apply again".
SELECT p.email,
       r.status      AS application_status,
       p.approval_status AS account_status,
       CASE
         WHEN r.status IN ('approved','rejected')
           THEN '➜ Decided, so it cannot be edited. Reopen it from the Applications page.'
         WHEN r.id IS NULL THEN 'No application row — a new one will be created on first save.'
         ELSE 'Editable. If it still will not save, the cause is in section 1 or 2 above.'
       END AS verdict
  FROM profiles p
  LEFT JOIN pending_registrations r ON r.user_id = p.id
 WHERE p.role = 'creator'
 ORDER BY r.status NULLS LAST, p.email;
