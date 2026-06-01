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
