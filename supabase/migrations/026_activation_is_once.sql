-- ═══════════════════════════════════════════════════════════════════════════
--  026 — Activation happens once, and cannot be undone by a status change
--        (idempotent — safe to re-run)
--
--  THE DEFECT. 023 copies the application onto the profile on approval. That
--  copy must happen exactly once, or it overwrites edits the creator has made
--  since. The guard added for that was:
--
--      IF r.status = 'approved' THEN ... RETURN TRUE; END IF;
--
--  which keys on the APPLICATION'S CURRENT STATUS — and a manager can move
--  that backwards. This sequence wipes a creator's profile:
--
--      approve                      -> profile built from the application
--      creator rewrites their bio   -> profile now differs from the application
--      manager takes another look   -> review_application(..., 'under_review')
--      manager approves again       -> status is no longer 'approved', so the
--                                      guard does not fire and the ORIGINAL
--                                      application bio is copied back over
--
--  Reproduced exactly that way. "Take another look at an approved creator" is
--  an ordinary thing for a manager to do, and it silently destroyed creator
--  data. The earlier fix held only for the path it was tested on.
--
--  THE FIX. Guard on a fact that only ever moves forwards: the moment the
--  application was used to build a profile. A status can go backwards;
--  `activated_at` cannot.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE pending_registrations
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

COMMENT ON COLUMN pending_registrations.activated_at IS
  'When this application was copied onto the profile. Set once, by '
  'approve_application. Its presence — not the status — is what stops a '
  'second copy overwriting the creator''s own edits.';

-- Backfill: anything already approved has, by definition, been activated.
-- Without this an existing approved application would be copied again on the
-- next approval, which is the exact bug this migration closes.
UPDATE pending_registrations
   SET activated_at = COALESCE(reviewed_at, NOW())
 WHERE status = 'approved' AND activated_at IS NULL;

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

  -- ALREADY ACTIVATED: restore access and stop. After the first approval the
  -- PROFILE is the record and the application is history. Note this checks
  -- activated_at, not status — status is reversible, this is not.
  IF r.activated_at IS NOT NULL THEN
    UPDATE profiles SET approval_status = 'approved' WHERE id = r.user_id;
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
    -- Merged, not copied: the primary belongs IN the array (018's contract,
    -- restored by 024). The trigger would do this anyway; doing it here too
    -- keeps the intent visible at the call site.
    niches              = merge_primary_niche(
                            COALESCE(NULLIF(r.primary_niche, ''), r.niches[1], p.niche),
                            COALESCE(r.niches, p.niches)),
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
    instagram_followers = COALESCE(r.instagram_followers, p.instagram_followers),
    tiktok_followers    = COALESCE(r.tiktok_followers, p.tiktok_followers),
    youtube_subscribers = COALESCE(r.youtube_subscribers, p.youtube_subscribers),
    average_views       = COALESCE(r.average_views, p.average_views),
    audience_countries  = COALESCE(r.audience_countries, p.audience_countries),
    audience_age_range  = COALESCE(NULLIF(r.audience_age_range, ''), p.audience_age_range),
    audience_gender_split = COALESCE(NULLIF(r.audience_gender_split, ''), p.audience_gender_split)
  WHERE p.id = r.user_id;

  UPDATE pending_registrations SET
    status       = 'approved',
    activated_at = NOW(),
    reviewed_at  = NOW(),
    reviewed_by  = auth.uid(),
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

-- `activated_at` is staff-only information about the account, not a message
-- to the applicant, so it stays out of both the applicant's grant and
-- my_application. staff_applications selects * and picks it up.
REVOKE SELECT (activated_at) ON pending_registrations FROM authenticated;
