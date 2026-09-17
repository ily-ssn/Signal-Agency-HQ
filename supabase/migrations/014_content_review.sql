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
