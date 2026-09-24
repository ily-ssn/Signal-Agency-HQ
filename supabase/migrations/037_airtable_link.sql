-- ═══════════════════════════════════════════════════════════════════════════
--  037 — One creator, two systems, one link
--        (idempotent — safe to re-run)
--
--  SIGNAL NOW HAS TWO RECORDS PER CREATOR and they are not the same thing:
--
--    Supabase `profiles`   the ACCOUNT. Who they are when they sign in, what
--                          they may see, whether they are approved, and the
--                          data their own dashboard and public media kit are
--                          built from. Owned by Signal, written by the
--                          creator, protected by RLS.
--
--    Airtable Creators     the CRM RECORD. What the agency is doing about
--                          them: status, assigned manager, last contact,
--                          next action, internal notes, commission. Owned by
--                          the team, never seen by the creator.
--
--  MOST CREATORS IN THE CRM HAVE NO ACCOUNT — they are leads, and always
--  will be until they sign. So this is a nullable link, not a foreign key,
--  and absolutely not a merge.
--
--  WHAT IS DELIBERATELY NOT COPIED. Everything. Mirroring status or rate into
--  Supabase would create two answers to the same question, and the moment
--  somebody edits the wrong one they disagree silently. The canonical source
--  per field is:
--
--    · account, approval, membership, media kit, rates shown publicly
--        → Supabase. The creator edits these; the kit renders them.
--    · CRM status, manager, contact history, internal notes, commission
--        → Airtable. The team edits these; the creator never sees them.
--
--  The ONE field that necessarily exists in both is email, because Supabase
--  needs it to sign somebody in and Airtable needs it to email a lead who
--  has no account. That is the only mirrored value, and Supabase wins for
--  anybody who has an account.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS airtable_creator_record_id TEXT;

COMMENT ON COLUMN profiles.airtable_creator_record_id IS
  'The creator''s record in the Airtable CRM (recXXXXXXXXXXXXXX), when they have one. NULL is normal and expected: a creator can have a Signal account without a CRM record, and most CRM records are leads with no account. Nothing is copied between the two — this is a pointer, not a sync.';

-- Shape, not existence. Postgres cannot check that a record still exists in
-- Airtable, but it can refuse a value that could never be one — which is how
-- a pasted URL or a table id ends up in this column.
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_airtable_id_shape;
ALTER TABLE profiles ADD CONSTRAINT profiles_airtable_id_shape
  CHECK (airtable_creator_record_id IS NULL
         OR airtable_creator_record_id ~ '^rec[A-Za-z0-9]{14,}$');

-- One Airtable record cannot be two creators. Partial, because NULL is the
-- normal state and a plain unique index would allow only one of them.
DROP INDEX IF EXISTS profiles_airtable_record_idx;
CREATE UNIQUE INDEX profiles_airtable_record_idx
  ON profiles (airtable_creator_record_id)
  WHERE airtable_creator_record_id IS NOT NULL;

/**
 * Link a Signal account to its CRM record.
 *
 * SECURITY DEFINER and staff-only: this is an agency action, not something a
 * creator does to themselves. A creator who could set this could point their
 * account at somebody else's CRM record.
 *
 * Passing NULL unlinks, which has to be possible — a link made by mistake
 * must be undoable without a database console.
 */
CREATE OR REPLACE FUNCTION link_airtable_creator(p_profile UUID, p_record TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can link a CRM record.';
  END IF;

  IF p_record IS NOT NULL AND p_record !~ '^rec[A-Za-z0-9]{14,}$' THEN
    RAISE EXCEPTION 'That is not an Airtable record id.';
  END IF;

  UPDATE profiles SET airtable_creator_record_id = p_record WHERE id = p_profile;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No such creator.';
  END IF;
END; $$;

REVOKE ALL ON FUNCTION link_airtable_creator(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION link_airtable_creator(UUID, TEXT) TO authenticated;

-- ── Prove it ────────────────────────────────────────────────────────────────
DO $$
DECLARE
  a UUID;
  ok BOOLEAN;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'profiles' AND column_name = 'airtable_creator_record_id'
  ) THEN
    RAISE EXCEPTION 'The link column was not added.';
  END IF;

  SELECT id INTO a FROM profiles WHERE role = 'creator' ORDER BY created_at LIMIT 1;
  IF a IS NULL THEN
    RAISE NOTICE 'airtable link: column and rules in place (no creators to test against yet)';
    RETURN;
  END IF;

  -- A value that is not an Airtable id must be refused, or a pasted URL ends
  -- up in the column and every lookup for that creator silently misses.
  BEGIN
    UPDATE profiles SET airtable_creator_record_id = 'https://airtable.com/app/tbl/rec' WHERE id = a;
    RAISE EXCEPTION 'A non-record-id was accepted into the link column.';
  EXCEPTION
    WHEN check_violation THEN NULL;
  END;

  -- And a real one is accepted, then cleared.
  UPDATE profiles SET airtable_creator_record_id = 'recTESTTESTTEST01' WHERE id = a;
  SELECT airtable_creator_record_id = 'recTESTTESTTEST01' INTO ok FROM profiles WHERE id = a;
  IF NOT ok THEN RAISE EXCEPTION 'A valid record id was not stored.'; END IF;
  UPDATE profiles SET airtable_creator_record_id = NULL WHERE id = a;

  RAISE NOTICE 'airtable link: nullable pointer, shape checked, one record per creator';
END $$;
