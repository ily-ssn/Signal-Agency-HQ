-- ═══════════════════════════════════════════════════════════════════════════
--  054 — The Signal Playbook (idempotent)
--
--  How Signal does things, written down once by the people who know, so the
--  rest of the team — and every staff AI feature — works from it:
--
--    playbook_entries    one section each: a heading, the question it answers,
--                        and the answer in Signal's own words. Seeded with
--                        headings and questions ONLY — never with rules
--                        nobody wrote. Every staff member reads; owner and
--                        admin write.
--    playbook_questions  what staff asked that the Playbook did not answer,
--                        so the gaps show up for someone to fill.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS playbook_entries (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        TEXT        NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{2,60}$'),
  title       TEXT        NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  prompt      TEXT        NOT NULL DEFAULT '' CHECK (char_length(prompt) <= 600),
  body        TEXT        NOT NULL DEFAULT '' CHECK (char_length(body) <= 12000),
  position    INT         NOT NULL DEFAULT 100,
  updated_by  UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS playbook_questions (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  question    TEXT        NOT NULL CHECK (char_length(question) BETWEEN 3 AND 500),
  asked_by    UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  answered    BOOLEAN     NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS playbook_questions_open_idx ON playbook_questions (answered, created_at DESC);

CREATE OR REPLACE FUNCTION is_playbook_editor()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('owner', 'admin'));
$$;
REVOKE ALL ON FUNCTION is_playbook_editor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION is_playbook_editor() TO authenticated;

ALTER TABLE playbook_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE playbook_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "playbook: staff read" ON playbook_entries;
CREATE POLICY "playbook: staff read" ON playbook_entries FOR SELECT TO authenticated USING (is_agency_staff());
DROP POLICY IF EXISTS "playbook: editors write" ON playbook_entries;
CREATE POLICY "playbook: editors write" ON playbook_entries FOR ALL TO authenticated
  USING (is_playbook_editor()) WITH CHECK (is_playbook_editor());

DROP POLICY IF EXISTS "playbook questions: staff" ON playbook_questions;
CREATE POLICY "playbook questions: staff" ON playbook_questions FOR SELECT TO authenticated USING (is_agency_staff());
DROP POLICY IF EXISTS "playbook questions: staff ask" ON playbook_questions;
CREATE POLICY "playbook questions: staff ask" ON playbook_questions FOR INSERT TO authenticated
  WITH CHECK (is_agency_staff() AND asked_by = auth.uid());
DROP POLICY IF EXISTS "playbook questions: editors resolve" ON playbook_questions;
CREATE POLICY "playbook questions: editors resolve" ON playbook_questions FOR UPDATE TO authenticated
  USING (is_playbook_editor()) WITH CHECK (is_playbook_editor());
DROP POLICY IF EXISTS "playbook questions: editors delete" ON playbook_questions;
CREATE POLICY "playbook questions: editors delete" ON playbook_questions FOR DELETE TO authenticated USING (is_playbook_editor());

REVOKE ALL ON playbook_entries, playbook_questions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON playbook_entries, playbook_questions TO authenticated;

-- Stamp who changed a section, and when.
CREATE OR REPLACE FUNCTION playbook_stamp() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS playbook_entries_stamp ON playbook_entries;
CREATE TRIGGER playbook_entries_stamp BEFORE INSERT OR UPDATE ON playbook_entries
  FOR EACH ROW EXECUTE FUNCTION playbook_stamp();

-- Headings and questions only. The answers are Signal's to write.
INSERT INTO playbook_entries (slug, title, prompt, position) VALUES
  ('applications',  'Judging an application',   'What makes you say yes? What makes you say no? Which gaps are fine and which are deal-breakers?', 10),
  ('declining',     'Saying no, kindly',        'How do we word a decline or a request for more information? What do we never say?', 20),
  ('voice',         'How Signal talks',         'Tone with creators and with brands. Words we use, words we avoid. How formal, how warm?', 30),
  ('support',       'Answering creators',       'How fast do we reply? What can any team member answer, and what goes to Shayne?', 40),
  ('briefs',        'A good brief',             'What must every brief include before it goes to a creator? What do creators always ask that a brief should answer?', 50),
  ('content',       'Reviewing content',        'What do we check before content goes to the brand? When do we send it back? How do we word feedback?', 60),
  ('matching',      'Choosing creators',        'How do we pick creators for a campaign? What matters most: audience, category, past work, reliability?', 70),
  ('deals',         'Terms we accept',          'Usage, paid media, exclusivity, revisions, payment days: what is normal for us, what do we push back on, what do we refuse?', 80),
  ('brands',        'Brands we won''t work with', 'Categories or behaviour that rule a brand out. Red flags in a first conversation.', 90),
  ('money',         'Money and payouts',        'Commission, when creators get paid, how we chase late brand payments, what we tell a creator who asks.', 100),
  ('late',          'When things go wrong',     'A creator misses a deadline, a brand goes quiet, content gets rejected twice: what do we do?', 110),
  ('reporting',     'Reporting to brands',      'What goes in a campaign report? What do brands care about most?', 120)
ON CONFLICT (slug) DO NOTHING;
