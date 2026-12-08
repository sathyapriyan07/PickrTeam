-- Incremental Migration 011: Tournaments, Tournament Teams, and Player Recent Tournament Stats
-- Run this in your Supabase SQL Editor

create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 100),
  short_code text not null check (char_length(trim(short_code)) between 2 and 20),
  format text not null check (format in ('T20', 'T20I', 'ODI', 'TEST', 'T10')),
  season text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tournament_teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 80),
  short_code text not null check (char_length(trim(short_code)) between 1 and 10),
  color_hex text not null default '#007AFF' check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, short_code)
);

create table if not exists public.player_tournaments (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  format text not null check (format in ('T20', 'T20I', 'ODI', 'TEST', 'T10')),
  innings integer not null default 0 check (innings >= 0),
  runs integer not null default 0 check (runs >= 0),
  strike_rate numeric(6,2) not null default 0 check (strike_rate >= 0),
  avg numeric(6,2) not null default 0 check (avg >= 0),
  fours integer not null default 0 check (fours >= 0),
  sixes integer not null default 0 check (sixes >= 0),
  fifties integer not null default 0 check (fifties >= 0),
  hundreds integer not null default 0 check (hundreds >= 0),
  not_outs integer not null default 0 check (not_outs >= 0),
  highest text not null default '0',
  wickets integer not null default 0 check (wickets >= 0),
  bowling_avg numeric(6,2) not null default 0 check (bowling_avg >= 0),
  best_bowling text not null default '0/0',
  economy numeric(5,2) not null default 0 check (economy >= 0),
  bowling_strike_rate numeric(6,2) not null default 0 check (bowling_strike_rate >= 0),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (player_id, tournament_id)
);

create table if not exists public.player_tournament_performances (
  id uuid primary key default gen_random_uuid(),
  player_tournament_id uuid not null references public.player_tournaments(id) on delete cascade,
  tournament_team_id uuid not null references public.tournament_teams(id) on delete cascade,
  batting_figure text not null default '',
  bowling_figure text not null default '',
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tournaments_format on public.tournaments(format);
create index if not exists idx_tournaments_active on public.tournaments(is_active);
create index if not exists idx_tournament_teams_tournament_id on public.tournament_teams(tournament_id);
create index if not exists idx_player_tournaments_player_id on public.player_tournaments(player_id);
create index if not exists idx_player_tournaments_tournament_id on public.player_tournaments(tournament_id);
create index if not exists idx_player_tournament_perfs_pt_id on public.player_tournament_performances(player_tournament_id);
create index if not exists idx_player_tournament_perfs_team_id on public.player_tournament_performances(tournament_team_id);

drop trigger if exists trg_tournaments_updated_at on public.tournaments;
create trigger trg_tournaments_updated_at
  before update on public.tournaments
  for each row execute function public.set_updated_at();

drop trigger if exists trg_tournament_teams_updated_at on public.tournament_teams;
create trigger trg_tournament_teams_updated_at
  before update on public.tournament_teams
  for each row execute function public.set_updated_at();

drop trigger if exists trg_player_tournaments_updated_at on public.player_tournaments;
create trigger trg_player_tournaments_updated_at
  before update on public.player_tournaments
  for each row execute function public.set_updated_at();

drop trigger if exists trg_player_tournament_performances_updated_at on public.player_tournament_performances;
create trigger trg_player_tournament_performances_updated_at
  before update on public.player_tournament_performances
  for each row execute function public.set_updated_at();

alter table public.tournaments enable row level security;
alter table public.tournament_teams enable row level security;
alter table public.player_tournaments enable row level security;
alter table public.player_tournament_performances enable row level security;

-- TOURNAMENTS: Public read, Admin write
drop policy if exists "tournaments_select_all" on public.tournaments;
create policy "tournaments_select_all"
  on public.tournaments for select
  using (true);

drop policy if exists "tournaments_admin_insert" on public.tournaments;
create policy "tournaments_admin_insert"
  on public.tournaments for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "tournaments_admin_update" on public.tournaments;
create policy "tournaments_admin_update"
  on public.tournaments for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "tournaments_admin_delete" on public.tournaments;
create policy "tournaments_admin_delete"
  on public.tournaments for delete
  to authenticated
  using (public.is_admin());

-- TOURNAMENT TEAMS: Public read, Admin write
drop policy if exists "tournament_teams_select_all" on public.tournament_teams;
create policy "tournament_teams_select_all"
  on public.tournament_teams for select
  using (true);

drop policy if exists "tournament_teams_admin_insert" on public.tournament_teams;
create policy "tournament_teams_admin_insert"
  on public.tournament_teams for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "tournament_teams_admin_update" on public.tournament_teams;
create policy "tournament_teams_admin_update"
  on public.tournament_teams for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "tournament_teams_admin_delete" on public.tournament_teams;
create policy "tournament_teams_admin_delete"
  on public.tournament_teams for delete
  to authenticated
  using (public.is_admin());

-- PLAYER TOURNAMENTS: Public read, Admin write
drop policy if exists "player_tournaments_select_all" on public.player_tournaments;
create policy "player_tournaments_select_all"
  on public.player_tournaments for select
  using (true);

drop policy if exists "player_tournaments_admin_insert" on public.player_tournaments;
create policy "player_tournaments_admin_insert"
  on public.player_tournaments for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "player_tournaments_admin_update" on public.player_tournaments;
create policy "player_tournaments_admin_update"
  on public.player_tournaments for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "player_tournaments_admin_delete" on public.player_tournaments;
create policy "player_tournaments_admin_delete"
  on public.player_tournaments for delete
  to authenticated
  using (public.is_admin());

-- PLAYER TOURNAMENT PERFORMANCES: Public read, Admin write
drop policy if exists "player_tournament_performances_select_all" on public.player_tournament_performances;
create policy "player_tournament_performances_select_all"
  on public.player_tournament_performances for select
  using (true);

drop policy if exists "player_tournament_performances_admin_insert" on public.player_tournament_performances;
create policy "player_tournament_performances_admin_insert"
  on public.player_tournament_performances for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "player_tournament_performances_admin_update" on public.player_tournament_performances;
create policy "player_tournament_performances_admin_update"
  on public.player_tournament_performances for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "player_tournament_performances_admin_delete" on public.player_tournament_performances;
create policy "player_tournament_performances_admin_delete"
  on public.player_tournament_performances for delete
  to authenticated
  using (public.is_admin());

grant select on public.tournaments to anon, authenticated;
grant insert, update, delete on public.tournaments to authenticated;

grant select on public.tournament_teams to anon, authenticated;
grant insert, update, delete on public.tournament_teams to authenticated;

grant select on public.player_tournaments to anon, authenticated;
grant insert, update, delete on public.player_tournaments to authenticated;

grant select on public.player_tournament_performances to anon, authenticated;
grant insert, update, delete on public.player_tournament_performances to authenticated;
