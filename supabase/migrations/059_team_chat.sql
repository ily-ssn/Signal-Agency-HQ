-- ═══════════════════════════════════════════════════════════════════════════
--  059 — Team chat: staff message each other (idempotent, additive)
--
--  Separate from Support (comms_messages), which is creator ↔ Signal and
--  readable by every staff member. Team chat has two kinds of thread:
--    'team'           the whole team — every staff member
--    'dm:<a>:<b>'     two people, ids in sorted order — ONLY those two
--  So a private message between Eirine and Shayne is private from the rest
--  of the team too. Creators can never read or write any of it.
-- ═══════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS team_messages (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  thread     TEXT        NOT NULL,
  sender_id  UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  body       TEXT        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT team_messages_thread_shape CHECK (
    thread = 'team' OR thread ~ '^dm:[0-9a-f-]{36}:[0-9a-f-]{36}$'),
  CONSTRAINT team_messages_body_len CHECK (length(btrim(body)) BETWEEN 1 AND 4000)
);
CREATE INDEX IF NOT EXISTS team_messages_thread_idx ON team_messages (thread, created_at DESC);

-- Who has read each thread up to when (for unread dots).
CREATE TABLE IF NOT EXISTS team_reads (
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  thread     TEXT        NOT NULL,
  read_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, thread)
);

-- May the signed-in person see / post in this thread?
CREATE OR REPLACE FUNCTION team_thread_member(p_thread TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT is_agency_staff() AND (
    p_thread = 'team'
    OR (p_thread LIKE 'dm:%' AND auth.uid()::text IN (split_part(p_thread, ':', 2), split_part(p_thread, ':', 3)))
  );
$$;
REVOKE ALL ON FUNCTION team_thread_member(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION team_thread_member(TEXT) TO authenticated;

ALTER TABLE team_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON team_messages, team_reads FROM anon, PUBLIC;
GRANT SELECT, INSERT ON team_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE ON team_reads TO authenticated;

DROP POLICY IF EXISTS "team: read own threads" ON team_messages;
CREATE POLICY "team: read own threads" ON team_messages FOR SELECT
  USING ((SELECT team_thread_member(thread)));
DROP POLICY IF EXISTS "team: post as yourself" ON team_messages;
CREATE POLICY "team: post as yourself" ON team_messages FOR INSERT
  WITH CHECK (sender_id = (SELECT auth.uid()) AND (SELECT team_thread_member(thread))
    -- a DM must be between two staff members
    AND (thread = 'team' OR (
      is_staff_profile(split_part(thread, ':', 2)::uuid) AND is_staff_profile(split_part(thread, ':', 3)::uuid)
      AND split_part(thread, ':', 2) < split_part(thread, ':', 3))));

DROP POLICY IF EXISTS "team: own read marks" ON team_reads;
CREATE POLICY "team: own read marks" ON team_reads FOR ALL
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT team_thread_member(thread)));

-- Live updates (RLS still decides who receives each row).
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'team_messages') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE team_messages;
  END IF;
END $$;
