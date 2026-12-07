-- Incremental Migration 010: Per-format career stats (T20, T20I, ODI, TEST, T10)
-- Run this in your Supabase SQL Editor

alter table public.players
  add column if not exists format_stats jsonb not null default '{}'::jsonb;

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
            'format_stats', p.format_stats,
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
