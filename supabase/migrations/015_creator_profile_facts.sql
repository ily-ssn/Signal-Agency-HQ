-- ═══════════════════════════════════════════════════════════════════════════
--  015 — Somewhere to put the onboarding answers
--        (idempotent — safe to re-run)
--
--  Onboarding asked four questions — how long you have been creating, the
--  formats you work in, whether you have worked with brands, and what you
--  want from the next year — and had no column for any of them. The answers
--  were CONCATENATED INTO A BIO SENTENCE ("2 - 5 years of experience creating
--  content. Specialises in: ...") and written to profiles.bio, which is what
--  the public media kit renders. So the only record of the answers was a
--  paragraph the creator never wrote, on a page carrying their name, and
--  editing their own bio destroyed the data.
--
--  These are facts about a creator's work, so they get fields. The bio goes
--  back to being theirs.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS tenure             text,
  -- Multi-select, so an array rather than a comma-joined string: the agency
  -- filters on these, and splitting text to filter is how the comma-joined
  -- version would have ended up.
  ADD COLUMN IF NOT EXISTS content_types      text[],
  ADD COLUMN IF NOT EXISTS worked_with_brands boolean,
  ADD COLUMN IF NOT EXISTS creator_goal       text;

COMMENT ON COLUMN profiles.tenure IS
  'How long the creator has been making content. Self-reported at onboarding.';
COMMENT ON COLUMN profiles.content_types IS
  'Formats the creator works in. Self-reported, multi-select.';
COMMENT ON COLUMN profiles.worked_with_brands IS
  'Whether the creator has done brand work before. NULL = not answered, which is different from false.';
COMMENT ON COLUMN profiles.creator_goal IS
  'What the creator says they want from the next year. Context for the team, not a commitment by Signal.';

-- Staff filter the roster by format and niche; a creator only ever reads
-- their own row, so the index is for the agency side.
CREATE INDEX IF NOT EXISTS profiles_content_types_idx
  ON profiles USING GIN (content_types);

-- No RLS change is needed: these sit on profiles, which already restricts a
-- creator to their own row and grants staff the wider read. Adding a column
-- does not widen either.
