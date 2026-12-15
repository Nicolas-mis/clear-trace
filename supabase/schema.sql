-- =====================================================================
-- Clear Trace: database schema (PLAN.md task 5)
--
-- How to run: Supabase dashboard -> SQL Editor -> New query -> paste this
-- whole file -> Run. It is safe to run again: it only creates what is
-- missing and re-applies the grants and policies.
-- After this file, also run 002_pairing_rate_limit.sql (Chrome extension).
--
-- Security model
--   * Row Level Security (RLS) is enabled on EVERY table.
--   * Each owner can only see and change their own rows (owner_id = auth.uid()).
--   * Access through the Data API is granted table by table, with the smallest
--     set of privileges the app needs. Nothing is granted to `anon`
--     (logged-out visitors).
--   * The visit log is APPEND-ONLY for users: logged-in users get SELECT and
--     INSERT on `visits`, never UPDATE or DELETE.
--   * Only the server (secret key = service_role) can do more, e.g. the
--     demo-only "Simulate tampering" / "Repair demo" buttons.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. visits: the hash-chained, append-only browsing log
-- ---------------------------------------------------------------------
create table if not exists public.visits (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid()
                references auth.users (id) on delete cascade,
  seq         integer not null check (seq >= 1),        -- 1, 2, 3 ... per owner
  url         text not null,
  domain      text not null,
  title       text not null default '',
  started_at  timestamptz not null,
  duration_s  integer not null check (duration_s >= 0),
  prev_hash   text not null,                             -- 'GENESIS' for seq 1
  hash        text not null check (hash ~ '^[0-9a-f]{64}$'),  -- SHA-256 hex
  created_at  timestamptz not null default now(),
  -- One entry per position in each owner's chain: two appends racing for the
  -- same seq cannot both succeed, so the chain can never fork.
  constraint visits_owner_seq_key unique (owner_id, seq),
  -- Lets flags reference (visit id, owner) so a flag can't point at
  -- someone else's visit.
  constraint visits_id_owner_key unique (id, owner_id)
);

create index if not exists visits_owner_started_idx
  on public.visits (owner_id, started_at desc);


-- ---------------------------------------------------------------------
-- 2. flag_rules: domains or keywords the owner wants flagged
-- ---------------------------------------------------------------------
create table if not exists public.flag_rules (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid()
                references auth.users (id) on delete cascade,
  type        text not null check (type in ('domain', 'keyword')),
  value       text not null check (length(trim(value)) > 0),
  created_at  timestamptz not null default now(),
  constraint flag_rules_id_owner_key unique (id, owner_id)
);

-- No duplicate rules (case-insensitive) per owner.
create unique index if not exists flag_rules_owner_type_value_idx
  on public.flag_rules (owner_id, type, lower(value));


-- ---------------------------------------------------------------------
-- 3. flags: matches between a visit and a rule.
--    Kept OUTSIDE the hashed log, so marking a flag "reviewed" never
--    changes any hashed data.
-- ---------------------------------------------------------------------
create table if not exists public.flags (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid()
                references auth.users (id) on delete cascade,
  visit_id    uuid not null,
  rule_id     uuid not null,
  reviewed    boolean not null default false,
  reviewed_at timestamptz,
  created_at  timestamptz not null default now(),
  -- The visit and the rule must belong to the same owner as the flag.
  constraint flags_visit_fk foreign key (visit_id, owner_id)
    references public.visits (id, owner_id) on delete cascade,
  constraint flags_rule_fk foreign key (rule_id, owner_id)
    references public.flag_rules (id, owner_id) on delete cascade,
  -- A rule flags a given visit at most once.
  constraint flags_visit_rule_key unique (visit_id, rule_id)
);

create index if not exists flags_owner_reviewed_idx
  on public.flags (owner_id, reviewed, created_at desc);


-- ---------------------------------------------------------------------
-- 4. pairing_codes + devices: Chrome extension pairing (Phase 8, optional)
-- ---------------------------------------------------------------------
create table if not exists public.pairing_codes (
  code        text primary key check (code ~ '^[0-9]{6}$'),
  owner_id    uuid not null default auth.uid()
                references auth.users (id) on delete cascade,
  expires_at  timestamptz not null default now() + interval '10 minutes',
  created_at  timestamptz not null default now()
);

