-- ═══════════════════════════════════════════════════════════════════════════
--  064 — Deleting a campaign, safely (idempotent)
--
--  Staff can now delete a campaign from its editor. Deleting cascades to its
--  creators, invitations and files — so once any creator has been SELECTED
--  (work, contracts or money may exist) the database refuses and says to
--  archive it instead. Drafts, test campaigns and ones nobody was chosen for
--  can go.
-- ═══════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION guard_campaign_delete() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF to_regclass('public.campaign_creators') IS NOT NULL AND EXISTS (
       SELECT 1 FROM campaign_creators
        WHERE opportunity_id = OLD.id
          AND state NOT IN ('shortlisted', 'declined_by_brand', 'withdrawn')) THEN
    RAISE EXCEPTION 'This campaign has selected creators, so it can''t be deleted. Archive it instead (Edit campaign → Status → Archived).'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS guard_campaign_delete ON opportunities;
CREATE TRIGGER guard_campaign_delete BEFORE DELETE ON opportunities FOR EACH ROW EXECUTE FUNCTION guard_campaign_delete();
