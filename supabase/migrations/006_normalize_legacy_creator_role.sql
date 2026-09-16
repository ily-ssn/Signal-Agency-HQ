-- Older hosted profiles used "influencer" for the creator role.
-- Preserve approval and all other profile fields; never grant a staff role.
UPDATE public.profiles SET role = 'creator' WHERE role::text = 'influencer';
