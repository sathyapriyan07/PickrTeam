-- Incremental Migration 003: Make league_id and team_id optional on public.players
-- Run this in your Supabase SQL Editor

alter table public.players
  alter column team_id drop not null,
  alter column league_id drop not null;

alter table public.players
  drop constraint if exists players_team_id_fkey,
  add constraint players_team_id_fkey
    foreign key (team_id) references public.teams(id) on delete set null;

alter table public.players
  drop constraint if exists players_league_id_fkey,
  add constraint players_league_id_fkey
    foreign key (league_id) references public.leagues(id) on delete set null;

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
  where s.id = p_squad_id;
$$;

grant execute on function public.get_shared_squad(uuid) to anon, authenticated;
