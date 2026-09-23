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
