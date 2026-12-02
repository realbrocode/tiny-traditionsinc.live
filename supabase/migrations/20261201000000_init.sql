-- Tiny Traditions LIVE: initial schema.
-- All game traffic goes through Next.js route handlers using the service-role key,
-- so the anon role gets no direct table access. RLS is on everywhere as a backstop.

create extension if not exists pgcrypto;

create table games (
  slug text primary key,
  title text not null,
  season text not null default 'christmas',
  content jsonb not null default '{}',
  demo_limits jsonb,
  is_active boolean not null default true
);

create table unlock_codes (
  code text primary key,
  game_slug text references games(slug),      -- null = all games (party box)
  etsy_listing_url text,
  created_at timestamptz not null default now()
);

create table rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (code ~ '^[A-HJ-NP-Z]{4}$'),  -- 4 letters, no I/O
  game_slug text not null references games(slug),
  state jsonb not null default '{}',          -- authoritative game state (host resume)
  host_secret text not null,                  -- only the host may change state
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours'
);
create index rooms_expires_at_idx on rooms (expires_at);

create table players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  avatar text not null,
  score int not null default 0,
  joined_at timestamptz not null default now()
);
-- Rejoining with the same name (any case) maps back to the same player.
create unique index players_room_name_idx on players (room_id, lower(name));

create table events (                         -- votes, buzzes, answers
  id bigserial primary key,
  room_id uuid not null references rooms(id) on delete cascade,
  player_id uuid references players(id) on delete cascade,
  type text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);
create index events_room_idx on events (room_id, created_at);

create table custom_content (                 -- host-saved personalization (studio)
  id uuid primary key default gen_random_uuid(),
  owner uuid references auth.users on delete cascade,
  game_slug text references games(slug),
  title text,
  content jsonb,
  created_at timestamptz not null default now()
);

create table plays (                          -- privacy-light analytics: no IPs, no names
  id bigserial primary key,
  game_slug text,
  mode text check (mode in ('solo', 'phones')),
  players int,
  unlocked boolean,
  duration_s int,
  created_at timestamptz not null default now()
);

-- ---------- Row-level security ----------
alter table games          enable row level security;
alter table unlock_codes   enable row level security;
alter table rooms          enable row level security;
alter table players        enable row level security;
alter table events         enable row level security;
alter table custom_content enable row level security;
alter table plays          enable row level security;

-- Game catalogue is public.
create policy "games are readable" on games for select using (is_active);

-- unlock_codes: no policies. Validated server-side only (service role).
-- rooms: no anon policies. host_secret must never leave the server; state is
--        changed only by /api/rooms/[code]/state after checking x-host-secret.
-- players / events: inserted through /api/rooms/[code]/players (server checks the
--        room exists and is not expired). No direct anon access.

-- Signed-in hosts can manage their own saved content.
create policy "own content: read"   on custom_content for select using (auth.uid() = owner);
create policy "own content: insert" on custom_content for insert with check (auth.uid() = owner);
create policy "own content: update" on custom_content for update using (auth.uid() = owner);
create policy "own content: delete" on custom_content for delete using (auth.uid() = owner);

-- plays: insert-only from the server; nobody reads it through the API.

-- ---------- Realtime ----------
-- Rooms use Realtime *broadcast* and *presence* on channel `room:<CODE>` (no table
-- replication needed). If you enable "private channels only" in the dashboard, add
-- policies on realtime.messages; the default public channels work as-is.

-- ---------- Housekeeping ----------
create or replace function delete_expired_rooms() returns int
language sql security definer set search_path = public as $$
  with gone as (delete from rooms where expires_at < now() returning 1)
  select count(*)::int from gone;
$$;
revoke all on function delete_expired_rooms() from public, anon, authenticated;
