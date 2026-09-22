-- ═══════════════════════════════════════════════════════════════════════════
--  024 — The primary niche belongs in the niches array
--        (idempotent — safe to re-run)
--
--  THE DEFECT. Migration 018 states the contract plainly:
--
--      "profiles.niche holds the first of these as the primary label;
--       this is what matching should read."   -- on profiles.niches
--
--  So `niches` is meant to CONTAIN the primary, with `niche` as a convenience
--  label for the first of them. The creator application (023) broke that: it
--  asks for a main category and "anything else you cover" as two separate
--  chip groups, so an applicant who picks Fashion as their main category and
--  Lifestyle + Beauty as extras produces
--
--      primary_niche = 'Fashion'
--      niches        = {Lifestyle, Beauty}
--
--  and approve_application copied both across verbatim. The resulting profile
--  says niche='Fashion' while niches excludes Fashion entirely — so a Fashion
--  campaign filtering on `niches` does not match the Fashion creator. Found
--  by driving the real application form and reading the row it produced.
--
--  FIXED IN THE DATABASE, not only in the form. The invariant is a property
--  of the data, and approve_application is not the only thing that will ever
--  write these columns. Doing it here means a future caller cannot reopen the
--  same hole by forgetting.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. The merge, as a function both the trigger and the backfill use ──────

-- The primary first, then the rest in the order they were chosen, with
-- duplicates (including case variants) and blanks dropped. ORDER MATTERS:
-- several surfaces show niches[1] as the label, so the primary must stay
-- first — which is why this re-sorts by original position after DISTINCT ON,
-- whose own ordering is by the dedup key, not by choice order.
CREATE OR REPLACE FUNCTION merge_primary_niche(p_niche TEXT, p_niches TEXT[])
RETURNS TEXT[]
LANGUAGE SQL
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  WITH src AS (
    SELECT n, ord
      FROM unnest(
        CASE WHEN COALESCE(btrim(p_niche), '') = '' THEN COALESCE(p_niches, '{}')
             ELSE ARRAY[btrim(p_niche)] || COALESCE(p_niches, '{}')
        END
      ) WITH ORDINALITY AS t(n, ord)
     WHERE COALESCE(btrim(n), '') <> ''
  ),
  firsts AS (
    SELECT n, MIN(ord) AS ord FROM src GROUP BY lower(btrim(n)), n
  ),
  deduped AS (
    SELECT DISTINCT ON (lower(btrim(n))) n, ord FROM firsts ORDER BY lower(btrim(n)), ord
  )
  SELECT COALESCE(ARRAY(SELECT n FROM deduped ORDER BY ord), '{}');
$$;

REVOKE ALL ON FUNCTION merge_primary_niche(TEXT, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION merge_primary_niche(TEXT, TEXT[]) TO authenticated;

-- ── 2. Hold the invariant on every write to profiles ───────────────────────

CREATE OR REPLACE FUNCTION profiles_niche_invariant()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Only act when there is a primary to merge. A profile with niches and no
  -- primary is left alone; nothing is invented.
  IF COALESCE(btrim(NEW.niche), '') <> '' THEN
    NEW.niches := merge_primary_niche(NEW.niche, NEW.niches);
  ELSIF NEW.niches IS NOT NULL AND cardinality(NEW.niches) > 0 THEN
    -- The reverse case: niches set, no primary label. 018 says `niche` is the
    -- first of them, so make that true rather than leaving it blank.
    NEW.niche := NEW.niches[1];
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_niche_invariant_trg ON profiles;
CREATE TRIGGER profiles_niche_invariant_trg
  BEFORE INSERT OR UPDATE OF niche, niches ON profiles
  FOR EACH ROW EXECUTE FUNCTION profiles_niche_invariant();

-- ── 3. Repair the rows already written ─────────────────────────────────────

UPDATE profiles
   SET niches = merge_primary_niche(niche, niches)
 WHERE COALESCE(btrim(niche), '') <> ''
   AND (niches IS NULL OR NOT (lower(btrim(niche)) = ANY (SELECT lower(btrim(x)) FROM unnest(niches) x)));

UPDATE profiles
   SET niche = niches[1]
 WHERE COALESCE(btrim(niche), '') = ''
   AND niches IS NOT NULL AND cardinality(niches) > 0;