create table if not exists public.devices (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references auth.users (id) on delete cascade,
  name         text not null default 'Chrome browser',
  token_hash   text not null unique,  -- SHA-256 of the device token; the token itself is never stored
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz
);


-- ---------------------------------------------------------------------
-- 5. demo_tamper_backups: original values saved by "Simulate tampering"
--    so "Repair demo" can restore them. Server (secret key) only.
-- ---------------------------------------------------------------------
create table if not exists public.demo_tamper_backups (
  visit_id    uuid primary key references public.visits (id) on delete cascade,
  owner_id    uuid not null references auth.users (id) on delete cascade,
  original    jsonb not null,
  created_at  timestamptz not null default now()
);


-- =====================================================================
-- Row Level Security: ON for every table
-- =====================================================================
alter table public.visits              enable row level security;
alter table public.flag_rules          enable row level security;
alter table public.flags               enable row level security;
alter table public.pairing_codes       enable row level security;
alter table public.devices             enable row level security;
alter table public.demo_tamper_backups enable row level security;


-- =====================================================================
-- Data API grants (table privileges). Start from nothing, then grant only
-- what the app needs. RLS policies below then limit WHICH rows.
-- =====================================================================
grant usage on schema public to anon, authenticated, service_role;

revoke all on table
  public.visits, public.flag_rules, public.flags,
  public.pairing_codes, public.devices, public.demo_tamper_backups
from public, anon, authenticated;

-- Logged-in owners (publishable key + user session):
grant select, insert         on table public.visits        to authenticated;  -- append-only
grant select, insert, delete on table public.flag_rules    to authenticated;
grant select, insert         on table public.flags         to authenticated;
grant update (reviewed, reviewed_at)
                             on table public.flags         to authenticated;  -- only the review fields
grant select, insert, delete on table public.pairing_codes to authenticated;
grant select, delete         on table public.devices       to authenticated;
-- demo_tamper_backups: no access for anon/authenticated.

-- Server code using the secret key (service_role; bypasses RLS):
grant all on table
  public.visits, public.flag_rules, public.flags,
  public.pairing_codes, public.devices, public.demo_tamper_backups
to service_role;


-- =====================================================================
-- RLS policies: owners see and change only their own rows.
-- (select auth.uid()) is evaluated once per query, which is faster.
-- =====================================================================

-- visits: read and append own entries. No update/delete policy = append-only.
drop policy if exists "visits: owner can read"   on public.visits;
drop policy if exists "visits: owner can append" on public.visits;
create policy "visits: owner can read" on public.visits
  for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "visits: owner can append" on public.visits
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

-- flag_rules
drop policy if exists "flag_rules: owner can read"   on public.flag_rules;
drop policy if exists "flag_rules: owner can add"    on public.flag_rules;
drop policy if exists "flag_rules: owner can delete" on public.flag_rules;
create policy "flag_rules: owner can read" on public.flag_rules
  for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "flag_rules: owner can add" on public.flag_rules
  for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "flag_rules: owner can delete" on public.flag_rules
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- flags
drop policy if exists "flags: owner can read"   on public.flags;
drop policy if exists "flags: owner can add"    on public.flags;
drop policy if exists "flags: owner can review" on public.flags;
create policy "flags: owner can read" on public.flags
  for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "flags: owner can add" on public.flags
  for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "flags: owner can review" on public.flags
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- pairing_codes
drop policy if exists "pairing_codes: owner can read"   on public.pairing_codes;
drop policy if exists "pairing_codes: owner can create" on public.pairing_codes;
drop policy if exists "pairing_codes: owner can delete" on public.pairing_codes;
create policy "pairing_codes: owner can read" on public.pairing_codes
  for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "pairing_codes: owner can create" on public.pairing_codes
  for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "pairing_codes: owner can delete" on public.pairing_codes
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- devices (created by the server when a code is redeemed)
drop policy if exists "devices: owner can read"   on public.devices;
drop policy if exists "devices: owner can remove" on public.devices;
create policy "devices: owner can read" on public.devices
  for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "devices: owner can remove" on public.devices
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- demo_tamper_backups: no policies on purpose (only service_role can use it).
