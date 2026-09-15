-- Phase 1: database authorization hardening. Apply after migrations 001-004.
-- PostgreSQL 15+ is required for security_invoker views.
BEGIN;

-- Roles and approval are assigned by trusted administration, never signup metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  INSERT INTO public.profiles (id, username, full_name, email, role, approval_status)
  VALUES (
    NEW.id, 'creator_' || replace(NEW.id::text, '-', ''),
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
             NULLIF(NEW.raw_user_meta_data->>'name', ''), 'Signal User'),
    NEW.email, 'creator', 'pending'
  ) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_approved_user()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles
                 WHERE id = auth.uid() AND approval_status = 'approved');
$$;
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.profiles.role%TYPE LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT role FROM public.profiles
  WHERE id = auth.uid() AND approval_status = 'approved';
$$;
CREATE OR REPLACE FUNCTION public.is_agency_staff()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT COALESCE(public.current_user_role() IN ('owner', 'admin', 'ops'), false);
$$;
ALTER FUNCTION public.is_manager_of(uuid) SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.notify_creator_approved() SET search_path = pg_catalog, public, pg_temp;
REVOKE ALL ON FUNCTION public.is_approved_user(), public.current_user_role(),
  public.is_agency_staff(), public.is_manager_of(uuid), public.notify_creator_approved()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_approved_user(), public.current_user_role(),
  public.is_agency_staff(), public.is_manager_of(uuid) TO authenticated, service_role;

-- Remove table AND any pre-existing column write grants before the allowlist.
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM PUBLIC, anon, authenticated;
DO $$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(attname), ', ') INTO cols FROM pg_attribute
  WHERE attrelid = 'public.profiles'::regclass AND attnum > 0 AND NOT attisdropped;
  EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON public.profiles FROM PUBLIC, anon, authenticated', cols, cols);
END;
$$;
GRANT UPDATE (username, full_name, avatar_url, bio, location, niche,
  instagram_handle, tiktok_handle, youtube_handle,
  instagram_followers, tiktok_followers, youtube_subscribers,
  engagement_rate, last_active) ON public.profiles TO authenticated;
-- Normalize legacy policies too: permissive and recursive profile policies
-- from manually deployed schemas must not bypass caller isolation.
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies
    WHERE schemaname='public' AND tablename='profiles' LOOP
    EXECUTE format('DROP POLICY %I ON public.profiles', p.policyname);
  END LOOP;
END;
$$;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles: own read" ON public.profiles FOR SELECT TO authenticated USING (id=auth.uid());
CREATE POLICY "profiles: staff read all" ON public.profiles FOR SELECT TO authenticated USING (public.is_agency_staff());
CREATE POLICY "profiles: own update" ON public.profiles FOR UPDATE TO authenticated
  USING (id=auth.uid()) WITH CHECK (id=auth.uid());
CREATE POLICY "profiles: admin update any" ON public.profiles FOR UPDATE TO authenticated
  USING (public.current_user_role() IN ('owner','admin'))
  WITH CHECK (public.current_user_role() IN ('owner','admin'));
-- Only trusted SQL/service-role administration may assign roles or protected fields.

-- A pending/rejected session must not inherit application access.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'brands','deals','deal_creators','briefs','content_approvals','notifications',
    'comms_messages','training_programs','training_modules','training_lessons',
    'creator_training_progress','creator_lesson_completions','assignments',
    'opportunities','opportunity_interests','xp_events','resources','growth_data',
    'influencers','files','messages','tasks'
  ] LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "approved session required" ON public.%I', t);
    EXECUTE format('CREATE POLICY "approved session required" ON public.%I AS RESTRICTIVE
      FOR ALL TO authenticated USING (public.is_approved_user())
      WITH CHECK (public.is_approved_user())', t);
  END LOOP;
END;
$$;

-- Restore missing tracked views with caller permissions from creation.
CREATE OR REPLACE VIEW public.creator_roster WITH (security_invoker = true) AS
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

CREATE OR REPLACE VIEW public.pipeline_summary WITH (security_invoker = true) AS
SELECT
  d.id, d.title, d.brand_name, d.stage, d.deal_value, d.creator_payout,
  d.platform, d.deadline, d.created_at, d.updated_at,
  ARRAY_AGG(p.full_name)    AS creator_names,
  ARRAY_AGG(dc.creator_id)  AS creator_ids
FROM deals d
JOIN deal_creators dc ON dc.deal_id = d.id
JOIN profiles p       ON p.id = dc.creator_id
GROUP BY d.id;

CREATE OR REPLACE VIEW public.unread_notification_counts WITH (security_invoker = true) AS
SELECT user_id, COUNT(*) AS unread_count
FROM notifications
WHERE is_read = FALSE
GROUP BY user_id;


REVOKE ALL ON public.creator_roster, public.pipeline_summary,
  public.unread_notification_counts FROM PUBLIC, anon;
GRANT SELECT ON public.creator_roster, public.pipeline_summary,
  public.unread_notification_counts TO authenticated;

-- Invite records are private; redemption and registration are a single transaction.
CREATE TABLE IF NOT EXISTS public.invite_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  is_used boolean NOT NULL DEFAULT false,
  used_by_email text,
  used_at timestamptz,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE public.invite_codes ADD COLUMN IF NOT EXISTS used_by uuid
  REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.invite_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.invite_codes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.invite_codes TO service_role;
-- Known repository examples are not secrets and must never admit new applicants.
UPDATE public.invite_codes SET is_used = true, used_at = COALESCE(used_at, now())
WHERE code IN ('SIGNAL-2026-ALPHA','SIGNAL-2026-BETA',
  'SIGNAL-CREATOR-01','SIGNAL-CREATOR-02','SIGNAL-CREATOR-03',
  'SIGNAL-CREATOR-04','SIGNAL-CREATOR-05','SIGNAL-VIP-ACCESS',
  'SIGNAL-LAUNCH-01','SIGNAL-LAUNCH-02') AND NOT is_used;
REVOKE INSERT, UPDATE, DELETE ON public.pending_registrations FROM PUBLIC, anon, authenticated;
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT tablename,policyname FROM pg_policies
    WHERE schemaname='public' AND tablename IN ('pending_registrations','invite_codes') LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname,p.tablename);
  END LOOP;
