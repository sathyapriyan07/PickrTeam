import { useQuery } from '@tanstack/react-query';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import type { CricketMatch } from '../types/database';

interface MatchArchiveRow {
  match_date: string | null;
  season: string | null;
}

export function useMatchArchiveSummary() {
  return useQuery({
    queryKey: ['match-archive-summary'],
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const supabase = getSupabase();
      const years = new Set<string>();
      let matchCount = 0;
      const pageSize = 1000;

      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from('matches')
          .select('match_date, season')
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);

        if (error) throw new Error(error.message);
        const rows = (data ?? []) as MatchArchiveRow[];
        matchCount += rows.length;
        for (const row of rows) {
          const year = row.match_date?.match(/^(\d{4})/)?.[1] ?? row.season?.match(/(\d{4})/)?.[1];
          if (year) years.add(year);
        }
        if (rows.length < pageSize) break;
      }

      return { matchCount, seasonCount: years.size };
    },
  });
}

export interface HomeStandingRow {
  name: string;
  played: number;
  wins: number;
  losses: number;
  noResults: number;
  points: number;
  netRunRate: number | null;
  logoUrl: string | null;
  colorHex: string;
  shortCode: string;
}

export interface HomeMatchesAndStandings {
  recentMatches: CricketMatch[];
  standings: HomeStandingRow[];
}

