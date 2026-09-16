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
