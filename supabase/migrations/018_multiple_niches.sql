-- ═══════════════════════════════════════════════════════════════════════════
--  018 — A creator can have more than one niche
--        (additive and idempotent — safe to re-run)
--
--  `profiles.niche` is a single TEXT column, so a creator who does fashion
--  AND beauty had to pick one and be wrong about the other. That is the
--  common case, not the exception, and it costs Signal matches: a brief for
--  beauty creators would never surface someone filed under fashion.
--
--  `niche` IS KEPT, not replaced. It is read in several places — the media
--  kit, the campaign candidate list, the roster view — and the primary niche
--  is genuinely useful as a one-word label. It now holds the FIRST selection,
--  so everything that reads it keeps working unchanged, while `niches` holds
--  the full set for matching and filtering.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS niches TEXT[];

COMMENT ON COLUMN profiles.niches IS
  'Every niche a creator works in. profiles.niche holds the first of these as the primary label; this is what matching should read.';

-- Backfill from the single column so existing creators are not left with an
-- empty array that reads as "no niches" when they have one.
UPDATE profiles
SET niches = ARRAY[niche]
WHERE niche IS NOT NULL AND btrim(niche) <> ''
  AND (niches IS NULL OR cardinality(niches) = 0);

-- Staff filter the roster by niche, and a GIN index is what makes `&&` and
-- `@>` on an array fast enough to do that interactively.
CREATE INDEX IF NOT EXISTS profiles_niches_idx ON profiles USING GIN (niches);
