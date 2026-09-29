-- ═══════════════════════════════════════════════════════════════════════════
--  065 — "What's new", 29 September 2026 (once per person, safe to re-run)
--
--  The first product-update notification. One in-app notification (and a
--  push, where a device has allowed them) to every approved creator and every
--  staff member. The dedupe key means running this again never repeats it.
--  Updates like this go out at most once a day — usually weekly.
-- ═══════════════════════════════════════════════════════════════════════════
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT id, role FROM profiles
            WHERE (role = 'creator' AND approval_status = 'approved') OR role IN ('owner', 'admin', 'ops') LOOP
    IF r.role = 'creator' THEN
      PERFORM signal_notify(r.id, 'info', 'What''s new in Signal ✨',
        'Signal now speaks 12 languages, pages open instantly, and there''s a fresh look throughout. New campaigns reach you straight away — turn on notifications in Settings to get them on your phone. Make your media kit yours with your own colours and fonts, and see your day at a glance on Home. Plus lots of fixes, including sending Support messages.',
        'See what''s new', 'home', NULL, 'whats_new:2026-09-29');
    ELSE
      PERFORM signal_notify(r.id, 'info', 'What''s new in Signal ✨',
        'Team chat, live "who''s reviewing what" and typing indicators; a verification checklist for new creators; campaign logos, files, editing and delete; notifications that reach phones; creators alerted when a campaign opens; 12 languages; a fresh look with your day at a glance. Plus fixes to Support replies, the Messages inbox and opportunity pages.',
        'See what''s new', 'overview', NULL, 'whats_new:2026-09-29');
    END IF;
  END LOOP;
END $$;
