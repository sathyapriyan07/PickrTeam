-- Incremental Migration 013: Match Data Centre, Bulk Scorecard Importer, Player Identity Matching & Derived Stats Provenance
-- Run this in your Supabase SQL Editor

-- ============================================================================
-- 1. PROVENANCE & EXTENDED STATS COLUMNS ON EXISTING TABLES
-- ============================================================================

alter table public.players
  add column if not exists stats_provenance jsonb not null default '{}'::jsonb,
  add column if not exists manual_stats_baseline jsonb not null default '{}'::jsonb;

alter table public.player_tournaments
  add column if not exists stats_source text not null default 'manual' check (stats_source in ('manual', 'imported', 'merged')),
  add column if not exists matches integer not null default 0 check (matches >= 0),
  add column if not exists overs text not null default '0.0',
  add column if not exists maidens integer not null default 0 check (maidens >= 0),
  add column if not exists runs_conceded integer not null default 0 check (runs_conceded >= 0),
  add column if not exists three_wickets integer not null default 0 check (three_wickets >= 0),
  add column if not exists four_wickets integer not null default 0 check (four_wickets >= 0),
  add column if not exists five_wickets integer not null default 0 check (five_wickets >= 0),
  add column if not exists catches integer not null default 0 check (catches >= 0),
  add column if not exists run_outs integer not null default 0 check (run_outs >= 0),
  add column if not exists stumpings integer not null default 0 check (stumpings >= 0),
  add column if not exists potm_awards integer not null default 0 check (potm_awards >= 0);

-- ============================================================================
-- 2. MATCH DATABASE TABLES
-- ============================================================================

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  external_match_id text,
  data_source text not null default 'manual',
  league_id uuid references public.leagues(id) on delete set null,
  tournament_id uuid references public.tournaments(id) on delete set null,
  season text not null default '',
  series_name text not null default '',
  format text not null check (format in ('T20', 'T20I', 'ODI', 'TEST', 'T10')),
  match_number text not null default '',
  title text not null default '',
  home_team_id uuid references public.teams(id) on delete set null,
  away_team_id uuid references public.teams(id) on delete set null,
  home_tournament_team_id uuid references public.tournament_teams(id) on delete set null,
  away_tournament_team_id uuid references public.tournament_teams(id) on delete set null,
  home_team_name text not null,
  away_team_name text not null,
  venue text not null default '',
  match_date date not null,
  toss_winner text not null default '',
  toss_decision text not null default '',
  match_result text not null default '',
  winning_team text not null default '',
  player_of_match_player_id uuid references public.players(id) on delete set null,
  player_of_match_name text not null default '',
  status text not null default 'Completed' check (status in ('Scheduled', 'Live', 'Completed', 'Abandoned')),
  stats_aggregated boolean not null default false,
  stats_aggregated_at timestamptz,
  raw_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_matches_source_external_id
  on public.matches(data_source, external_match_id)
  where external_match_id is not null and btrim(external_match_id) <> '';

create index if not exists idx_matches_league_id on public.matches(league_id);
create index if not exists idx_matches_tournament_id on public.matches(tournament_id);
create index if not exists idx_matches_season on public.matches(season);
create index if not exists idx_matches_format on public.matches(format);
create index if not exists idx_matches_status on public.matches(status);
create index if not exists idx_matches_date on public.matches(match_date desc);

create table if not exists public.match_innings (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_number integer not null check (innings_number >= 1),
  batting_team_name text not null,
  bowling_team_name text not null,
  total_runs integer not null default 0 check (total_runs >= 0),
  total_wickets integer not null default 0 check (total_wickets >= 0),
  overs text not null default '0.0',
  run_rate numeric(5,2) not null default 0 check (run_rate >= 0),
  target_runs integer,
  declared boolean not null default false,
  super_over boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (match_id, innings_number)
);

create index if not exists idx_match_innings_match_id on public.match_innings(match_id);

