-- T20 League Squad Builder — Initial Schema, Triggers, Indexes, RLS, RPCs & Storage
-- Run this in your Supabase SQL Editor or via `supabase db push`

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

create table if not exists public.leagues (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(trim(code)) between 2 and 12),
  name text not null,
  country text not null,
  season text not null,
  logo_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  name text not null,
  short_code text not null check (char_length(trim(short_code)) between 2 and 6),
  color_hex text not null default '#FFE500' check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  logo_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (league_id, short_code)
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references public.teams(id) on delete set null,
  league_id uuid references public.leagues(id) on delete set null,
  name text not null,
  role text not null check (role in ('WK', 'BAT', 'AR', 'BOWL')),
  nationality text not null,
  is_overseas boolean not null default false,
  credits numeric(4,1) not null check (credits > 0 and credits <= 25),
  overall_rating integer check (overall_rating is null or (overall_rating >= 0 and overall_rating <= 100)),
  image_url text,
  batting_style text,
  bowling_style text,
  t20_matches integer not null default 0 check (t20_matches >= 0),
  t20_innings integer not null default 0 check (t20_innings >= 0),
  t20_runs integer not null default 0 check (t20_runs >= 0),
  t20_not_outs integer not null default 0 check (t20_not_outs >= 0),
  t20_highest text not null default '0',
  t20_avg numeric(6,2) not null default 0 check (t20_avg >= 0),
  t20_50s integer not null default 0 check (t20_50s >= 0),
  t20_100s integer not null default 0 check (t20_100s >= 0),
  t20_strike_rate numeric(6,2) not null default 0 check (t20_strike_rate >= 0),
  t20_4s integer not null default 0 check (t20_4s >= 0),
  t20_6s integer not null default 0 check (t20_6s >= 0),
  t20_wickets integer not null default 0 check (t20_wickets >= 0),
  t20_economy numeric(5,2) not null default 0 check (t20_economy >= 0),
  t20_bowling_avg numeric(6,2) not null default 0 check (t20_bowling_avg >= 0),
  t20_best_bowling text not null default '0/0',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.squads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  league_id uuid not null references public.leagues(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  captain_id uuid references public.players(id) on delete set null,
  vice_captain_id uuid references public.players(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint squads_captain_vc_distinct check (
    captain_id is null or vice_captain_id is null or captain_id <> vice_captain_id
  )
);

create table if not exists public.squad_players (
  squad_id uuid not null references public.squads(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  primary key (squad_id, player_id)
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

create index if not exists idx_leagues_code on public.leagues(code);
create index if not exists idx_leagues_active on public.leagues(is_active);

create index if not exists idx_teams_league_id on public.teams(league_id);
create index if not exists idx_teams_active on public.teams(is_active);

create index if not exists idx_players_league_id on public.players(league_id);
create index if not exists idx_players_team_id on public.players(team_id);
create index if not exists idx_players_role on public.players(role);
create index if not exists idx_players_active on public.players(is_active);
create index if not exists idx_players_credits on public.players(credits desc);

create index if not exists idx_squads_user_id on public.squads(user_id);
create index if not exists idx_squads_league_id on public.squads(league_id);
create index if not exists idx_squads_team_id on public.squads(team_id);
create index if not exists idx_squads_created_at on public.squads(created_at desc);

create index if not exists idx_squad_players_player_id on public.squad_players(player_id);

-- ============================================================================
-- 3. UPDATED_AT & AUTH PROFILE TRIGGERS
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_leagues_updated_at on public.leagues;
create trigger trg_leagues_updated_at
  before update on public.leagues
  for each row execute function public.set_updated_at();

drop trigger if exists trg_teams_updated_at on public.teams;
create trigger trg_teams_updated_at
  before update on public.teams
  for each row execute function public.set_updated_at();

drop trigger if exists trg_players_updated_at on public.players;
create trigger trg_players_updated_at
  before update on public.players
  for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_squads_updated_at on public.squads;
create trigger trg_squads_updated_at
  before update on public.squads
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, new.email, 'user')
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for any pre-existing auth users
insert into public.profiles (id, email, role)
select id, email, 'user'
from auth.users
on conflict (id) do nothing;

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

alter table public.leagues enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.profiles enable row level security;
alter table public.squads enable row level security;
alter table public.squad_players enable row level security;

-- LEAGUES: Everyone can read; only admin can write
drop policy if exists "leagues_select_all" on public.leagues;
create policy "leagues_select_all"
  on public.leagues for select
  using (true);

drop policy if exists "leagues_admin_insert" on public.leagues;
create policy "leagues_admin_insert"
  on public.leagues for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "leagues_admin_update" on public.leagues;
create policy "leagues_admin_update"
  on public.leagues for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "leagues_admin_delete" on public.leagues;
create policy "leagues_admin_delete"
  on public.leagues for delete
  to authenticated
  using (public.is_admin());

-- TEAMS: Everyone can read; only admin can write
drop policy if exists "teams_select_all" on public.teams;
create policy "teams_select_all"
  on public.teams for select
  using (true);

drop policy if exists "teams_admin_insert" on public.teams;
create policy "teams_admin_insert"
  on public.teams for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "teams_admin_update" on public.teams;
create policy "teams_admin_update"
  on public.teams for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "teams_admin_delete" on public.teams;
create policy "teams_admin_delete"
  on public.teams for delete
  to authenticated
  using (public.is_admin());

-- PLAYERS: Everyone can read; only admin can write
drop policy if exists "players_select_all" on public.players;
create policy "players_select_all"
  on public.players for select
  using (true);

drop policy if exists "players_admin_insert" on public.players;
create policy "players_admin_insert"
  on public.players for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "players_admin_update" on public.players;
create policy "players_admin_update"
  on public.players for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "players_admin_delete" on public.players;
create policy "players_admin_delete"
  on public.players for delete
  to authenticated
  using (public.is_admin());

-- PROFILES: Users read own profile; admins update any profile
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- SQUADS: Users can CRUD only their own squads
drop policy if exists "squads_select_own" on public.squads;
create policy "squads_select_own"
  on public.squads for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "squads_insert_own" on public.squads;
create policy "squads_insert_own"
  on public.squads for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "squads_update_own" on public.squads;
create policy "squads_update_own"
  on public.squads for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "squads_delete_own" on public.squads;
create policy "squads_delete_own"
  on public.squads for delete
  to authenticated
  using (auth.uid() = user_id);

-- SQUAD_PLAYERS: Users can CRUD only rows belonging to their own squads
drop policy if exists "squad_players_select_own" on public.squad_players;
create policy "squad_players_select_own"
  on public.squad_players for select
  to authenticated
  using (
    exists (
      select 1 from public.squads s
      where s.id = squad_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "squad_players_insert_own" on public.squad_players;
create policy "squad_players_insert_own"
  on public.squad_players for insert
  to authenticated
  with check (
    exists (
      select 1 from public.squads s
      where s.id = squad_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "squad_players_update_own" on public.squad_players;
create policy "squad_players_update_own"
  on public.squad_players for update
  to authenticated
  using (
    exists (
      select 1 from public.squads s
      where s.id = squad_id and s.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.squads s
      where s.id = squad_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "squad_players_delete_own" on public.squad_players;
create policy "squad_players_delete_own"
  on public.squad_players for delete
  to authenticated
  using (
    exists (
      select 1 from public.squads s
      where s.id = squad_id and s.user_id = auth.uid()
    )
  );

-- ============================================================================
-- 5. RPCs FOR SHAREABLE LINKS & ADMIN STATS
-- ============================================================================

-- Safe read-only shared squad lookup by ID (omits user_id / PII while preserving strict table RLS)
create or replace function public.get_shared_squad(p_squad_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', s.id,
    'name', s.name,
    'league_id', s.league_id,
    'team_id', s.team_id,
    'captain_id', s.captain_id,
    'vice_captain_id', s.vice_captain_id,
    'created_at', s.created_at,
    'league', jsonb_build_object(
      'id', l.id,
      'code', l.code,
      'name', l.name,
      'country', l.country,
      'season', l.season,
      'logo_url', l.logo_url,
      'is_active', l.is_active
    ),
    'team', case
      when st.id is not null then jsonb_build_object(
        'id', st.id,
        'name', st.name,
        'short_code', st.short_code,
        'color_hex', st.color_hex,
        'logo_url', st.logo_url
      )
      else null
    end,
    'players', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'team_id', p.team_id,
            'league_id', p.league_id,
            'name', p.name,
            'role', p.role,
            'nationality', p.nationality,
            'is_overseas', p.is_overseas,
            'credits', p.credits,
            'overall_rating', p.overall_rating,
            'image_url', p.image_url,
            'batting_style', p.batting_style,
            'bowling_style', p.bowling_style,
            't20_matches', p.t20_matches,
            't20_innings', p.t20_innings,
            't20_runs', p.t20_runs,
            't20_not_outs', p.t20_not_outs,
            't20_highest', p.t20_highest,
            't20_avg', p.t20_avg,
            't20_50s', p.t20_50s,
            't20_100s', p.t20_100s,
            't20_strike_rate', p.t20_strike_rate,
            't20_4s', p.t20_4s,
            't20_6s', p.t20_6s,
            't20_wickets', p.t20_wickets,
            't20_economy', p.t20_economy,
            't20_bowling_avg', p.t20_bowling_avg,
            't20_best_bowling', p.t20_best_bowling,
            'is_active', p.is_active,
            'team', case
              when t.id is not null then jsonb_build_object(
                'id', t.id,
                'name', t.name,
                'short_code', t.short_code,
                'color_hex', t.color_hex,
                'logo_url', t.logo_url
              )
              else null
            end
          )
          order by
            case p.role when 'WK' then 1 when 'BAT' then 2 when 'AR' then 3 else 4 end,
            p.credits desc
        )
        from public.squad_players sp
        join public.players p on p.id = sp.player_id
        left join public.teams t on t.id = p.team_id
        where sp.squad_id = s.id
      ),
      '[]'::jsonb
    )
  )
  from public.squads s
  join public.leagues l on l.id = s.league_id
  left join public.teams st on st.id = s.team_id
  where s.id = p_squad_id;
$$;

grant execute on function public.get_shared_squad(uuid) to anon, authenticated;

-- Admin-only aggregate squad count
create or replace function public.get_admin_squad_count()
returns bigint
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  total_count bigint;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: admin access required';
  end if;
  select count(*) into total_count from public.squads;
  return total_count;
end;
$$;

grant execute on function public.get_admin_squad_count() to authenticated;

-- ============================================================================
-- 6. SUPABASE STORAGE BUCKET & POLICIES (PLAYER IMAGES)
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('player-images', 'player-images', true)
on conflict (id) do nothing;

drop policy if exists "player_images_public_read" on storage.objects;
create policy "player_images_public_read"
  on storage.objects for select
  using (bucket_id = 'player-images');

drop policy if exists "player_images_admin_insert" on storage.objects;
create policy "player_images_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'player-images' and public.is_admin());

drop policy if exists "player_images_admin_update" on storage.objects;
create policy "player_images_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'player-images' and public.is_admin())
  with check (bucket_id = 'player-images' and public.is_admin());

drop policy if exists "player_images_admin_delete" on storage.objects;
create policy "player_images_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'player-images' and public.is_admin());

-- ============================================================================
-- 7. EXPLICIT TABLE GRANTS (RLS STILL ENFORCES ROW-LEVEL ACCESS)
-- ============================================================================

grant usage on schema public to anon, authenticated;

grant select on public.leagues, public.teams, public.players to anon, authenticated;
grant insert, update, delete on public.leagues, public.teams, public.players to authenticated;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.squads, public.squad_players to authenticated;

grant execute on function public.is_admin() to authenticated;
