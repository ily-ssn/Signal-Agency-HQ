-- ═══════════════════════════════════════════════════════════════════════════
--  Signal Agency HQ — Initial Database Schema
--  Run this in the Supabase SQL editor or via `supabase db push`
-- ═══════════════════════════════════════════════════════════════════════════

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- for text search

-- ── Enums ────────────────────────────────────────────────────────────────────

CREATE TYPE user_role          AS ENUM ('owner', 'admin', 'ops', 'creator');
CREATE TYPE creator_tier       AS ENUM ('nano', 'micro', 'macro', 'mega');
CREATE TYPE xp_level           AS ENUM ('emerging', 'rising', 'established', 'power', 'icon');
CREATE TYPE deal_stage         AS ENUM (
  'prospecting', 'pitched', 'negotiating', 'contracted',
  'brief_delivered', 'content_live', 'payment_pending', 'closed', 'lost'
);
CREATE TYPE deal_platform      AS ENUM ('instagram', 'tiktok', 'youtube', 'x', 'linkedin', 'multi');
CREATE TYPE notif_type         AS ENUM ('deal', 'payment', 'content', 'training', 'growth', 'negotiation', 'info', 'warning', 'success', 'ai');
CREATE TYPE brief_status       AS ENUM ('draft', 'sent', 'approved', 'rejected');
CREATE TYPE content_status     AS ENUM ('pending', 'approved', 'revision_requested');
CREATE TYPE lesson_type        AS ENUM ('video', 'written', 'assignment', 'quiz', 'download');
CREATE TYPE assignment_status  AS ENUM ('submitted', 'approved', 'needs_revision');
CREATE TYPE relationship_status AS ENUM ('prospect', 'active', 'inactive');
CREATE TYPE priority_level     AS ENUM ('urgent', 'high', 'normal', 'low');

-- ── profiles ─────────────────────────────────────────────────────────────────
-- Extends auth.users. Created automatically via trigger on sign-up.

