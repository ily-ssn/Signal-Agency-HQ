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

-- ── Normalise enum columns that exist as TEXT ───────────────────────────────
--
-- CREATE TABLE IF NOT EXISTS IS A SILENT NO-OP ON A TABLE THAT ALREADY EXISTS
-- WITH A DIFFERENT SHAPE. A `profiles` table predating this migration keeps
-- its own column types, so `role` stays TEXT while everything downstream is
-- written against the user_role enum:
--
--     ERROR: 42P13: return type mismatch in function declared to return
--            user_role.  Actual return type is text.
--            CONTEXT: SQL function "current_user_role"
--
-- current_user_role() is declared RETURNS user_role over a body of
-- `SELECT role FROM profiles`. Where that column is text the declaration and
-- the body disagree, the function cannot be created, and the whole migration
-- aborts inside the SQL Editor's single transaction.
--
-- This converts the column's declared TYPE. The values are untouched. A value
-- that is not a valid label for its enum stops the migration with that value
-- named, rather than being coerced into something else — losing somebody's
-- role quietly is worse than failing loudly.

DO $$
DECLARE
  spec RECORD; actual TEXT; bad TEXT;
BEGIN
  FOR spec IN
    SELECT * FROM (VALUES
      ('profiles','role','user_role'),
      ('profiles','tier','creator_tier'),
      ('profiles','level','xp_level'),
      ('brands','relationship_status','relationship_status'),
      ('deals','stage','deal_stage'),
      ('deals','platform','deal_platform'),
      ('briefs','status','brief_status'),
      ('content_approvals','status','content_status'),
      ('notifications','type','notif_type'),
      ('notifications','priority','priority_level'),
      ('training_programs','tier','creator_tier'),
      ('training_lessons','type','lesson_type'),
      ('assignments','status','assignment_status'),
      ('opportunities','platform','deal_platform')
    ) AS t(tbl, col, enum_name)
  LOOP
    IF to_regclass('public.' || spec.tbl) IS NULL THEN CONTINUE; END IF;

    SELECT data_type INTO actual FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = spec.tbl AND column_name = spec.col;

    -- Absent, or already the enum ('USER-DEFINED'): nothing to do.
    IF actual IS NULL OR actual = 'USER-DEFINED' THEN CONTINUE; END IF;

    EXECUTE format(
      'SELECT string_agg(DISTINCT %I::text, '', '') FROM %I WHERE %I IS NOT NULL
         AND %I::text NOT IN (SELECT enumlabel FROM pg_enum e
                              JOIN pg_type ty ON ty.oid = e.enumtypid WHERE ty.typname = %L)',
      spec.col, spec.tbl, spec.col, spec.col, spec.enum_name) INTO bad;

    IF bad IS NOT NULL THEN
      RAISE EXCEPTION '%.% holds values that are not valid %: %. Fix those rows, then re-run.',
        spec.tbl, spec.col, spec.enum_name, bad;
    END IF;

    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I DROP DEFAULT', spec.tbl, spec.col);
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE %I USING %I::text::%I',
                   spec.tbl, spec.col, spec.enum_name, spec.col, spec.enum_name);
    RAISE NOTICE '001: converted %.% from % to %', spec.tbl, spec.col, actual, spec.enum_name;
  END LOOP;
END $$;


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

CREATE OR REPLACE FUNCTION current_user_role()
RETURNS user_role LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT role FROM profiles WHERE id = auth.uid();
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
