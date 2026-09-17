-- ─────────────────────────────────────────────────────────────────────────────
--  011 — profile links
--
--  Settings offered fields for X, Threads, LinkedIn and a website, and the
--  profiles table had no columns for any of them. They could be typed and
--  they could never be saved, which is the worst of both: the form implied
--  the data was kept.
--
--  Added rather than removed from the UI because a website in particular is
--  what a brand asks a creator for, and the media kit has somewhere to put it.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS twitter_handle  TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS threads_handle  TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS linkedin_handle TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS website_url     TEXT;

-- RLS is unchanged: the existing profiles policies already scope a creator to
-- their OWN row for UPDATE, and these columns inherit that. Adding a column
-- does not widen a policy, but stating it here so the next reader does not
-- have to go and check.
--
-- No index. These are displayed, never filtered on.

COMMENT ON COLUMN profiles.twitter_handle  IS 'X/Twitter handle, without the @.';
COMMENT ON COLUMN profiles.threads_handle  IS 'Threads handle, without the @.';
COMMENT ON COLUMN profiles.linkedin_handle IS 'LinkedIn vanity name or full URL.';
COMMENT ON COLUMN profiles.website_url     IS 'Personal site. Stored as typed; validated at the UI.';