CREATE TABLE profiles (
  id                  UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username            TEXT        UNIQUE NOT NULL,
  full_name           TEXT        NOT NULL,
  email               TEXT,
  role                user_role   NOT NULL DEFAULT 'creator',
  avatar_url          TEXT,
  bio                 TEXT,
  location            TEXT,
  -- creator-specific
  niche               TEXT,
  tier                creator_tier,
  xp                  INTEGER     NOT NULL DEFAULT 0,
  level               xp_level    NOT NULL DEFAULT 'emerging',
  health_score        SMALLINT    CHECK (health_score BETWEEN 0 AND 100),
  instagram_handle    TEXT,
  tiktok_handle       TEXT,
  youtube_handle      TEXT,
  instagram_followers INTEGER     DEFAULT 0,
  tiktok_followers    INTEGER     DEFAULT 0,
  youtube_subscribers INTEGER     DEFAULT 0,
  engagement_rate     NUMERIC(5,2),
  -- relationships
  manager_id          UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  -- metadata
  joined_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Auto-create profile on sign-up
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO profiles (id, username, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'creator')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── brands ───────────────────────────────────────────────────────────────────

CREATE TABLE brands (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name                TEXT        NOT NULL,
  logo_url            TEXT,
  industry            TEXT,
  niche_tags          TEXT[]      DEFAULT '{}',
  typical_budget_min  NUMERIC(10,2),
  typical_budget_max  NUMERIC(10,2),
  contact_name        TEXT,
  contact_email       TEXT,
  instagram_handle    TEXT,
  notes               TEXT,
  relationship_status relationship_status NOT NULL DEFAULT 'prospect',
  created_by          UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER brands_updated_at
  BEFORE UPDATE ON brands
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── deals ─────────────────────────────────────────────────────────────────────

CREATE TABLE deals (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id              UUID        REFERENCES brands(id) ON DELETE SET NULL,
  brand_name            TEXT        NOT NULL,
  brand_logo            TEXT,
  title                 TEXT        NOT NULL,
  stage                 deal_stage  NOT NULL DEFAULT 'prospecting',
  deal_value            NUMERIC(10,2) NOT NULL DEFAULT 0,
  agency_commission_pct NUMERIC(5,2)  NOT NULL DEFAULT 20,
  creator_payout        NUMERIC(10,2) GENERATED ALWAYS AS (
    deal_value * (1 - agency_commission_pct / 100)
  ) STORED,
  deliverables          TEXT,
  platform              deal_platform NOT NULL DEFAULT 'multi',
  deadline              DATE,
  brief_url             TEXT,
  contract_url          TEXT,
  notes                 TEXT,
  payment_status        TEXT,
  created_by            UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  assigned_to           UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER deals_updated_at
  BEFORE UPDATE ON deals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Many-to-many: deals ↔ creators
CREATE TABLE deal_creators (
  deal_id     UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  creator_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (deal_id, creator_id)
);

-- ── briefs ───────────────────────────────────────────────────────────────────

CREATE TABLE briefs (
  id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id      UUID         REFERENCES deals(id) ON DELETE CASCADE,
  creator_id   UUID         REFERENCES profiles(id) ON DELETE CASCADE,
  title        TEXT         NOT NULL,
  content      TEXT,
  deliverables TEXT[]       DEFAULT '{}',
  deadline     DATE,
  status       brief_status NOT NULL DEFAULT 'draft',
  created_by   UUID         REFERENCES profiles(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TRIGGER briefs_updated_at
  BEFORE UPDATE ON briefs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── content_approvals ────────────────────────────────────────────────────────

CREATE TABLE content_approvals (
  id          UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id    UUID           REFERENCES briefs(id) ON DELETE CASCADE,
  creator_id  UUID           REFERENCES profiles(id) ON DELETE CASCADE,
  content_url TEXT,
  caption     TEXT,
  status      content_status NOT NULL DEFAULT 'pending',
  feedback    TEXT,
  reviewed_by UUID           REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

-- ── notifications ─────────────────────────────────────────────────────────────

CREATE TABLE notifications (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title        TEXT        NOT NULL,
  message      TEXT,
  type         notif_type  NOT NULL DEFAULT 'info',
  subtype      TEXT,
  priority     priority_level NOT NULL DEFAULT 'normal',
  is_read      BOOLEAN     NOT NULL DEFAULT FALSE,
  action_label TEXT,
  action_page  TEXT,
  metadata     JSONB       DEFAULT '{}',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX notifications_user_id_idx ON notifications(user_id, is_read, created_at DESC);

-- ── comms_messages ────────────────────────────────────────────────────────────

CREATE TABLE comms_messages (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id    UUID        NOT NULL DEFAULT gen_random_uuid(),
  sender_id    UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  recipient_id UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  body         TEXT        NOT NULL,
  ai_suggested BOOLEAN     NOT NULL DEFAULT FALSE,
  is_read      BOOLEAN     NOT NULL DEFAULT FALSE,
  is_pinned    BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX comms_thread_idx ON comms_messages(thread_id, created_at);
CREATE INDEX comms_recipient_idx ON comms_messages(recipient_id, is_read);

-- ── training_programs ─────────────────────────────────────────────────────────

CREATE TABLE training_programs (
  id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  title            TEXT          NOT NULL,
  description      TEXT,
  thumbnail_color  TEXT          NOT NULL DEFAULT 'linear-gradient(135deg,#6366f1,#8b5cf6)',
  niche            TEXT,
  tier             creator_tier,
  is_mandatory     BOOLEAN       NOT NULL DEFAULT FALSE,
  order_index      SMALLINT      NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TRIGGER training_programs_updated_at
  BEFORE UPDATE ON training_programs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE training_modules (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id   UUID        NOT NULL REFERENCES training_programs(id) ON DELETE CASCADE,
  title        TEXT        NOT NULL,
  description  TEXT,
  order_index  SMALLINT    NOT NULL DEFAULT 0,
  xp_reward    INTEGER     NOT NULL DEFAULT 50,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE training_lessons (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id        UUID        NOT NULL REFERENCES training_modules(id) ON DELETE CASCADE,
  title            TEXT        NOT NULL,
  type             lesson_type NOT NULL DEFAULT 'written',
  content          TEXT,
  video_url        TEXT,
  download_url     TEXT,
  duration_minutes SMALLINT,
  order_index      SMALLINT    NOT NULL DEFAULT 0,
  is_required      BOOLEAN     NOT NULL DEFAULT TRUE,
  xp_reward        INTEGER     NOT NULL DEFAULT 10,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Creator progress
CREATE TABLE creator_training_progress (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id   UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  program_id   UUID        NOT NULL REFERENCES training_programs(id) ON DELETE CASCADE,
  progress_pct SMALLINT    NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  is_enrolled  BOOLEAN     NOT NULL DEFAULT TRUE,
  is_completed BOOLEAN     NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  enrolled_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (creator_id, program_id)
);

CREATE TABLE creator_lesson_completions (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id   UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  lesson_id    UUID        NOT NULL REFERENCES training_lessons(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (creator_id, lesson_id)
);

-- ── assignments ───────────────────────────────────────────────────────────────

CREATE TABLE assignments (
  id           UUID              PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id    UUID              NOT NULL REFERENCES training_lessons(id) ON DELETE CASCADE,
  creator_id   UUID              NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content      TEXT,
  file_url     TEXT,
  status       assignment_status NOT NULL DEFAULT 'submitted',
  feedback     TEXT,
  reviewed_by  UUID              REFERENCES profiles(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ       NOT NULL DEFAULT NOW(),
  reviewed_at  TIMESTAMPTZ
);

-- ── opportunities ─────────────────────────────────────────────────────────────

CREATE TABLE opportunities (
  id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id         UUID          REFERENCES brands(id) ON DELETE SET NULL,
  brand_name       TEXT          NOT NULL,
  title            TEXT          NOT NULL,
  description      TEXT,
  platform         deal_platform NOT NULL DEFAULT 'multi',
  pay_min          NUMERIC(10,2) NOT NULL DEFAULT 0,
  pay_max          NUMERIC(10,2) NOT NULL DEFAULT 0,
  required_niche   TEXT[]        DEFAULT '{}',
  required_tier    creator_tier[],
  deadline         DATE          NOT NULL,
  spots_available  SMALLINT      NOT NULL DEFAULT 1,
  spots_taken      SMALLINT      NOT NULL DEFAULT 0,
  created_by       UUID          REFERENCES profiles(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE opportunity_interests (
  opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  creator_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expressed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (opportunity_id, creator_id)
);

-- ── xp_events ─────────────────────────────────────────────────────────────────

CREATE TABLE xp_events (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id   UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  event_type   TEXT        NOT NULL,
  xp_earned    INTEGER     NOT NULL DEFAULT 0,
  description  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX xp_events_creator_idx ON xp_events(creator_id, created_at DESC);

-- ── resources ─────────────────────────────────────────────────────────────────

CREATE TABLE resources (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT        NOT NULL,
  description TEXT,
  preview_text TEXT,
  category    TEXT        NOT NULL CHECK (category IN ('rate-cards','templates','guides','contracts','media-kit')),
  file_url    TEXT        NOT NULL,
  file_type   TEXT        NOT NULL CHECK (file_type IN ('pdf','doc','xlsx','zip')),
  visible_to  TEXT        NOT NULL DEFAULT 'all' CHECK (visible_to IN ('all','micro','macro','mega')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── growth_data ───────────────────────────────────────────────────────────────

CREATE TABLE growth_data (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id       UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  date             DATE        NOT NULL,
  ig_followers     INTEGER     NOT NULL DEFAULT 0,
  tt_followers     INTEGER     NOT NULL DEFAULT 0,
  yt_subscribers   INTEGER     NOT NULL DEFAULT 0,
  engagement_rate  NUMERIC(5,2),
  reach            INTEGER,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (creator_id, date)
);

CREATE INDEX growth_data_creator_date_idx ON growth_data(creator_id, date DESC);

-- ─────────────────────────────────────────────────────────────────────────────
--  ROW LEVEL SECURITY
-- ─────────────────────────────────────────────────────────────────────────────

-- Helper: get current user's role
CREATE OR REPLACE FUNCTION current_user_role()
RETURNS user_role LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT role FROM profiles WHERE id = auth.uid();
$$;

-- Helper: is current user agency staff (owner | admin | ops)?
CREATE OR REPLACE FUNCTION is_agency_staff()
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND role IN ('owner', 'admin', 'ops')
  );
$$;

-- Helper: is current user the manager of a given creator?
CREATE OR REPLACE FUNCTION is_manager_of(creator_uuid UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = creator_uuid AND manager_id = auth.uid()
  );
$$;

-- ── profiles RLS ──────────────────────────────────────────────────────────────
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Users can always read their own profile
CREATE POLICY "profiles: own read"
  ON profiles FOR SELECT USING (id = auth.uid());

-- Agency staff can read all profiles
CREATE POLICY "profiles: staff read all"
  ON profiles FOR SELECT USING (is_agency_staff());

-- Users can update their own profile
CREATE POLICY "profiles: own update"
  ON profiles FOR UPDATE USING (id = auth.uid());

-- Only owner/admin can update any profile
CREATE POLICY "profiles: admin update any"
  ON profiles FOR UPDATE USING (current_user_role() IN ('owner', 'admin'));

-- Only owner/admin can insert new profiles (beyond the trigger)
CREATE POLICY "profiles: admin insert"
  ON profiles FOR INSERT WITH CHECK (current_user_role() IN ('owner', 'admin'));

-- ── brands RLS ────────────────────────────────────────────────────────────────
ALTER TABLE brands ENABLE ROW LEVEL SECURITY;

-- All staff can read and manage brands
CREATE POLICY "brands: staff read"
  ON brands FOR SELECT USING (is_agency_staff());

CREATE POLICY "brands: staff write"
  ON brands FOR INSERT WITH CHECK (is_agency_staff());

CREATE POLICY "brands: staff update"
  ON brands FOR UPDATE USING (is_agency_staff());

CREATE POLICY "brands: owner delete"
  ON brands FOR DELETE USING (current_user_role() IN ('owner', 'admin'));

-- ── deals RLS ─────────────────────────────────────────────────────────────────
ALTER TABLE deals ENABLE ROW LEVEL SECURITY;

-- Staff see all deals
CREATE POLICY "deals: staff read all"
  ON deals FOR SELECT USING (is_agency_staff());

-- Creators only see their own deals (via deal_creators join)
CREATE POLICY "deals: creator read own"
  ON deals FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM deal_creators dc
      WHERE dc.deal_id = id AND dc.creator_id = auth.uid()
    )
  );

CREATE POLICY "deals: staff write"
  ON deals FOR INSERT WITH CHECK (is_agency_staff());

CREATE POLICY "deals: staff update"
  ON deals FOR UPDATE USING (is_agency_staff());

CREATE POLICY "deals: owner delete"
  ON deals FOR DELETE USING (current_user_role() IN ('owner', 'admin'));

ALTER TABLE deal_creators ENABLE ROW LEVEL SECURITY;

CREATE POLICY "deal_creators: staff all"
  ON deal_creators FOR ALL USING (is_agency_staff());

CREATE POLICY "deal_creators: creator read own"
  ON deal_creators FOR SELECT USING (creator_id = auth.uid());

-- ── briefs RLS ────────────────────────────────────────────────────────────────
ALTER TABLE briefs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "briefs: staff all"
  ON briefs FOR ALL USING (is_agency_staff());

CREATE POLICY "briefs: creator read own"
  ON briefs FOR SELECT USING (creator_id = auth.uid());

-- ── content_approvals RLS ────────────────────────────────────────────────────
ALTER TABLE content_approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "content_approvals: staff all"
  ON content_approvals FOR ALL USING (is_agency_staff());

CREATE POLICY "content_approvals: creator own"
  ON content_approvals FOR SELECT USING (creator_id = auth.uid());

CREATE POLICY "content_approvals: creator submit"
  ON content_approvals FOR INSERT WITH CHECK (creator_id = auth.uid());

-- ── notifications RLS ────────────────────────────────────────────────────────
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Users only see their own notifications
CREATE POLICY "notifications: own read"
  ON notifications FOR SELECT USING (user_id = auth.uid());

-- Users can mark their own as read
CREATE POLICY "notifications: own update"
  ON notifications FOR UPDATE USING (user_id = auth.uid());

-- Staff can send notifications to anyone (INSERT)
CREATE POLICY "notifications: staff insert"
  ON notifications FOR INSERT WITH CHECK (is_agency_staff() OR user_id = auth.uid());

-- ── comms_messages RLS ───────────────────────────────────────────────────────
ALTER TABLE comms_messages ENABLE ROW LEVEL SECURITY;

-- Sender or recipient can read
CREATE POLICY "comms: participant read"
  ON comms_messages FOR SELECT
  USING (sender_id = auth.uid() OR recipient_id = auth.uid());

-- Anyone authenticated can send
CREATE POLICY "comms: authenticated send"
  ON comms_messages FOR INSERT WITH CHECK (sender_id = auth.uid());

-- Staff can read all messages
CREATE POLICY "comms: staff read all"
  ON comms_messages FOR SELECT USING (is_agency_staff());

-- ── training RLS ──────────────────────────────────────────────────────────────
ALTER TABLE training_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_training_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_lesson_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;

-- Everyone authenticated can read training content
CREATE POLICY "training_programs: auth read"
  ON training_programs FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "training_modules: auth read"
  ON training_modules FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "training_lessons: auth read"
  ON training_lessons FOR SELECT USING (auth.uid() IS NOT NULL);

-- Staff can manage training content
CREATE POLICY "training_programs: staff write"
  ON training_programs FOR ALL USING (is_agency_staff());

CREATE POLICY "training_modules: staff write"
  ON training_modules FOR ALL USING (is_agency_staff());

CREATE POLICY "training_lessons: staff write"
  ON training_lessons FOR ALL USING (is_agency_staff());

-- Creators can manage their own progress
CREATE POLICY "creator_training_progress: own all"
  ON creator_training_progress FOR ALL USING (creator_id = auth.uid());

CREATE POLICY "creator_training_progress: staff read"
  ON creator_training_progress FOR SELECT USING (is_agency_staff());

CREATE POLICY "creator_lesson_completions: own all"
  ON creator_lesson_completions FOR ALL USING (creator_id = auth.uid());

-- Assignments
CREATE POLICY "assignments: own"
  ON assignments FOR ALL USING (creator_id = auth.uid());

CREATE POLICY "assignments: staff all"
  ON assignments FOR ALL USING (is_agency_staff());

-- ── opportunities RLS ─────────────────────────────────────────────────────────
ALTER TABLE opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE opportunity_interests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "opportunities: auth read"
  ON opportunities FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "opportunities: staff write"
  ON opportunities FOR ALL USING (is_agency_staff());

CREATE POLICY "opportunity_interests: own"
  ON opportunity_interests FOR ALL USING (creator_id = auth.uid());

CREATE POLICY "opportunity_interests: staff read"
  ON opportunity_interests FOR SELECT USING (is_agency_staff());

-- ── xp_events RLS ────────────────────────────────────────────────────────────
ALTER TABLE xp_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "xp_events: own read"
  ON xp_events FOR SELECT USING (creator_id = auth.uid());

CREATE POLICY "xp_events: staff all"
  ON xp_events FOR ALL USING (is_agency_staff());

-- ── resources RLS ────────────────────────────────────────────────────────────
ALTER TABLE resources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "resources: auth read"
  ON resources FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "resources: staff write"
  ON resources FOR ALL USING (is_agency_staff());

-- ── growth_data RLS ───────────────────────────────────────────────────────────
ALTER TABLE growth_data ENABLE ROW LEVEL SECURITY;

CREATE POLICY "growth_data: own read"
  ON growth_data FOR SELECT USING (creator_id = auth.uid());

CREATE POLICY "growth_data: staff all"
  ON growth_data FOR ALL USING (is_agency_staff());

-- ─────────────────────────────────────────────────────────────────────────────
--  REALTIME
--  Enable Supabase Realtime on tables that need live updates
-- ─────────────────────────────────────────────────────────────────────────────

ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE comms_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE deals;
ALTER PUBLICATION supabase_realtime ADD TABLE deal_creators;
ALTER PUBLICATION supabase_realtime ADD TABLE content_approvals;

-- ─────────────────────────────────────────────────────────────────────────────
--  USEFUL VIEWS
-- ─────────────────────────────────────────────────────────────────────────────

-- Creator overview for the agency roster
CREATE OR REPLACE VIEW creator_roster AS
SELECT
  p.id,
  p.full_name,
  p.username,
  p.email,
  p.niche,
  p.tier,
  p.health_score,
  p.xp,
  p.level,
  p.instagram_followers,
  p.tiktok_followers,
  p.youtube_subscribers,
  p.engagement_rate,
  p.instagram_handle,
  p.tiktok_handle,
  p.youtube_handle,
  p.location,
  p.bio,
  p.joined_at,
  p.last_active,
  p.manager_id,
  m.full_name AS manager_name,
  COUNT(DISTINCT dc.deal_id) FILTER (WHERE d.stage NOT IN ('closed','lost')) AS active_deals,
  COALESCE(SUM(d.deal_value) FILTER (WHERE d.stage = 'closed'), 0) AS total_earned
FROM profiles p
LEFT JOIN profiles m ON m.id = p.manager_id
LEFT JOIN deal_creators dc ON dc.creator_id = p.id
LEFT JOIN deals d ON d.id = dc.deal_id
WHERE p.role = 'creator'
GROUP BY p.id, m.full_name;

-- Agency pipeline summary
CREATE OR REPLACE VIEW pipeline_summary AS
SELECT
  d.id,
  d.title,
  d.brand_name,
  d.stage,
  d.deal_value,
  d.creator_payout,
  d.platform,
  d.deadline,
  d.created_at,
  d.updated_at,
  ARRAY_AGG(p.full_name) AS creator_names,
  ARRAY_AGG(dc.creator_id) AS creator_ids
FROM deals d
JOIN deal_creators dc ON dc.deal_id = d.id
JOIN profiles p ON p.id = dc.creator_id
GROUP BY d.id;

-- Unread notification counts per user
CREATE OR REPLACE VIEW unread_notification_counts AS
SELECT user_id, COUNT(*) AS unread_count
FROM notifications
WHERE is_read = FALSE
GROUP BY user_id;

-- ─────────────────────────────────────────────────────────────────────────────
--  INDEXES for performance
-- ─────────────────────────────────────────────────────────────────────────────

CREATE INDEX profiles_role_idx ON profiles(role);
CREATE INDEX profiles_manager_idx ON profiles(manager_id);
CREATE INDEX deals_stage_idx ON deals(stage);
CREATE INDEX deals_creator_idx ON deal_creators(creator_id);
CREATE INDEX deals_created_at_idx ON deals(created_at DESC);
CREATE INDEX briefs_creator_idx ON briefs(creator_id);
CREATE INDEX briefs_deal_idx ON briefs(deal_id);
CREATE INDEX comms_sender_idx ON comms_messages(sender_id, created_at DESC);