create table if not exists public.match_batting (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  player_id uuid references public.players(id) on delete set null,
  player_name text not null,
  batting_position integer not null default 1 check (batting_position >= 1),
  dismissal_text text not null default 'not out',
  dismissal_kind text not null default 'not out',
  bowler_player_id uuid references public.players(id) on delete set null,
  bowler_name text not null default '',
  fielder_player_id uuid references public.players(id) on delete set null,
  fielder_name text not null default '',
  runs integer not null default 0 check (runs >= 0),
  balls integer not null default 0 check (balls >= 0),
  fours integer not null default 0 check (fours >= 0),
  sixes integer not null default 0 check (sixes >= 0),
  strike_rate numeric(6,2) not null default 0 check (strike_rate >= 0),
  is_not_out boolean not null default false,
  did_not_bat boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_match_batting_match_id on public.match_batting(match_id);
create index if not exists idx_match_batting_innings_id on public.match_batting(innings_id);
create index if not exists idx_match_batting_player_id on public.match_batting(player_id);

create table if not exists public.match_bowling (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  player_id uuid references public.players(id) on delete set null,
  player_name text not null,
  bowling_order integer not null default 1 check (bowling_order >= 1),
  overs text not null default '0.0',
  balls_bowled integer not null default 0 check (balls_bowled >= 0),
  maidens integer not null default 0 check (maidens >= 0),
  runs_conceded integer not null default 0 check (runs_conceded >= 0),
  wickets integer not null default 0 check (wickets >= 0),
  economy numeric(5,2) not null default 0 check (economy >= 0),
  wides integer not null default 0 check (wides >= 0),
  no_balls integer not null default 0 check (no_balls >= 0),
  dots integer not null default 0 check (dots >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_match_bowling_match_id on public.match_bowling(match_id);
create index if not exists idx_match_bowling_innings_id on public.match_bowling(innings_id);
create index if not exists idx_match_bowling_player_id on public.match_bowling(player_id);

create table if not exists public.match_extras (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade unique,
  byes integer not null default 0 check (byes >= 0),
  leg_byes integer not null default 0 check (leg_byes >= 0),
  wides integer not null default 0 check (wides >= 0),
  no_balls integer not null default 0 check (no_balls >= 0),
  penalty integer not null default 0 check (penalty >= 0),
  total_extras integer not null default 0 check (total_extras >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_match_extras_match_id on public.match_extras(match_id);

create table if not exists public.match_fall_of_wickets (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  wicket_number integer not null check (wicket_number >= 1),
  score integer not null default 0 check (score >= 0),
  overs text not null default '0.0',
  out_player_id uuid references public.players(id) on delete set null,
  out_player_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_match_fow_match_id on public.match_fall_of_wickets(match_id);
create index if not exists idx_match_fow_innings_id on public.match_fall_of_wickets(innings_id);

create table if not exists public.match_partnerships (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  wicket_number integer not null check (wicket_number >= 1),
  batter1_player_id uuid references public.players(id) on delete set null,
  batter1_name text not null,
  batter2_player_id uuid references public.players(id) on delete set null,
  batter2_name text not null,
  runs integer not null default 0 check (runs >= 0),
  balls integer not null default 0 check (balls >= 0),
  batter1_runs integer not null default 0 check (batter1_runs >= 0),
  batter2_runs integer not null default 0 check (batter2_runs >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_match_partnerships_match_id on public.match_partnerships(match_id);
create index if not exists idx_match_partnerships_innings_id on public.match_partnerships(innings_id);

create table if not exists public.match_deliveries (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  over_number integer not null check (over_number >= 0),
  ball_number integer not null check (ball_number >= 1),
  batter_player_id uuid references public.players(id) on delete set null,
  batter_name text not null,
  non_striker_name text not null default '',
  bowler_player_id uuid references public.players(id) on delete set null,
  bowler_name text not null,
  runs_batter integer not null default 0 check (runs_batter >= 0),
  runs_extras integer not null default 0 check (runs_extras >= 0),
  runs_total integer not null default 0 check (runs_total >= 0),
  extras_type text not null default '',
  is_wicket boolean not null default false,
  wicket_kind text not null default '',
  player_out_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_match_deliveries_match_id on public.match_deliveries(match_id);
create index if not exists idx_match_deliveries_innings_over on public.match_deliveries(innings_id, over_number, ball_number);

create table if not exists public.match_import_jobs (
  id uuid primary key default gen_random_uuid(),
  job_name text not null,
  data_source text not null,
  scope text not null default 'individual',
  tournament_id uuid references public.tournaments(id) on delete set null,
  season text not null default '',
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'partial', 'failed', 'cancelled')),
  total_matches integer not null default 0 check (total_matches >= 0),
  processed_matches integer not null default 0 check (processed_matches >= 0),
  imported_matches integer not null default 0 check (imported_matches >= 0),
  updated_matches integer not null default 0 check (updated_matches >= 0),
  skipped_matches integer not null default 0 check (skipped_matches >= 0),
  failed_matches integer not null default 0 check (failed_matches >= 0),
  missing_player_mappings integer not null default 0 check (missing_player_mappings >= 0),
  logs jsonb not null default '[]'::jsonb,
  errors jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_match_import_jobs_created_at on public.match_import_jobs(created_at desc);
create index if not exists idx_match_import_jobs_status on public.match_import_jobs(status);

create table if not exists public.player_external_ids (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  data_source text not null,
  external_player_id text not null,
  external_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (data_source, external_player_id)
);

create index if not exists idx_player_external_ids_player_id on public.player_external_ids(player_id);
create index if not exists idx_player_external_ids_source on public.player_external_ids(data_source, external_player_id);

-- ============================================================================
-- 3. UPDATED_AT TRIGGERS
-- ============================================================================

drop trigger if exists trg_matches_updated_at on public.matches;
create trigger trg_matches_updated_at
  before update on public.matches
  for each row execute function public.set_updated_at();

drop trigger if exists trg_match_innings_updated_at on public.match_innings;
create trigger trg_match_innings_updated_at
  before update on public.match_innings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_match_batting_updated_at on public.match_batting;
create trigger trg_match_batting_updated_at
  before update on public.match_batting
  for each row execute function public.set_updated_at();

drop trigger if exists trg_match_bowling_updated_at on public.match_bowling;
create trigger trg_match_bowling_updated_at
  before update on public.match_bowling
  for each row execute function public.set_updated_at();

drop trigger if exists trg_match_extras_updated_at on public.match_extras;
create trigger trg_match_extras_updated_at
  before update on public.match_extras
  for each row execute function public.set_updated_at();

drop trigger if exists trg_match_import_jobs_updated_at on public.match_import_jobs;
create trigger trg_match_import_jobs_updated_at
  before update on public.match_import_jobs
  for each row execute function public.set_updated_at();

drop trigger if exists trg_player_external_ids_updated_at on public.player_external_ids;
create trigger trg_player_external_ids_updated_at
  before update on public.player_external_ids
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. ROW LEVEL SECURITY & GRANTS
-- ============================================================================

alter table public.matches enable row level security;
alter table public.match_innings enable row level security;
alter table public.match_batting enable row level security;
alter table public.match_bowling enable row level security;
alter table public.match_extras enable row level security;
alter table public.match_fall_of_wickets enable row level security;
alter table public.match_partnerships enable row level security;
alter table public.match_deliveries enable row level security;
alter table public.match_import_jobs enable row level security;
alter table public.player_external_ids enable row level security;

-- Public Read-Only Scorecards + Admin Write for Match Tables
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'matches',
    'match_innings',
    'match_batting',
    'match_bowling',
    'match_extras',
    'match_fall_of_wickets',
    'match_partnerships',
    'match_deliveries'
  ]
  loop
    execute format('drop policy if exists "%s_select_all" on public.%I', tbl, tbl);
    execute format('create policy "%s_select_all" on public.%I for select using (true)', tbl, tbl);

    execute format('drop policy if exists "%s_admin_insert" on public.%I', tbl, tbl);
    execute format('create policy "%s_admin_insert" on public.%I for insert to authenticated with check (public.is_admin())', tbl, tbl);

    execute format('drop policy if exists "%s_admin_update" on public.%I', tbl, tbl);
    execute format('create policy "%s_admin_update" on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', tbl, tbl);

    execute format('drop policy if exists "%s_admin_delete" on public.%I', tbl, tbl);
    execute format('create policy "%s_admin_delete" on public.%I for delete to authenticated using (public.is_admin())', tbl, tbl);

    execute format('grant select on public.%I to anon, authenticated', tbl);
    execute format('grant insert, update, delete on public.%I to authenticated', tbl);
  end loop;
end $$;

-- Admin-only Read & Write for Import Jobs & Player External IDs
do $$
declare
  tbl text;
begin
  foreach tbl in array array['match_import_jobs', 'player_external_ids']
  loop
    execute format('drop policy if exists "%s_admin_select" on public.%I', tbl, tbl);
    execute format('create policy "%s_admin_select" on public.%I for select to authenticated using (public.is_admin())', tbl, tbl);

    execute format('drop policy if exists "%s_admin_insert" on public.%I', tbl, tbl);
    execute format('create policy "%s_admin_insert" on public.%I for insert to authenticated with check (public.is_admin())', tbl, tbl);

    execute format('drop policy if exists "%s_admin_update" on public.%I', tbl, tbl);
    execute format('create policy "%s_admin_update" on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', tbl, tbl);

    execute format('drop policy if exists "%s_admin_delete" on public.%I', tbl, tbl);
    execute format('create policy "%s_admin_delete" on public.%I for delete to authenticated using (public.is_admin())', tbl, tbl);

    execute format('grant select, insert, update, delete on public.%I to authenticated', tbl);
  end loop;
end $$;
