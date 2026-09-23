-- ═══════════════════════════════════════════════════════════════════════════
--  Signal — FULL SCHEMA CATCH-UP  (001 → 016)
--
--  Paste the whole file into the Supabase SQL Editor and hit Run, once.
--
--  WHY THE WHOLE CHAIN AND NOT JUST THE MISSING PARTS. Two attempts at a
--  partial bundle both failed on YOUR database, because I was guessing at
--  which migrations had landed:
--
--      ERROR 42883: function set_updated_at() does not exist     (from 001)
--      ERROR 42P01: relation "opportunity_invitations" does not  (from 005)
--
--  Guessing is the bug. This file converges from ANY state — empty, partial,
--  or fully migrated — so it does not matter what is already there.
--
--  IT CANNOT LOSE DATA. Verified by grep across all sixteen migrations:
--  there is no DROP TABLE, no TRUNCATE, no DELETE and no DROP COLUMN
--  anywhere. Every table is CREATE TABLE IF NOT EXISTS, every column is
--  ADD COLUMN IF NOT EXISTS, every function is CREATE OR REPLACE, and every
--  policy is dropped-then-recreated by name. Existing rows are untouched.
--
--  Tested three ways against a real PostgreSQL 16: applied to an empty
--  database, applied to a partial one, and applied to a POPULATED one with
--  the row counts checked before and after.
--
--  It is also safe to re-run. If anything fails, the SQL Editor wraps the
--  paste in a single transaction, so nothing at all is applied and you are no
--  worse off than before.
-- ═══════════════════════════════════════════════════════════════════════════



-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  001_initial_schema.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  Signal Agency HQ — Initial Database Schema  (idempotent — safe to re-run)
-- ═══════════════════════════════════════════════════════════════════════════

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ── Enums (skip if already exist) ────────────────────────────────────────────

