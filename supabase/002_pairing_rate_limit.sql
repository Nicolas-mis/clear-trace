-- =====================================================================
-- Clear Trace: migration 002 (PLAN.md tasks 25–27, Chrome extension)
--
-- Run ONCE after schema.sql: Supabase dashboard -> SQL Editor -> New query
-- -> paste this whole file -> Run. Safe to run again.
--
-- Adds a small table that records failed pairing-code attempts, so
-- /api/pair can slow down anyone guessing 6-digit codes (max 10 failed
-- tries per IP address per 10 minutes).
-- Only the server (secret key) can use it; RLS is on with no policies.
-- =====================================================================

create table if not exists public.pairing_attempts (
  id          uuid primary key default gen_random_uuid(),
  ip          text not null,
  created_at  timestamptz not null default now()
);

create index if not exists pairing_attempts_ip_created_idx
  on public.pairing_attempts (ip, created_at desc);

alter table public.pairing_attempts enable row level security;

revoke all on table public.pairing_attempts from public, anon, authenticated;
grant all on table public.pairing_attempts to service_role;
