-- ═══════════════════════════════════════════════════════════════════════════
--  034 — The media kit editor actually saves
--        (idempotent — safe to re-run)
--
--  THE DEFECT. The media kit page has an editor: a bio, a location, a niche,
--  which platforms to show, four rates, and which past brands to list. At the
--  bottom is a button reading "Publish Changes". It did this:
--
--      function handlePublish() {
--        setPublishing(true);
--        setTimeout(() => { setPublishing(false); setPublished(true); }, 900);
--      }
--
--  Nine hundred milliseconds, then "Changes Published". Nothing was written.
--  Every rate a creator set was gone on reload, and the public kit a brand
--  opens never saw any of it — that page computed rates from follower counts
--  and had no idea the creator had set their own.
--
--  WHAT THIS ADDS. One JSONB column. The editor's contents are a document
--  that belongs to one creator and is read as a whole, so it is one column
--  rather than eight that each need a grant, a default and a migration the
--  next time the kit gains a field.
--
--  `updated_at` inside the document rather than a column of its own: it is
--  part of what the editor saved, not part of the row's identity.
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
