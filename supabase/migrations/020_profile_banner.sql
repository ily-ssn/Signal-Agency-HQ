-- ═══════════════════════════════════════════════════════════════════════════
--  020 — A banner for the media kit
--        (additive and idempotent — safe to re-run)
--
--  The media kit header was a flat block of the accent colour with initials
--  on it. That is fine as a fallback and poor as a default: a media kit is
--  the page a creator sends to a brand, and a solid acid rectangle says
--  nothing about the person or their work.
--
--  Stored as a URL, like avatar_url, pointing at the same public `avatars`
--  bucket. One bucket rather than two: the access rules are identical — both
--  are images a creator intends to be publicly visible on their media kit —
--  and a second bucket would be a second set of policies to keep in step.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS banner_url TEXT;

COMMENT ON COLUMN profiles.banner_url IS
  'Media kit header image. Public by intent — the media kit is shown to brands.';
