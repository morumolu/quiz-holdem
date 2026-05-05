-- Quiz Hold'em Multiplayer — Supabase Migration
-- Run this in your Supabase project's SQL Editor

-- Extension for UUID generation (usually already enabled)
create extension if not exists "pgcrypto";

-- ── Rooms table ──────────────────────────────────────────────────
create table if not exists rooms (
  id          text primary key,                     -- 4-letter code e.g. "ABCD"
  host_id     text not null,                        -- UUID generated client-side
  status      text not null default 'waiting',      -- 'waiting' | 'playing' | 'finished'
  game_state  jsonb,                                -- sanitized G object (no answer, no pre-showdown guesses)
  guesses     jsonb default '{}',                   -- {playerId: guessText} for showdown collection
  setup       jsonb,                                -- {chips, cpuDiff, quizDiff}
  updated_at  timestamptz default now()
);

-- ── Room players table ───────────────────────────────────────────
create table if not exists room_players (
  id          text primary key,                     -- UUID (CPU players use "cpu-" prefix)
  room_id     text references rooms(id) on delete cascade,
  name        text not null,
  seat_index  integer,                              -- assigned at game start, null until then
  is_host     boolean default false,
  joined_at   timestamptz default now()
);

-- ── Auto-update rooms.updated_at when players join ───────────────
create or replace function touch_room_on_player_change()
returns trigger language plpgsql as $$
begin
  update rooms set updated_at = now() where id = new.room_id;
  return new;
end;
$$;

drop trigger if exists room_players_touch on room_players;
create trigger room_players_touch
after insert or update on room_players
for each row execute function touch_room_on_player_change();

-- ── Row Level Security ────────────────────────────────────────────
-- The Supabase anon key is public (in client-side JS), so we need RLS.
-- For this casual game, we use a permissive trust model.

alter table rooms enable row level security;
alter table room_players enable row level security;

-- Rooms: anyone can read, insert, or update (trusted client model)
create policy "rooms_select" on rooms for select using (true);
create policy "rooms_insert" on rooms for insert with check (true);
create policy "rooms_update" on rooms for update using (true);
create policy "rooms_delete" on rooms for delete using (true);

-- Room players: anyone can read, insert, update, delete
create policy "rp_select" on room_players for select using (true);
create policy "rp_insert" on room_players for insert with check (true);
create policy "rp_update" on room_players for update using (true);
create policy "rp_delete" on room_players for delete using (true);

-- ── Enable Realtime ────────────────────────────────────────────────
-- Run in Supabase Dashboard: Database → Replication → Enable on both tables
-- Or via SQL:
alter publication supabase_realtime add table rooms;
alter publication supabase_realtime add table room_players;

-- ── Cleanup job (optional) ─────────────────────────────────────────
-- Delete rooms older than 24 hours to prevent accumulation.
-- You can run this manually or set up a pg_cron job in Supabase.
-- delete from rooms where updated_at < now() - interval '24 hours';