function normalizeTeam(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function oversToBalls(overs: string): number {
  const parts = overs.split('.');
  return (parseInt(parts[0], 10) || 0) * 6 + (parseInt(parts[1], 10) || 0);
}

export function useHomeMatchesAndStandings() {
  return useQuery<HomeMatchesAndStandings>({
    queryKey: ['home-matches-standings'],
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      const { data, error } = await sb
        .from('matches')
        .select(
          `id, title, league_id, tournament_id, home_team_name, away_team_name, match_date, match_result,
           winning_team, status, format, match_number, venue, season, series_name,
           player_of_match_name, player_of_match_player_id,
           league:leagues(id, code, name),
           home_team:teams!matches_home_team_id_fkey(id, name, short_code, color_hex, logo_url),
           away_team:teams!matches_away_team_id_fkey(id, name, short_code, color_hex, logo_url),
           home_tournament_team:tournament_teams!matches_home_tournament_team_id_fkey(id, name, short_code, color_hex, logo_url),
           away_tournament_team:tournament_teams!matches_away_tournament_team_id_fkey(id, name, short_code, color_hex, logo_url),
           innings:match_innings(id, innings_number, batting_team_name, bowling_team_name, total_runs, total_wickets, overs, run_rate, target_runs, declared, super_over)`
        )
        .order('match_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200);

      if (error) throw new Error(error.message);
      const matches = (data ?? []) as unknown as CricketMatch[];

      const leagueIds = [...new Set(matches.map((match) => match.league_id).filter((id): id is string => Boolean(id)))];
      const tournamentIds = [...new Set(matches.map((match) => match.tournament_id).filter((id): id is string => Boolean(id)))];
      const [leagueTeamsResult, tournamentTeamsResult] = await Promise.all([
        leagueIds.length
          ? sb.from('teams').select('id, league_id, name, short_code, color_hex, logo_url').in('league_id', leagueIds)
          : Promise.resolve({ data: [], error: null }),
        tournamentIds.length
          ? sb.from('tournament_teams').select('id, tournament_id, name, short_code, color_hex, logo_url').in('tournament_id', tournamentIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (leagueTeamsResult.error) throw new Error(leagueTeamsResult.error.message);
      if (tournamentTeamsResult.error) throw new Error(tournamentTeamsResult.error.message);

      const teamMetaByScope = new Map<string, CricketMatch['home_team']>();
      const addTeamMeta = (scopeId: string, team: NonNullable<CricketMatch['home_team']>) => {
        for (const value of [team.name, team.short_code]) {
          const key = `${scopeId}:${normalizeTeam(value)}`;
          if (normalizeTeam(value) && !teamMetaByScope.has(key)) teamMetaByScope.set(key, team);
        }
      };
      for (const team of (leagueTeamsResult.data ?? []) as Array<NonNullable<CricketMatch['home_team']> & { league_id: string }>) {
        addTeamMeta(team.league_id, team);
      }
      for (const team of (tournamentTeamsResult.data ?? []) as Array<NonNullable<CricketMatch['home_tournament_team']> & { tournament_id: string }>) {
        addTeamMeta(team.tournament_id, team);
      }

      const findTeam = (
        match: CricketMatch,
        name: string,
        linkedTeam: CricketMatch['home_team'],
        linkedTournamentTeam: CricketMatch['home_tournament_team']
      ) => {
        if (linkedTeam?.logo_url || linkedTournamentTeam?.logo_url) return linkedTeam?.logo_url ? linkedTeam : linkedTournamentTeam;
        const key = normalizeTeam(name);
        return (match.league_id ? teamMetaByScope.get(`${match.league_id}:${key}`) : undefined)
          ?? (match.tournament_id ? teamMetaByScope.get(`${match.tournament_id}:${key}`) : undefined)
          ?? linkedTeam
          ?? linkedTournamentTeam;
      };
      for (const match of matches) {
        match.home_team = findTeam(match, match.home_team_name, match.home_team, match.home_tournament_team);
        match.away_team = findTeam(match, match.away_team_name, match.away_team, match.away_tournament_team);
      }

      const recentMatches = matches
        .filter((m) => m.status === 'Completed' || m.status === 'Abandoned')
        .slice(0, 3);

      // Build standings from all fetched matches
      const teamMap = new Map<string, {
        name: string;
        played: number; wins: number; losses: number; noResults: number;
        runsFor: number; ballsFaced: number; runsAgainst: number; ballsBowled: number;
        logoUrl: string | null; colorHex: string; shortCode: string;
      }>();

      const ensure = (name: string, team: CricketMatch['home_team']) => {
        const key = normalizeTeam(name);
        if (!key) return null;
        if (!teamMap.has(key)) {
          teamMap.set(key, {
            name: name.trim(),
            played: 0, wins: 0, losses: 0, noResults: 0,
            runsFor: 0, ballsFaced: 0, runsAgainst: 0, ballsBowled: 0,
            logoUrl: team?.logo_url ?? null,
            colorHex: team?.color_hex ?? '#475569',
            shortCode: team?.short_code ?? '',
          });
        }
        return teamMap.get(key)!;
      };

      for (const m of matches) {
        const home = ensure(m.home_team_name, m.home_team);
        const away = ensure(m.away_team_name, m.away_team);
        if (m.status !== 'Completed' && m.status !== 'Abandoned') continue;
        if (home) home.played += 1;
        if (away) away.played += 1;
        if (m.status === 'Completed') {
          for (const inn of m.innings ?? []) {
            if (inn.super_over) continue;
            const balls = oversToBalls(inn.overs);
            const bat = teamMap.get(normalizeTeam(inn.batting_team_name));
            const bowl = teamMap.get(normalizeTeam(inn.bowling_team_name));
            if (bat) { bat.runsFor += inn.total_runs; bat.ballsFaced += balls; }
            if (bowl) { bowl.runsAgainst += inn.total_runs; bowl.ballsBowled += balls; }
          }
          const winner = m.winning_team?.trim() ?? '';
          const homeWon = winner && [m.home_team_name, m.home_team?.name, m.home_team?.short_code]
            .some((c) => c && normalizeTeam(c) === normalizeTeam(winner));
          const awayWon = winner && [m.away_team_name, m.away_team?.name, m.away_team?.short_code]
            .some((c) => c && normalizeTeam(c) === normalizeTeam(winner));
          if (homeWon && home && away) { home.wins += 1; away.losses += 1; }
          else if (awayWon && home && away) { away.wins += 1; home.losses += 1; }
          else { if (home) home.noResults += 1; if (away) away.noResults += 1; }
        } else {
          if (home) home.noResults += 1;
          if (away) away.noResults += 1;
        }
      }

      const standings: HomeStandingRow[] = [...teamMap.values()]
        .filter((t) => t.played > 0)
        .map((t) => {
          const rrFor = t.ballsFaced > 0 ? t.runsFor / (t.ballsFaced / 6) : null;
          const rrAgainst = t.ballsBowled > 0 ? t.runsAgainst / (t.ballsBowled / 6) : null;
          return {
            name: t.name,
            played: t.played, wins: t.wins, losses: t.losses, noResults: t.noResults,
            points: t.wins * 2 + t.noResults,
            netRunRate: rrFor !== null && rrAgainst !== null
              ? Number((rrFor - rrAgainst).toFixed(3)) : null,
            logoUrl: t.logoUrl, colorHex: t.colorHex, shortCode: t.shortCode,
          };
        })
        .sort((a, b) =>
          b.points - a.points ||
          (b.netRunRate ?? -Infinity) - (a.netRunRate ?? -Infinity) ||
          a.name.localeCompare(b.name)
        );

      return { recentMatches, standings };
    },
  });
}
