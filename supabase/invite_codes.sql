-- Signal Agency — Invite Codes
-- Run this in your Supabase SQL editor to create the invite_codes table and seed initial codes.

create table if not exists invite_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  is_used boolean not null default false,
  used_by_email text,
  used_at timestamptz,
  created_at timestamptz default now()
);

-- Initial invite codes (10 codes)
insert into invite_codes (code) values
  ('SIGNAL-2026-ALPHA'),
  ('SIGNAL-2026-BETA'),
  ('SIGNAL-CREATOR-01'),
  ('SIGNAL-CREATOR-02'),
  ('SIGNAL-CREATOR-03'),
  ('SIGNAL-CREATOR-04'),
  ('SIGNAL-CREATOR-05'),
  ('SIGNAL-VIP-ACCESS'),
  ('SIGNAL-LAUNCH-01'),
  ('SIGNAL-LAUNCH-02')
on conflict (code) do nothing;