END;
$$;
CREATE POLICY "reg: own read" ON public.pending_registrations FOR SELECT TO authenticated
  USING (user_id=auth.uid());
CREATE POLICY "reg: admin read" ON public.pending_registrations FOR SELECT TO authenticated
  USING (public.is_agency_staff());

CREATE OR REPLACE FUNCTION public.complete_registration(
  invite_code text, full_name text, primary_platform text, social_handle text, niche text DEFAULT NULL
) RETURNS public.profiles LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  uid uuid := auth.uid();
  account auth.users;
  profile public.profiles;
  invitation public.invite_codes;
  clean_handle text := ltrim(btrim(social_handle), '@');
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT * INTO account FROM auth.users WHERE id = uid;
  IF account.id IS NULL OR account.email IS NULL OR account.email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Confirmed email required' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(COALESCE(full_name, ''))) NOT BETWEEN 2 AND 200
     OR primary_platform IS NULL OR primary_platform NOT IN ('Instagram','TikTok','YouTube')
     OR length(COALESCE(clean_handle, '')) NOT BETWEEN 2 AND 200
     OR length(COALESCE(niche, '')) > 200 THEN
    RAISE EXCEPTION 'Invalid registration details' USING ERRCODE = '22023';
  END IF;
  -- Lock the applicant before the invite so concurrent retries cannot redeem twice.
  SELECT * INTO profile FROM public.profiles WHERE id = uid FOR UPDATE;
  IF profile.id IS NULL OR profile.role <> 'creator' OR profile.approval_status <> 'pending' THEN
    RAISE EXCEPTION 'Registration is not available for this account' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO invitation FROM public.invite_codes
    WHERE code = upper(btrim(invite_code)) FOR UPDATE;
  IF invitation.id IS NULL OR (invitation.is_used AND invitation.used_by IS DISTINCT FROM uid) THEN
    RAISE EXCEPTION 'Invalid or already used invite code' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.invite_codes WHERE used_by = uid AND id <> invitation.id) THEN
    RAISE EXCEPTION 'This account has already redeemed an invite' USING ERRCODE = '22023';
  END IF;
  UPDATE public.invite_codes SET is_used = true, used_by = uid,
    used_by_email = account.email, used_at = COALESCE(used_at, now())
    WHERE id = invitation.id;
  UPDATE public.profiles SET
    full_name = btrim(complete_registration.full_name), email = account.email,
    instagram_handle = CASE WHEN primary_platform = 'Instagram' THEN clean_handle END,
    tiktok_handle = CASE WHEN primary_platform = 'TikTok' THEN clean_handle END,
    youtube_handle = CASE WHEN primary_platform = 'YouTube' THEN clean_handle END,
    niche = NULLIF(btrim(complete_registration.niche), '')
    WHERE id = uid RETURNING * INTO profile;
  INSERT INTO public.pending_registrations
    (user_id,email,full_name,instagram_handle,tiktok_handle,youtube_handle,
     primary_platform,oauth_provider,status)
  VALUES
    (uid,account.email,profile.full_name,profile.instagram_handle,profile.tiktok_handle,
     profile.youtube_handle,primary_platform,
     CASE WHEN account.raw_app_meta_data->>'provider' = 'google' THEN 'google' ELSE 'email' END,'pending')
  ON CONFLICT (user_id) DO UPDATE SET
    email = EXCLUDED.email, full_name = EXCLUDED.full_name,
    instagram_handle = EXCLUDED.instagram_handle, tiktok_handle = EXCLUDED.tiktok_handle,
    youtube_handle = EXCLUDED.youtube_handle, primary_platform = EXCLUDED.primary_platform;
  RETURN profile;
END;
$$;
REVOKE ALL ON FUNCTION public.complete_registration(text,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_registration(text,text,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_registration(
  target_user_id uuid, decision text, notes text DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.current_user_role() IN ('owner','admin'), false)
     OR target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Approved owner/admin required' USING ERRCODE = '42501';
  END IF;
  IF decision IS NULL OR decision NOT IN ('approved','rejected') THEN
    RAISE EXCEPTION 'Invalid review decision' USING ERRCODE = '22023';
  END IF;
  UPDATE public.profiles SET approval_status = decision,
    approved_at = CASE WHEN decision = 'approved' THEN now() ELSE NULL END,
    approved_by = CASE WHEN decision = 'approved' THEN auth.uid() ELSE NULL END
  WHERE id = target_user_id AND role = 'creator';
  IF NOT FOUND THEN RAISE EXCEPTION 'Creator not found' USING ERRCODE = '22023'; END IF;
  UPDATE public.pending_registrations SET status = decision, reviewed_at = now(),
    reviewed_by = auth.uid(), review_notes = notes
    WHERE user_id = target_user_id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.review_registration(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_registration(uuid,text,text) TO authenticated;

COMMIT;
