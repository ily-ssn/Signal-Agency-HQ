-- Test fixtures only. Fixed UUIDs so every check can name who it is.
DO $$
DECLARE
  a UUID := '00000000-0000-4000-a000-00000000000a';  -- creator A
  b UUID := '00000000-0000-4000-a000-00000000000b';  -- creator B
  s UUID := '00000000-0000-4000-a000-00000000005f';  -- staff
  d UUID := '00000000-0000-4000-a000-0000000000d1';  -- a deal on A only
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (a, 'creator-a@test.invalid'), (b, 'creator-b@test.invalid'), (s, 'staff@test.invalid')
  ON CONFLICT (id) DO NOTHING;

  UPDATE profiles SET role='creator', approval_status='approved', full_name='Creator A',
    username='creator-a', health_score=91, location='Private A' WHERE id=a;
  UPDATE profiles SET role='creator', approval_status='approved', full_name='Creator B',
    username='creator-b', health_score=42, location='Private B' WHERE id=b;
  UPDATE profiles SET role='admin', approval_status='approved', full_name='Staff'
    WHERE id=s;

  INSERT INTO deals (id, title, brand_name, stage, deal_value)
    VALUES (d, 'A-only deal', 'SecretBrand', 'negotiating', 9999)
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO deal_creators (deal_id, creator_id) VALUES (d, a) ON CONFLICT DO NOTHING;

  INSERT INTO notifications (user_id, title, message, type, is_read) VALUES
    (a, 'n', 'for A', 'info', false), (b, 'n', 'for B', 'info', false);
END $$;