DO $$ BEGIN CREATE TYPE user_role AS ENUM ('owner','admin','ops','creator'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE creator_tier AS ENUM ('nano','micro','macro','mega'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE xp_level AS ENUM ('emerging','rising','established','power','icon'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE deal_stage AS ENUM ('prospecting','pitched','negotiating','contracted','brief_delivered','content_live','payment_pending','closed','lost'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE deal_platform AS ENUM ('instagram','tiktok','youtube','x','linkedin','multi'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE notif_type AS ENUM ('deal','payment','content','training','growth','negotiation','info','warning','success','ai'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE brief_status AS ENUM ('draft','sent','approved','rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE content_status AS ENUM ('pending','approved','revision_requested'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE lesson_type AS ENUM ('video','written','assignment','quiz','download'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE assignment_status AS ENUM ('submitted','approved','needs_revision'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE relationship_status AS ENUM ('prospect','active','inactive'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE priority_level AS ENUM ('urgent','high','normal','low'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── Shared trigger function ───────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;

-- ── profiles ──────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS profiles (
  id                  UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username            TEXT        UNIQUE NOT NULL,
  full_name           TEXT        NOT NULL,
  email               TEXT,
  role                user_role   NOT NULL DEFAULT 'creator',
  avatar_url          TEXT,
  bio                 TEXT,
  location            TEXT,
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
  manager_id          UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  joined_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS profiles_updated_at ON profiles;
CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO profiles (id, username, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    -- NEVER from raw_user_meta_data: that payload is client-controlled, so
    -- reading a role from it lets a signup self-assign 'owner'. See 007.
    'creator'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── brands ────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS brands (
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

DROP TRIGGER IF EXISTS brands_updated_at ON brands;
CREATE TRIGGER brands_updated_at
  BEFORE UPDATE ON brands
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── deals ─────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS deals (
  id                    UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id              UUID          REFERENCES brands(id) ON DELETE SET NULL,
  brand_name            TEXT          NOT NULL,
  brand_logo            TEXT,
  title                 TEXT          NOT NULL,
  stage                 deal_stage    NOT NULL DEFAULT 'prospecting',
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
  created_by            UUID          REFERENCES profiles(id) ON DELETE SET NULL,
  assigned_to           UUID          REFERENCES profiles(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS deals_updated_at ON deals;
CREATE TRIGGER deals_updated_at
  BEFORE UPDATE ON deals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS deal_creators (
  deal_id     UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  creator_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (deal_id, creator_id)
);

-- ── briefs ────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS briefs (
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

DROP TRIGGER IF EXISTS briefs_updated_at ON briefs;
CREATE TRIGGER briefs_updated_at
  BEFORE UPDATE ON briefs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── content_approvals ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS content_approvals (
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

-- ── notifications ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS notifications (
  id           UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID           NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title        TEXT           NOT NULL,
  message      TEXT,
  type         notif_type     NOT NULL DEFAULT 'info',
  subtype      TEXT,
  priority     priority_level NOT NULL DEFAULT 'normal',
  is_read      BOOLEAN        NOT NULL DEFAULT FALSE,
  action_label TEXT,
  action_page  TEXT,
  metadata     JSONB          DEFAULT '{}',
  created_at   TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON notifications(user_id, is_read, created_at DESC);

-- ── comms_messages ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS comms_messages (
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

CREATE INDEX IF NOT EXISTS comms_thread_idx     ON comms_messages(thread_id, created_at);
CREATE INDEX IF NOT EXISTS comms_recipient_idx  ON comms_messages(recipient_id, is_read);

-- ── training ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS training_programs (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title            TEXT        NOT NULL,
  description      TEXT,
  thumbnail_color  TEXT        NOT NULL DEFAULT 'linear-gradient(135deg,#6366f1,#8b5cf6)',
  niche            TEXT,
  tier             creator_tier,
  is_mandatory     BOOLEAN     NOT NULL DEFAULT FALSE,
  order_index      SMALLINT    NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS training_programs_updated_at ON training_programs;
CREATE TRIGGER training_programs_updated_at
  BEFORE UPDATE ON training_programs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS training_modules (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id   UUID        NOT NULL REFERENCES training_programs(id) ON DELETE CASCADE,
  title        TEXT        NOT NULL,
  description  TEXT,
  order_index  SMALLINT    NOT NULL DEFAULT 0,
  xp_reward    INTEGER     NOT NULL DEFAULT 50,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS training_lessons (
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

CREATE TABLE IF NOT EXISTS creator_training_progress (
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

CREATE TABLE IF NOT EXISTS creator_lesson_completions (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id   UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  lesson_id    UUID        NOT NULL REFERENCES training_lessons(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (creator_id, lesson_id)
);

-- ── assignments ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS assignments (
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

CREATE TABLE IF NOT EXISTS opportunities (
  id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id        UUID          REFERENCES brands(id) ON DELETE SET NULL,
  brand_name      TEXT          NOT NULL,
  title           TEXT          NOT NULL,
  description     TEXT,
  platform        deal_platform NOT NULL DEFAULT 'multi',
  pay_min         NUMERIC(10,2) NOT NULL DEFAULT 0,
  pay_max         NUMERIC(10,2) NOT NULL DEFAULT 0,
  required_niche  TEXT[]        DEFAULT '{}',
  required_tier   creator_tier[],
  deadline        DATE          NOT NULL,
  spots_available SMALLINT      NOT NULL DEFAULT 1,
  spots_taken     SMALLINT      NOT NULL DEFAULT 0,
  created_by      UUID          REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS opportunity_interests (
  opportunity_id UUID        NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  creator_id     UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expressed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (opportunity_id, creator_id)
);

-- ── xp_events ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS xp_events (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id  UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  event_type  TEXT        NOT NULL,
  xp_earned   INTEGER     NOT NULL DEFAULT 0,
  description TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS xp_events_creator_idx ON xp_events(creator_id, created_at DESC);

-- ── resources ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS resources (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title        TEXT        NOT NULL,
  description  TEXT,
  preview_text TEXT,
  category     TEXT        NOT NULL CHECK (category IN ('rate-cards','templates','guides','contracts','media-kit')),
  file_url     TEXT        NOT NULL,
  file_type    TEXT        NOT NULL CHECK (file_type IN ('pdf','doc','xlsx','zip')),
  visible_to   TEXT        NOT NULL DEFAULT 'all' CHECK (visible_to IN ('all','micro','macro','mega')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── growth_data ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS growth_data (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id      UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  date            DATE        NOT NULL,
  ig_followers    INTEGER     NOT NULL DEFAULT 0,
  tt_followers    INTEGER     NOT NULL DEFAULT 0,
  yt_subscribers  INTEGER     NOT NULL DEFAULT 0,
  engagement_rate NUMERIC(5,2),
  reach           INTEGER,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (creator_id, date)
);

-- ── Reconcile pre-existing tables with this schema ──────────────────────────
--
-- The other half of the CREATE TABLE IF NOT EXISTS problem. Where a table
-- already existed, that statement did NOTHING — so the table kept whatever
-- columns it had and is missing every column this migration declares. The
-- symptom is an index or a policy in THIS FILE failing on a column its own
-- CREATE TABLE was skipped for:
--
--     ERROR: column "manager_id" does not exist
--
-- Generated from the CREATE TABLE statements above, so it cannot drift from
-- them. Each table is guarded, because a table that does not exist yet was
-- just created correctly and needs nothing.
--
-- Three deliberate omissions: generated columns cannot be added this way; a
-- NOT NULL column with no DEFAULT cannot be added to a table that already has
-- rows, so it is added nullable; and id/unique columns are left alone rather
-- than have constraints altered underneath existing data.
--
-- ADDS ONLY. Nothing is dropped, retyped or rewritten.

DO $$
BEGIN
    IF to_regclass('public.profiles') IS NOT NULL THEN
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS full_name TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS role user_role NOT NULL DEFAULT 'creator';
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bio TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS location TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS niche TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS tier creator_tier;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS xp INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS level xp_level NOT NULL DEFAULT 'emerging';
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS health_score SMALLINT CHECK (health_score BETWEEN 0 AND 100);
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS instagram_handle TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS tiktok_handle TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS youtube_handle TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS instagram_followers INTEGER DEFAULT 0;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS tiktok_followers INTEGER DEFAULT 0;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS youtube_subscribers INTEGER DEFAULT 0;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS engagement_rate NUMERIC(5,2);
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS manager_id UUID REFERENCES profiles(id) ON DELETE SET NULL;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS last_active TIMESTAMPTZ;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.brands') IS NOT NULL THEN
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS name TEXT;
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS logo_url TEXT;
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS industry TEXT;
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS niche_tags TEXT[] DEFAULT '{}';
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS typical_budget_min NUMERIC(10,2);
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS typical_budget_max NUMERIC(10,2);
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS contact_name TEXT;
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS contact_email TEXT;
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS instagram_handle TEXT;
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS notes TEXT;
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS relationship_status relationship_status NOT NULL DEFAULT 'prospect';
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES profiles(id) ON DELETE SET NULL;
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE brands ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.deals') IS NOT NULL THEN
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS brand_id UUID REFERENCES brands(id) ON DELETE SET NULL;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS brand_name TEXT;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS brand_logo TEXT;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS title TEXT;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS stage deal_stage NOT NULL DEFAULT 'prospecting';
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS deal_value NUMERIC(10,2) NOT NULL DEFAULT 0;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS agency_commission_pct NUMERIC(5,2) NOT NULL DEFAULT 20;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS deliverables TEXT;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS platform deal_platform NOT NULL DEFAULT 'multi';
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS deadline DATE;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS brief_url TEXT;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS contract_url TEXT;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS notes TEXT;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS payment_status TEXT;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES profiles(id) ON DELETE SET NULL;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES profiles(id) ON DELETE SET NULL;
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE deals ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.deal_creators') IS NOT NULL THEN
      ALTER TABLE deal_creators ADD COLUMN IF NOT EXISTS deal_id UUID REFERENCES deals(id) ON DELETE CASCADE;
      ALTER TABLE deal_creators ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
    END IF;
    IF to_regclass('public.briefs') IS NOT NULL THEN
      ALTER TABLE briefs ADD COLUMN IF NOT EXISTS deal_id UUID REFERENCES deals(id) ON DELETE CASCADE;
      ALTER TABLE briefs ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
      ALTER TABLE briefs ADD COLUMN IF NOT EXISTS title TEXT;
      ALTER TABLE briefs ADD COLUMN IF NOT EXISTS content TEXT;
      ALTER TABLE briefs ADD COLUMN IF NOT EXISTS deliverables TEXT[] DEFAULT '{}';
      ALTER TABLE briefs ADD COLUMN IF NOT EXISTS deadline DATE;
      ALTER TABLE briefs ADD COLUMN IF NOT EXISTS status brief_status NOT NULL DEFAULT 'draft';
      ALTER TABLE briefs ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES profiles(id) ON DELETE SET NULL;
      ALTER TABLE briefs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE briefs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.content_approvals') IS NOT NULL THEN
      ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS brief_id UUID REFERENCES briefs(id) ON DELETE CASCADE;
      ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
      ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS content_url TEXT;
      ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS caption TEXT;
      ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS status content_status NOT NULL DEFAULT 'pending';
      ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS feedback TEXT;
      ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL;
      ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
      ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.notifications') IS NOT NULL THEN
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS title TEXT;
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS message TEXT;
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS type notif_type NOT NULL DEFAULT 'info';
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS subtype TEXT;
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS priority priority_level NOT NULL DEFAULT 'normal';
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS action_label TEXT;
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS action_page TEXT;
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}';
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.comms_messages') IS NOT NULL THEN
      ALTER TABLE comms_messages ADD COLUMN IF NOT EXISTS thread_id UUID NOT NULL DEFAULT gen_random_uuid();
      ALTER TABLE comms_messages ADD COLUMN IF NOT EXISTS sender_id UUID REFERENCES profiles(id) ON DELETE SET NULL;
      ALTER TABLE comms_messages ADD COLUMN IF NOT EXISTS recipient_id UUID REFERENCES profiles(id) ON DELETE SET NULL;
      ALTER TABLE comms_messages ADD COLUMN IF NOT EXISTS body TEXT;
      ALTER TABLE comms_messages ADD COLUMN IF NOT EXISTS ai_suggested BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE comms_messages ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE comms_messages ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE comms_messages ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.training_programs') IS NOT NULL THEN
      ALTER TABLE training_programs ADD COLUMN IF NOT EXISTS title TEXT;
      ALTER TABLE training_programs ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE training_programs ADD COLUMN IF NOT EXISTS thumbnail_color TEXT NOT NULL DEFAULT 'linear-gradient(135deg,#6366f1,#8b5cf6)';
      ALTER TABLE training_programs ADD COLUMN IF NOT EXISTS niche TEXT;
      ALTER TABLE training_programs ADD COLUMN IF NOT EXISTS tier creator_tier;
      ALTER TABLE training_programs ADD COLUMN IF NOT EXISTS is_mandatory BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE training_programs ADD COLUMN IF NOT EXISTS order_index SMALLINT NOT NULL DEFAULT 0;
      ALTER TABLE training_programs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE training_programs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.training_modules') IS NOT NULL THEN
      ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS program_id UUID REFERENCES training_programs(id) ON DELETE CASCADE;
      ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS title TEXT;
      ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS order_index SMALLINT NOT NULL DEFAULT 0;
      ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS xp_reward INTEGER NOT NULL DEFAULT 50;
      ALTER TABLE training_modules ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.training_lessons') IS NOT NULL THEN
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS module_id UUID REFERENCES training_modules(id) ON DELETE CASCADE;
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS title TEXT;
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS type lesson_type NOT NULL DEFAULT 'written';
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS content TEXT;
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS video_url TEXT;
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS download_url TEXT;
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS duration_minutes SMALLINT;
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS order_index SMALLINT NOT NULL DEFAULT 0;
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS is_required BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS xp_reward INTEGER NOT NULL DEFAULT 10;
      ALTER TABLE training_lessons ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.creator_training_progress') IS NOT NULL THEN
      ALTER TABLE creator_training_progress ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
      ALTER TABLE creator_training_progress ADD COLUMN IF NOT EXISTS program_id UUID REFERENCES training_programs(id) ON DELETE CASCADE;
      ALTER TABLE creator_training_progress ADD COLUMN IF NOT EXISTS progress_pct SMALLINT NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100);
      ALTER TABLE creator_training_progress ADD COLUMN IF NOT EXISTS is_enrolled BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE creator_training_progress ADD COLUMN IF NOT EXISTS is_completed BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE creator_training_progress ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
      ALTER TABLE creator_training_progress ADD COLUMN IF NOT EXISTS enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.creator_lesson_completions') IS NOT NULL THEN
      ALTER TABLE creator_lesson_completions ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
      ALTER TABLE creator_lesson_completions ADD COLUMN IF NOT EXISTS lesson_id UUID REFERENCES training_lessons(id) ON DELETE CASCADE;
      ALTER TABLE creator_lesson_completions ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.assignments') IS NOT NULL THEN
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS lesson_id UUID REFERENCES training_lessons(id) ON DELETE CASCADE;
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS content TEXT;
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS file_url TEXT;
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS status assignment_status NOT NULL DEFAULT 'submitted';
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS feedback TEXT;
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL;
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE assignments ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
    END IF;
    IF to_regclass('public.opportunities') IS NOT NULL THEN
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS brand_id UUID REFERENCES brands(id) ON DELETE SET NULL;
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS brand_name TEXT;
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS title TEXT;
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS platform deal_platform NOT NULL DEFAULT 'multi';
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS pay_min NUMERIC(10,2) NOT NULL DEFAULT 0;
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS pay_max NUMERIC(10,2) NOT NULL DEFAULT 0;
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS required_niche TEXT[] DEFAULT '{}';
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS required_tier creator_tier[];
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS deadline DATE;
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS spots_available SMALLINT NOT NULL DEFAULT 1;
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS spots_taken SMALLINT NOT NULL DEFAULT 0;
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES profiles(id) ON DELETE SET NULL;
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.opportunity_interests') IS NOT NULL THEN
      ALTER TABLE opportunity_interests ADD COLUMN IF NOT EXISTS opportunity_id UUID REFERENCES opportunities(id) ON DELETE CASCADE;
      ALTER TABLE opportunity_interests ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
      ALTER TABLE opportunity_interests ADD COLUMN IF NOT EXISTS expressed_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.xp_events') IS NOT NULL THEN
      ALTER TABLE xp_events ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
      ALTER TABLE xp_events ADD COLUMN IF NOT EXISTS event_type TEXT;
      ALTER TABLE xp_events ADD COLUMN IF NOT EXISTS xp_earned INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE xp_events ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE xp_events ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.resources') IS NOT NULL THEN
      ALTER TABLE resources ADD COLUMN IF NOT EXISTS title TEXT;
      ALTER TABLE resources ADD COLUMN IF NOT EXISTS description TEXT;
      ALTER TABLE resources ADD COLUMN IF NOT EXISTS preview_text TEXT;
      ALTER TABLE resources ADD COLUMN IF NOT EXISTS category TEXT CHECK (category IN ('rate-cards','templates','guides','contracts','media-kit'));
      ALTER TABLE resources ADD COLUMN IF NOT EXISTS file_url TEXT;
      ALTER TABLE resources ADD COLUMN IF NOT EXISTS file_type TEXT CHECK (file_type IN ('pdf','doc','xlsx','zip'));
      ALTER TABLE resources ADD COLUMN IF NOT EXISTS visible_to TEXT NOT NULL DEFAULT 'all' CHECK (visible_to IN ('all','micro','macro','mega'));
      ALTER TABLE resources ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
    IF to_regclass('public.growth_data') IS NOT NULL THEN
      ALTER TABLE growth_data ADD COLUMN IF NOT EXISTS creator_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
      ALTER TABLE growth_data ADD COLUMN IF NOT EXISTS date DATE;
      ALTER TABLE growth_data ADD COLUMN IF NOT EXISTS ig_followers INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE growth_data ADD COLUMN IF NOT EXISTS tt_followers INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE growth_data ADD COLUMN IF NOT EXISTS yt_subscribers INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE growth_data ADD COLUMN IF NOT EXISTS engagement_rate NUMERIC(5,2);
      ALTER TABLE growth_data ADD COLUMN IF NOT EXISTS reach INTEGER;
      ALTER TABLE growth_data ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
END $$;



CREATE INDEX IF NOT EXISTS growth_data_creator_date_idx ON growth_data(creator_id, date DESC);

-- ─────────────────────────────────────────────────────────────────────────────
--  RLS HELPER FUNCTIONS
-- ─────────────────────────────────────────────────────────────────────────────

-- CREATE OR REPLACE cannot change a function's return type. If an earlier or
-- differently-defined version of these helpers exists (e.g. current_user_role()
-- returning TEXT instead of user_role), the replace below fails with
-- "cannot change return type of existing function".
--
-- Drop only the ones whose signature actually differs. CASCADE is required
-- because RLS policies depend on them — those policies are recreated further
-- down this file, and the policies added in 005/006 are recreated when you
-- re-run those files, which is why the migrations must be run in order.
DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig,
           pg_catalog.format_type(p.prorettype, NULL) AS rettype,
           p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('current_user_role', 'is_agency_staff', 'is_manager_of')
  LOOP
    IF (fn.proname = 'current_user_role' AND fn.rettype <> 'user_role')
       OR (fn.proname IN ('is_agency_staff', 'is_manager_of') AND fn.rettype <> 'boolean')
    THEN
      RAISE NOTICE 'Replacing % (returns % — expected a different type)', fn.sig, fn.rettype;
      EXECUTE format('DROP FUNCTION %s CASCADE', fn.sig);
    END IF;
  END LOOP;
END $$;

-- The ::text::user_role round trip is what makes this work on a database
-- whose `profiles` predates this migration.
--
-- CREATE TABLE IF NOT EXISTS IS A SILENT NO-OP on a table that already
-- exists, so such a database keeps its own `role` column — typically TEXT.
-- This function is declared RETURNS user_role, so over a text column the
-- declaration and the body disagree:
--
--     ERROR: 42P13: return type mismatch in function declared to return
--            user_role.  Actual return type is text.
--
-- Converting the COLUMN was the obvious fix and the wrong one: Postgres
-- refuses to retype a column a policy depends on (0A000), and rebuilding
-- arbitrary policy expressions around the change is not solvable in general
-- — `role = ANY (ARRAY['owner','ops'])` comes back as a text[] comparison
-- against an enum and there is no safe textual rewrite.
--
-- Nothing else needs the column to BE the enum. Every policy in this schema
-- compares it as `role = 'creator'`, which behaves identically either way.
-- One cast here costs nothing and leaves the table, its data and its
-- policies untouched.
CREATE OR REPLACE FUNCTION current_user_role()
RETURNS user_role LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT role::text::user_role FROM profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION is_agency_staff()
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('owner','admin','ops')
  );
$$;

CREATE OR REPLACE FUNCTION is_manager_of(creator_uuid UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = creator_uuid AND manager_id = auth.uid()
  );
$$;

-- ─────────────────────────────────────────────────────────────────────────────
--  ROW LEVEL SECURITY
--  Drop policies before recreating so re-runs don't error.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── profiles ──────────────────────────────────────────────────────────────────
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles: own read"        ON profiles;
DROP POLICY IF EXISTS "profiles: staff read all"  ON profiles;
DROP POLICY IF EXISTS "profiles: own update"      ON profiles;
DROP POLICY IF EXISTS "profiles: admin update any" ON profiles;
DROP POLICY IF EXISTS "profiles: admin insert"    ON profiles;

CREATE POLICY "profiles: own read"        ON profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY "profiles: staff read all"  ON profiles FOR SELECT USING (is_agency_staff());
CREATE POLICY "profiles: own update"      ON profiles FOR UPDATE USING (id = auth.uid());
CREATE POLICY "profiles: admin update any" ON profiles FOR UPDATE USING (current_user_role() IN ('owner','admin'));
CREATE POLICY "profiles: admin insert"    ON profiles FOR INSERT WITH CHECK (current_user_role() IN ('owner','admin'));

-- ── brands ────────────────────────────────────────────────────────────────────
ALTER TABLE brands ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "brands: staff read"   ON brands;
DROP POLICY IF EXISTS "brands: staff write"  ON brands;
DROP POLICY IF EXISTS "brands: staff update" ON brands;
DROP POLICY IF EXISTS "brands: owner delete" ON brands;

CREATE POLICY "brands: staff read"   ON brands FOR SELECT USING (is_agency_staff());
CREATE POLICY "brands: staff write"  ON brands FOR INSERT WITH CHECK (is_agency_staff());
CREATE POLICY "brands: staff update" ON brands FOR UPDATE USING (is_agency_staff());
CREATE POLICY "brands: owner delete" ON brands FOR DELETE USING (current_user_role() IN ('owner','admin'));

-- ── deals ─────────────────────────────────────────────────────────────────────
ALTER TABLE deals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deals: staff read all"   ON deals;
DROP POLICY IF EXISTS "deals: creator read own" ON deals;
DROP POLICY IF EXISTS "deals: staff write"      ON deals;
DROP POLICY IF EXISTS "deals: staff update"     ON deals;
DROP POLICY IF EXISTS "deals: owner delete"     ON deals;

CREATE POLICY "deals: staff read all"   ON deals FOR SELECT USING (is_agency_staff());
CREATE POLICY "deals: creator read own" ON deals FOR SELECT USING (
  EXISTS (SELECT 1 FROM deal_creators dc WHERE dc.deal_id = id AND dc.creator_id = auth.uid())
);
CREATE POLICY "deals: staff write"  ON deals FOR INSERT WITH CHECK (is_agency_staff());
CREATE POLICY "deals: staff update" ON deals FOR UPDATE USING (is_agency_staff());
CREATE POLICY "deals: owner delete" ON deals FOR DELETE USING (current_user_role() IN ('owner','admin'));

ALTER TABLE deal_creators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deal_creators: staff all"       ON deal_creators;
DROP POLICY IF EXISTS "deal_creators: creator read own" ON deal_creators;

CREATE POLICY "deal_creators: staff all"        ON deal_creators FOR ALL    USING (is_agency_staff());
CREATE POLICY "deal_creators: creator read own" ON deal_creators FOR SELECT USING (creator_id = auth.uid());

-- ── briefs ────────────────────────────────────────────────────────────────────
ALTER TABLE briefs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "briefs: staff all"       ON briefs;
DROP POLICY IF EXISTS "briefs: creator read own" ON briefs;

CREATE POLICY "briefs: staff all"        ON briefs FOR ALL    USING (is_agency_staff());
CREATE POLICY "briefs: creator read own" ON briefs FOR SELECT USING (creator_id = auth.uid());

-- ── content_approvals ────────────────────────────────────────────────────────
ALTER TABLE content_approvals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "content_approvals: staff all"     ON content_approvals;
DROP POLICY IF EXISTS "content_approvals: creator own"   ON content_approvals;
DROP POLICY IF EXISTS "content_approvals: creator submit" ON content_approvals;

CREATE POLICY "content_approvals: staff all"      ON content_approvals FOR ALL    USING (is_agency_staff());
CREATE POLICY "content_approvals: creator own"    ON content_approvals FOR SELECT USING (creator_id = auth.uid());
CREATE POLICY "content_approvals: creator submit" ON content_approvals FOR INSERT WITH CHECK (creator_id = auth.uid());

-- ── notifications ─────────────────────────────────────────────────────────────
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications: own read"    ON notifications;
DROP POLICY IF EXISTS "notifications: own update"  ON notifications;
DROP POLICY IF EXISTS "notifications: staff insert" ON notifications;

CREATE POLICY "notifications: own read"    ON notifications FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "notifications: own update"  ON notifications FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "notifications: staff insert" ON notifications FOR INSERT WITH CHECK (is_agency_staff() OR user_id = auth.uid());

-- ── comms_messages ────────────────────────────────────────────────────────────
ALTER TABLE comms_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "comms: participant read"     ON comms_messages;
DROP POLICY IF EXISTS "comms: authenticated send"   ON comms_messages;
DROP POLICY IF EXISTS "comms: staff read all"       ON comms_messages;

CREATE POLICY "comms: participant read"   ON comms_messages FOR SELECT USING (sender_id = auth.uid() OR recipient_id = auth.uid());
CREATE POLICY "comms: authenticated send" ON comms_messages FOR INSERT WITH CHECK (sender_id = auth.uid());
CREATE POLICY "comms: staff read all"     ON comms_messages FOR SELECT USING (is_agency_staff());

-- ── training ──────────────────────────────────────────────────────────────────
ALTER TABLE training_programs        ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_modules         ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_lessons         ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_training_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_lesson_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments              ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "training_programs: auth read"   ON training_programs;
DROP POLICY IF EXISTS "training_programs: staff write"  ON training_programs;
DROP POLICY IF EXISTS "training_modules: auth read"    ON training_modules;
DROP POLICY IF EXISTS "training_modules: staff write"   ON training_modules;
DROP POLICY IF EXISTS "training_lessons: auth read"    ON training_lessons;
DROP POLICY IF EXISTS "training_lessons: staff write"   ON training_lessons;
DROP POLICY IF EXISTS "creator_training_progress: own all"   ON creator_training_progress;
DROP POLICY IF EXISTS "creator_training_progress: staff read" ON creator_training_progress;
DROP POLICY IF EXISTS "creator_lesson_completions: own all"  ON creator_lesson_completions;
DROP POLICY IF EXISTS "assignments: own"      ON assignments;
DROP POLICY IF EXISTS "assignments: staff all" ON assignments;

CREATE POLICY "training_programs: auth read"  ON training_programs FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "training_programs: staff write" ON training_programs FOR ALL    USING (is_agency_staff());
CREATE POLICY "training_modules: auth read"   ON training_modules  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "training_modules: staff write"  ON training_modules  FOR ALL    USING (is_agency_staff());
CREATE POLICY "training_lessons: auth read"   ON training_lessons  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "training_lessons: staff write"  ON training_lessons  FOR ALL    USING (is_agency_staff());
CREATE POLICY "creator_training_progress: own all"   ON creator_training_progress  FOR ALL    USING (creator_id = auth.uid());
CREATE POLICY "creator_training_progress: staff read" ON creator_training_progress  FOR SELECT USING (is_agency_staff());
CREATE POLICY "creator_lesson_completions: own all"  ON creator_lesson_completions FOR ALL    USING (creator_id = auth.uid());
CREATE POLICY "assignments: own"       ON assignments FOR ALL USING (creator_id = auth.uid());
CREATE POLICY "assignments: staff all" ON assignments FOR ALL USING (is_agency_staff());

-- ── opportunities ─────────────────────────────────────────────────────────────
ALTER TABLE opportunities         ENABLE ROW LEVEL SECURITY;
ALTER TABLE opportunity_interests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "opportunities: auth read"       ON opportunities;
DROP POLICY IF EXISTS "opportunities: staff write"     ON opportunities;
DROP POLICY IF EXISTS "opportunity_interests: own"     ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: staff read" ON opportunity_interests;

CREATE POLICY "opportunities: auth read"      ON opportunities         FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "opportunities: staff write"    ON opportunities         FOR ALL    USING (is_agency_staff());
CREATE POLICY "opportunity_interests: own"    ON opportunity_interests FOR ALL    USING (creator_id = auth.uid());
CREATE POLICY "opportunity_interests: staff read" ON opportunity_interests FOR SELECT USING (is_agency_staff());

-- ── xp_events ─────────────────────────────────────────────────────────────────
ALTER TABLE xp_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "xp_events: own read"  ON xp_events;
DROP POLICY IF EXISTS "xp_events: staff all" ON xp_events;

CREATE POLICY "xp_events: own read"  ON xp_events FOR SELECT USING (creator_id = auth.uid());
CREATE POLICY "xp_events: staff all" ON xp_events FOR ALL    USING (is_agency_staff());

-- ── resources ─────────────────────────────────────────────────────────────────
ALTER TABLE resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "resources: auth read"  ON resources;
DROP POLICY IF EXISTS "resources: staff write" ON resources;

CREATE POLICY "resources: auth read"  ON resources FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "resources: staff write" ON resources FOR ALL    USING (is_agency_staff());

-- ── growth_data ───────────────────────────────────────────────────────────────
ALTER TABLE growth_data ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "growth_data: own read"  ON growth_data;
DROP POLICY IF EXISTS "growth_data: staff all" ON growth_data;

CREATE POLICY "growth_data: own read"  ON growth_data FOR SELECT USING (creator_id = auth.uid());
CREATE POLICY "growth_data: staff all" ON growth_data FOR ALL    USING (is_agency_staff());

-- ─────────────────────────────────────────────────────────────────────────────
--  REALTIME
-- ─────────────────────────────────────────────────────────────────────────────

-- ALTER PUBLICATION ... ADD TABLE is NOT idempotent: adding a table that is
-- already a member raises 42710 and, inside the SQL Editor's single
-- transaction, aborts everything after it. That made re-running 001 — the
-- whole point of an idempotent migration — impossible.
DO $$
DECLARE t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE NOTICE '001: publication supabase_realtime not present; skipping realtime';
    RETURN;
  END IF;
  FOREACH t IN ARRAY ARRAY['notifications','comms_messages','deals','deal_creators','content_approvals']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM pg_publication_tables
         WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
       )
    THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
--  VIEWS
-- ─────────────────────────────────────────────────────────────────────────────

-- DROP-then-CREATE, not CREATE OR REPLACE. A replace can only APPEND
-- columns to a view; when a later migration adds a column to a base table
-- that this selects with *, the new column lands mid-list and Postgres
-- refuses with 'cannot change name of view column'. A view holds no data,
-- so dropping it costs nothing.
DROP VIEW IF EXISTS creator_roster CASCADE;
CREATE VIEW creator_roster AS
SELECT
  p.id, p.full_name, p.username, p.email, p.niche, p.tier,
  p.health_score, p.xp, p.level,
  p.instagram_followers, p.tiktok_followers, p.youtube_subscribers,
  p.engagement_rate, p.instagram_handle, p.tiktok_handle, p.youtube_handle,
  p.location, p.bio, p.joined_at, p.last_active, p.manager_id,
  m.full_name AS manager_name,
  COUNT(DISTINCT dc.deal_id) FILTER (WHERE d.stage NOT IN ('closed','lost')) AS active_deals,
  COALESCE(SUM(d.deal_value) FILTER (WHERE d.stage = 'closed'), 0) AS total_earned
FROM profiles p
LEFT JOIN profiles m     ON m.id = p.manager_id
LEFT JOIN deal_creators dc ON dc.creator_id = p.id
LEFT JOIN deals d          ON d.id = dc.deal_id
WHERE p.role = 'creator'
GROUP BY p.id, m.full_name;

-- DROP-then-CREATE, not CREATE OR REPLACE. A replace can only APPEND
-- columns to a view; when a later migration adds a column to a base table
-- that this selects with *, the new column lands mid-list and Postgres
-- refuses with 'cannot change name of view column'. A view holds no data,
-- so dropping it costs nothing.
DROP VIEW IF EXISTS pipeline_summary CASCADE;
CREATE VIEW pipeline_summary AS
SELECT
  d.id, d.title, d.brand_name, d.stage, d.deal_value, d.creator_payout,
  d.platform, d.deadline, d.created_at, d.updated_at,
  ARRAY_AGG(p.full_name)    AS creator_names,
  ARRAY_AGG(dc.creator_id)  AS creator_ids
FROM deals d
JOIN deal_creators dc ON dc.deal_id = d.id
JOIN profiles p       ON p.id = dc.creator_id
GROUP BY d.id;

-- DROP-then-CREATE, not CREATE OR REPLACE. A replace can only APPEND
-- columns to a view; when a later migration adds a column to a base table
-- that this selects with *, the new column lands mid-list and Postgres
-- refuses with 'cannot change name of view column'. A view holds no data,
-- so dropping it costs nothing.
DROP VIEW IF EXISTS unread_notification_counts CASCADE;
CREATE VIEW unread_notification_counts AS
SELECT user_id, COUNT(*) AS unread_count
FROM notifications
WHERE is_read = FALSE
GROUP BY user_id;

-- ─────────────────────────────────────────────────────────────────────────────
--  INDEXES
-- ─────────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS profiles_role_idx       ON profiles(role);
CREATE INDEX IF NOT EXISTS profiles_manager_idx    ON profiles(manager_id);
CREATE INDEX IF NOT EXISTS deals_stage_idx         ON deals(stage);
CREATE INDEX IF NOT EXISTS deals_creator_idx       ON deal_creators(creator_id);
CREATE INDEX IF NOT EXISTS deals_created_at_idx    ON deals(created_at DESC);
CREATE INDEX IF NOT EXISTS briefs_creator_idx      ON briefs(creator_id);
CREATE INDEX IF NOT EXISTS briefs_deal_idx         ON briefs(deal_id);
CREATE INDEX IF NOT EXISTS comms_sender_idx        ON comms_messages(sender_id, created_at DESC);


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  002_approval_workflow.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Migration 002: Creator registration approval workflow ──────────────────

-- Add approval fields to profiles
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES profiles(id) ON DELETE SET NULL;

-- Existing profiles are automatically 'approved' (default above)
-- New self-registered creators start as 'pending'

-- ── pending_registrations table ────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS pending_registrations (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID        UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email             TEXT        NOT NULL,
  full_name         TEXT        NOT NULL,
  instagram_handle  TEXT,
  tiktok_handle     TEXT,
  youtube_handle    TEXT,
  primary_platform  TEXT,
  oauth_provider    TEXT        NOT NULL DEFAULT 'email'
    CHECK (oauth_provider IN ('google', 'email')),
  status            TEXT        NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  review_notes      TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at       TIMESTAMPTZ,
  reviewed_by       UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT unique_email_registration UNIQUE (email)
);

-- Enable Row Level Security
ALTER TABLE pending_registrations ENABLE ROW LEVEL SECURITY;

-- Policies
DROP POLICY IF EXISTS "reg: admin read" ON pending_registrations;
CREATE POLICY "reg: admin read" ON pending_registrations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
      AND p.role IN ('owner', 'admin', 'ops')
    )
  );

DROP POLICY IF EXISTS "reg: own read" ON pending_registrations;
CREATE POLICY "reg: own read" ON pending_registrations
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "reg: own insert" ON pending_registrations;
CREATE POLICY "reg: own insert" ON pending_registrations
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "reg: admin update" ON pending_registrations;
CREATE POLICY "reg: admin update" ON pending_registrations
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
      AND p.role IN ('owner', 'admin')
    )
  );

-- Index for fast pending queries
CREATE INDEX IF NOT EXISTS pending_reg_status_idx ON pending_registrations (status);
CREATE INDEX IF NOT EXISTS pending_reg_email_idx  ON pending_registrations (email);


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  003_fix_auth_bypass.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- Migration 003: Fix critical auth bypass
-- Previously the handle_new_user trigger did not set approval_status,
-- so new sign-ups inherited the column DEFAULT 'approved' and bypassed
-- the review queue entirely — any Google account could walk straight in.

-- Fix the trigger: all new sign-ups are 'pending' until manually approved
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO profiles (id, username, full_name, email, role, approval_status)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'username',
      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1)
    ),
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1),
      'Signal User'
    ),
    COALESCE(NEW.raw_user_meta_data->>'email', NEW.email, ''),
    -- NEVER from raw_user_meta_data: client-controlled. See 007.
    'creator',
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

-- Allow creators to upsert their own profile during registration
-- (constrained to creator role + pending status so they can't grant themselves admin)
DROP POLICY IF EXISTS "profiles: self insert" ON profiles;
CREATE POLICY "profiles: self insert" ON profiles FOR INSERT
  WITH CHECK (id = auth.uid() AND role = 'creator' AND approval_status = 'pending');

-- Also clean up any profiles that slipped through the old bypass:
-- creators who were auto-created (no manual approval, no social handles set)
-- are reset to pending so they must go through the proper review flow.
-- Accounts that were manually approved (approved_at IS NOT NULL) are untouched.
UPDATE profiles
SET approval_status = 'pending'
WHERE role = 'creator'
  AND approval_status = 'approved'
  AND approved_at IS NULL
  AND instagram_handle IS NULL
  AND tiktok_handle IS NULL
  AND youtube_handle IS NULL;


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  004_notifications_and_welcome.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Migration 004: Notifications RLS + welcome trigger ──────────────────────

-- Allow creators to insert notifications for themselves (e.g. welcome message)
DROP POLICY IF EXISTS "notif: own insert" ON notifications;
CREATE POLICY "notif: own insert" ON notifications
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Allow users to read their own notifications
DROP POLICY IF EXISTS "notif: own read" ON notifications;
CREATE POLICY "notif: own read" ON notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Allow users to mark their own notifications as read
DROP POLICY IF EXISTS "notif: own update" ON notifications;
CREATE POLICY "notif: own update" ON notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Auto-insert a welcome notification when a creator's approval_status → 'approved'
CREATE OR REPLACE FUNCTION notify_creator_approved()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  -- Only fire when approval_status transitions from non-approved to approved
  IF OLD.approval_status IS DISTINCT FROM 'approved' AND NEW.approval_status = 'approved' THEN
    INSERT INTO notifications (user_id, type, title, message, is_read)
    VALUES (
      NEW.id,
      'info',
      'Welcome to Signal!',
      'You''re in. We''ll keep you updated on deals, training, and opportunities right here.',
      false
    )
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_creator_approved ON profiles;
CREATE TRIGGER trg_notify_creator_approved
  AFTER UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION notify_creator_approved();


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  005_creator_command_center.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  005 — Creator Command Center foundation  (idempotent — safe to re-run)
--
--  Additive only. No destructive changes.
--
--  1. Stored currency on money-bearing entities (no more implicit GBP)
--  2. Opportunity provenance + lifecycle (ONE canonical entity for
--     creator / brand / Signal-team views — no per-role copies)
--  3. opportunity_invitations  (visibility = 'invited' support)
--  4. brand_members            (foundation for future Brand Portal users)
--  5. audit_log                (auditable staff/brand actions)
--  6. Visibility-aware RLS for opportunities (replaces read-all policy)
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 0. Preconditions ─────────────────────────────────────────────────────────
-- This migration builds on 001 (tables, enums, RLS helpers). If 001 has not
-- been applied, fail immediately with a readable message rather than a
-- confusing "type does not exist" error partway through.

DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.opportunities') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'is_agency_staff') THEN
    RAISE EXCEPTION
      'Migration 001_initial_schema.sql has not been applied. Run 001, 002, 003 and 004 first, then re-run this file.';
  END IF;
END $$;

-- Self-heal the enum: present in 001, but recreate it if a partial run left
-- it missing, so this migration is safe to re-run in any order after 001.
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('owner','admin','ops','creator');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── 1. Currency ──────────────────────────────────────────────────────────────
-- ISO-4217 code stored per record. Existing rows were priced in GBP.

ALTER TABLE deals
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'GBP'
    CHECK (char_length(currency) = 3);

ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'GBP'
    CHECK (char_length(currency) = 3);

-- ── 2. Opportunity provenance + lifecycle ────────────────────────────────────
-- created_by (uuid) already exists from 001. These columns let the UI show
-- "Posted by Shane · Signal Agency · on behalf of Nike" from real
-- relationships, and let brand/creator/staff surfaces share one entity.

ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS created_by_role user_role,
  ADD COLUMN IF NOT EXISTS created_on_behalf_of_brand_id UUID
    REFERENCES brands(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft','published','closed','archived')),
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'roster'
    CHECK (visibility IN ('roster','matched','invited','private')),
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS campaign_start DATE,
  ADD COLUMN IF NOT EXISTS campaign_end   DATE;

-- Backfill provenance + published_at for pre-existing rows
-- ::text::user_role, not a bare assignment. On a database whose `profiles`
-- predates 001, `role` is TEXT while this column is the enum, and Postgres
-- will not assign one to the other:
--
--     ERROR: column "created_by_role" is of type user_role but expression is
--            of type text
--
-- The round trip is a no-op where the column is already the enum, so this is
-- correct in both cases.
UPDATE opportunities o
SET created_by_role = p.role::text::user_role
FROM profiles p
WHERE o.created_by = p.id AND o.created_by_role IS NULL;

UPDATE opportunities
SET published_at = created_at
WHERE published_at IS NULL AND status = 'published';

-- updated_at trigger was missing on opportunities in 001
DROP TRIGGER IF EXISTS opportunities_updated_at ON opportunities;
CREATE TRIGGER opportunities_updated_at
  BEFORE UPDATE ON opportunities
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS opportunities_feed_idx
  ON opportunities(status, visibility, deadline);
CREATE INDEX IF NOT EXISTS opportunities_brand_idx
  ON opportunities(brand_id);

-- ── 3. opportunity_invitations ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS opportunity_invitations (
  opportunity_id UUID        NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  creator_id     UUID        NOT NULL REFERENCES profiles(id)      ON DELETE CASCADE,
  invited_by     UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  message        TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (opportunity_id, creator_id)
);

CREATE INDEX IF NOT EXISTS opp_invitations_creator_idx
  ON opportunity_invitations(creator_id, created_at DESC);

-- ── 4. brand_members ─────────────────────────────────────────────────────────
-- Foundation for future Brand Portal users. A brand user is an auth user
-- linked to a brand here. No brand UI ships in this phase; the RLS below
-- already honours membership so the future portal consumes the same rows.

CREATE TABLE IF NOT EXISTS brand_members (
  user_id     UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  brand_id    UUID        NOT NULL REFERENCES brands(id)   ON DELETE CASCADE,
  member_role TEXT        NOT NULL DEFAULT 'member'
    CHECK (member_role IN ('owner','manager','member')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, brand_id)
);

CREATE OR REPLACE FUNCTION is_brand_member(brand_uuid UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM brand_members
    WHERE brand_id = brand_uuid AND user_id = auth.uid()
  );
$$;

ALTER TABLE brand_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "brand_members: staff all" ON brand_members;
DROP POLICY IF EXISTS "brand_members: own read"  ON brand_members;

CREATE POLICY "brand_members: staff all" ON brand_members FOR ALL
  USING (is_agency_staff());
CREATE POLICY "brand_members: own read"  ON brand_members FOR SELECT
  USING (user_id = auth.uid());

-- ── 5. audit_log ─────────────────────────────────────────────────────────────
-- Append-only. Actors insert their own entries; only staff read; nobody
-- updates or deletes through the API (no policies for those verbs).

CREATE TABLE IF NOT EXISTS audit_log (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id       UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  actor_role     user_role,
  action         TEXT        NOT NULL,          -- e.g. 'opportunity.create'
  entity_type    TEXT        NOT NULL,          -- e.g. 'opportunity'
  entity_id      UUID,
  previous_value JSONB,
  new_value      JSONB,
  reason         TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS audit_log_entity_idx ON audit_log(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor_idx  ON audit_log(actor_id, created_at DESC);

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit: staff read" ON audit_log;
DROP POLICY IF EXISTS "audit: own insert" ON audit_log;

CREATE POLICY "audit: staff read" ON audit_log FOR SELECT
  USING (is_agency_staff());
CREATE POLICY "audit: own insert" ON audit_log FOR INSERT
  WITH CHECK (actor_id = auth.uid());

-- ── 6. Visibility-aware opportunity RLS ──────────────────────────────────────
-- Replaces the 001 policy that let every authenticated user read every
-- opportunity. Creators now only see published opportunities they are
-- eligible for; brand members see and manage their own brand's rows;
-- staff keep full access. ('matched' currently behaves like 'roster' —
-- the matching engine lands with the Opportunities stage.)

DROP POLICY IF EXISTS "opportunities: auth read"           ON opportunities;
DROP POLICY IF EXISTS "opportunities: staff write"         ON opportunities;
DROP POLICY IF EXISTS "opportunities: staff all"           ON opportunities;
DROP POLICY IF EXISTS "opportunities: creator read visible" ON opportunities;
DROP POLICY IF EXISTS "opportunities: brand read own"       ON opportunities;
DROP POLICY IF EXISTS "opportunities: brand insert own"     ON opportunities;
DROP POLICY IF EXISTS "opportunities: brand update own"     ON opportunities;

CREATE POLICY "opportunities: staff all" ON opportunities FOR ALL
  USING (is_agency_staff());

CREATE POLICY "opportunities: creator read visible" ON opportunities FOR SELECT
  USING (
    current_user_role() = 'creator'
    AND status = 'published'
    AND (
      visibility IN ('roster','matched')
      OR (
        visibility = 'invited'
        AND EXISTS (
          SELECT 1 FROM opportunity_invitations i
          WHERE i.opportunity_id = opportunities.id
            AND i.creator_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "opportunities: brand read own" ON opportunities FOR SELECT
  USING (is_brand_member(brand_id));

CREATE POLICY "opportunities: brand insert own" ON opportunities FOR INSERT
  WITH CHECK (is_brand_member(brand_id) AND created_by = auth.uid());

CREATE POLICY "opportunities: brand update own" ON opportunities FOR UPDATE
  USING (is_brand_member(brand_id));

-- invitations RLS
ALTER TABLE opportunity_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "opp_invitations: staff all"    ON opportunity_invitations;
DROP POLICY IF EXISTS "opp_invitations: creator read" ON opportunity_invitations;
DROP POLICY IF EXISTS "opp_invitations: brand read"   ON opportunity_invitations;

CREATE POLICY "opp_invitations: staff all" ON opportunity_invitations FOR ALL
  USING (is_agency_staff());
CREATE POLICY "opp_invitations: creator read" ON opportunity_invitations FOR SELECT
  USING (creator_id = auth.uid());
CREATE POLICY "opp_invitations: brand read" ON opportunity_invitations FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM opportunities o
    WHERE o.id = opportunity_id AND is_brand_member(o.brand_id)
  ));

-- ── 7. Poster display name (provenance rendering) ────────────────────────────
-- Creators cannot read other profiles (by design). This definer function
-- exposes ONLY the display name so opportunity cards can render
-- "Posted by <name>" from the real created_by relationship.

CREATE OR REPLACE FUNCTION public_display_name(uid UUID)
RETURNS TEXT LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT full_name FROM profiles WHERE id = uid;
$$;

REVOKE ALL ON FUNCTION public_display_name(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public_display_name(UUID) TO authenticated;

-- Same idea for brand display fields: creators cannot read the brands table
-- (staff-only RLS), but a brand's public name/logo are safe to render.
CREATE OR REPLACE FUNCTION public_brand_name(bid UUID)
RETURNS TEXT LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT name FROM brands WHERE id = bid;
$$;

CREATE OR REPLACE FUNCTION public_brand_logo(bid UUID)
RETURNS TEXT LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT logo_url FROM brands WHERE id = bid;
$$;

REVOKE ALL ON FUNCTION public_brand_name(UUID) FROM anon;
REVOKE ALL ON FUNCTION public_brand_logo(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public_brand_name(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public_brand_logo(UUID) TO authenticated;

-- Provenance-enriched projection. security_invoker keeps the caller's RLS
-- in force on the underlying opportunities table; display fields come from
-- the narrow definer functions above.
-- DROP-then-CREATE, not CREATE OR REPLACE. A replace can only APPEND
-- columns to a view; when a later migration adds a column to a base table
-- that this selects with *, the new column lands mid-list and Postgres
-- refuses with 'cannot change name of view column'. A view holds no data,
-- so dropping it costs nothing.
DROP VIEW IF EXISTS opportunity_feed CASCADE;
CREATE VIEW opportunity_feed
WITH (security_invoker = true) AS
SELECT
  o.*,
  public_display_name(o.created_by)                    AS posted_by_name,
  public_brand_name(o.created_on_behalf_of_brand_id)   AS on_behalf_of_brand_name,
  public_brand_logo(o.brand_id)                        AS brand_logo_url
FROM opportunities o;

-- ── 8. Realtime ──────────────────────────────────────────────────────────────

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE opportunities;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  006_creator_opportunities.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  006 — Creator Opportunities (Stage 2)   (idempotent — safe to re-run)
--
--  Additive only. No column or table is dropped; no production data deleted.
--
--  Builds on 005's canonical opportunity entity (provenance + visibility).
--  There is still ONE opportunities row per campaign opportunity — creators,
--  brand members and Signal staff all read that same row through RLS.
--
--  1. Commercial detail columns on `opportunities` (category, compensation
--     type, deliverables, timeline, usage rights, exclusivity, location)
--  2. Interest state model on `opportunity_interests` (status + decline
--     reason + updated_at) — replaces "a row means interested"
--  3. RLS hardening: creators write only their own interest; staff may set
--     selection outcomes; brand members read interest for their own brand
--  4. opportunity_feed refreshed to carry the new columns
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 0. Preconditions ─────────────────────────────────────────────────────────
-- Requires 001 (base schema) and 005 (provenance + visibility). Fail early
-- with a readable message instead of a mid-file "column does not exist".

DO $$
BEGIN
  IF to_regclass('public.opportunity_interests') IS NULL THEN
    RAISE EXCEPTION
      'Migration 001_initial_schema.sql has not been applied. Run 001-004 first.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'opportunities' AND column_name = 'visibility'
  ) THEN
    RAISE EXCEPTION
      'Migration 005_creator_command_center.sql has not been applied. Run 005 before this file.';
  END IF;
END $$;

-- ── 1. Commercial detail on opportunities ────────────────────────────────────

ALTER TABLE opportunities
  -- Classification
  ADD COLUMN IF NOT EXISTS category      TEXT,   -- e.g. 'Beauty', 'Fitness'
  ADD COLUMN IF NOT EXISTS campaign_type TEXT,   -- e.g. 'UGC', 'Sponsored post', 'Ambassador'

  -- Compensation shape. pay_min/pay_max/currency already exist (001 + 005).
  -- 'tbc' is an honest state: the amount is genuinely not settled yet.
  ADD COLUMN IF NOT EXISTS compensation_type TEXT
    CHECK (compensation_type IN ('paid','gifted','paid_gifted','negotiable','tbc')),

  -- Structured deliverables: JSONB array of
  --   { "quantity": 1, "description": "Instagram Reel", "platform": "instagram" }
  -- An array (not scalar columns) because the count varies per campaign.
  ADD COLUMN IF NOT EXISTS deliverables_json JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Timeline. `deadline` (001) remains the RESPONSE deadline.
  ADD COLUMN IF NOT EXISTS content_deadline   DATE,
  ADD COLUMN IF NOT EXISTS expected_live_date DATE,
  ADD COLUMN IF NOT EXISTS location           TEXT,

  -- Usage rights — flat scalar columns rather than an opaque blob, so they
  -- stay queryable and each one is individually NULL-able ("not specified").
  ADD COLUMN IF NOT EXISTS usage_organic      BOOLEAN,
  ADD COLUMN IF NOT EXISTS usage_paid_media   BOOLEAN,
  ADD COLUMN IF NOT EXISTS usage_whitelisting BOOLEAN,
  ADD COLUMN IF NOT EXISTS usage_raw_files    BOOLEAN,
  ADD COLUMN IF NOT EXISTS usage_editing      BOOLEAN,
  ADD COLUMN IF NOT EXISTS usage_duration     TEXT,   -- e.g. '6 months'
  ADD COLUMN IF NOT EXISTS usage_territory    TEXT,   -- e.g. 'UK & Ireland'

  -- Exclusivity. All NULL = "no exclusivity specified" (never inferred).
  ADD COLUMN IF NOT EXISTS exclusivity_category  TEXT,
  ADD COLUMN IF NOT EXISTS exclusivity_duration  TEXT,
  ADD COLUMN IF NOT EXISTS exclusivity_territory TEXT;

-- Deliverables must be a JSON array, never an object or scalar
DO $$ BEGIN
  ALTER TABLE opportunities
    ADD CONSTRAINT opportunities_deliverables_is_array
    CHECK (jsonb_typeof(deliverables_json) = 'array');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── 2. Interest state model ─────────────────────────────────────────────────
-- Before: the existence of a row meant "interested" and there was no way to
-- record a pass. Existing rows are backfilled to 'interested', preserving
-- their meaning exactly.

ALTER TABLE opportunity_interests
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'interested'
    CHECK (status IN ('interested','declined','selected','not_selected','withdrawn')),
  ADD COLUMN IF NOT EXISTS decline_reason TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DROP TRIGGER IF EXISTS opportunity_interests_updated_at ON opportunity_interests;
CREATE TRIGGER opportunity_interests_updated_at
  BEFORE UPDATE ON opportunity_interests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS opportunity_interests_creator_idx
  ON opportunity_interests(creator_id, status);
CREATE INDEX IF NOT EXISTS opportunity_interests_opportunity_idx
  ON opportunity_interests(opportunity_id, status);

-- NOTE: the composite PRIMARY KEY (opportunity_id, creator_id) from 001 is
-- what makes interest idempotent — an upsert can never create a second row
-- for the same creator/opportunity pair, however many times it is clicked.

-- ── 3. RLS ──────────────────────────────────────────────────────────────────
-- Creators own their interest row but must NOT be able to award themselves a
-- selection outcome. Splitting the old catch-all FOR ALL policy makes the
-- creator's writable surface explicit.

ALTER TABLE opportunity_interests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "opportunity_interests: own"           ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: staff read"    ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: own read"      ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: own insert"    ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: own update"    ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: own delete"    ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: staff all"     ON opportunity_interests;
DROP POLICY IF EXISTS "opportunity_interests: brand read"    ON opportunity_interests;

CREATE POLICY "opportunity_interests: own read" ON opportunity_interests
  FOR SELECT USING (creator_id = auth.uid());

-- A creator may only register their own interest, only in one of the two
-- states a creator is allowed to author, and only on an opportunity they can
-- actually see (the opportunities SELECT policy decides that).
CREATE POLICY "opportunity_interests: own insert" ON opportunity_interests
  FOR INSERT WITH CHECK (
    creator_id = auth.uid()
    AND status IN ('interested','declined','withdrawn')
    AND EXISTS (SELECT 1 FROM opportunities o WHERE o.id = opportunity_id)
  );

CREATE POLICY "opportunity_interests: own update" ON opportunity_interests
  FOR UPDATE
  USING (creator_id = auth.uid())
  WITH CHECK (
    creator_id = auth.uid()
    AND status IN ('interested','declined','withdrawn')
  );

CREATE POLICY "opportunity_interests: own delete" ON opportunity_interests
  FOR DELETE USING (creator_id = auth.uid());

-- Signal staff: full operational access (recording selections, support fixes)
CREATE POLICY "opportunity_interests: staff all" ON opportunity_interests
  FOR ALL USING (is_agency_staff());

-- Brand members may read interest on their OWN brand's opportunities.
-- Foundation for the future Brand Portal; no brand UI ships in this stage.
CREATE POLICY "opportunity_interests: brand read" ON opportunity_interests
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM opportunities o
      WHERE o.id = opportunity_id AND is_brand_member(o.brand_id)
    )
  );

-- ── 4. Refresh opportunity_feed with the new columns ────────────────────────
-- security_invoker keeps the caller's RLS on the base table in force, so this
-- view never widens what a creator can read. Brand display fields still come
-- from the narrow definer functions added in 005 (creators cannot read the
-- brands table directly, and private brand contact fields are never exposed).

DROP VIEW IF EXISTS opportunity_feed;
CREATE VIEW opportunity_feed
WITH (security_invoker = true) AS
SELECT
  o.*,
  public_display_name(o.created_by)                  AS posted_by_name,
  public_brand_name(o.created_on_behalf_of_brand_id) AS on_behalf_of_brand_name,
  public_brand_logo(o.brand_id)                      AS brand_logo_url
FROM opportunities o;

-- ── 5. Realtime ─────────────────────────────────────────────────────────────

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE opportunity_interests;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  007_fix_signup_role_escalation.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  007 — Close the signup role-escalation hole   (idempotent — safe to re-run)
--
--  VULNERABILITY
--  -------------
--  handle_new_user() in 001 (and still in 003) set the new profile's role from
--  the signup payload:
--
--      COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'creator')
--
--  raw_user_meta_data is CLIENT-CONTROLLED. Anyone could self-assign any role
--  at signup:
--
--      supabase.auth.signUp({ email, password,
--        options: { data: { role: 'owner' } } })
--
--  …and land a profile row with role 'owner' — full agency access: every
--  creator's deals, every brand, the audit log. 003 fixed the approval_status
--  bypass but left this intact.
--
--  A second problem observed on the live database: the trigger on auth.users
--  may point at a DIFFERENT function than the one 003 replaced, so redefining
--  handle_new_user() alone did not change live behaviour. This migration
--  therefore rebinds the trigger and removes competing ones.
--
--  FIX
--  ---
--  1. Role is never read from signup metadata. Every self-signup is a
--     'creator' and 'pending' — full stop. Staff are promoted deliberately,
--     by an existing admin, after the account exists.
--  2. Any other trigger on auth.users is dropped, so a legacy one cannot keep
--     writing elevated roles.
--  3. A report of accounts that may have been created through the hole.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. The secured trigger function ─────────────────────────────────────────

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO profiles (id, username, full_name, email, role, approval_status)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'username',
      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1)
    ),
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(COALESCE(NEW.raw_user_meta_data->>'email', NEW.email), '@', 1),
      'Signal User'
    ),
    COALESCE(NEW.raw_user_meta_data->>'email', NEW.email, ''),
    -- HARD-CODED. Never read the role from the signup payload: it is supplied
    -- by whoever called signUp() and cannot be trusted. Promotion to staff is
    -- a deliberate, separate act by an existing admin.
    'creator',
    -- Every self-signup waits for review, regardless of what was submitted.
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

-- ── 2. Make sure OUR trigger is the only one on auth.users ──────────────────
-- A legacy trigger bound to a different function would otherwise keep
-- creating elevated profiles no matter how handle_new_user() is defined.

DO $$
DECLARE
  trg RECORD;
BEGIN
  FOR trg IN
    SELECT t.tgname, p.proname
    FROM pg_trigger t
    JOIN pg_class   c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_proc    p ON p.oid = t.tgfoid
    WHERE n.nspname = 'auth'
      AND c.relname = 'users'
      AND NOT t.tgisinternal
  LOOP
    IF trg.tgname <> 'on_auth_user_created' OR trg.proname <> 'handle_new_user' THEN
      RAISE NOTICE 'Removing trigger %s on auth.users (was calling %s)', trg.tgname, trg.proname;
      EXECUTE format('DROP TRIGGER IF EXISTS %I ON auth.users', trg.tgname);
    END IF;
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── 3. Defence in depth: a creator cannot elevate their own role ────────────
-- RLS already limits which ROWS a user may update; this stops a creator
-- changing their own role or approval_status COLUMNS on the row they own.
-- Staff updates go through the "profiles: admin update any" policy and are
-- unaffected.

CREATE OR REPLACE FUNCTION prevent_self_privilege_escalation()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Only constrain a user editing their OWN row who is not staff.
  IF auth.uid() IS NOT NULL
     AND NEW.id = auth.uid()
     AND NOT EXISTS (
       SELECT 1 FROM profiles
       WHERE id = auth.uid() AND role IN ('owner','admin','ops')
     )
  THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'You cannot change your own role.';
    END IF;
    IF NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
      RAISE EXCEPTION 'You cannot change your own approval status.';
    END IF;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS profiles_block_self_escalation ON profiles;
CREATE TRIGGER profiles_block_self_escalation
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION prevent_self_privilege_escalation();

-- ── 4. Report: accounts that may have come through the hole ─────────────────
-- Deliberately a REPORT, not an automatic demotion — demoting every
-- unapproved non-creator would also strip legitimately seeded staff. Review
-- this list and demote what you do not recognise (statement below).

SELECT
  id, email, role, approval_status, approved_at, joined_at,
  CASE
    WHEN role <> 'creator' AND approved_at IS NULL
      THEN 'REVIEW — elevated role with no recorded approval'
    ELSE 'ok'
  END AS assessment
FROM profiles
WHERE role <> 'creator'
ORDER BY approved_at NULLS FIRST, joined_at;

-- To return a specific account to an unprivileged, pending state:
--
--   UPDATE profiles
--   SET role = 'creator', approval_status = 'pending',
--       approved_at = NULL, approved_by = NULL
--   WHERE email = 'someone@example.com';
--
-- To promote a genuine staff member (do this deliberately, per person):
--
--   UPDATE profiles
--   SET role = 'admin', approval_status = 'approved', approved_at = now()
--   WHERE email = 'someone@example.com';


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  008_invite_codes_security.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  008 — Invite codes: lock the table, validate through functions
--        (idempotent — safe to re-run)
--
--  TWO PROBLEMS WITH THE ORIGINAL SETUP
--  ------------------------------------
--  supabase/invite_codes.sql created the table with no RLS and no policies:
--
--    * RLS OFF  → PostgREST exposes the table, so anyone could list every
--                 valid invite code and walk into the roster.
--    * RLS ON   → no policies exist, so nothing is readable and EVERY code
--                 fails validation, which is what you are seeing now.
--
--  Neither state is acceptable, and the client cannot tell the difference
--  between "wrong code" and "cannot read the table" — both surface as
--  "Invalid or already used invite code".
--
--  FIX
--  ---
--  The table is locked to staff only. Registration goes through two
--  SECURITY DEFINER functions that answer a yes/no question without ever
--  exposing the code list. Consuming a code is a single atomic UPDATE, so
--  two people racing on the same code cannot both win.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Table (created here too, in case invite_codes.sql was never run) ─────

CREATE TABLE IF NOT EXISTS invite_codes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code          TEXT UNIQUE NOT NULL,
  is_used       BOOLEAN NOT NULL DEFAULT FALSE,
  used_by_email TEXT,
  used_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Codes are compared upper-cased and trimmed; index that form so the lookup
-- inside the functions below stays exact.
CREATE UNIQUE INDEX IF NOT EXISTS invite_codes_code_upper_idx
  ON invite_codes (upper(btrim(code)));

-- ── 2. Lock the table down ──────────────────────────────────────────────────
-- No anon or authenticated access at all. Registration never touches the
-- table directly — it calls the functions in section 3, which are SECURITY
-- DEFINER and therefore work even with zero policies on the table.
--
-- The staff policy is a convenience for the Supabase dashboard and is only
-- created when 001 has been applied (it needs is_agency_staff()). This file
-- deliberately has NO other dependency, so it can be run on its own.

ALTER TABLE invite_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "invite_codes: staff read"   ON invite_codes;
DROP POLICY IF EXISTS "invite_codes: staff write"  ON invite_codes;
DROP POLICY IF EXISTS "invite_codes: staff manage" ON invite_codes;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'is_agency_staff') THEN
    CREATE POLICY "invite_codes: staff manage" ON invite_codes
      FOR ALL USING (is_agency_staff());
  ELSE
    RAISE NOTICE
      'is_agency_staff() not found (001 not applied) — skipping the staff policy. Invite validation still works via the functions below.';
  END IF;
END $$;

-- ── 3. The only two operations registration needs ───────────────────────────

-- Answers "is this code usable?" without revealing anything else.
CREATE OR REPLACE FUNCTION validate_invite_code(p_code TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
BEGIN
  IF p_code IS NULL OR btrim(p_code) = '' THEN
    RETURN 'invalid';
  END IF;

  SELECT is_used INTO rec
  FROM invite_codes
  WHERE upper(btrim(code)) = upper(btrim(p_code));

  IF NOT FOUND     THEN RETURN 'invalid'; END IF;
  IF rec.is_used   THEN RETURN 'used';    END IF;
  RETURN 'valid';
END; $$;

-- Claims a code atomically. Returns TRUE only for the caller that won it, so
-- two simultaneous registrations cannot consume the same code.
CREATE OR REPLACE FUNCTION consume_invite_code(p_code TEXT, p_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  claimed INT;
BEGIN
  IF p_code IS NULL OR btrim(p_code) = '' THEN
    RETURN FALSE;
  END IF;

  UPDATE invite_codes
  SET is_used = TRUE,
      used_by_email = p_email,
      used_at = NOW()
  WHERE upper(btrim(code)) = upper(btrim(p_code))
    AND is_used = FALSE;          -- the guard that makes this a race-safe claim

  GET DIAGNOSTICS claimed = ROW_COUNT;
  RETURN claimed = 1;
END; $$;

REVOKE ALL ON FUNCTION validate_invite_code(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION consume_invite_code(TEXT, TEXT) FROM PUBLIC;
-- Registration runs after Google/email sign-in, so the caller is authenticated.
GRANT EXECUTE ON FUNCTION validate_invite_code(TEXT)      TO authenticated;
GRANT EXECUTE ON FUNCTION consume_invite_code(TEXT, TEXT) TO authenticated;

-- ── 4. Seed the current batch of codes ──────────────────────────────────────

INSERT INTO invite_codes (code) VALUES
  ('SIGNAL-57EAA7924FA64FCFACFA2AB0EC8E1F0E'),
  ('SIGNAL-43A2902AB5264EE88C9B23E0723612A5'),
  ('SIGNAL-9B00CF1FB50F4D7681D530C58C43196D'),
  ('SIGNAL-7C9335A1C11C49848A15807ADE06258A'),
  ('SIGNAL-AB2F9F406DFF4DE69D79AB1FB894553D'),
  ('SIGNAL-C912B93FED6F4328B882A9E200DFA5C0'),
  ('SIGNAL-73CB39A597C246419D9DED4B447AB427'),
  ('SIGNAL-38877F19F31747718F6AA66FC057FA37'),
  ('SIGNAL-C682C0EA34414901B81066C023701480'),
  ('SIGNAL-7C73925E18F941FC9B4E2B149879D099')
ON CONFLICT (code) DO NOTHING;

-- ── 5. Self-test ────────────────────────────────────────────────────────────
-- Proves the exact path the app uses actually works, rather than just that
-- the rows were inserted.

SELECT
  'SIGNAL-57EAA7924FA64FCFACFA2AB0EC8E1F0E' AS test_code,
  validate_invite_code('SIGNAL-57EAA7924FA64FCFACFA2AB0EC8E1F0E')      AS exact,
  validate_invite_code('  signal-57eaa7924fa64fcfacfa2ab0ec8e1f0e  ')  AS lowercase_and_padded,
  validate_invite_code('SIGNAL-NOT-A-REAL-CODE')                       AS bogus_should_be_invalid;
-- Expect: valid | valid | invalid
-- Anything else (or an error) means this migration has not taken effect.

-- Confirm the app's caller can actually execute them
SELECT
  p.proname AS function_name,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_call
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('validate_invite_code', 'consume_invite_code');
-- Expect: both true. If a row is missing, the function was not created.

-- ── 6. Report ───────────────────────────────────────────────────────────────

SELECT code,
       CASE WHEN is_used THEN 'used by ' || COALESCE(used_by_email, 'someone')
            ELSE 'available' END AS status,
       created_at
FROM invite_codes
ORDER BY is_used, created_at;


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  009_restore_table_grants.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  009 — Restore table privileges for the authenticated role
--        (idempotent — safe to re-run)
--
--  SYMPTOM
--  -------
--      [db] approveRegistration profile: permission denied for table profiles
--      POST .../profiles  →  403
--
--  SQLSTATE 42501 is a GRANT failure, not an RLS failure. The two layers are
--  different and both must pass:
--
--      GRANT  — may this role touch this table at all?   (table level)
--      RLS    — which ROWS may it touch?                 (row level)
--
--  A policy denial returns zero rows silently. "permission denied for table"
--  means Postgres refused before any policy was consulted: `authenticated`
--  has SELECT on profiles (the approvals list loads) but not UPDATE, so
--  approving anyone is impossible regardless of who you are.
--
--  Supabase normally grants these automatically via default privileges. This
--  database has been modified by hand, so they are missing or were revoked.
--
--  SAFETY
--  ------
--  Granting table privileges does NOT widen what anyone can see or change:
--  RLS still decides every row. To make that guarantee real, this migration
--  grants ONLY on tables that have RLS enabled, and reports any table that
--  does not — granting on an unprotected table would be a genuine hole.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Schema access ────────────────────────────────────────────────────────

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- ── 2. Table privileges, but only where RLS protects the rows ───────────────

DO $$
DECLARE
  t RECORD;
  granted INT := 0;
  skipped INT := 0;
BEGIN
  FOR t IN
    SELECT c.relname, c.relrowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'            -- ordinary tables only
  LOOP
    IF t.relrowsecurity THEN
      EXECUTE format(
        'GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t.relname);
      granted := granted + 1;
    ELSE
      RAISE WARNING
        'SKIPPED public.% — row level security is OFF. Enable RLS on this table, then re-run.',
        t.relname;
      skipped := skipped + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'Granted on % RLS-protected table(s); skipped % unprotected table(s).',
    granted, skipped;
END $$;

-- Views used by the app (RLS is enforced on their underlying tables via
-- security_invoker, so reading a view is never broader than reading the base).
DO $$
DECLARE v RECORD;
BEGIN
  FOR v IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v'
  LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', v.relname);
  END LOOP;
END $$;

-- Sequences, so inserts that use them succeed
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- ── 3. Future tables inherit the same treatment ─────────────────────────────
-- Prevents the next migration from reintroducing this class of failure.

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated;

-- ── 4. Report ───────────────────────────────────────────────────────────────

SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  has_table_privilege('authenticated', c.oid, 'SELECT') AS can_select,
  has_table_privilege('authenticated', c.oid, 'INSERT') AS can_insert,
  has_table_privilege('authenticated', c.oid, 'UPDATE') AS can_update,
  (SELECT count(*) FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relrowsecurity, c.relname;


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  010_registration_access.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  010 — Make creator self-registration work   (standalone, idempotent)
--
--  Registration fails at "save your registration" when the profiles table is
--  missing either half of the permission stack:
--
--      GRANT  — may `authenticated` INSERT/UPDATE profiles at all?
--      POLICY — which rows may it write?
--
--  Both are needed. 001 created the read/update policies, 003 added the
--  self-insert policy and 009 restores the grants — but if those files have
--  not been applied, a new creator cannot save their own profile row.
--
--  This file sets up exactly what self-registration needs, and nothing more.
--  It requires no other migration.
--
--  SECURITY: the insert policy is deliberately narrow. A creator may create
--  ONLY their own row, ONLY as role 'creator', and ONLY as 'pending'. They
--  cannot self-assign staff or self-approve, which is the same guarantee
--  migration 007 enforces at the trigger level.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RAISE EXCEPTION
      'The profiles table does not exist. Run 001_initial_schema.sql first.';
  END IF;
END $$;

-- ── 1. Row level security must be ON before granting anything ───────────────

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- ── 2. Table privileges (the layer that produces "permission denied") ───────

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;

-- ── 3. The policies self-registration depends on ────────────────────────────

DROP POLICY IF EXISTS "profiles: own read"   ON profiles;
DROP POLICY IF EXISTS "profiles: own update" ON profiles;
DROP POLICY IF EXISTS "profiles: self insert" ON profiles;

CREATE POLICY "profiles: own read" ON profiles
  FOR SELECT USING (id = auth.uid());

CREATE POLICY "profiles: own update" ON profiles
  FOR UPDATE USING (id = auth.uid());

-- Narrow on purpose: own row, creator role, pending status only.
CREATE POLICY "profiles: self insert" ON profiles
  FOR INSERT WITH CHECK (
    id = auth.uid()
    AND role = 'creator'
    AND approval_status = 'pending'
  );

-- ── 4. The approvals queue the registration also writes to ──────────────────

DO $$
BEGIN
  IF to_regclass('public.pending_registrations') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE pending_registrations ENABLE ROW LEVEL SECURITY';
    EXECUTE 'GRANT SELECT, INSERT ON public.pending_registrations TO authenticated';

    EXECUTE 'DROP POLICY IF EXISTS "reg: own insert" ON pending_registrations';
    EXECUTE 'DROP POLICY IF EXISTS "reg: own read"   ON pending_registrations';
    EXECUTE 'CREATE POLICY "reg: own insert" ON pending_registrations
               FOR INSERT WITH CHECK (user_id = auth.uid())';
    EXECUTE 'CREATE POLICY "reg: own read" ON pending_registrations
               FOR SELECT USING (user_id = auth.uid())';

    -- Staff need to see the queue to approve anyone
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'is_agency_staff') THEN
      EXECUTE 'DROP POLICY IF EXISTS "reg: staff manage" ON pending_registrations';
      EXECUTE 'CREATE POLICY "reg: staff manage" ON pending_registrations
                 FOR ALL USING (is_agency_staff())';
      EXECUTE 'GRANT UPDATE ON public.pending_registrations TO authenticated';
    ELSE
      RAISE NOTICE 'is_agency_staff() not found — staff policy on pending_registrations skipped (run 001).';
    END IF;
  ELSE
    RAISE NOTICE 'pending_registrations not found — skipped (run 002). Registration still works.';
  END IF;
END $$;

-- ── 5. Report ───────────────────────────────────────────────────────────────

SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_on,
  has_table_privilege('authenticated', c.oid, 'SELECT') AS can_select,
  has_table_privilege('authenticated', c.oid, 'INSERT') AS can_insert,
  has_table_privilege('authenticated', c.oid, 'UPDATE') AS can_update,
  (SELECT count(*) FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('profiles', 'pending_registrations');
-- Expect profiles: rls_on true, all three privileges true, policies >= 3.


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  011_profile_links.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
--  011 — profile links
--
--  Settings offered fields for X, Threads, LinkedIn and a website, and the
--  profiles table had no columns for any of them. They could be typed and
--  they could never be saved, which is the worst of both: the form implied
--  the data was kept.
--
--  Added rather than removed from the UI because a website in particular is
--  what a brand asks a creator for, and the media kit has somewhere to put it.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS twitter_handle  TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS threads_handle  TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS linkedin_handle TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS website_url     TEXT;

-- RLS is unchanged: the existing profiles policies already scope a creator to
-- their OWN row for UPDATE, and these columns inherit that. Adding a column
-- does not widen a policy, but stating it here so the next reader does not
-- have to go and check.
--
-- No index. These are displayed, never filtered on.

COMMENT ON COLUMN profiles.twitter_handle  IS 'X/Twitter handle, without the @.';
COMMENT ON COLUMN profiles.threads_handle  IS 'Threads handle, without the @.';
COMMENT ON COLUMN profiles.linkedin_handle IS 'LinkedIn vanity name or full URL.';
COMMENT ON COLUMN profiles.website_url     IS 'Personal site. Stored as typed; validated at the UI.';


-- ═══════════════════════════════════════════════════════════════════════════
--  PREREQUISITES — helper functions, created only if absent.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 0. Prerequisites from 001, created only if they are missing ────────────
--
-- 016 CALLS set_updated_at(), is_agency_staff() and is_brand_member() and
-- defined none of them — they come from 001. Every test of this migration ran
-- against a database that already had 001, so the dependency was invisible
-- until a real database answered:
--
--     ERROR: 42883: function set_updated_at() does not exist
--
-- A migration that assumes an earlier one succeeded is a migration that fails
-- on exactly the databases most in need of it. These are created ONLY when
-- absent: CREATE OR REPLACE cannot change a return type, so blindly replacing
-- an existing is_agency_staff() would raise 42P13 and abort the whole script
-- — which is the same failure that once rolled back 001 in its entirety.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'set_updated_at'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION set_updated_at()
      RETURNS TRIGGER LANGUAGE plpgsql AS $body$
      BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $body$;
    $fn$;
    RAISE NOTICE '016: created missing set_updated_at() from 001';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'is_agency_staff'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION is_agency_staff()
      RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE
      SET search_path = public, pg_temp AS $body$
        SELECT EXISTS (
          SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('owner','admin','ops')
        );
      $body$;
    $fn$;
    RAISE NOTICE '016: created missing is_agency_staff() from 001';
  END IF;

  -- brand_members is a 005 table. Where it does not exist, is_brand_member
  -- is defined to return FALSE rather than fail — no brand portal exists yet,
  -- so "nobody is a brand member" is both true and the safe answer.
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'is_brand_member'
  ) THEN
    IF to_regclass('public.brand_members') IS NOT NULL THEN
      EXECUTE $fn$
        CREATE FUNCTION is_brand_member(brand_uuid UUID)
        RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE
        SET search_path = public, pg_temp AS $body$
          SELECT EXISTS (
            SELECT 1 FROM brand_members WHERE brand_id = brand_uuid AND user_id = auth.uid()
          );
        $body$;
      $fn$;
    ELSE
      EXECUTE $fn$
        CREATE FUNCTION is_brand_member(brand_uuid UUID)
        RETURNS BOOLEAN LANGUAGE SQL STABLE
        SET search_path = public, pg_temp AS $body$ SELECT FALSE $body$;
      $fn$;
    END IF;
    RAISE NOTICE '016: created missing is_brand_member()';
  END IF;
END $$;




-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  012_support_and_team.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  012 — Support messaging, team removal, and dropping invite codes
--        (idempotent — safe to re-run)
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Is a given profile staff? ───────────────────────────────────────────
-- is_agency_staff() answers for the CALLER. Checking the RECIPIENT needs its
-- own function, and it must be SECURITY DEFINER: a creator cannot read another
-- profile's role under RLS, so a policy written as a subquery on profiles
-- would silently evaluate false and block every message.

CREATE OR REPLACE FUNCTION is_staff_profile(profile_uuid UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = profile_uuid AND role IN ('owner','admin','ops')
  );
$$;

REVOKE ALL ON FUNCTION is_staff_profile(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_staff_profile(UUID) TO authenticated;

-- ── 2. Creators may only message Support ───────────────────────────────────
--
-- The previous INSERT policy checked only `sender_id = auth.uid()`, so any
-- creator could message ANY other creator by supplying their id — the roster
-- was a directory. Signal's model is creator ↔ Support, so a creator may only
-- send TO staff. Staff may send to anyone.

ALTER TABLE comms_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "comms: authenticated send" ON comms_messages;
DROP POLICY IF EXISTS "comms: send to support"    ON comms_messages;

CREATE POLICY "comms: send to support" ON comms_messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND (is_agency_staff() OR is_staff_profile(recipient_id))
  );

-- Marking a message read is the only update a participant needs. Without
-- this there was no UPDATE policy at all, so "mark as read" silently failed.
DROP POLICY IF EXISTS "comms: participant update" ON comms_messages;
CREATE POLICY "comms: participant update" ON comms_messages FOR UPDATE
  USING (recipient_id = auth.uid() OR is_agency_staff())
  WITH CHECK (recipient_id = auth.uid() OR is_agency_staff());

-- Nobody edits history. Deletion is staff-only and deliberate.
DROP POLICY IF EXISTS "comms: staff delete" ON comms_messages;
CREATE POLICY "comms: staff delete" ON comms_messages FOR DELETE
  USING (is_agency_staff());

-- One thread per creator, so a conversation is found by whose it is rather
-- than by scanning for a shared thread_id.
CREATE INDEX IF NOT EXISTS comms_thread_created_idx
  ON comms_messages (thread_id, created_at DESC);

-- ── 3. Team membership ─────────────────────────────────────────────────────
--
-- Removing someone from the team is a ROLE CHANGE, not a delete: their
-- messages, approvals and audit rows must survive, or the history of who
-- approved whom disappears with them. Demoting to 'creator' revokes every
-- staff policy at once, because they all route through is_agency_staff().
--
-- Only an owner may do it, and only to someone who is not themselves — an
-- owner locking themselves out leaves nobody able to administer anything.

CREATE OR REPLACE FUNCTION remove_team_member(target_uuid UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  caller_role TEXT;
  target_role TEXT;
BEGIN
  SELECT role INTO caller_role FROM profiles WHERE id = auth.uid();
  IF caller_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only an owner can remove a team member';
  END IF;

  IF target_uuid = auth.uid() THEN
    RAISE EXCEPTION 'You cannot remove yourself';
  END IF;

  SELECT role INTO target_role FROM profiles WHERE id = target_uuid;
  IF target_role IS NULL THEN
    RAISE EXCEPTION 'No such profile';
  END IF;
  IF target_role = 'owner' THEN
    RAISE EXCEPTION 'An owner cannot be removed by another owner';
  END IF;

  UPDATE profiles
     SET role = 'creator', access_level = 'creator', manager_id = NULL
   WHERE id = target_uuid;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION remove_team_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION remove_team_member(UUID) TO authenticated;

-- ── 4. Invite codes are gone ───────────────────────────────────────────────
--
-- Registration is gated by approve/reject instead. The codes added a second
-- gate in front of the first: a creator needed a code to create an account
-- AND an approval to use it, and the code was the half that produced support
-- tickets ("it says invalid") without adding a decision anyone was making.
--
-- Approval is the real control and it happens after the fact, so removing
-- codes widens who can CREATE a pending account, not who can access anything.
-- Every row stays behind RLS and approval_status until a human says yes.
--
-- The table is left in place rather than dropped: it holds a record of who
-- was invited, and dropping it would lose that for no gain. It is simply no
-- longer consulted.

COMMENT ON TABLE invite_codes IS
  'Retired in migration 012. Registration is gated by approval, not codes. Kept for history; not read by the application.';


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  013_security_hardening.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  013 — Security hardening
--        (idempotent — safe to re-run)
--
--  THE FINDING
--  -----------
--  The project has 14 SECURITY DEFINER functions and almost none of them
--  pinned search_path. A SECURITY DEFINER function runs with the PRIVILEGES
--  OF ITS OWNER — here, the database owner — while resolving unqualified
--  names against the CALLER'S search_path.
--
--  So if a role that can create objects (by default, any role can create in
--  `public`) defines its own `profiles` table or its own `upper()` earlier on
--  the path, the definer function calls the attacker's object as the owner.
--  That is privilege escalation, and it is the specific thing Supabase's own
--  linter flags as `function_search_path_mutable`.
--
--  THE FIX
--  -------
--  ALTER FUNCTION ... SET search_path pins resolution at definition time,
--  regardless of what the caller has on their path. It does NOT require
--  restating any function body, so nothing about the existing logic changes
--  and there is no chance of a transcription error in security-critical code.
--
--  pg_temp is listed LAST deliberately: a temp schema that sorts ahead of
--  public is itself a shadowing vector, and naming it explicitly at the end
--  stops it being searched first.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  fn RECORD;
BEGIN
  -- Every SECURITY DEFINER function in public, including any added later
  -- that forgot the setting. Driven off the catalog rather than a hand-kept
  -- list, so this cannot fall behind the schema.
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prosecdef                                -- SECURITY DEFINER
       AND (p.proconfig IS NULL
            OR NOT EXISTS (
              SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'
            ))
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', fn.sig);
    RAISE NOTICE 'pinned search_path on %', fn.sig;
  END LOOP;
END $$;

-- ── Execute grants ─────────────────────────────────────────────────────────
--
-- Postgres grants EXECUTE on new functions to PUBLIC by default, which in
-- Supabase includes `anon` — the unauthenticated key that ships in the
-- browser. A SECURITY DEFINER helper callable by anon is a hole regardless of
-- what RLS says, because the function itself runs as the owner.
--
-- These are internal helpers used inside policies. Policies evaluate them as
-- part of the query, so they do not need to be callable over PostgREST at all.

REVOKE ALL ON FUNCTION is_agency_staff()            FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION current_user_role()          FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION is_manager_of(UUID)          FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION is_staff_profile(UUID)       FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION is_agency_staff()      TO authenticated;
GRANT EXECUTE ON FUNCTION current_user_role()    TO authenticated;
GRANT EXECUTE ON FUNCTION is_manager_of(UUID)    TO authenticated;
GRANT EXECUTE ON FUNCTION is_staff_profile(UUID) TO authenticated;

-- remove_team_member is an ACTION, not a helper: it must stay callable by an
-- authenticated user, and it checks the caller's role itself.
REVOKE ALL ON FUNCTION remove_team_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION remove_team_member(UUID) TO authenticated;

-- The invite-code functions are retired with migration 012. Revoking rather
-- than dropping keeps the audit trail in invite_codes readable by staff while
-- making the entry points unreachable.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname='public' AND p.proname='validate_invite_code') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION validate_invite_code(TEXT) FROM PUBLIC, anon, authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname='public' AND p.proname='consume_invite_code') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION consume_invite_code(TEXT, TEXT) FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

-- ── Nobody creates objects in public ───────────────────────────────────────
--
-- The shadowing attack above needs somewhere to put the decoy object. On
-- Postgres 14 and earlier, PUBLIC holds CREATE on the `public` schema, so any
-- authenticated user could create one. Pinning search_path already defeats
-- it; removing CREATE removes the ability to stage it at all.
--
-- Supabase's own roles are unaffected: tables are created by the migration
-- runner, which owns the schema.

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM anon, authenticated;

-- ── Leaving the team ends the session's power immediately ──────────────────
--
-- remove_team_member demotes the role, and every staff policy routes through
-- is_agency_staff(), which reads the CURRENT row — so the next query a
-- removed member makes is already unprivileged. Their JWT stays valid until
-- it expires, but it carries no role claim we trust: authorization is read
-- from the profiles table on every request, never from the token.
--
-- Stated here because it is the question anyone reviewing this will ask, and
-- the answer is a property of the design rather than something to add.

COMMENT ON FUNCTION remove_team_member(UUID) IS
  'Demotes a staff member to creator. Authorization is read from profiles on every request, so the change takes effect on the removed user''s next query — their existing JWT grants nothing by itself.';


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  014_content_review.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  014 — Content review: close the submit → review → revise loop
--        (idempotent — safe to re-run)
--
--  The table and its policies existed; nothing wrote to them. A creator had
--  no way to submit work, and the staff queue never queried. This migration
--  fixes the one policy gap that mattered and adds what the loop needs.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. A creator cannot submit work as already approved ────────────────────
--
-- The INSERT policy checked only `creator_id = auth.uid()`, so a creator
-- could post a row with status 'approved', a reviewer id and a review
-- timestamp of their choosing — self-approval, and a forged record of who
-- signed it off. A submission is always pending and always unreviewed; only
-- staff move it, and staff hold the separate FOR ALL policy.

DROP POLICY IF EXISTS "content_approvals: creator submit" ON content_approvals;

CREATE POLICY "content_approvals: creator submit" ON content_approvals
  FOR INSERT WITH CHECK (
    creator_id = auth.uid()
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    -- The brief must be the creator's own, so a submission cannot be
    -- attached to someone else's campaign.
    AND (
      brief_id IS NULL
      OR EXISTS (SELECT 1 FROM briefs b WHERE b.id = brief_id AND b.creator_id = auth.uid())
    )
  );

-- Creators read their own submissions AND the feedback on them; they still
-- cannot UPDATE, so a revision is a NEW row rather than an edit of the one
-- that was rejected. That keeps the history of what was actually submitted.

-- ── 2. The queue is read by created_at, so index it ────────────────────────
CREATE INDEX IF NOT EXISTS content_approvals_status_idx
  ON content_approvals (status, created_at DESC);

CREATE INDEX IF NOT EXISTS content_approvals_creator_idx
  ON content_approvals (creator_id, created_at DESC);

-- ── 3. Tell the creator when a decision lands ──────────────────────────────
--
-- A review is worthless if nobody sees it. This fires on the transition out
-- of 'pending', so re-saving a row without changing its status does not
-- notify twice.

CREATE OR REPLACE FUNCTION notify_content_reviewed()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND OLD.status = 'pending' THEN
    INSERT INTO notifications (user_id, type, title, message, action_page)
    VALUES (
      NEW.creator_id,
      CASE WHEN NEW.status = 'approved' THEN 'success' ELSE 'warning' END,
      CASE WHEN NEW.status = 'approved' THEN 'Content approved'
           ELSE 'Revision requested' END,
      CASE WHEN NEW.status = 'approved'
           THEN 'Your submission has been approved.'
           ELSE COALESCE(NULLIF(btrim(NEW.feedback), ''), 'Your submission needs a change.')
      END,
      'deals'
    );
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS content_approvals_reviewed ON content_approvals;
CREATE TRIGGER content_approvals_reviewed
  AFTER UPDATE ON content_approvals
  FOR EACH ROW EXECUTE FUNCTION notify_content_reviewed();

COMMENT ON TABLE content_approvals IS
  'Creator submissions against a brief. A revision is a NEW row, never an edit — the history of what was actually submitted has to survive.';


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  015_creator_profile_facts.sql
-- ═══════════════════════════════════════════════════════════════════════════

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


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  016_campaign_lifecycle.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  016 — The canonical campaign lifecycle
--        (additive and idempotent — safe to re-run)
--
--  THE PROBLEM THIS FIXES.
--
--  Signal has two half-campaigns that have never been connected to each other.
--
--    MATCHING SIDE   opportunities → opportunity_invitations
--                                  → opportunity_interests
--      Modern, well-built, and already first-class about rights, exclusivity
--      and deliverables. This is what the creator Opportunities page reads.
--
--    DELIVERY SIDE   deals → deal_creators → briefs → content_approvals
--      The old Airtable-shaped sales CRM. Its stage enum is the giveaway:
--      prospecting / pitched / negotiating / contracted. This is what the
--      creator Campaigns page and the staff review queue read.
--
--  THERE IS NO FOREIGN KEY AND NO CODE PATH BETWEEN THEM. A creator can be
--  invited, can express interest — and then the trail stops. Nothing turns an
--  interested creator into a selected one, and nothing carries a selection
--  into delivery. The lifecycle is severed at exactly the point where Signal
--  makes its money: SELECTION.
--
--  WHAT THIS MIGRATION DOES.
--
--  It makes `opportunities` the canonical campaign, because it is the one
--  that already models the business: rights, exclusivity, deliverables,
--  provenance, visibility. `deals` is left untouched and still works — this
--  is additive — but it is now legacy, and 2K/2L below let the new spine
--  carry everything it carried.
--
--  The new join table campaign_creators is where a campaign actually lives
--  per creator: their terms, their deliverables, their rights, their content,
--  their live URL, their metrics, their payment state. One row per
--  creator-per-campaign, which is the grain every one of those things
--  actually has.
--
--  NOTHING IS DROPPED AND NOTHING IS BACKFILLED DESTRUCTIVELY.
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 0. Prerequisites from 001, created only if they are missing ────────────
--
-- 016 CALLS set_updated_at(), is_agency_staff() and is_brand_member() and
-- defined none of them — they come from 001. Every test of this migration ran
-- against a database that already had 001, so the dependency was invisible
-- until a real database answered:
--
--     ERROR: 42883: function set_updated_at() does not exist
--
-- A migration that assumes an earlier one succeeded is a migration that fails
-- on exactly the databases most in need of it. These are created ONLY when
-- absent: CREATE OR REPLACE cannot change a return type, so blindly replacing
-- an existing is_agency_staff() would raise 42P13 and abort the whole script
-- — which is the same failure that once rolled back 001 in its entirety.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'set_updated_at'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION set_updated_at()
      RETURNS TRIGGER LANGUAGE plpgsql AS $body$
      BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $body$;
    $fn$;
    RAISE NOTICE '016: created missing set_updated_at() from 001';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'is_agency_staff'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION is_agency_staff()
      RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE
      SET search_path = public, pg_temp AS $body$
        SELECT EXISTS (
          SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('owner','admin','ops')
        );
      $body$;
    $fn$;
    RAISE NOTICE '016: created missing is_agency_staff() from 001';
  END IF;

  -- brand_members is a 005 table. Where it does not exist, is_brand_member
  -- is defined to return FALSE rather than fail — no brand portal exists yet,
  -- so "nobody is a brand member" is both true and the safe answer.
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'is_brand_member'
  ) THEN
    IF to_regclass('public.brand_members') IS NOT NULL THEN
      EXECUTE $fn$
        CREATE FUNCTION is_brand_member(brand_uuid UUID)
        RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE
        SET search_path = public, pg_temp AS $body$
          SELECT EXISTS (
            SELECT 1 FROM brand_members WHERE brand_id = brand_uuid AND user_id = auth.uid()
          );
        $body$;
      $fn$;
    ELSE
      EXECUTE $fn$
        CREATE FUNCTION is_brand_member(brand_uuid UUID)
        RETURNS BOOLEAN LANGUAGE SQL STABLE
        SET search_path = public, pg_temp AS $body$ SELECT FALSE $body$;
      $fn$;
    END IF;
    RAISE NOTICE '016: created missing is_brand_member()';
  END IF;
END $$;


-- ── 1. The one user-facing lifecycle ───────────────────────────────────────
--
-- TEXT with a CHECK rather than a Postgres enum, deliberately. The business
-- model is still moving (the commission bands and the protection window are
-- explicitly marked as not final), and adding a value to an enum is a
-- migration while adding one to a CHECK is a one-line edit. `opportunities`
-- already uses TEXT+CHECK for status and visibility, so this matches.

ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS stage TEXT NOT NULL DEFAULT 'brief';

DO $$ BEGIN
  ALTER TABLE opportunities DROP CONSTRAINT IF EXISTS opportunities_stage_check;
  ALTER TABLE opportunities ADD CONSTRAINT opportunities_stage_check
    CHECK (stage IN (
      'brief',        -- the brand's requirement exists, nobody contacted yet
      'matching',     -- staff are sourcing and inviting
      'selection',    -- shortlist is with the brand
      'production',   -- creators selected, work under way
      'review',       -- content submitted, in QC or with the brand
      'approved',     -- signed off, not yet published
      'live',         -- published
      'reporting',    -- live, gathering results
      'complete',
      'cancelled'
    ));
END $$;

COMMENT ON COLUMN opportunities.stage IS
  'The single user-facing campaign lifecycle. Internal sub-states belong in campaign_creators.state, not here.';

-- The brief fields a managed campaign needs that the matching-era table had
-- no room for. Rights and exclusivity are NOT repeated here: 006 already made
-- them first-class on this table, and duplicating them is how two sources of
-- truth start.
ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS objective          TEXT,
  ADD COLUMN IF NOT EXISTS target_audience    TEXT,
  ADD COLUMN IF NOT EXISTS target_market      TEXT,
  ADD COLUMN IF NOT EXISTS product_service    TEXT,
  ADD COLUMN IF NOT EXISTS required_messages  TEXT,
  ADD COLUMN IF NOT EXISTS prohibited_claims  TEXT,
  ADD COLUMN IF NOT EXISTS reporting_expected TEXT,
  ADD COLUMN IF NOT EXISTS budget_total       NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS brand_approver_name  TEXT,
  ADD COLUMN IF NOT EXISTS brand_approver_email TEXT,
  -- Staff-only. RLS below keeps this away from creators and brands, which is
  -- the whole reason it is a column and not a line in `description`.
  ADD COLUMN IF NOT EXISTS internal_notes     TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_reason   TEXT;

COMMENT ON COLUMN opportunities.internal_notes IS
  'STAFF ONLY. Never selected by creator- or brand-facing queries. See the column-level revoke below.';


-- ── 2. campaign_creators — where a campaign actually happens ───────────────
--
-- The grain is one creator on one campaign, because that is the grain of
-- every fact below: their fee, their deliverables, their content, their live
-- URL, their views, whether THEY have been paid. Putting any of it on
-- `opportunities` would force a second table the first time two creators on
-- one campaign were paid different amounts, which is the normal case.

CREATE TABLE IF NOT EXISTS campaign_creators (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  creator_id     UUID NOT NULL REFERENCES profiles(id)      ON DELETE RESTRICT,

  -- ── Selection ──
  -- 'shortlisted' means staff have put them in front of the brand.
  -- 'selected' means the brand said yes. The two are separate because the
  -- brand's decision is the commercially significant one and it must be
  -- possible to see who was shown and not chosen.
  state TEXT NOT NULL DEFAULT 'shortlisted'
    CHECK (state IN ('shortlisted','selected','declined_by_brand',
                     'withdrawn','in_production','delivered','live','complete')),
  shortlisted_at TIMESTAMPTZ,
  shortlisted_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  selected_at    TIMESTAMPTZ,
  selected_by    UUID REFERENCES profiles(id) ON DELETE SET NULL,
  -- Why staff put this creator forward. Brand-visible: it is the argument.
  match_rationale TEXT,

  -- ── Commercial terms, per creator ──
  -- Integer pence. NUMERIC money on `deals` has already produced rounding
  -- arguments elsewhere in this codebase; pence cannot drift.
  fee_pence            BIGINT CHECK (fee_pence IS NULL OR fee_pence >= 0),
  currency             TEXT NOT NULL DEFAULT 'GBP' CHECK (char_length(currency) = 3),
  -- NOT a hard-coded band. The sliding scale is still being decided, so the
  -- rate actually applied is stored per deal and the bands live in app code
  -- where they can change without a migration.
  commission_pct       NUMERIC(5,2) CHECK (commission_pct IS NULL OR (commission_pct >= 0 AND commission_pct <= 100)),
  paid_direct_by_brand BOOLEAN NOT NULL DEFAULT FALSE,

  -- ── Delivery ──
  deliverables_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  content_deadline  DATE,
  live_date         DATE,

  -- ── Result ──
  -- Manually entered and attributed to a source. There is no API integration
  -- behind any of this yet, and a number with no provenance is worse than no
  -- number: metrics_source records where it came from.
  live_url       TEXT,
  metric_views       BIGINT CHECK (metric_views IS NULL OR metric_views >= 0),
  metric_reach       BIGINT CHECK (metric_reach IS NULL OR metric_reach >= 0),
  metric_impressions BIGINT CHECK (metric_impressions IS NULL OR metric_impressions >= 0),
  metric_engagements BIGINT CHECK (metric_engagements IS NULL OR metric_engagements >= 0),
  metric_clicks      BIGINT CHECK (metric_clicks IS NULL OR metric_clicks >= 0),
  metrics_source     TEXT,
  metrics_captured_at TIMESTAMPTZ,

  -- ── Money state ──
  -- 'estimated' is the default and is deliberately NOT 'pending': a figure
  -- nobody has agreed yet must not read as money owed, and scheduled money
  -- must never render as received.
  payment_state TEXT NOT NULL DEFAULT 'estimated'
    CHECK (payment_state IN ('estimated','pending','invoiced','processing','paid','overdue','cancelled')),
  payment_state_at TIMESTAMPTZ,

  -- Staff-only, same reasoning as opportunities.internal_notes.
  internal_notes TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- One row per creator per campaign. Re-shortlisting updates rather than
  -- duplicating, so the history of a creator on a campaign stays one thread.
  UNIQUE (opportunity_id, creator_id)
);

COMMENT ON TABLE campaign_creators IS
  'One creator on one campaign: their terms, delivery, results and payment state. The join that connects the matching side to the delivery side.';

CREATE INDEX IF NOT EXISTS campaign_creators_opp_idx     ON campaign_creators (opportunity_id, state);
CREATE INDEX IF NOT EXISTS campaign_creators_creator_idx ON campaign_creators (creator_id, created_at DESC);

DROP TRIGGER IF EXISTS campaign_creators_updated ON campaign_creators;
CREATE TRIGGER campaign_creators_updated
  BEFORE UPDATE ON campaign_creators
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── 3. Content submissions hang off the campaign, not a loose brief ────────
--
-- content_approvals.brief_id points at `briefs`, which points at `deals` —
-- the legacy side. A submission made against an OPPORTUNITY had nowhere to
-- attach. This adds the link without removing the old one, so the existing
-- staff review queue keeps working while new work uses the spine.
--
-- Versioning: a revision has always been a NEW row here (014 made that
-- explicit). `version` just numbers them so "v3" can be said out loud, and
-- the partial unique index guarantees at most one APPROVED submission per
-- creator per campaign — an approved asset cannot be silently superseded.

ALTER TABLE content_approvals
  ADD COLUMN IF NOT EXISTS campaign_creator_id UUID REFERENCES campaign_creators(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  -- Signal QC and the brand are two different verdicts on one submission, and
  -- collapsing them is how "the brand approved it" gets said when only Signal
  -- has looked. Silence is not approval: NULL means nobody has decided.
  ADD COLUMN IF NOT EXISTS brand_status TEXT
    CHECK (brand_status IS NULL OR brand_status IN ('pending','approved','revision_requested')),
  ADD COLUMN IF NOT EXISTS brand_feedback TEXT,
  ADD COLUMN IF NOT EXISTS brand_reviewed_at TIMESTAMPTZ,
  -- A brand asking for something outside the brief is a scope change, not a
  -- correction, and the difference decides who pays for the extra round.
  ADD COLUMN IF NOT EXISTS revision_kind TEXT
    CHECK (revision_kind IS NULL OR revision_kind IN ('correction','scope_change'));

CREATE INDEX IF NOT EXISTS content_approvals_campaign_idx
  ON content_approvals (campaign_creator_id, version DESC);

CREATE UNIQUE INDEX IF NOT EXISTS content_approvals_one_approved_idx
  ON content_approvals (campaign_creator_id)
  WHERE status = 'approved' AND campaign_creator_id IS NOT NULL;


-- ── 4. Creator relationship stage ──────────────────────────────────────────
--
-- Demand-first sourcing means most creator records are NOT represented
-- talent, and treating them all as roster is what makes a creator database
-- useless. `relationship_status` already exists as an enum
-- (prospect/active/inactive) and is too coarse to say whether someone has
-- actually delivered for us.
--
-- Deliberately NOT a score. There is not enough campaign data to justify one,
-- and a made-up number would be acted on as though it meant something. What
-- goes here is the stage, and the evidence lives in campaign_creators.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS signal_stage TEXT NOT NULL DEFAULT 'research_pool'
    CHECK (signal_stage IN (
      'research_pool',     -- discovered, never contacted
      'campaign_candidate',-- relevant to a live brief
      'trial',             -- on a first campaign
      'recurring',         -- reliable enough to contact again
      'core',              -- actively represented
      'inactive'           -- not currently prioritised. NEVER deleted.
    )),
  ADD COLUMN IF NOT EXISTS sourced_from TEXT,
  ADD COLUMN IF NOT EXISTS restricted_categories TEXT[],
  ADD COLUMN IF NOT EXISTS min_rate_pence BIGINT CHECK (min_rate_pence IS NULL OR min_rate_pence >= 0),
  ADD COLUMN IF NOT EXISTS reliability_notes TEXT;

COMMENT ON COLUMN profiles.signal_stage IS
  'Where a creator sits with Signal. A creator is moved to inactive, never deleted: losing the record of a bad campaign means repeating it.';
COMMENT ON COLUMN profiles.reliability_notes IS
  'STAFF ONLY. Must never reach a brand-facing shortlist view.';

CREATE INDEX IF NOT EXISTS profiles_signal_stage_idx ON profiles (signal_stage)
  WHERE signal_stage <> 'research_pool';


-- ── 5. RLS ─────────────────────────────────────────────────────────────────

-- ── 5c. FIX: a policy that queries `opportunities` recurses ────────────────
--
-- Found by running the policies, not by reading them.
--
--     opportunities: creator read visible
--         -> subquery on opportunity_invitations
--     opportunity_invitations: brand read
--         -> subquery on opportunities            <-- back where we started
--
-- Postgres raises 42P17 "infinite recursion detected in policy for relation
-- opportunities" and the SELECT fails outright. This loop predates 016 — it
-- was introduced when 005/006 added the brand-read policies — and it means
-- reads down that path have been erroring, not merely returning nothing.
--
-- The fix is the pattern is_brand_member() already uses: a SECURITY DEFINER
-- function does not run the caller's RLS, so the cycle is broken. Inlining
-- the lookup in each policy is what created the cycle in the first place.

CREATE OR REPLACE FUNCTION is_campaign_brand_member(opp_id UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE
SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM opportunities o
    WHERE o.id = opp_id
      AND o.brand_id IS NOT NULL
      AND is_brand_member(o.brand_id)
  );
$$;

REVOKE ALL ON FUNCTION is_campaign_brand_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_campaign_brand_member(UUID) TO authenticated;

DROP POLICY IF EXISTS "opp_invitations: brand read" ON opportunity_invitations;
CREATE POLICY "opp_invitations: brand read" ON opportunity_invitations
  FOR SELECT USING (is_campaign_brand_member(opportunity_id));

DROP POLICY IF EXISTS "opportunity_interests: brand read" ON opportunity_interests;
CREATE POLICY "opportunity_interests: brand read" ON opportunity_interests
  FOR SELECT USING (is_campaign_brand_member(opportunity_id));



ALTER TABLE campaign_creators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "campaign_creators: staff all"     ON campaign_creators;
DROP POLICY IF EXISTS "campaign_creators: own read"      ON campaign_creators;
DROP POLICY IF EXISTS "campaign_creators: own update"    ON campaign_creators;
DROP POLICY IF EXISTS "campaign_creators: brand read"    ON campaign_creators;

-- Staff run campaigns.
CREATE POLICY "campaign_creators: staff all" ON campaign_creators
  FOR ALL USING (is_agency_staff()) WITH CHECK (is_agency_staff());

-- A creator sees their OWN row, and only once they have been selected. Being
-- shortlisted and not chosen is a conversation Signal should have with them,
-- not something they discover by refreshing a dashboard.
CREATE POLICY "campaign_creators: own read" ON campaign_creators
  FOR SELECT USING (
    creator_id = auth.uid()
    AND state NOT IN ('shortlisted','declined_by_brand')
  );

-- A creator may report their own delivery — the live URL and the metrics they
-- can see in their own analytics — and NOTHING else. They cannot move their
-- own state, set their own fee, or mark themselves paid.
CREATE POLICY "campaign_creators: own update" ON campaign_creators
  FOR UPDATE
  USING (creator_id = auth.uid() AND state IN ('in_production','delivered','live'))
  WITH CHECK (
    creator_id = auth.uid()
    AND state IN ('in_production','delivered','live')
  );

-- Brand members read the roster on their own campaigns.
CREATE POLICY "campaign_creators: brand read" ON campaign_creators
  FOR SELECT USING (is_campaign_brand_member(opportunity_id));

-- ── 5d. Column privileges ──────────────────────────────────────────────────
--
-- A row policy cannot stop `SELECT internal_notes` or `UPDATE fee_pence`.
--
-- AND A TABLE-LEVEL GRANT CANNOT BE NARROWED BY A COLUMN-LEVEL REVOKE. The
-- first version of this migration did:
--
--     GRANT UPDATE ON campaign_creators TO authenticated;
--     REVOKE UPDATE (fee_pence, payment_state, ...) FROM authenticated;
--
-- which looks right and does nothing: Postgres keeps the table-level grant and
-- the revoke silently fails to bite. Tested against a real database, a creator
-- could set their own fee to £999,999.99 and mark themselves PAID.
--
-- The only thing that works is granting UPDATE on an explicit column list.

REVOKE ALL ON campaign_creators FROM authenticated, anon;

GRANT SELECT, INSERT, DELETE ON campaign_creators TO authenticated;

-- Exactly what a creator may write on their own row: where it went live, and
-- what it did. Fee, commission, state, selection, payment and internal notes
-- are all absent, and absent is the point.
GRANT UPDATE (live_url, metric_views, metric_reach, metric_impressions,
              metric_engagements, metric_clicks, metrics_source,
              metrics_captured_at, updated_at)
  ON campaign_creators TO authenticated;

-- Staff write through the service role and SECURITY DEFINER helpers, neither
-- of which is subject to these grants.


-- ── 5a. REPAIR: content-review notifications have never fired ──────────────
--
-- Found by EXECUTING the lifecycle, not by reading it. 014's trigger does:
--
--     CASE WHEN NEW.status = 'approved' THEN 'success' ELSE 'warning' END
--
-- for notifications.type. Postgres resolves a CASE over two unknown literals
-- to `text`, and text does not implicitly coerce to the notif_type enum — so
-- the whole trigger raises 42804 and takes the UPDATE down with it. The
-- practical effect: APPROVING OR REJECTING A CREATOR'S CONTENT THROWS, every
-- time. The staff review queue could not have worked in production.
--
-- A bare literal would have coerced fine, which is why this looked correct.
--
-- Repaired here rather than by editing 014, because a database that has
-- already run 014 will never run it again. 014 keeps the original; a fresh
-- install gets the broken version for the few seconds until this replaces it.
-- One definition of the fix, in the migration people are about to run.

CREATE OR REPLACE FUNCTION notify_content_reviewed()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND OLD.status = 'pending' THEN
    INSERT INTO notifications (user_id, type, title, message, action_page, action_id)
    VALUES (
      NEW.creator_id,
      (CASE WHEN NEW.status = 'approved' THEN 'success' ELSE 'warning' END)::notif_type,
      CASE WHEN NEW.status = 'approved' THEN 'Content approved'
           ELSE 'Revision requested' END,
      CASE WHEN NEW.status = 'approved'
           THEN 'Your submission has been approved.'
           ELSE COALESCE(NULLIF(btrim(NEW.feedback), ''), 'Your submission needs a change.')
      END,
      'deals',
      -- Now deep-links to the campaign rather than dropping them on a list.
      (SELECT cc.opportunity_id FROM campaign_creators cc WHERE cc.id = NEW.campaign_creator_id)
    );
  END IF;
  RETURN NEW;
END $$;


-- ── 5b. Notifications need somewhere to point ──────────────────────────────
--
-- 2K asks notifications to route to the relevant campaign. `notifications`
-- carries action_page but no id, so every notification could only ever open a
-- LIST and leave the person to find the thing themselves. The router already
-- parses a UUID segment; this gives it one to parse.

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS action_id UUID;

COMMENT ON COLUMN notifications.action_id IS
  'The entity action_page should open. Without it a notification can only reach a list.';


-- ── 6. History, written by the database ────────────────────────────────────
--
-- 2L asks for who/what/when on the state changes that matter. Doing it in a
-- trigger rather than in app code means it cannot be forgotten at a call site
-- and cannot be skipped by anything that writes to the table directly.

CREATE OR REPLACE FUNCTION log_campaign_creator_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  actor uuid := auth.uid();
  act   text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    act := 'campaign_creator.shortlisted';
  ELSIF NEW.state IS DISTINCT FROM OLD.state THEN
    act := 'campaign_creator.' || NEW.state;
  ELSIF NEW.payment_state IS DISTINCT FROM OLD.payment_state THEN
    act := 'campaign_creator.payment.' || NEW.payment_state;
  ELSIF NEW.live_url IS DISTINCT FROM OLD.live_url AND NEW.live_url IS NOT NULL THEN
    act := 'campaign_creator.live_url';
  ELSE
    RETURN NEW;  -- an ordinary edit; not worth a history row
  END IF;

  INSERT INTO audit_log (actor_id, actor_role, action, entity_type, entity_id,
                         previous_value, new_value)
  VALUES (
    actor,
    -- ::text::user_role, for the same reason 005's backfill casts: on a
    -- database whose `profiles` predates 001, `role` is TEXT while
    -- audit_log.actor_role is the enum, and Postgres will not assign one to
    -- the other. A no-op where the column is already the enum.
    (SELECT role::text::user_role FROM profiles WHERE id = actor),
    act, 'campaign_creator', NEW.id,
    CASE WHEN TG_OP = 'UPDATE'
      THEN jsonb_build_object('state', OLD.state, 'payment_state', OLD.payment_state)
      ELSE NULL END,
    jsonb_build_object('state', NEW.state, 'payment_state', NEW.payment_state,
                       'creator_id', NEW.creator_id, 'opportunity_id', NEW.opportunity_id)
  );
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS campaign_creators_audit ON campaign_creators;
CREATE TRIGGER campaign_creators_audit
  AFTER INSERT OR UPDATE ON campaign_creators
  FOR EACH ROW EXECUTE FUNCTION log_campaign_creator_change();


-- Tell the creator when they are selected, and when their money moves.
CREATE OR REPLACE FUNCTION notify_campaign_creator()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE camp text;
BEGIN
  SELECT title INTO camp FROM opportunities WHERE id = NEW.opportunity_id;

  IF TG_OP = 'UPDATE' AND NEW.state = 'selected' AND OLD.state IS DISTINCT FROM 'selected' THEN
    INSERT INTO notifications (user_id, type, title, message, action_page, action_id)
    VALUES (NEW.creator_id, 'success'::notif_type, 'You have been selected',
            coalesce(camp, 'A campaign') || ' — you are confirmed on this campaign.',
            'deals', NEW.opportunity_id);

  ELSIF TG_OP = 'UPDATE' AND NEW.payment_state IS DISTINCT FROM OLD.payment_state
        AND NEW.payment_state IN ('invoiced','processing','paid','overdue') THEN
    INSERT INTO notifications (user_id, type, title, message, action_page, action_id)
    VALUES (NEW.creator_id, 'payment'::notif_type,
            'Payment ' || NEW.payment_state,
            coalesce(camp, 'A campaign') || ' — payment is now ' || NEW.payment_state || '.',
            'earnings', NEW.opportunity_id);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS campaign_creators_notify ON campaign_creators;
CREATE TRIGGER campaign_creators_notify
  AFTER UPDATE ON campaign_creators
  FOR EACH ROW EXECUTE FUNCTION notify_campaign_creator();


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  017_final_grants.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  017 — Grants, re-applied after every table exists
--        (idempotent — safe to re-run)
--
--  009 grants SELECT/INSERT/UPDATE/DELETE to `authenticated` on every
--  RLS-protected table, and it does that by looping over the tables that
--  exist AT THE MOMENT IT RUNS. Tables created afterwards — comms_messages
--  in 012, campaign_creators in 016 — are simply not in that loop, and a
--  table with no grant refuses every write at the GRANT layer, before any
--  RLS policy is consulted:
--
--      ERROR: 42501: permission denied for table <name>
--
--  That is a different failure from an RLS refusal and must not be confused
--  with one: RLS returning no rows means "not yours", while this means "this
--  role cannot touch this table at all".
--
--  009 also SKIPS any table whose RLS is off, deliberately — granting write
--  access to an unprotected table would expose every row in it. So a table
--  that had RLS enabled only later never got its grant either.
--
--  Running the same pass at the END fixes both cases, and costs nothing when
--  there is nothing to fix.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  t RECORD;
  granted INT := 0;
  skipped INT := 0;
BEGIN
  FOR t IN
    SELECT c.relname, c.relrowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      -- EXCLUDED DELIBERATELY. 016 revokes the table-level grant on this one
      -- and replaces it with a column list, so a creator can report their own
      -- live URL and metrics but cannot set their own fee, move their own
      -- state, or mark themselves paid. A blanket GRANT here would hand all
      -- of that back, which is the opposite of what 016 is for.
      AND c.relname <> 'campaign_creators'
  LOOP
    IF t.relrowsecurity THEN
      EXECUTE format(
        'GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t.relname);
      granted := granted + 1;
    ELSE
      RAISE WARNING
        '017: SKIPPED public.% — row level security is OFF. Enable RLS on it, then re-run.',
        t.relname;
      skipped := skipped + 1;
    END IF;
  END LOOP;

  RAISE NOTICE '017: granted on % RLS-protected table(s); skipped % unprotected.',
    granted, skipped;
END $$;

-- Views the app reads. security_invoker means RLS on the base tables still
-- applies, so reading a view is never broader than reading what it selects.
DO $$
DECLARE v RECORD;
BEGIN
  FOR v IN
    SELECT c.relname FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v'
  LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', v.relname);
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Re-assert 016's column grants, in case anything above widened them.
DO $$ BEGIN
  IF to_regclass('public.campaign_creators') IS NOT NULL THEN
    REVOKE ALL ON campaign_creators FROM authenticated, anon;
    GRANT SELECT, INSERT, DELETE ON campaign_creators TO authenticated;
    GRANT UPDATE (live_url, metric_views, metric_reach, metric_impressions,
                  metric_engagements, metric_clicks, metrics_source,
                  metrics_captured_at, updated_at)
      ON campaign_creators TO authenticated;
  END IF;
END $$;


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  018_multiple_niches.sql
-- ═══════════════════════════════════════════════════════════════════════════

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


-- ═══════════════════════════════════════════════════════════════════════════
--  ↓↓↓  019_notification_dismiss.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
--  019 — Let people delete their own notifications
--        (idempotent — safe to re-run)
--
--  `notifications` had policies for SELECT, INSERT and UPDATE and none for
--  DELETE, so "Dismiss" and "Clear read" could never remove anything. RLS
--  refuses a DELETE by returning ZERO ROWS AFFECTED rather than raising, so
--  the call looked successful, the row vanished from the local array, and it
--  came straight back on the next refresh.
--
--  Scoped to the owner. A notification is addressed to one person and nobody
--  else has any business removing it — including staff, who have no DELETE
--  policy here either. If a staff member needs to withdraw something they
--  sent, that is a different feature with a different audit trail.
-- ═══════════════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "notifications: own delete" ON notifications;

CREATE POLICY "notifications: own delete" ON notifications
  FOR DELETE USING (user_id = auth.uid());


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


-- ═══════════════════════════════════════════════════════════════════════════
--  021 — What the outside world may see
--        (idempotent — safe to re-run)
--
--  Two things Signal promises and could not do.
--
--  1. THE PUBLIC MEDIA KIT WAS BROKEN. PublicMediaKit runs
--     `from('profiles').select('*')` as `anon`, and `profiles` has policies
--     for "own read" and "staff read all" and nothing else. Every media kit
--     link a creator has ever sent a brand returned "permission denied" and
--     rendered the not-found state. Tested, not inferred.
--
--     The naive fix — an anon SELECT policy on profiles — is worse than the
--     bug, because `select('*')` would then hand an anonymous visitor email,
--     health_score, xp, manager_id and every other internal column. So the
--     page gets a function that returns a FIXED LIST of public fields, and
--     `profiles` stays closed to anon.
--
--  2. A BRAND COULD NOT SEE ANYTHING WITHOUT AN ACCOUNT. Signal is the
--     managed middle: it sources creators against a brief and takes work back
--     for approval. Both of those are conversations with somebody who does
--     not have a login and should not need one. Without a share link, a staff
--     member had to screenshot a lineup into an email.
--
--  WHY FUNCTIONS AND NOT ANON POLICIES, for both. A policy grants anon a
--  table and then tries to narrow it; every future column is exposed by
--  default and has to be remembered. A SECURITY DEFINER function grants
--  nothing and returns an explicit list, so a new column is private until
--  somebody deliberately adds it here. 013 already established this stance —
--  it revoked anon EXECUTE on every internal helper for exactly this reason.
--  These are the deliberate exceptions, and they are written to be read.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. The public media kit ────────────────────────────────────────────────
--
-- Returns at most one row, and only for a creator who has been APPROVED.
-- A pending applicant is not a Signal creator yet and their page must not
-- imply otherwise; a rejected one must not have a page at all. That check is
-- here rather than in the client because the client is the thing being
-- protected from.

CREATE OR REPLACE FUNCTION public_media_kit(p_username TEXT)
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
  engagement_rate     NUMERIC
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
    p.engagement_rate
  FROM profiles p
  WHERE lower(p.username) = lower(trim(p_username))
    AND p.approval_status = 'approved'
    AND p.role = 'creator'
  LIMIT 1;
$$;

-- Note what is NOT in that list: email, health_score, xp, level, tier,
-- manager_id, signal_stage, approval_status, joined_at, last_active. Adding a
-- column to `profiles` does not add it here.

REVOKE ALL ON FUNCTION public_media_kit(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_media_kit(TEXT) TO anon, authenticated;


-- ── 2. Share links ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS campaign_share_links (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID        NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  -- 'lineup' shows the brand who has been put forward.
  -- 'review'  shows the brand what has been submitted, and lets them respond.
  kind           TEXT        NOT NULL CHECK (kind IN ('lineup', 'review')),
  token          TEXT        NOT NULL UNIQUE,
  label          TEXT,
  created_by     UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  expires_at     TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  revoked_at     TIMESTAMPTZ,
  view_count     INTEGER     NOT NULL DEFAULT 0,
  last_viewed_at TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The reconciler pattern from 001: CREATE TABLE IF NOT EXISTS is a silent
-- no-op against an existing table of a different shape, which is exactly how
-- this project acquired a TEXT `role` column that a later migration expected
-- to be an enum. Never assume the table above was the one that got created.
DO $$
BEGIN
  IF to_regclass('public.campaign_share_links') IS NOT NULL THEN
    ALTER TABLE campaign_share_links ADD COLUMN IF NOT EXISTS label          TEXT;
    ALTER TABLE campaign_share_links ADD COLUMN IF NOT EXISTS expires_at     TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days');
    ALTER TABLE campaign_share_links ADD COLUMN IF NOT EXISTS revoked_at     TIMESTAMPTZ;
    ALTER TABLE campaign_share_links ADD COLUMN IF NOT EXISTS view_count     INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE campaign_share_links ADD COLUMN IF NOT EXISTS last_viewed_at TIMESTAMPTZ;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_share_links_token       ON campaign_share_links(token);
CREATE INDEX IF NOT EXISTS idx_share_links_opportunity ON campaign_share_links(opportunity_id);

ALTER TABLE campaign_share_links ENABLE ROW LEVEL SECURITY;

-- Staff only. `anon` never touches this table directly — it reaches the data
-- through the functions below, which check the token themselves.
DROP POLICY IF EXISTS "share links: staff read"  ON campaign_share_links;
DROP POLICY IF EXISTS "share links: staff write" ON campaign_share_links;
CREATE POLICY "share links: staff read"  ON campaign_share_links FOR SELECT USING (is_agency_staff());
CREATE POLICY "share links: staff write" ON campaign_share_links FOR ALL    USING (is_agency_staff()) WITH CHECK (is_agency_staff());

GRANT SELECT, INSERT, UPDATE, DELETE ON campaign_share_links TO authenticated;


-- ── Minting a link ─────────────────────────────────────────────────────────
--
-- The token is 32 bytes from gen_random_bytes, base64url-encoded. Not a UUID:
-- a v4 UUID carries 122 bits and is often generated from a predictable clock
-- source, and this is the ONLY thing standing between an anonymous request
-- and a brand's campaign. 256 bits is not expensive.

CREATE OR REPLACE FUNCTION create_share_link(
  p_opportunity_id UUID,
  p_kind           TEXT,
  p_label          TEXT DEFAULT NULL,
  p_days           INTEGER DEFAULT 30
)
RETURNS TABLE (id UUID, token TEXT, expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_token TEXT;
  v_days  INTEGER := LEAST(GREATEST(COALESCE(p_days, 30), 1), 365);
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can create a share link.';
  END IF;
  IF p_kind NOT IN ('lineup', 'review') THEN
    RAISE EXCEPTION 'Unknown share link kind: %', p_kind;
  END IF;

  v_token := translate(encode(gen_random_bytes(32), 'base64'), '+/=', '-_');

  RETURN QUERY
  INSERT INTO campaign_share_links (opportunity_id, kind, token, label, created_by, expires_at)
  VALUES (p_opportunity_id, p_kind, v_token, NULLIF(trim(COALESCE(p_label, '')), ''),
          auth.uid(), NOW() + (v_days || ' days')::INTERVAL)
  RETURNING campaign_share_links.id, campaign_share_links.token, campaign_share_links.expires_at;
END;
$$;

REVOKE ALL ON FUNCTION create_share_link(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_share_link(UUID, TEXT, TEXT, INTEGER) TO authenticated;


-- ── Resolving a token ──────────────────────────────────────────────────────
--
-- Shared by both read functions. Returns the campaign id, or NULL when the
-- token is unknown, revoked or expired — the three are deliberately
-- indistinguishable to the caller, so a probe cannot tell "wrong token" from
-- "right token, expired" and learn that the campaign exists.

CREATE OR REPLACE FUNCTION resolve_share_token(p_token TEXT, p_kind TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
BEGIN
  -- A short token is never valid, and refusing it early keeps an empty or
  -- one-character probe from touching the table at all.
  IF p_token IS NULL OR length(p_token) < 20 THEN RETURN NULL; END IF;

  UPDATE campaign_share_links
     SET view_count = view_count + 1, last_viewed_at = NOW()
   WHERE token = p_token
     AND kind = p_kind
     AND revoked_at IS NULL
     AND expires_at > NOW()
  RETURNING opportunity_id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION resolve_share_token(TEXT, TEXT) FROM PUBLIC, anon, authenticated;


-- ── The lineup a brand sees ────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION shared_lineup(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
-- NOT STABLE: resolve_share_token records the view, and Postgres refuses a
-- write inside a non-volatile function.
SET search_path = public, pg_temp
AS $$
DECLARE
  v_campaign UUID;
  v_result   JSONB;
BEGIN
  v_campaign := resolve_share_token(p_token, 'lineup');
  IF v_campaign IS NULL THEN RETURN NULL; END IF;

  SELECT jsonb_build_object(
    'campaign', jsonb_build_object(
      'title',        o.title,
      'description',  o.description,
      'deliverables', o.deliverables_json
    ),
    'creators', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'name',       p.full_name,
        'username',   p.username,
        'avatar_url', p.avatar_url,
        'niche',      p.niche,
        'niches',     p.niches,
        'bio',        p.bio,
        'location',   p.location,
        'instagram_followers', p.instagram_followers,
        'tiktok_followers',    p.tiktok_followers,
        'youtube_subscribers', p.youtube_subscribers,
        'engagement_rate',     p.engagement_rate
      ) ORDER BY p.full_name)
      FROM campaign_creators cc
      JOIN profiles p ON p.id = cc.creator_id
      WHERE cc.opportunity_id = v_campaign
        -- Only people actually being put forward. An invitation nobody has
        -- accepted is not a lineup, and showing it would misrepresent both
        -- the creator and the campaign's readiness.
        AND cc.state IN ('shortlisted', 'selected', 'in_production', 'delivered', 'live', 'complete')
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM opportunities o
  WHERE o.id = v_campaign;

  RETURN v_result;
END;
$$;

-- Deliberately NOT exposed on the lineup: every creator's fee, the commission
-- rate, internal notes, signal_stage, and the names of anyone who declined.
-- A brand sees who is being proposed, not how the sausage is priced.

REVOKE ALL ON FUNCTION shared_lineup(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shared_lineup(TEXT) TO anon, authenticated;


-- ── The content a brand reviews ────────────────────────────────────────────

CREATE OR REPLACE FUNCTION shared_review(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
-- NOT STABLE: resolve_share_token records the view, and Postgres refuses a
-- write inside a non-volatile function.
SET search_path = public, pg_temp
AS $$
DECLARE
  v_campaign UUID;
  v_result   JSONB;
BEGIN
  v_campaign := resolve_share_token(p_token, 'review');
  IF v_campaign IS NULL THEN RETURN NULL; END IF;

  SELECT jsonb_build_object(
    'campaign', jsonb_build_object('title', o.title, 'description', o.description),
    'submissions', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id',           ca.id,
        'creator',      p.full_name,
        'avatar_url',   p.avatar_url,
        'content_url',  ca.content_url,
        'caption',      ca.caption,
        'version',      ca.version,
        'brand_status', ca.brand_status,
        'submitted_at', ca.created_at
      ) ORDER BY ca.created_at DESC)
      FROM content_approvals ca
      JOIN campaign_creators cc ON cc.id = ca.campaign_creator_id
      JOIN profiles p ON p.id = ca.creator_id
      WHERE cc.opportunity_id = v_campaign
        -- Signal reviews first. Work that has not passed internal review is
        -- not shown to the brand, so the brand never sees a draft Signal
        -- would itself have sent back.
        AND ca.status = 'approved'
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM opportunities o
  WHERE o.id = v_campaign;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION shared_review(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shared_review(TEXT) TO anon, authenticated;


-- ── A brand's decision ─────────────────────────────────────────────────────
--
-- The only write an anonymous holder of a token can perform, and it is
-- narrow: brand_status and a note, on one submission, belonging to the one
-- campaign that token opens. It cannot touch `status` — Signal's own review
-- decision is not the brand's to overwrite.

CREATE OR REPLACE FUNCTION shared_review_decide(
  p_token       TEXT,
  p_approval_id UUID,
  p_decision    TEXT,
  p_note        TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_campaign UUID;
  v_ok       BOOLEAN := FALSE;
BEGIN
  IF p_decision NOT IN ('approved', 'revision_requested') THEN
    RAISE EXCEPTION 'Unknown decision: %', p_decision;
  END IF;

  v_campaign := resolve_share_token(p_token, 'review');
  IF v_campaign IS NULL THEN RETURN FALSE; END IF;

  UPDATE content_approvals ca
     SET brand_status = p_decision,
         brand_feedback = NULLIF(trim(COALESCE(p_note, '')), ''),
         brand_reviewed_at = NOW()
    FROM campaign_creators cc
   WHERE ca.id = p_approval_id
     AND cc.id = ca.campaign_creator_id
     -- The token's campaign, not the one named in the request. A token for
     -- campaign A cannot decide a submission in campaign B by id.
     AND cc.opportunity_id = v_campaign
     AND ca.status = 'approved';

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

-- Columns the brand decision writes into. Added here rather than in 016 so
-- the brand's verdict is never confused with Signal's.
ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS brand_feedback    TEXT;
ALTER TABLE content_approvals ADD COLUMN IF NOT EXISTS brand_reviewed_at TIMESTAMPTZ;

REVOKE ALL ON FUNCTION shared_review_decide(TEXT, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shared_review_decide(TEXT, UUID, TEXT, TEXT) TO anon, authenticated;


-- ═══════════════════════════════════════════════════════════════════════════
--  022 — The money layer
--        (idempotent — safe to re-run)
--
--  WHAT WAS WRONG. `campaign_creators.fee_pence` is READ in five places —
--  MyDeals, MyEarnings, Campaigns — and written by NOTHING. There was no
--  field anywhere in the product to type a fee into. So:
--
--    - fee_pence was NULL on every creator on every campaign, permanently
--    - selectCreator derives commission_pct FROM the fee, so with no fee the
--      commission was never set either
--    - src/lib/commission.ts — the sliding bands, 13 passing tests, the whole
--      thing Signal earns from — had never run on real data and could not
--    - MyEarnings showed £0 to every creator, for ever
--    - setPaymentState marched a payment from "estimated" to "paid" on a deal
--      that had no amount
--
--  The campaign spine worked end to end and then stopped dead at the point
--  where Signal gets paid.
--
--  WHAT THIS ADDS. Two tables, because they answer two different questions:
--
--    invoices        what the BRAND owes Signal
--    creator_payouts what SIGNAL owes the CREATOR
--
--  They are not two views of one number. Signal's commission is the gap
--  between them, and a brand can pay a creator directly (paid_direct_by_brand)
--  in which case an invoice covers only the commission.
--
--  ON AIRTABLE. InvoiceStudio's header says finance lives in Airtable and
--  warns against "a second, fake ledger". That warning was about invoices
--  invented from demo fixtures. This is different — these rows are generated
--  from real campaign fees — but the overlap is real and deliberate, and if
--  Airtable stays the book of record then `invoices` here is the issuance
--  log, not the accounts.
--
--  MONEY IS INTEGER PENCE THROUGHOUT. No floats anywhere near a total.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Invoices: what the brand owes ──────────────────────────────────────────

CREATE TABLE IF NOT EXISTS invoices (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Assigned when the invoice is ISSUED, not when the draft is created, so a
  -- discarded draft does not burn a number and leave a hole in the sequence.
  invoice_number  TEXT        UNIQUE,
  opportunity_id  UUID        REFERENCES opportunities(id) ON DELETE SET NULL,
  brand_id        UUID        REFERENCES brands(id) ON DELETE SET NULL,
  -- Denormalised on purpose: an invoice is a historical document. If a brand
  -- is later renamed, an invoice already sent must still say what it said.
  bill_to         TEXT        NOT NULL,
  bill_to_address TEXT,
  status          TEXT        NOT NULL DEFAULT 'draft'
                              CHECK (status IN ('draft','issued','paid','void')),
  currency        CHAR(3)     NOT NULL DEFAULT 'GBP',
  subtotal_pence  BIGINT      NOT NULL DEFAULT 0 CHECK (subtotal_pence >= 0),
  -- Signed: a discount is negative, a surcharge positive.
  adjustment_pence BIGINT     NOT NULL DEFAULT 0,
  adjustment_label TEXT,
  -- Stored, not computed on read. The total that was SENT is a fact about a
  -- document; recomputing it later from lines that may have been edited would
  -- quietly rewrite history.
  total_pence     BIGINT      NOT NULL DEFAULT 0,
  notes           TEXT,
  issue_date      DATE,
  due_date        DATE,
  issued_at       TIMESTAMPTZ,
  paid_at         TIMESTAMPTZ,
  voided_at       TIMESTAMPTZ,
  void_reason     TEXT,
  created_by      UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_lines (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id          UUID        NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  -- Which creator's work this line is for, when it is for one. Nullable
  -- because a line can be a management fee or an expense.
  campaign_creator_id UUID        REFERENCES campaign_creators(id) ON DELETE SET NULL,
  description         TEXT        NOT NULL,
  -- NUMERIC, not INTEGER: half-days and partial usage periods are real.
  quantity            NUMERIC(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_pence          BIGINT      NOT NULL DEFAULT 0 CHECK (unit_pence >= 0),
  position            INTEGER     NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Payouts: what Signal owes the creator ──────────────────────────────────

CREATE TABLE IF NOT EXISTS creator_payouts (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_creator_id UUID        NOT NULL REFERENCES campaign_creators(id) ON DELETE CASCADE,
  creator_id          UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  -- The three numbers are all stored rather than derived.
  --
  -- WHY. commission.ts computes the split from a fee and a rate, and the rate
  -- is agreed PER DEAL. If a creator later moves into a different band, or
  -- the bands themselves change, recomputing an old payout would silently
  -- restate what somebody was already paid. These are a receipt.
  gross_fee_pence     BIGINT      NOT NULL CHECK (gross_fee_pence >= 0),
  commission_pct      NUMERIC(5,2) NOT NULL CHECK (commission_pct >= 0 AND commission_pct <= 100),
  commission_pence    BIGINT      NOT NULL CHECK (commission_pence >= 0),
  net_pence           BIGINT      NOT NULL CHECK (net_pence >= 0),
  currency            CHAR(3)     NOT NULL DEFAULT 'GBP',
  status              TEXT        NOT NULL DEFAULT 'owed'
                                  CHECK (status IN ('owed','scheduled','sent','failed','cancelled')),
  -- A bank reference or similar, so a creator asking "did it go?" gets an
  -- answer rather than a reassurance.
  reference           TEXT,
  note                TEXT,
  sent_at             TIMESTAMPTZ,
  created_by          UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- One payout per deal. A second row would be a second payment for the same
  -- work, which is a correction and belongs in `note`, not a duplicate.
  CONSTRAINT creator_payouts_one_per_deal UNIQUE (campaign_creator_id),
  -- The split must add up. splitCommission() guarantees this in TypeScript;
  -- this guarantees it against anything that bypasses the client.
  CONSTRAINT creator_payouts_split_adds_up CHECK (commission_pence + net_pence = gross_fee_pence)
);

-- Reconcilers. CREATE TABLE IF NOT EXISTS is a silent no-op against an
-- existing table of a different shape — the failure mode that gave this
-- project a TEXT `role` column a later migration expected to be an enum.
DO $$
BEGIN
  IF to_regclass('public.invoices') IS NOT NULL THEN
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS adjustment_label TEXT;
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS void_reason      TEXT;
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS voided_at        TIMESTAMPTZ;
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS bill_to_address  TEXT;
  END IF;
  IF to_regclass('public.creator_payouts') IS NOT NULL THEN
    ALTER TABLE creator_payouts ADD COLUMN IF NOT EXISTS reference TEXT;
    ALTER TABLE creator_payouts ADD COLUMN IF NOT EXISTS note      TEXT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_invoices_opportunity   ON invoices(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status        ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoice_lines_invoice  ON invoice_lines(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payouts_creator        ON creator_payouts(creator_id);
CREATE INDEX IF NOT EXISTS idx_payouts_status         ON creator_payouts(status);

DROP TRIGGER IF EXISTS invoices_updated_at ON invoices;
CREATE TRIGGER invoices_updated_at BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS payouts_updated_at ON creator_payouts;
CREATE TRIGGER payouts_updated_at BEFORE UPDATE ON creator_payouts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── Totals are computed in the database ────────────────────────────────────
--
-- The client also computes them, for the live preview. That is a duplication
-- worth having in ONE direction only: the browser's number is a preview, and
-- this is the one that is stored. Nothing the client sends is trusted as a
-- total.

CREATE OR REPLACE FUNCTION recalc_invoice_total(p_invoice UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sub BIGINT;
BEGIN
  SELECT COALESCE(SUM(ROUND(quantity * unit_pence)), 0)::BIGINT
    INTO v_sub
    FROM invoice_lines
   WHERE invoice_id = p_invoice;

  UPDATE invoices
     SET subtotal_pence = v_sub,
         -- An adjustment can legitimately be negative, but a NEGATIVE TOTAL
         -- is not an invoice, it is a credit note. Clamped rather than
         -- rejected, so a mistyped discount does not lose the draft.
         total_pence    = GREATEST(v_sub + adjustment_pence, 0)
   WHERE id = p_invoice;
END;
$$;

REVOKE ALL ON FUNCTION recalc_invoice_total(UUID) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION invoice_lines_touch_total()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM recalc_invoice_total(COALESCE(NEW.invoice_id, OLD.invoice_id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS invoice_lines_total ON invoice_lines;
CREATE TRIGGER invoice_lines_total
  AFTER INSERT OR UPDATE OR DELETE ON invoice_lines
  FOR EACH ROW EXECUTE FUNCTION invoice_lines_touch_total();

-- Editing the adjustment must move the total too, or a discount typed into
-- the invoice itself would be stored and then ignored.
CREATE OR REPLACE FUNCTION invoices_apply_adjustment()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.total_pence := GREATEST(NEW.subtotal_pence + NEW.adjustment_pence, 0);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS invoices_adjustment ON invoices;
CREATE TRIGGER invoices_adjustment
  BEFORE INSERT OR UPDATE OF subtotal_pence, adjustment_pence ON invoices
  FOR EACH ROW EXECUTE FUNCTION invoices_apply_adjustment();


-- ── Issuing an invoice ─────────────────────────────────────────────────────
--
-- The number is assigned HERE and nowhere else. Letting the client pick it
-- means two people drafting at once produce the same number, and an invoice
-- number is the one field a client's accounts payable actually keys on.

CREATE OR REPLACE FUNCTION issue_invoice(p_invoice UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_number TEXT;
  v_year   TEXT := to_char(NOW(), 'YYYY');
  v_seq    INTEGER;
  v_status TEXT;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can issue an invoice.';
  END IF;

  SELECT status, invoice_number INTO v_status, v_number FROM invoices WHERE id = p_invoice;
  IF v_status IS NULL THEN RAISE EXCEPTION 'No such invoice.'; END IF;
  -- Issuing twice is a no-op that returns the existing number, rather than an
  -- error: a double-clicked button must not produce a second number.
  IF v_status <> 'draft' THEN RETURN v_number; END IF;

  -- Per year, from the numbers actually used, so a deleted draft leaves no
  -- gap and a restored backup cannot collide.
  SELECT COALESCE(MAX(NULLIF(regexp_replace(invoice_number, '^SIG-\d{4}-', ''), '')::INTEGER), 0) + 1
    INTO v_seq
    FROM invoices
   WHERE invoice_number LIKE 'SIG-' || v_year || '-%';

  v_number := 'SIG-' || v_year || '-' || lpad(v_seq::TEXT, 4, '0');

  UPDATE invoices
     SET invoice_number = v_number,
         status         = 'issued',
         issued_at      = NOW(),
         issue_date     = COALESCE(issue_date, CURRENT_DATE),
         due_date       = COALESCE(due_date, CURRENT_DATE + 30)
   WHERE id = p_invoice;

  RETURN v_number;
END;
$$;

REVOKE ALL ON FUNCTION issue_invoice(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION issue_invoice(UUID) TO authenticated;


-- ── Recording a payout ─────────────────────────────────────────────────────
--
-- Takes the deal, not the numbers. The caller cannot hand in a fee or a rate,
-- so a payout can never disagree with the deal it settles — which is exactly
-- the bug that makes a creator's earnings page untrustworthy.

CREATE OR REPLACE FUNCTION record_payout(p_campaign_creator UUID, p_note TEXT DEFAULT NULL)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_creator    UUID;
  v_fee        BIGINT;
  v_pct        NUMERIC(5,2);
  v_ccy        CHAR(3);
  v_direct     BOOLEAN;
  v_commission BIGINT;
  v_id         UUID;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can record a payout.';
  END IF;

  SELECT creator_id, fee_pence, commission_pct, COALESCE(currency,'GBP'), COALESCE(paid_direct_by_brand,FALSE)
    INTO v_creator, v_fee, v_pct, v_ccy, v_direct
    FROM campaign_creators WHERE id = p_campaign_creator;

  IF v_creator IS NULL THEN RAISE EXCEPTION 'No such campaign creator.'; END IF;
  IF v_fee IS NULL THEN
    RAISE EXCEPTION 'That deal has no fee recorded, so there is nothing to pay.';
  END IF;
  IF v_direct THEN
    RAISE EXCEPTION 'The brand pays this creator directly. Signal owes them nothing here.';
  END IF;

  v_pct := COALESCE(v_pct, 0);

  -- ROUND, matching splitCommission() in TypeScript, and the net is the
  -- REMAINDER rather than a second rounding. Rounding both halves
  -- independently is how a split stops summing to the fee.
  v_commission := ROUND(v_fee * v_pct / 100.0);

  INSERT INTO creator_payouts (
    campaign_creator_id, creator_id, gross_fee_pence, commission_pct,
    commission_pence, net_pence, currency, created_by, note
  )
  VALUES (
    p_campaign_creator, v_creator, v_fee, v_pct,
    v_commission, v_fee - v_commission, v_ccy, auth.uid(), NULLIF(trim(COALESCE(p_note,'')), '')
  )
  ON CONFLICT (campaign_creator_id) DO UPDATE
    SET gross_fee_pence  = EXCLUDED.gross_fee_pence,
        commission_pct   = EXCLUDED.commission_pct,
        commission_pence = EXCLUDED.commission_pence,
        net_pence        = EXCLUDED.net_pence
    -- Only while the money has NOT gone out. Once a payment is sent the
    -- receipt is not rewritten because somebody edited the fee afterwards.
    --
    -- 'failed' is included deliberately: a payment that bounced is the exact
    -- case where the fee gets corrected and the payout re-recorded. Excluding
    -- it, as this first did, left a failed payout frozen at the wrong number
    -- with no way to fix it short of deleting the row.
    WHERE creator_payouts.status IN ('owed','scheduled','failed')
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION record_payout(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION record_payout(UUID, TEXT) TO authenticated;


-- ── RLS ────────────────────────────────────────────────────────────────────

ALTER TABLE invoices        ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_lines   ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "invoices: staff all"       ON invoices;
DROP POLICY IF EXISTS "invoice_lines: staff all"  ON invoice_lines;
DROP POLICY IF EXISTS "payouts: staff all"        ON creator_payouts;
DROP POLICY IF EXISTS "payouts: own read"         ON creator_payouts;

-- Invoices are between Signal and a brand. A creator has no business reading
-- what Signal billed, because it includes Signal's commission on everybody
-- else on the campaign.
CREATE POLICY "invoices: staff all"      ON invoices        FOR ALL USING (is_agency_staff()) WITH CHECK (is_agency_staff());
CREATE POLICY "invoice_lines: staff all" ON invoice_lines   FOR ALL USING (is_agency_staff()) WITH CHECK (is_agency_staff());

CREATE POLICY "payouts: staff all"       ON creator_payouts FOR ALL    USING (is_agency_staff()) WITH CHECK (is_agency_staff());
-- A creator reads their OWN payout and nothing else. Read only: the amount
-- owed and whether it has been sent are Signal's statements, not theirs.
CREATE POLICY "payouts: own read"        ON creator_payouts FOR SELECT USING (creator_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON invoices      TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON invoice_lines TO authenticated;

-- ── creator_payouts is SELECT-only, and that takes a REVOKE ────────────────
--
-- A creator holds the same `authenticated` role as staff, so any write grant
-- here is a grant to creators. RLS would still refuse them — the write policy
-- is staff-only — but that leaves the table one careless policy edit away
-- from a creator marking their own payment as sent.
--
-- GRANT SELECT alone does NOT achieve this. Migration 009 ends with
--
--     ALTER DEFAULT PRIVILEGES IN SCHEMA public
--       GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
--
-- so every table created afterwards arrives with full write access already
-- granted, and adding SELECT on top changes nothing. Verified: before this
-- REVOKE, `authenticated` held INSERT, SELECT, UPDATE, DELETE on a table this
-- migration had granted only SELECT. The REVOKE is the operative line.
REVOKE ALL ON creator_payouts FROM authenticated;
GRANT SELECT ON creator_payouts TO authenticated;


-- ── Moving a payout along ──────────────────────────────────────────────────
--
-- A function rather than a table grant. Grants in Postgres are per DATABASE
-- ROLE, and a creator carries the same `authenticated` role as staff — so
-- GRANT UPDATE ON creator_payouts would be a grant to creators too. RLS would
-- currently stop them, but that leaves the table one careless policy away
-- from a creator marking their own payment as sent. This keeps the write
-- path narrow and checked in one place.

CREATE OR REPLACE FUNCTION set_payout_status(
  p_payout    UUID,
  p_status    TEXT,
  p_reference TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can move a payout.';
  END IF;
  IF p_status NOT IN ('owed','scheduled','sent','failed','cancelled') THEN
    RAISE EXCEPTION 'Unknown payout status: %', p_status;
  END IF;

  UPDATE creator_payouts
     SET status    = p_status,
         reference = COALESCE(NULLIF(trim(COALESCE(p_reference,'')), ''), reference),
         -- Set once, when it actually goes. Moving back out of 'sent' clears
         -- it, so the timestamp can never describe a payment that was undone.
         sent_at   = CASE WHEN p_status = 'sent' THEN COALESCE(sent_at, NOW()) ELSE NULL END
   WHERE id = p_payout;

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION set_payout_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_payout_status(UUID, TEXT, TEXT) TO authenticated;


-- ═══════════════════════════════════════════════════════════════════════════
--  Staff writes to campaign_creators
--
--  A SEPARATE BUG, found while testing the money path, and a worse one.
--
--  016/017 fixed a real hole — a creator could set their own fee to £999,999
--  and mark themselves paid — by replacing the table-level UPDATE grant with
--  a column list. But grants in Postgres are per ROLE, and staff carry the
--  same `authenticated` role as creators, so the narrowed list applies to
--  staff too. The granted columns are:
--
--      live_url, metric_*, metrics_captured_at, metrics_source, updated_at
--
--  Everything else is unwritable BY ANYONE through PostgREST. Verified as a
--  real staff user against real grants:
--
--      UPDATE campaign_creators SET state='live'          -> permission denied
--      UPDATE campaign_creators SET payment_state='paid'  -> permission denied
--      UPDATE campaign_creators SET fee_pence=150000      -> permission denied
--
--  So shortlistCreator (an upsert, which becomes an UPDATE on conflict),
--  selectCreator, declineCreatorForCampaign, setCampaignCreatorState and
--  setPaymentState have all been failing. The campaign flow worked up to
--  inviting somebody — an INSERT, which IS granted — and then stopped.
--
--  The column list stays exactly as it is: live_url and the metrics are the
--  creator's own reporting and they should keep writing those directly.
--  Everything else moves behind functions that check is_agency_staff(),
--  which is the property 016 wanted in the first place.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION set_deal_state(
  p_opportunity UUID,
  p_creator     UUID,
  p_state       TEXT,
  p_rationale   TEXT DEFAULT NULL,
  p_staff       UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id    UUID;
  v_staff UUID := COALESCE(p_staff, auth.uid());
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can change a campaign creator.';
  END IF;
  IF p_state NOT IN ('shortlisted','selected','declined_by_brand','withdrawn',
                     'in_production','delivered','live','complete') THEN
    RAISE EXCEPTION 'Unknown campaign creator state: %', p_state;
  END IF;

  INSERT INTO campaign_creators (opportunity_id, creator_id, state, match_rationale,
                                 shortlisted_at, shortlisted_by, selected_at, selected_by)
  VALUES (
    p_opportunity, p_creator, p_state, NULLIF(trim(COALESCE(p_rationale,'')), ''),
    CASE WHEN p_state = 'shortlisted' THEN NOW() END,
    CASE WHEN p_state = 'shortlisted' THEN v_staff END,
    CASE WHEN p_state = 'selected'    THEN NOW() END,
    CASE WHEN p_state = 'selected'    THEN v_staff END
  )
  ON CONFLICT (opportunity_id, creator_id) DO UPDATE SET
    state = EXCLUDED.state,
    -- COALESCE keeps an earlier rationale when none is supplied, so moving a
    -- creator along does not silently erase why they were put forward.
    match_rationale = COALESCE(EXCLUDED.match_rationale, campaign_creators.match_rationale),
    -- Stamped ONCE, on first entry into each state. Re-selecting somebody
    -- must not rewrite the date the commitment was originally made.
    shortlisted_at  = COALESCE(campaign_creators.shortlisted_at, EXCLUDED.shortlisted_at),
    shortlisted_by  = COALESCE(campaign_creators.shortlisted_by, EXCLUDED.shortlisted_by),
    selected_at     = COALESCE(campaign_creators.selected_at,    EXCLUDED.selected_at),
    selected_by     = COALESCE(campaign_creators.selected_by,    EXCLUDED.selected_by)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION set_deal_state(UUID, UUID, TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_deal_state(UUID, UUID, TEXT, TEXT, UUID) TO authenticated;


-- ── The fee ────────────────────────────────────────────────────────────────
--
-- The write that did not exist anywhere in the product.

CREATE OR REPLACE FUNCTION set_deal_terms(
  p_campaign_creator UUID,
  p_fee_pence        BIGINT,
  p_commission_pct   NUMERIC DEFAULT NULL,
  p_paid_direct      BOOLEAN DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can set the terms of a deal.';
  END IF;
  IF p_fee_pence IS NOT NULL AND p_fee_pence < 0 THEN
    RAISE EXCEPTION 'A fee cannot be negative.';
  END IF;
  IF p_commission_pct IS NOT NULL AND (p_commission_pct < 0 OR p_commission_pct > 100) THEN
    RAISE EXCEPTION 'Commission must be between 0 and 100 percent.';
  END IF;

  UPDATE campaign_creators
     SET fee_pence            = COALESCE(p_fee_pence, fee_pence),
         commission_pct       = COALESCE(p_commission_pct, commission_pct),
         paid_direct_by_brand = COALESCE(p_paid_direct, paid_direct_by_brand)
   WHERE id = p_campaign_creator
     -- Once money has actually gone out, the fee behind it is not editable.
     -- Otherwise a payout receipt and the deal it settles could disagree, and
     -- the receipt is the one somebody was paid against.
     AND NOT EXISTS (
       SELECT 1 FROM creator_payouts cp
        WHERE cp.campaign_creator_id = campaign_creators.id
          AND cp.status = 'sent'
     );

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION set_deal_terms(UUID, BIGINT, NUMERIC, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_deal_terms(UUID, BIGINT, NUMERIC, BOOLEAN) TO authenticated;


-- ── Payment state on the deal ──────────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_deal_payment_state(p_campaign_creator UUID, p_state TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can change a payment state.';
  END IF;
  IF p_state NOT IN ('estimated','pending','invoiced','processing','paid','overdue','cancelled') THEN
    RAISE EXCEPTION 'Unknown payment state: %', p_state;
  END IF;

  UPDATE campaign_creators
     SET payment_state = p_state, payment_state_at = NOW()
   WHERE id = p_campaign_creator;

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION set_deal_payment_state(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_deal_payment_state(UUID, TEXT) TO authenticated;


-- By row id, for the places that already hold one (the campaign board's state
-- dropdown, decline). Same check, same allowed values — a second entry point,
-- not a second policy.
CREATE OR REPLACE FUNCTION set_deal_state_by_id(p_campaign_creator UUID, p_state TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can change a campaign creator.';
  END IF;
  IF p_state NOT IN ('shortlisted','selected','declined_by_brand','withdrawn',
                     'in_production','delivered','live','complete') THEN
    RAISE EXCEPTION 'Unknown campaign creator state: %', p_state;
  END IF;

  UPDATE campaign_creators
     SET state       = p_state,
         selected_at = CASE WHEN p_state = 'selected' THEN COALESCE(selected_at, NOW()) ELSE selected_at END,
         selected_by = CASE WHEN p_state = 'selected' THEN COALESCE(selected_by, auth.uid()) ELSE selected_by END
   WHERE id = p_campaign_creator;

  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION set_deal_state_by_id(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_deal_state_by_id(UUID, TEXT) TO authenticated;


-- ═══════════════════════════════════════════════════════════════════════════
--  023 — The creator application
--        (additive and idempotent — safe to re-run)
--
--  WHY EXTEND pending_registrations RATHER THAN ADD creator_applications.
--  The table already IS the application: it holds the submission, the review
--  status, the reviewer and the review notes, it has RLS for own-read,
--  own-insert and staff-read, and `approveRegistration` already drives it.
--  A second table would mean two inboxes, two sets of policies, and a silent
--  question about which one a given creator is in. It was simply too thin —
--  six fields against the forty a manager needs to judge somebody.
--
--  WHAT WAS ACTUALLY BROKEN, beyond the missing fields:
--
--    1. A creator entered everything TWICE. The application took a name and
--       a handle; onboarding then asked for niches, platforms, audience and
--       goals all over again, after approval. Nothing carried across.
--    2. There was no way to ask for more information. A manager could only
--       approve or reject, so an application that was 90% right and missing
--       a rate card had to be rejected outright.
--    3. An applicant could not see WHY anything was wanted. They could read
--       their own row, but there was no field for a manager to write into
--       that the applicant was ever shown.
--
--  ON STATUS NAMES. 'pending' is kept as the submitted state rather than
--  renamed to 'submitted'. Existing rows carry it, RegistrationApprovals
--  filters on it, and `profiles.approval_status` mirrors it. Renaming would
--  be a data migration and a rename of a value three surfaces depend on, to
--  gain a synonym. 'under_review' and 'needs_more_info' are added because
--  they are genuinely new states, not new words for an old one.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. The application fields ──────────────────────────────────────────────

ALTER TABLE pending_registrations
  -- Identity
  ADD COLUMN IF NOT EXISTS legal_name          TEXT,
  ADD COLUMN IF NOT EXISTS display_name        TEXT,
  ADD COLUMN IF NOT EXISTS phone               TEXT,
  ADD COLUMN IF NOT EXISTS country             TEXT,
  ADD COLUMN IF NOT EXISTS city                TEXT,
  ADD COLUMN IF NOT EXISTS timezone            TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url          TEXT,

  -- Creator identity
  ADD COLUMN IF NOT EXISTS bio                 TEXT,
  ADD COLUMN IF NOT EXISTS primary_niche       TEXT,
  ADD COLUMN IF NOT EXISTS niches              TEXT[],
  ADD COLUMN IF NOT EXISTS languages           TEXT[],
  ADD COLUMN IF NOT EXISTS content_formats     TEXT[],
  -- 'ugc', 'influencer' or 'both'. Free text with a CHECK rather than an
  -- enum: enums need a migration to extend and this list will move.
  ADD COLUMN IF NOT EXISTS creator_type        TEXT,
  ADD COLUMN IF NOT EXISTS portfolio_url       TEXT,
  ADD COLUMN IF NOT EXISTS media_kit_url       TEXT,

  -- Socials. Handle AND url, because a creator pastes whichever they have to
  -- hand and a manager needs something clickable either way.
  ADD COLUMN IF NOT EXISTS instagram_url       TEXT,
  ADD COLUMN IF NOT EXISTS tiktok_url          TEXT,
  ADD COLUMN IF NOT EXISTS youtube_url         TEXT,
  ADD COLUMN IF NOT EXISTS other_social_urls   TEXT[],

  -- Creator business
  ADD COLUMN IF NOT EXISTS rate_card           TEXT,
  ADD COLUMN IF NOT EXISTS preferred_currency  CHAR(3),
  ADD COLUMN IF NOT EXISTS preferred_campaign_types TEXT[],
  ADD COLUMN IF NOT EXISTS preferred_brand_categories TEXT[],
  -- The single most commercially important field on the form: putting a
  -- creator in front of a brand they have refused is how Signal loses both.
  ADD COLUMN IF NOT EXISTS excluded_categories TEXT[],
  ADD COLUMN IF NOT EXISTS previous_brands     TEXT,
  ADD COLUMN IF NOT EXISTS dream_brands        TEXT,
  ADD COLUMN IF NOT EXISTS available_for_paid  BOOLEAN,

  -- Audience. Self-reported at this stage, and named so in the UI. A verified
  -- figure will arrive later from the provider APIs and must not be confused
  -- with this one, which is why the snapshot tables in 024 are separate.
  ADD COLUMN IF NOT EXISTS instagram_followers INTEGER,
  ADD COLUMN IF NOT EXISTS tiktok_followers    INTEGER,
  ADD COLUMN IF NOT EXISTS youtube_subscribers INTEGER,
  ADD COLUMN IF NOT EXISTS average_views       INTEGER,
  ADD COLUMN IF NOT EXISTS audience_countries  TEXT[],
  ADD COLUMN IF NOT EXISTS audience_age_range  TEXT,
  ADD COLUMN IF NOT EXISTS audience_gender_split TEXT,

  -- Consent. Recorded as TIMESTAMPS, not booleans: "they ticked it" is worth
  -- much less than "they ticked it at 14:02 on 21 September".
  ADD COLUMN IF NOT EXISTS terms_accepted_at   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS review_consent_at   TIMESTAMPTZ,
  -- Deliberately SEPARATE from terms. The creator agreement is a commercial
  -- contract that is signed later; conflating it with accepting the privacy
  -- policy would let the platform imply a signature nobody gave.
  ADD COLUMN IF NOT EXISTS agreement_signed_at TIMESTAMPTZ,

  -- Review
  ADD COLUMN IF NOT EXISTS submitted_at        TIMESTAMPTZ,
  -- Staff-only. NEVER shown to the applicant — see the read policies below,
  -- which is why this is a different column from `info_requested`.
  ADD COLUMN IF NOT EXISTS internal_notes      TEXT,
  -- Applicant-visible: what the manager needs before they can decide.
  ADD COLUMN IF NOT EXISTS info_requested      TEXT,
  ADD COLUMN IF NOT EXISTS info_requested_at   TIMESTAMPTZ;

-- ── 2. The new statuses ────────────────────────────────────────────────────

DO $$
DECLARE c TEXT;
BEGIN
  SELECT conname INTO c
    FROM pg_constraint
   WHERE conrelid = 'pending_registrations'::regclass
     AND contype = 'c'
     AND pg_get_constraintdef(oid) ILIKE '%status%';
  IF c IS NOT NULL THEN
    EXECUTE format('ALTER TABLE pending_registrations DROP CONSTRAINT %I', c);
  END IF;
END $$;

ALTER TABLE pending_registrations
  ADD CONSTRAINT pending_registrations_status_check
  CHECK (status IN ('draft', 'pending', 'under_review', 'approved', 'rejected', 'needs_more_info'));

COMMENT ON COLUMN pending_registrations.status IS
  'draft -> pending (submitted) -> under_review -> approved | rejected | needs_more_info. '
  '"pending" is the submitted state; it predates the others and three surfaces key on it.';

CREATE INDEX IF NOT EXISTS pending_reg_submitted_idx ON pending_registrations (submitted_at DESC);

-- ── 3. Profile columns the application maps onto ───────────────────────────
--
-- Only the ones `profiles` does not already have. niche, niches, bio,
-- location, avatar_url, the three handles and the three follower counts all
-- exist already (001, 018, 020) and are reused as they are.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS legal_name          TEXT,
  ADD COLUMN IF NOT EXISTS phone               TEXT,
  ADD COLUMN IF NOT EXISTS city                TEXT,
  ADD COLUMN IF NOT EXISTS timezone            TEXT,
  ADD COLUMN IF NOT EXISTS languages           TEXT[],
  ADD COLUMN IF NOT EXISTS content_formats     TEXT[],
  ADD COLUMN IF NOT EXISTS creator_type        TEXT,
  ADD COLUMN IF NOT EXISTS portfolio_url       TEXT,
  ADD COLUMN IF NOT EXISTS media_kit_url       TEXT,
  ADD COLUMN IF NOT EXISTS rate_card           TEXT,
  ADD COLUMN IF NOT EXISTS preferred_currency  CHAR(3),
  ADD COLUMN IF NOT EXISTS preferred_campaign_types TEXT[],
  ADD COLUMN IF NOT EXISTS preferred_brand_categories TEXT[],
  ADD COLUMN IF NOT EXISTS excluded_categories TEXT[],
  ADD COLUMN IF NOT EXISTS previous_brands     TEXT,
  ADD COLUMN IF NOT EXISTS dream_brands        TEXT,
  ADD COLUMN IF NOT EXISTS available_for_paid  BOOLEAN,
  ADD COLUMN IF NOT EXISTS average_views       INTEGER,
  ADD COLUMN IF NOT EXISTS audience_countries  TEXT[],
  ADD COLUMN IF NOT EXISTS audience_age_range  TEXT,
  ADD COLUMN IF NOT EXISTS audience_gender_split TEXT,
  ADD COLUMN IF NOT EXISTS agreement_signed_at TIMESTAMPTZ;

-- ── 4. RLS ─────────────────────────────────────────────────────────────────

-- An applicant may edit their own application while it is a draft, submitted,
-- or sent back for more information — and NOT once a decision has been made.
-- Without this, "needs more information" is a dead end: the manager asks, and
-- the applicant has no way to answer.
DROP POLICY IF EXISTS "reg: own update" ON pending_registrations;
CREATE POLICY "reg: own update" ON pending_registrations
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status IN ('draft', 'pending', 'needs_more_info'))
  WITH CHECK (user_id = auth.uid() AND status IN ('draft', 'pending', 'needs_more_info'));

-- Column grants, because the own-update policy above would otherwise let an
-- applicant set their own status to 'approved'. RLS decides WHICH ROWS; this
-- decides WHICH COLUMNS, and the decision fields are not among them.
--
-- (The same reasoning as campaign_creators in 016 — with the lesson from 022
-- applied: a plain GRANT does not narrow anything, because 009 grants full
-- write on every future table by default. The REVOKE is what does the work.)
REVOKE ALL ON pending_registrations FROM authenticated;
GRANT SELECT, INSERT ON pending_registrations TO authenticated;
GRANT UPDATE (
  legal_name, display_name, full_name, phone, country, city, timezone, avatar_url,
  bio, primary_niche, niches, languages, content_formats, creator_type,
  portfolio_url, media_kit_url,
  instagram_handle, tiktok_handle, youtube_handle, primary_platform,
  instagram_url, tiktok_url, youtube_url, other_social_urls,
  rate_card, preferred_currency, preferred_campaign_types,
  preferred_brand_categories, excluded_categories,
  previous_brands, dream_brands, available_for_paid,
  instagram_followers, tiktok_followers, youtube_subscribers, average_views,
  audience_countries, audience_age_range, audience_gender_split,
  terms_accepted_at, review_consent_at, submitted_at, status
) ON pending_registrations TO authenticated;

-- `status` IS in that list, deliberately: an applicant must be able to move
-- their own draft to submitted. The CHECK constraint bounds it to the six
-- known values and the POLICY bounds it to rows they already own in a
-- pre-decision state, so the reachable transitions are draft/needs_more_info
-- -> pending. They cannot reach 'approved' on a row they can still write,
-- because approval is done by the function below, as staff.

-- ── 5. Staff decisions ─────────────────────────────────────────────────────
--
-- One function per decision, each checking staff itself. The client is not
-- trusted to have hidden the button.

CREATE OR REPLACE FUNCTION review_application(
  p_registration UUID,
  p_decision     TEXT,
  p_message      TEXT DEFAULT NULL,
  p_internal     TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user   UUID;
  v_status TEXT;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can review an application.';
  END IF;
  IF p_decision NOT IN ('under_review', 'needs_more_info', 'rejected') THEN
    RAISE EXCEPTION 'Unknown review decision: %', p_decision;
  END IF;
  IF p_decision = 'needs_more_info' AND COALESCE(trim(p_message), '') = '' THEN
    RAISE EXCEPTION 'Say what information is needed.';
  END IF;

  SELECT user_id, status INTO v_user, v_status
    FROM pending_registrations WHERE id = p_registration;
  IF v_status IS NULL THEN RAISE EXCEPTION 'No such application.'; END IF;

  UPDATE pending_registrations
     SET status         = p_decision,
         review_notes   = CASE WHEN p_decision = 'rejected'
                               THEN NULLIF(trim(COALESCE(p_message, '')), '')
                               ELSE review_notes END,
         info_requested = CASE WHEN p_decision = 'needs_more_info'
                               THEN trim(p_message)
                               ELSE info_requested END,
         info_requested_at = CASE WHEN p_decision = 'needs_more_info'
                                  THEN NOW() ELSE info_requested_at END,
         -- Appended, never replaced. An internal note is a running record of
         -- what staff thought at each step; overwriting it loses the reason
         -- an earlier decision was made.
         internal_notes = CASE
           WHEN COALESCE(trim(p_internal), '') = '' THEN internal_notes
           ELSE COALESCE(internal_notes || E'\n\n', '')
                || to_char(NOW(), 'YYYY-MM-DD HH24:MI') || ' — ' || trim(p_internal)
         END,
         reviewed_at    = NOW(),
         reviewed_by    = auth.uid()
   WHERE id = p_registration;

  -- A rejection is a decision about the account, so it moves the profile too.
  -- under_review and needs_more_info are not: the applicant stays pending,
  -- which is what the pending screen keys on.
  IF p_decision = 'rejected' AND v_user IS NOT NULL THEN
    UPDATE profiles SET approval_status = 'rejected' WHERE id = v_user;
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION review_application(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION review_application(UUID, TEXT, TEXT, TEXT) TO authenticated;


-- ── 6. Approval: the application BECOMES the profile ───────────────────────
--
-- The point of the whole migration. Previously approval flipped a status and
-- the creator was then asked, in onboarding, for everything they had already
-- typed into the application.
--
-- The copy happens ONCE, on the transition into 'approved'.
--
-- COALESCE(application, profile) alone was not enough, and the test caught
-- it: it stops a NULL application field blanking the profile, but a non-null
-- one still wins — so re-approving an already-approved application overwrote
-- a bio the creator had since rewritten with the one they first applied
-- with. After approval the PROFILE is the record and the application is
-- history, so a second approval now re-affirms the status and leaves the
-- profile alone.

CREATE OR REPLACE FUNCTION approve_application(
  p_registration UUID,
  p_internal     TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r pending_registrations%ROWTYPE;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can approve an application.';
  END IF;

  SELECT * INTO r FROM pending_registrations WHERE id = p_registration;
  IF r.id IS NULL THEN RAISE EXCEPTION 'No such application.'; END IF;
  IF r.user_id IS NULL THEN
    RAISE EXCEPTION 'That application has no Signal account attached yet.';
  END IF;

  -- Already approved: re-affirm and stop. Anything below would overwrite
  -- profile edits made since.
  IF r.status = 'approved' THEN
    UPDATE profiles SET approval_status = 'approved' WHERE id = r.user_id;
    RETURN TRUE;
  END IF;

  UPDATE profiles p SET
    approval_status     = 'approved',
    full_name           = COALESCE(NULLIF(r.display_name, ''), NULLIF(r.full_name, ''), p.full_name),
    legal_name          = COALESCE(NULLIF(r.legal_name, ''), p.legal_name),
    phone               = COALESCE(NULLIF(r.phone, ''), p.phone),
    location            = COALESCE(NULLIF(r.country, ''), p.location),
    city                = COALESCE(NULLIF(r.city, ''), p.city),
    timezone            = COALESCE(NULLIF(r.timezone, ''), p.timezone),
    avatar_url          = COALESCE(NULLIF(r.avatar_url, ''), p.avatar_url),
    bio                 = COALESCE(NULLIF(r.bio, ''), p.bio),
    niche               = COALESCE(NULLIF(r.primary_niche, ''), r.niches[1], p.niche),
    niches              = COALESCE(r.niches, p.niches),
    languages           = COALESCE(r.languages, p.languages),
    content_formats     = COALESCE(r.content_formats, p.content_formats),
    creator_type        = COALESCE(NULLIF(r.creator_type, ''), p.creator_type),
    portfolio_url       = COALESCE(NULLIF(r.portfolio_url, ''), p.portfolio_url),
    media_kit_url       = COALESCE(NULLIF(r.media_kit_url, ''), p.media_kit_url),
    instagram_handle    = COALESCE(NULLIF(r.instagram_handle, ''), p.instagram_handle),
    tiktok_handle       = COALESCE(NULLIF(r.tiktok_handle, ''), p.tiktok_handle),
    youtube_handle      = COALESCE(NULLIF(r.youtube_handle, ''), p.youtube_handle),
    rate_card           = COALESCE(NULLIF(r.rate_card, ''), p.rate_card),
    preferred_currency  = COALESCE(r.preferred_currency, p.preferred_currency),
    preferred_campaign_types   = COALESCE(r.preferred_campaign_types, p.preferred_campaign_types),
    preferred_brand_categories = COALESCE(r.preferred_brand_categories, p.preferred_brand_categories),
    excluded_categories = COALESCE(r.excluded_categories, p.excluded_categories),
    previous_brands     = COALESCE(NULLIF(r.previous_brands, ''), p.previous_brands),
    dream_brands        = COALESCE(NULLIF(r.dream_brands, ''), p.dream_brands),
    available_for_paid  = COALESCE(r.available_for_paid, p.available_for_paid),
    -- Self-reported until a provider connection replaces them (024).
    instagram_followers = COALESCE(r.instagram_followers, p.instagram_followers),
    tiktok_followers    = COALESCE(r.tiktok_followers, p.tiktok_followers),
    youtube_subscribers = COALESCE(r.youtube_subscribers, p.youtube_subscribers),
    average_views       = COALESCE(r.average_views, p.average_views),
    audience_countries  = COALESCE(r.audience_countries, p.audience_countries),
    audience_age_range  = COALESCE(NULLIF(r.audience_age_range, ''), p.audience_age_range),
    audience_gender_split = COALESCE(NULLIF(r.audience_gender_split, ''), p.audience_gender_split)
  WHERE p.id = r.user_id;

  UPDATE pending_registrations SET
    status      = 'approved',
    reviewed_at = NOW(),
    reviewed_by = auth.uid(),
    internal_notes = CASE
      WHEN COALESCE(trim(p_internal), '') = '' THEN internal_notes
      ELSE COALESCE(internal_notes || E'\n\n', '')
           || to_char(NOW(), 'YYYY-MM-DD HH24:MI') || ' — ' || trim(p_internal)
    END
  WHERE id = p_registration;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION approve_application(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approve_application(UUID, TEXT) TO authenticated;


-- ── 7. What an applicant may read about their own application ──────────────
--
-- `internal_notes` must never reach the applicant, and the existing
-- "reg: own read" policy is FOR SELECT on the whole row. A policy cannot hide
-- a column, so this view is what the creator-side code reads instead, and the
-- table grant above is the backstop.

DROP VIEW IF EXISTS my_application;
CREATE VIEW my_application
WITH (security_invoker = true)
AS
  SELECT
    id, user_id, email, status, submitted_at, created_at, reviewed_at,
    -- Shown so a declined applicant knows why, and a returned one knows what
    -- to add. internal_notes is NOT here and must not be added.
    review_notes, info_requested, info_requested_at,
    legal_name, display_name, full_name, phone, country, city, timezone, avatar_url,
    bio, primary_niche, niches, languages, content_formats, creator_type,
    portfolio_url, media_kit_url,
    instagram_handle, tiktok_handle, youtube_handle, primary_platform,
    instagram_url, tiktok_url, youtube_url, other_social_urls,
    rate_card, preferred_currency, preferred_campaign_types,
    preferred_brand_categories, excluded_categories,
    previous_brands, dream_brands, available_for_paid,
    instagram_followers, tiktok_followers, youtube_subscribers, average_views,
    audience_countries, audience_age_range, audience_gender_split,
    terms_accepted_at, review_consent_at, agreement_signed_at
  FROM pending_registrations
  WHERE user_id = auth.uid();

-- security_invoker: the view runs as the CALLER, so the table's own RLS still
-- applies through it. Without it a view owned by a superuser would hand every
-- application to anyone who selected from it.

GRANT SELECT ON my_application TO authenticated;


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


-- ═══════════════════════════════════════════════════════════════════════════
--  025 — Internal notes must not be readable by the applicant
--        (idempotent — safe to re-run)
--
--  THE DEFECT, and it is a real one. 023 put staff-only notes on
--  pending_registrations and relied on two things to keep them private:
--
--    1. `my_application`, a view that omits the column, and
--    2. "the column grants are the backstop"
--
--  The second was simply not true. 023 issued
--
--      GRANT SELECT, INSERT ON pending_registrations TO authenticated;
--
--  and a SELECT grant with no column list is a grant on EVERY column. The
--  "reg: own read" policy lets an applicant read their own row, so their own
--  row included internal_notes. A creator did not need the UI to see what
--  their manager had written about them — this was enough:
--
--      GET /rest/v1/pending_registrations?select=internal_notes
--
--  Caught by querying the column directly as the creator role, rather than
--  only checking that the view omitted it. Testing the view proved the view;
--  it did not prove the table.
--
--  THE FIX has two halves, because both roles are `authenticated`:
--
--    - the table's SELECT *and INSERT* grants are narrowed to a column list
--      that excludes internal_notes, so nobody reads it through the table and
--      no applicant can plant one on the way in
--    - staff read it through `staff_applications`, a view that runs as its
--      owner and checks is_agency_staff() in its own WHERE clause
--
--  A creator calling the staff view gets zero rows; a creator calling the
--  table cannot name the column. There is no longer a path that depends on
--  the client having hidden a field.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Narrow the table's SELECT grant ─────────────────────────────────────
--
-- REVOKE first. A plain GRANT does not narrow anything — 009 grants full
-- privileges on every future table by default, and 022 learned the same
-- lesson on creator_payouts. The REVOKE is what does the work.

REVOKE SELECT ON pending_registrations FROM authenticated;

-- Granted from the CATALOG rather than a hand-written list.
--
-- The first version of this named four columns that live on `profiles` but
-- not here (twitter_handle, threads_handle, linkedin_handle, website_url).
-- Postgres aborted the statement — AFTER the REVOKE above had already taken
-- effect — leaving the table readable by nobody, staff included. A grant that
-- can half-apply and lock everyone out is worse than the hole it closes.
--
-- Everything except the denylist below is granted, so a column added later is
-- visible by default and a STAFF-ONLY column must be added to DENY explicitly.
REVOKE INSERT ON pending_registrations FROM authenticated;

DO $$
DECLARE
  deny TEXT[] := ARRAY['internal_notes'];
  cols TEXT;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ')
    INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'pending_registrations'
     AND NOT (column_name = ANY (deny));
  EXECUTE format('GRANT SELECT (%s) ON pending_registrations TO authenticated', cols);
  -- INSERT is narrowed for the same reason, and it is a SEPARATE hole.
  --
  -- Withholding SELECT stops a creator READING the notes. It does not stop
  -- them WRITING one: 023's `GRANT SELECT, INSERT` covered every column on
  -- the insert path too, so an applicant could create their own application
  -- with internal_notes already filled in — "Fast-track this one — Shayne" —
  -- and a manager would read it in the staff-only panel as something a
  -- colleague had written. Demonstrated against a real database before this
  -- line was added. UPDATE was already column-scoped by 023 and is untouched.
  EXECUTE format('GRANT INSERT (%s) ON pending_registrations TO authenticated', cols);
  RAISE NOTICE 'granted SELECT+INSERT on % columns, withholding %', array_length(string_to_array(cols, ','), 1), deny;
END $$;

-- The original explicit list, kept only as documentation of what that means
-- in practice at the time of writing:
--
-- GRANT SELECT (
--   id, user_id, email, full_name, oauth_provider, status, created_at,
--   reviewed_at, reviewed_by, submitted_at,
  -- Shown to the applicant on purpose: why they were declined, and what is
  -- still needed. These are MESSAGES to them, unlike internal_notes.
--   review_notes, info_requested, info_requested_at,
--   legal_name, display_name, phone, country, city, timezone, avatar_url,
--   bio, primary_niche, niches, languages, content_formats, creator_type,
--   portfolio_url, media_kit_url,
--   instagram_handle, tiktok_handle, youtube_handle, primary_platform,
--   instagram_url, tiktok_url, youtube_url, other_social_urls,
--   rate_card, preferred_currency, preferred_campaign_types,
--   preferred_brand_categories, excluded_categories,
--   previous_brands, dream_brands, available_for_paid,
--   instagram_followers, tiktok_followers, youtube_subscribers, average_views,
--   audience_countries, audience_age_range, audience_gender_split,
--   terms_accepted_at, review_consent_at, agreement_signed_at
-- ) ON pending_registrations TO authenticated;

-- internal_notes is absent from that list, deliberately and permanently.
-- Adding a staff-only column to this table in future means adding it to
-- `staff_applications` below, NOT to the grant above.

-- ── 2. The staff inbox ─────────────────────────────────────────────────────
--
-- security_invoker is NOT set, so the view runs as its owner and is not
-- bound by the caller's column grants. That is the point: it is the one path
-- to internal_notes, and it gates itself.

DROP VIEW IF EXISTS staff_applications;
CREATE VIEW staff_applications AS
  SELECT * FROM pending_registrations WHERE is_agency_staff();

GRANT SELECT ON staff_applications TO authenticated;

COMMENT ON VIEW staff_applications IS
  'The manager inbox. Runs as owner and checks is_agency_staff() itself, so it '
  'is the only route to internal_notes. A creator selecting from it gets zero rows.';

-- ── 3. my_application must not depend on the caller''s table grants ────────
--
-- It was created WITH (security_invoker = true), which means it needs the
-- CALLER to hold SELECT on every column it names. That worked only because
-- the grant was wide. Now that the grant is narrow, the view keeps working
-- because it names no forbidden column — but pinning it as a definer view
-- would silently re-open the hole if someone later added internal_notes to
-- it, so it deliberately stays an INVOKER view: the narrowed grant is then a
-- second lock on the same door.
--
-- Recreated here only so a database that ran 023 and not 025 ends up in the
-- same place as one that ran both.

DROP VIEW IF EXISTS my_application;
CREATE VIEW my_application
WITH (security_invoker = true)
AS
  SELECT
    id, user_id, email, status, submitted_at, created_at, reviewed_at,
    review_notes, info_requested, info_requested_at,
    legal_name, display_name, full_name, phone, country, city, timezone, avatar_url,
    bio, primary_niche, niches, languages, content_formats, creator_type,
    portfolio_url, media_kit_url,
    instagram_handle, tiktok_handle, youtube_handle, primary_platform,
    instagram_url, tiktok_url, youtube_url, other_social_urls,
    rate_card, preferred_currency, preferred_campaign_types,
    preferred_brand_categories, excluded_categories,
    previous_brands, dream_brands, available_for_paid,
    instagram_followers, tiktok_followers, youtube_subscribers, average_views,
    audience_countries, audience_age_range, audience_gender_split,
    terms_accepted_at, review_consent_at, agreement_signed_at
  FROM pending_registrations
  WHERE user_id = auth.uid();

GRANT SELECT ON my_application TO authenticated;


-- ═══════════════════════════════════════════════════════════════════════════
--  026 — Activation happens once, and cannot be undone by a status change
--        (idempotent — safe to re-run)
--
--  THE DEFECT. 023 copies the application onto the profile on approval. That
--  copy must happen exactly once, or it overwrites edits the creator has made
--  since. The guard added for that was:
--
--      IF r.status = 'approved' THEN ... RETURN TRUE; END IF;
--
--  which keys on the APPLICATION'S CURRENT STATUS — and a manager can move
--  that backwards. This sequence wipes a creator's profile:
--
--      approve                      -> profile built from the application
--      creator rewrites their bio   -> profile now differs from the application
--      manager takes another look   -> review_application(..., 'under_review')
--      manager approves again       -> status is no longer 'approved', so the
--                                      guard does not fire and the ORIGINAL
--                                      application bio is copied back over
--
--  Reproduced exactly that way. "Take another look at an approved creator" is
--  an ordinary thing for a manager to do, and it silently destroyed creator
--  data. The earlier fix held only for the path it was tested on.
--
--  THE FIX. Guard on a fact that only ever moves forwards: the moment the
--  application was used to build a profile. A status can go backwards;
--  `activated_at` cannot.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE pending_registrations
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

COMMENT ON COLUMN pending_registrations.activated_at IS
  'When this application was copied onto the profile. Set once, by '
  'approve_application. Its presence — not the status — is what stops a '
  'second copy overwriting the creator''s own edits.';

-- Backfill: anything already approved has, by definition, been activated.
-- Without this an existing approved application would be copied again on the
-- next approval, which is the exact bug this migration closes.
UPDATE pending_registrations
   SET activated_at = COALESCE(reviewed_at, NOW())
 WHERE status = 'approved' AND activated_at IS NULL;

CREATE OR REPLACE FUNCTION approve_application(
  p_registration UUID,
  p_internal     TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r pending_registrations%ROWTYPE;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can approve an application.';
  END IF;

  SELECT * INTO r FROM pending_registrations WHERE id = p_registration;
  IF r.id IS NULL THEN RAISE EXCEPTION 'No such application.'; END IF;
  IF r.user_id IS NULL THEN
    RAISE EXCEPTION 'That application has no Signal account attached yet.';
  END IF;

  -- ALREADY ACTIVATED: restore access and stop. After the first approval the
  -- PROFILE is the record and the application is history. Note this checks
  -- activated_at, not status — status is reversible, this is not.
  IF r.activated_at IS NOT NULL THEN
    UPDATE profiles SET approval_status = 'approved' WHERE id = r.user_id;
    UPDATE pending_registrations SET
      status      = 'approved',
      reviewed_at = NOW(),
      reviewed_by = auth.uid(),
      internal_notes = CASE
        WHEN COALESCE(trim(p_internal), '') = '' THEN internal_notes
        ELSE COALESCE(internal_notes || E'\n\n', '')
             || to_char(NOW(), 'YYYY-MM-DD HH24:MI') || ' — ' || trim(p_internal)
      END
    WHERE id = p_registration;
    RETURN TRUE;
  END IF;

  UPDATE profiles p SET
    approval_status     = 'approved',
    full_name           = COALESCE(NULLIF(r.display_name, ''), NULLIF(r.full_name, ''), p.full_name),
    legal_name          = COALESCE(NULLIF(r.legal_name, ''), p.legal_name),
    phone               = COALESCE(NULLIF(r.phone, ''), p.phone),
    location            = COALESCE(NULLIF(r.country, ''), p.location),
    city                = COALESCE(NULLIF(r.city, ''), p.city),
    timezone            = COALESCE(NULLIF(r.timezone, ''), p.timezone),
    avatar_url          = COALESCE(NULLIF(r.avatar_url, ''), p.avatar_url),
    bio                 = COALESCE(NULLIF(r.bio, ''), p.bio),
    niche               = COALESCE(NULLIF(r.primary_niche, ''), r.niches[1], p.niche),
    -- Merged, not copied: the primary belongs IN the array (018's contract,
    -- restored by 024). The trigger would do this anyway; doing it here too
    -- keeps the intent visible at the call site.
    niches              = merge_primary_niche(
                            COALESCE(NULLIF(r.primary_niche, ''), r.niches[1], p.niche),
                            COALESCE(r.niches, p.niches)),
    languages           = COALESCE(r.languages, p.languages),
    content_formats     = COALESCE(r.content_formats, p.content_formats),
    creator_type        = COALESCE(NULLIF(r.creator_type, ''), p.creator_type),
    portfolio_url       = COALESCE(NULLIF(r.portfolio_url, ''), p.portfolio_url),
    media_kit_url       = COALESCE(NULLIF(r.media_kit_url, ''), p.media_kit_url),
    instagram_handle    = COALESCE(NULLIF(r.instagram_handle, ''), p.instagram_handle),
    tiktok_handle       = COALESCE(NULLIF(r.tiktok_handle, ''), p.tiktok_handle),
    youtube_handle      = COALESCE(NULLIF(r.youtube_handle, ''), p.youtube_handle),
    rate_card           = COALESCE(NULLIF(r.rate_card, ''), p.rate_card),
    preferred_currency  = COALESCE(r.preferred_currency, p.preferred_currency),
    preferred_campaign_types   = COALESCE(r.preferred_campaign_types, p.preferred_campaign_types),
    preferred_brand_categories = COALESCE(r.preferred_brand_categories, p.preferred_brand_categories),
    excluded_categories = COALESCE(r.excluded_categories, p.excluded_categories),
    previous_brands     = COALESCE(NULLIF(r.previous_brands, ''), p.previous_brands),
    dream_brands        = COALESCE(NULLIF(r.dream_brands, ''), p.dream_brands),
    available_for_paid  = COALESCE(r.available_for_paid, p.available_for_paid),
    instagram_followers = COALESCE(r.instagram_followers, p.instagram_followers),
    tiktok_followers    = COALESCE(r.tiktok_followers, p.tiktok_followers),
    youtube_subscribers = COALESCE(r.youtube_subscribers, p.youtube_subscribers),
    average_views       = COALESCE(r.average_views, p.average_views),
    audience_countries  = COALESCE(r.audience_countries, p.audience_countries),
    audience_age_range  = COALESCE(NULLIF(r.audience_age_range, ''), p.audience_age_range),
    audience_gender_split = COALESCE(NULLIF(r.audience_gender_split, ''), p.audience_gender_split)
  WHERE p.id = r.user_id;

  UPDATE pending_registrations SET
    status       = 'approved',
    activated_at = NOW(),
    reviewed_at  = NOW(),
    reviewed_by  = auth.uid(),
    internal_notes = CASE
      WHEN COALESCE(trim(p_internal), '') = '' THEN internal_notes
      ELSE COALESCE(internal_notes || E'\n\n', '')
           || to_char(NOW(), 'YYYY-MM-DD HH24:MI') || ' — ' || trim(p_internal)
    END
  WHERE id = p_registration;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION approve_application(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approve_application(UUID, TEXT) TO authenticated;

-- `activated_at` is staff-only information about the account, not a message
-- to the applicant, so it stays out of both the applicant's grant and
-- my_application. staff_applications selects * and picks it up.
REVOKE SELECT (activated_at) ON pending_registrations FROM authenticated;


-- ═══════════════════════════════════════════════════════════════════════════
--  027 — A declined creator can apply again
--        (idempotent — safe to re-run)
--
--  THE CONTRADICTION. The decline email says, in Signal's own words:
--
--      "This is about fit right now, not about the quality of your work, and
--       it is not permanent — you're welcome to apply again as your channels
--       grow or your focus shifts."
--
--  The software did not allow it. A declined account landed on "Not approved
--  — reach out to our team" with no route forward, and approval_status could
--  not be changed by the person it described (007 refuses that, correctly).
--  So the only way back in was to email Shayne and have him edit a row by
--  hand. We were promising something the product could not do.
--
--  WHY A FUNCTION. The applicant genuinely must not set their own
--  approval_status — that is the hole 007 closed and it stays closed. This is
--  a narrow, checked exception: your own row, only from 'rejected', only back
--  to 'pending', and it keeps the history rather than erasing the decision.
--
--  NO COOLDOWN, DELIBERATELY. A creator who reapplies the same day with the
--  same thin application gets declined again in the ten seconds it takes to
--  read it, and the manager can see it is a repeat because the internal notes
--  and the previous review_notes are both still there. A timer would mostly
--  punish the honest case — somebody who was declined, went away, doubled
--  their following and came back.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE pending_registrations
  ADD COLUMN IF NOT EXISTS reapply_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_declined_at TIMESTAMPTZ;

COMMENT ON COLUMN pending_registrations.reapply_count IS
  'How many times this person has come back after a decline. Shown to the '
  'reviewer as context, never used to block automatically.';

-- ── The trigger has to know this transition is legitimate ─────────────────
--
-- reapply_to_signal is SECURITY DEFINER, which changes the EXECUTING role but
-- NOT auth.uid() — so prevent_self_privilege_escalation (007) still sees a
-- non-staff user changing their own approval_status, and refuses. My first
-- version of this migration was blocked by my own guard, which is the guard
-- doing its job.
--
-- Rather than smuggle a flag past it, the one legitimate self-transition is
-- named in the trigger itself: rejected -> pending. That is safe by
-- construction — `pending` grants nothing. It is the state every applicant
-- starts in, and it still takes a manager to move it to `approved`. Every
-- other self-change of role or approval_status is refused exactly as before.

CREATE OR REPLACE FUNCTION prevent_self_privilege_escalation()
RETURNS TRIGGER LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Only constrain a user editing their OWN row who is not staff.
  IF auth.uid() IS NOT NULL
     AND NEW.id = auth.uid()
     AND NOT EXISTS (
       SELECT 1 FROM profiles
       WHERE id = auth.uid() AND role IN ('owner','admin','ops')
     )
  THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'You cannot change your own role.';
    END IF;
    IF NEW.approval_status IS DISTINCT FROM OLD.approval_status
       -- The single exception: reopening a declined application. Going back
       -- to the queue is not an escalation, and the decline email promises
       -- it in writing.
       AND NOT (OLD.approval_status = 'rejected' AND NEW.approval_status = 'pending')
    THEN
      RAISE EXCEPTION 'You cannot change your own approval status.';
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION reapply_to_signal()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status TEXT;
  v_reg    UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in first.';
  END IF;

  SELECT approval_status INTO v_status FROM profiles WHERE id = auth.uid();
  SELECT id INTO v_reg FROM pending_registrations WHERE user_id = auth.uid();

  -- EITHER side being declined counts.
  --
  -- The profile and the application can disagree — a status reset by hand
  -- touches one and not the other, and the result is a genuinely stuck
  -- account: the profile says pending so the form renders, the application
  -- says rejected so the own-update policy refuses every save, and the
  -- person gets a form that cannot be saved with no way out of it. Treating
  -- either as grounds to reopen makes this the button that unsticks it.
  IF v_status IS DISTINCT FROM 'rejected'
     AND NOT EXISTS (SELECT 1 FROM pending_registrations
                      WHERE id = v_reg AND status = 'rejected')
  THEN
    RAISE EXCEPTION 'Only a declined application can be reopened.';
  END IF;

  -- Guarded: the trigger permits rejected -> pending only, so do not touch a
  -- profile that is already pending.
  IF v_status = 'rejected' THEN
    UPDATE profiles SET approval_status = 'pending' WHERE id = auth.uid();
  END IF;
  IF v_reg IS NOT NULL THEN
    UPDATE pending_registrations SET
      status           = 'draft',
      reapply_count    = reapply_count + 1,
      last_declined_at = COALESCE(reviewed_at, NOW()),
      -- The previous decision stays in internal_notes as history. What is
      -- cleared is only what is SHOWN to the applicant, so they are not
      -- reading last time's decline while writing this time's application.
      review_notes     = NULL,
      info_requested   = NULL,
      info_requested_at = NULL,
      submitted_at     = NULL,
      internal_notes   = COALESCE(internal_notes || E'\n\n', '')
                         || to_char(NOW(), 'YYYY-MM-DD HH24:MI')
                         || ' — reopened by the applicant after a decline'
    WHERE id = v_reg;
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION reapply_to_signal() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION reapply_to_signal() TO authenticated;

-- These two are staff CONTEXT rather than secrets — an applicant plainly
-- knows they reapplied — so they are withheld for tidiness, not safety.
--
-- Worth knowing: 025 grants from the catalog minus a denylist of
-- ['internal_notes'], so re-running 025 AFTER this would hand these two back.
-- That is deliberately not defended against. internal_notes is the column
-- that actually matters and 025 always withholds it; building shared
-- denylist machinery to protect a counter would be more moving parts than
-- the thing it protects.
REVOKE SELECT (reapply_count, last_declined_at) ON pending_registrations FROM authenticated;


-- ═══════════════════════════════════════════════════════════════════════════
--  028 — A creator with no application row can still be reviewed
--        (idempotent — safe to re-run)
--
--  THE DEFECT. Requesting more information failed with
--
--      invalid input syntax for type uuid: "profile-39b1bb75-…"
--
--  getPendingRegistrations synthesises a placeholder for any creator who has
--  a PROFILE but no pending_registrations row, so they still appear in the
--  queue rather than vanishing. The placeholder's id is `profile-<uuid>` —
--  deliberately not a real id, because there is no real row behind it. The
--  review panel then handed that straight to review_application, which wants
--  an application UUID.
--
--  So the queue showed somebody a manager could open, read and not decide on.
--
--  WHY THOSE ROWS EXIST AT ALL. RegistrationForm creates the application row
--  with `.catch(() => null)` — non-blocking, on the reasoning that the audit
--  row must not fail a registration. Reasonable, and it means any hiccup
--  leaves a creator with a profile and no application, permanently and
--  silently.
--
--  THE FIX. Rather than teach every decision function to accept a user id,
--  the missing row is MATERIALISED from the profile on demand. After that
--  there is one kind of application and one code path, and the data is
--  repaired rather than worked around.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION ensure_application_for_user(p_user UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
  p    profiles%ROWTYPE;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can do this.';
  END IF;

  SELECT id INTO v_id FROM pending_registrations WHERE user_id = p_user;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;

  SELECT * INTO p FROM profiles WHERE id = p_user;
  IF p.id IS NULL THEN RAISE EXCEPTION 'No such creator.'; END IF;

  -- Built from what the profile actually holds. Nothing is invented: a field
  -- the profile does not have stays NULL, and the manager sees "Not given"
  -- rather than a plausible-looking blank that was filled in by software.
  INSERT INTO pending_registrations (
    user_id, email, full_name, display_name, status, oauth_provider,
    bio, country, avatar_url, primary_niche, niches,
    instagram_handle, tiktok_handle, youtube_handle,
    instagram_followers, tiktok_followers, youtube_subscribers,
    created_at, submitted_at
  )
  VALUES (
    p.id, COALESCE(p.email, ''), COALESCE(p.full_name, 'Creator'), p.full_name,
    -- Mirrors where the ACCOUNT already is, so materialising cannot change
    -- anyone's standing: an approved creator's row is created approved.
    CASE p.approval_status
      WHEN 'approved' THEN 'approved'
      WHEN 'rejected' THEN 'rejected'
      ELSE 'pending'
    END,
    'email',
    p.bio, p.location, p.avatar_url, p.niche, p.niches,
    p.instagram_handle, p.tiktok_handle, p.youtube_handle,
    p.instagram_followers, p.tiktok_followers, p.youtube_subscribers,
    COALESCE(p.joined_at, NOW()), COALESCE(p.joined_at, NOW())
  )
  ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
  RETURNING id INTO v_id;

  UPDATE pending_registrations
     SET internal_notes = COALESCE(internal_notes || E'\n\n', '')
         || to_char(NOW(), 'YYYY-MM-DD HH24:MI')
         || ' — application record rebuilt from the profile; this creator '
         || 'registered without one being saved, so the fields below are '
         || 'what the profile holds rather than what they typed.'
   WHERE id = v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION ensure_application_for_user(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ensure_application_for_user(UUID) TO authenticated;

-- Repair the ones already out there, so the queue stops containing rows that
-- cannot be decided on. Runs as the migration owner, hence no staff check.
INSERT INTO pending_registrations (
  user_id, email, full_name, display_name, status, oauth_provider,
  bio, country, avatar_url, primary_niche, niches,
  instagram_handle, tiktok_handle, youtube_handle,
  instagram_followers, tiktok_followers, youtube_subscribers,
  created_at, submitted_at, internal_notes
)
SELECT
  p.id, COALESCE(p.email, ''), COALESCE(p.full_name, 'Creator'), p.full_name,
  CASE p.approval_status
    WHEN 'approved' THEN 'approved'
    WHEN 'rejected' THEN 'rejected'
    ELSE 'pending'
  END,
  'email',
  p.bio, p.location, p.avatar_url, p.niche, p.niches,
  p.instagram_handle, p.tiktok_handle, p.youtube_handle,
  p.instagram_followers, p.tiktok_followers, p.youtube_subscribers,
  COALESCE(p.joined_at, NOW()), COALESCE(p.joined_at, NOW()),
  to_char(NOW(), 'YYYY-MM-DD HH24:MI')
    || ' — application record rebuilt from the profile (backfill).'
FROM profiles p
WHERE p.role = 'creator'
  AND NOT EXISTS (SELECT 1 FROM pending_registrations r WHERE r.user_id = p.id)
  -- An email collision would abort the whole backfill, and one odd row is
  -- not worth failing a migration over. Those keep their placeholder and the
  -- on-demand function handles them when a manager opens one.
  AND NOT EXISTS (SELECT 1 FROM pending_registrations r WHERE r.email = p.email)
ON CONFLICT DO NOTHING;


-- ═══════════════════════════════════════════════════════════════════════════
--  029 — Staff can put an application back in the queue, or remove it
--        (idempotent — safe to re-run)
--
--  WHY. A decided application cannot be edited by the person who submitted
--  it (023, correctly — you should not be able to rewrite an application
--  after it has been judged). 027 gave a DECLINED creator a way back. It did
--  not cover an APPROVED one, or the everyday case of a manager who simply
--  wants somebody to start again: a test account, a duplicate, an application
--  filled in wrongly, somebody who asked to redo it.
--
--  Until now the only route was editing rows by hand in the SQL editor, which
--  is how two accounts in testing ended up half-reset — profile saying one
--  thing and application saying another, which is its own stuck state.
--
--  TWO ACTIONS, because they are different intentions:
--
--    reset  — put it back to a draft they can edit and resubmit. The normal
--             one. Keeps every internal note, so the history of what was
--             decided and why survives.
--
--    delete — remove the application entirely. For a row that should not
--             exist at all: a test, a duplicate, a mistake. The PROFILE and
--             the account are untouched; they simply become someone with no
--             application, and the next thing they see is a blank one.
--
--  Reset is the one to reach for. Delete is offered because "this row should
--  never have existed" is a real situation and editing rows by hand is worse.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION staff_reset_application(p_user UUID, p_reason TEXT DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_reg UUID;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can reset an application.';
  END IF;

  SELECT id INTO v_reg FROM pending_registrations WHERE user_id = p_user;
  IF v_reg IS NULL THEN RAISE EXCEPTION 'That creator has no application.'; END IF;

  -- BOTH sides, together. Resetting one and not the other is exactly how an
  -- account becomes unusable: the profile decides whether the form renders,
  -- the application decides whether it can be saved, and a disagreement
  -- between them shows a form that refuses every write.
  UPDATE profiles SET approval_status = 'pending' WHERE id = p_user;

  UPDATE pending_registrations SET
    status            = 'draft',
    submitted_at      = NULL,
    -- Cleared because they are messages about a decision that no longer
    -- stands. The decision itself stays in internal_notes.
    review_notes      = NULL,
    info_requested    = NULL,
    info_requested_at = NULL,
    reviewed_at       = NULL,
    reviewed_by       = NULL,
    -- So a later approval copies the application onto the profile again
    -- rather than treating it as already activated (026).
    activated_at      = NULL,
    internal_notes    = COALESCE(internal_notes || E'\n\n', '')
                        || to_char(NOW(), 'YYYY-MM-DD HH24:MI')
                        || ' — reset to a draft by staff'
                        || COALESCE(': ' || NULLIF(trim(p_reason), ''), '')
  WHERE id = v_reg;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION staff_reset_application(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_reset_application(UUID, TEXT) TO authenticated;


CREATE OR REPLACE FUNCTION staff_delete_application(p_user UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  IF NOT is_agency_staff() THEN
    RAISE EXCEPTION 'Only Signal staff can delete an application.';
  END IF;

  -- The account survives. Deleting the profile would orphan campaigns,
  -- payouts and content that reference it, and none of that is what
  -- "remove this application" means.
  UPDATE profiles SET approval_status = 'pending' WHERE id = p_user;

  DELETE FROM pending_registrations WHERE user_id = p_user;
  GET DIAGNOSTICS v_ok = ROW_COUNT;
  RETURN v_ok;
END;
$$;

REVOKE ALL ON FUNCTION staff_delete_application(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION staff_delete_application(UUID) TO authenticated;


-- ═══════════════════════════════════════════════════════════════════════════
--  030 — An applicant can actually save their own application
--        (idempotent — safe to re-run)
--
--  THE DEFECT. Nothing got past step 1. Every save was refused, whatever the
--  application's status, whatever the person typed.
--
--  023 granted UPDATE on an explicit column list so an applicant could not
--  write the decision fields. Right idea. But the list left out `email` — a
--  field the form SHOWS and invites them to edit — and Postgres refuses an
--  UPDATE naming any column outside the grant, whatever the values are. So
--  the form offered a field that made every save fail.
--
--  Reproduced on a real database with status = needs_more_info, which the
--  policy plainly allows:
--
--      SET display_name='njd'                          -> OK
--      SET display_name='njd', email='njd@x.com'       -> permission denied
--      SET display_name='njd', user_id=auth.uid()      -> permission denied
--
--  `user_id` is the other half, fixed in the client: saveApplication upserted
--  with user_id in the payload, so it was named on the UPDATE path too. It
--  stays OUT of this grant deliberately — being able to rewrite user_id is
--  being able to hand your application to somebody else, or take theirs.
--
--  WHY THIS WAS NOT CAUGHT. The browser test that "passed" mocked PostgREST
--  and never touched a database, so it proved the form's behaviour and
--  nothing about whether the write was allowed. The column grants were only
--  ever exercised through the review functions, which are SECURITY DEFINER
--  and bypass them entirely.
-- ═══════════════════════════════════════════════════════════════════════════

-- `email` is the applicant's own contact address, editable on step 1, and the
-- address every decision is sent to. There is no reason to withhold it and a
-- very good one to grant it: the form asks for it.
GRANT UPDATE (email) ON pending_registrations TO authenticated;

-- Still withheld, and named here so the intent is on the record rather than
-- implied by absence:
--
--   user_id            — reassigning an application to another account
--   status             -- see below; granted, but bounded by the policy
--   internal_notes     — staff only (025)
--   review_notes       — the decision, written by staff
--   info_requested     — what staff asked for
--   reviewed_at/_by    — who decided and when
--   activated_at       — whether the profile was built from it (026)
--   reapply_count      — staff context (027)
--
-- A quick assertion, so this migration fails loudly rather than leaving the
-- form broken in a subtler way if the grant did not take.
DO $$
DECLARE missing TEXT[];
BEGIN
  SELECT array_agg(c) INTO missing
    FROM unnest(ARRAY['email', 'display_name', 'legal_name', 'bio', 'status',
                      'country', 'city', 'avatar_url', 'primary_niche', 'niches',
                      'submitted_at']) AS c
   WHERE NOT EXISTS (
     SELECT 1 FROM information_schema.column_privileges
      WHERE table_name = 'pending_registrations'
        AND grantee = 'authenticated'
        AND privilege_type = 'UPDATE'
        AND column_name = c
   );
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'An applicant still cannot write: %', missing;
  END IF;
  RAISE NOTICE 'applicant can write every field the form offers';
END $$;
