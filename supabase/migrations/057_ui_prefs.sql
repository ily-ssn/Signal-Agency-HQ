-- ═══════════════════════════════════════════════════════════════════════════
--  057 — Your own look (idempotent, additive)
--
--  profiles.ui_prefs: an accent colour and a font for the person's own
--  dashboard. Small, validated here: a #rrggbb colour and a short font id —
--  nothing else can be stored, so it can't be used to inject anything.
-- ═══════════════════════════════════════════════════════════════════════════
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS ui_prefs JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_ui_prefs_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_ui_prefs_check CHECK (
  jsonb_typeof(ui_prefs) = 'object'
  AND (ui_prefs - 'accent' - 'font') = '{}'::jsonb
  AND (NOT ui_prefs ? 'accent' OR jsonb_typeof(ui_prefs->'accent') = 'null' OR (ui_prefs->>'accent') ~ '^#[0-9a-fA-F]{6}$')
  AND (NOT ui_prefs ? 'font' OR jsonb_typeof(ui_prefs->'font') = 'null' OR (ui_prefs->>'font') ~ '^[a-z0-9-]{2,24}$')
);
COMMENT ON COLUMN profiles.ui_prefs IS 'The person''s own dashboard look: {"accent": "#rrggbb", "font": "<id>"}.';
