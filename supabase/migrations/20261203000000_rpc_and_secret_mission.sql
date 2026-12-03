-- Update 2: Secret Mission tables, and RPC functions so the site's API routes can run with the
-- public (anon) key. Every function checks its inputs itself; host-only functions check host_secret.
-- Tables stay closed to anon (RLS on, no policies): the functions are the only way in.

-- ---------- Secret Mission ----------
alter table players add column if not exists codename text check (codename is null or char_length(codename) <= 40);

create table if not exists assignments (
  id bigserial primary key,
  room_id uuid not null references rooms(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  mission_n int not null check (mission_n between 1 and 500),
  status text not null check (status in ('active', 'done', 'skipped', 'caught')),
  created_at timestamptz not null default now()
);
create index if not exists assignments_room_idx on assignments (room_id);
create index if not exists assignments_player_idx on assignments (player_id);
alter table assignments enable row level security;

-- ---------- Rooms ----------
create or replace function tt_create_room(p_code text, p_game text, p_secret text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_exp timestamptz;
begin
  if char_length(coalesce(p_secret, '')) < 24 then raise exception 'bad secret'; end if;
  delete from rooms where code = p_code and expires_at < now();
  insert into rooms (code, game_slug, host_secret) values (p_code, p_game, p_secret) returning expires_at into v_exp;
  return v_exp;
end $$;

create or replace function tt_get_room(p_code text)
returns table (code text, game_slug text, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.code, r.game_slug, r.expires_at from rooms r where r.code = p_code and r.expires_at > now();
$$;

create or replace function tt_get_state(p_code text, p_secret text)
returns jsonb language sql stable security definer set search_path = public as $$
  select r.state from rooms r
  where r.code = p_code and r.expires_at > now() and r.host_secret = p_secret and char_length(p_secret) >= 24;
$$;

-- Saves the host's state. For Secret Mission, `p_sync` carries the leaderboard and the missions
-- dealt so far: {"agents":[{"id","codename","score"}], "assignments":[{"player_id","mission_n","status"}]}.
create or replace function tt_put_state(p_code text, p_secret text, p_state jsonb, p_sync jsonb default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_room rooms%rowtype;
begin
  if octet_length(p_state::text) > 200000 or octet_length(coalesce(p_sync::text, '')) > 200000 then return false; end if;
  select * into v_room from rooms where code = p_code and expires_at > now();
  if not found or char_length(p_secret) < 24 or v_room.host_secret <> p_secret then return false; end if;
  update rooms set state = p_state where id = v_room.id;
  if p_sync is not null and v_room.game_slug = 'secret-mission' then
    update players p set codename = left(a->>'codename', 40), score = coalesce((a->>'score')::int, 0)
      from jsonb_array_elements(coalesce(p_sync->'agents', '[]'::jsonb)) a
      where p.room_id = v_room.id and p.id::text = a->>'id';
    delete from assignments where room_id = v_room.id;
    insert into assignments (room_id, player_id, mission_n, status)
      select v_room.id, p.id, (x->>'mission_n')::int, x->>'status'
      from jsonb_array_elements(coalesce(p_sync->'assignments', '[]'::jsonb)) x
      join players p on p.id::text = x->>'player_id' and p.room_id = v_room.id
      where x->>'status' in ('active', 'done', 'skipped', 'caught')
      limit 2000;
  end if;
  return true;
end $$;

-- Join, or rejoin with the same (case-insensitive) name. Null when the room is gone or full.
create or replace function tt_join_player(p_code text, p_name text, p_avatar text)
returns table (id uuid, name text, avatar text)
language plpgsql security definer set search_path = public as $$
declare v_room uuid; v_p players%rowtype;
begin
  if char_length(coalesce(p_avatar, '')) not between 1 and 24 then raise exception 'bad avatar'; end if;
  select r.id into v_room from rooms r where r.code = p_code and r.expires_at > now();
  if v_room is null then return; end if;
  select * into v_p from players pl where pl.room_id = v_room and lower(pl.name) = lower(p_name);
  if found then
    if v_p.avatar <> p_avatar then update players set avatar = p_avatar where players.id = v_p.id; end if;
    return query select v_p.id, v_p.name, p_avatar;
    return;
  end if;
  if (select count(*) from players pl where pl.room_id = v_room) >= 30 then return; end if;
  return query insert into players (room_id, name, avatar) values (v_room, p_name, p_avatar)
    returning players.id, players.name, players.avatar;
end $$;

-- ---------- Unlock codes ----------
-- Returns the game slug, '*' for everything, or null for an unknown code.
create or replace function tt_lookup_code(p_code text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(u.game_slug, '*') from unlock_codes u where u.code = p_code;
$$;

-- ---------- Analytics ----------
create or replace function tt_record_play(p_game text, p_players int, p_unlocked boolean, p_duration int)
returns void language sql security definer set search_path = public as $$
  insert into plays (game_slug, mode, players, unlocked, duration_s)
  select p_game, case when p_players > 0 then 'phones' else 'solo' end,
         greatest(0, least(50, p_players)), p_unlocked, greatest(0, least(21600, p_duration))
  where exists (select 1 from games g where g.slug = p_game);
$$;

revoke all on function tt_create_room(text, text, text) from public;
revoke all on function tt_get_room(text) from public;
revoke all on function tt_get_state(text, text) from public;
revoke all on function tt_put_state(text, text, jsonb, jsonb) from public;
revoke all on function tt_join_player(text, text, text) from public;
revoke all on function tt_lookup_code(text) from public;
revoke all on function tt_record_play(text, int, boolean, int) from public;
grant execute on function tt_create_room(text, text, text) to anon, authenticated, service_role;
grant execute on function tt_get_room(text) to anon, authenticated, service_role;
grant execute on function tt_get_state(text, text) to anon, authenticated, service_role;
grant execute on function tt_put_state(text, text, jsonb, jsonb) to anon, authenticated, service_role;
grant execute on function tt_join_player(text, text, text) to anon, authenticated, service_role;
grant execute on function tt_lookup_code(text) to anon, authenticated, service_role;
grant execute on function tt_record_play(text, int, boolean, int) to anon, authenticated, service_role;
-- Room cleanup only removes expired rooms, so the scheduled function can call it with the anon key.
grant execute on function delete_expired_rooms() to anon, service_role;
