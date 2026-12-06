-- Incremental Migration 002: Add Batting Style, Bowling Style & T20 Stats to public.players
-- Run this in your Supabase SQL Editor if you already ran 001_initial_schema.sql

alter table public.players
  add column if not exists batting_style text,
  add column if not exists bowling_style text,
  add column if not exists t20_matches integer not null default 0 check (t20_matches >= 0),
  add column if not exists t20_innings integer not null default 0 check (t20_innings >= 0),
  add column if not exists t20_runs integer not null default 0 check (t20_runs >= 0),
  add column if not exists t20_not_outs integer not null default 0 check (t20_not_outs >= 0),
  add column if not exists t20_highest text not null default '0',
  add column if not exists t20_avg numeric(6,2) not null default 0 check (t20_avg >= 0),
  add column if not exists t20_50s integer not null default 0 check (t20_50s >= 0),
  add column if not exists t20_100s integer not null default 0 check (t20_100s >= 0),
  add column if not exists t20_strike_rate numeric(6,2) not null default 0 check (t20_strike_rate >= 0),
  add column if not exists t20_4s integer not null default 0 check (t20_4s >= 0),
  add column if not exists t20_6s integer not null default 0 check (t20_6s >= 0),
  add column if not exists t20_wickets integer not null default 0 check (t20_wickets >= 0),
  add column if not exists t20_economy numeric(5,2) not null default 0 check (t20_economy >= 0),
  add column if not exists t20_bowling_avg numeric(6,2) not null default 0 check (t20_bowling_avg >= 0);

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
            'is_active', p.is_active,
            'team', jsonb_build_object(
              'id', t.id,
              'name', t.name,
              'short_code', t.short_code,
              'color_hex', t.color_hex,
              'logo_url', t.logo_url
            )
          )
          order by
            case p.role when 'WK' then 1 when 'BAT' then 2 when 'AR' then 3 else 4 end,
            p.credits desc
        )
        from public.squad_players sp
        join public.players p on p.id = sp.player_id
        join public.teams t on t.id = p.team_id
        where sp.squad_id = s.id
      ),
      '[]'::jsonb
    )
  )
  from public.squads s
  join public.leagues l on l.id = s.league_id
  where s.id = p_squad_id;
$$;

grant execute on function public.get_shared_squad(uuid) to anon, authenticated;
