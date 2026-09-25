-- ═══════════════════════════════════════════════════════════════════════════
--  044 — Inviting a CRM creator into Signal, once (idempotent — safe to re-run)
--
--  Airtable holds research and prospects as well as signed creators. Being
--  in Airtable must NOT mean getting a Signal account. The trigger is a
--  person: staff press "Invite to Signal" on a creator's CRM record
--  (HUMAN APPROVAL). This table makes that act safe:
--
--    · one row per Airtable record (primary key) — a double click, a retry
--      or two staff at once cannot send two invitations; a row in
--      'inviting' is a claim, and a second request is told it is under way;
--    · who invited, when, the Signal account it produced, and any error —
--      a failed invite is recorded and may be retried; a sent one may not;
--    · 'joined' is set by the database the first time the invited person
--      actually signs in, so "invited" and "onboarded" stay different facts.
--
--  The account link itself is profiles.airtable_creator_record_id (037).
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS airtable_invites (
  airtable_record_id TEXT        PRIMARY KEY CHECK (airtable_record_id ~ '^rec[A-Za-z0-9]{14,}$'),
  email              TEXT        NOT NULL,
  user_id            UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  status             TEXT        NOT NULL DEFAULT 'inviting'
                                 CHECK (status IN ('inviting', 'invited', 'linked', 'joined', 'failed')),
  invited_by         UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  invited_at         TIMESTAMPTZ,
  joined_at          TIMESTAMPTZ,
  last_error         TEXT,
  airtable_synced_at TIMESTAMPTZ,
  airtable_sync_error TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS airtable_invites_user ON airtable_invites (user_id);

ALTER TABLE airtable_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON airtable_invites FROM anon, authenticated, PUBLIC;
GRANT SELECT ON airtable_invites TO authenticated;
DROP POLICY IF EXISTS "airtable invites: staff read" ON airtable_invites;
CREATE POLICY "airtable invites: staff read" ON airtable_invites
  FOR SELECT TO authenticated USING (is_agency_staff());
-- Writes: the server only (service role), after its own staff check.

-- Joined = first real sign-in of an invited account.
CREATE OR REPLACE FUNCTION mark_invite_joined() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.last_sign_in_at IS NOT NULL AND OLD.last_sign_in_at IS NULL THEN
    UPDATE airtable_invites SET status = 'joined', joined_at = NEW.last_sign_in_at, updated_at = NOW()
     WHERE user_id = NEW.id AND status = 'invited';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS mark_invite_joined ON auth.users;
CREATE TRIGGER mark_invite_joined AFTER UPDATE OF last_sign_in_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION mark_invite_joined();

DO $$ BEGIN RAISE NOTICE 'airtable invites: one per record, human-triggered, joined on first sign-in'; END $$;
