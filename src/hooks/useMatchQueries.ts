import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  computeDerivedPlayerAggregates,
  type AggregationMode,
} from '../lib/playerStatsEngine';
import { normalizePlayerName } from '../lib/playerMatcher';
import { getUniqueTeamIdentityMatch, normalizeTeamIdentity } from '../lib/teamMatcher';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import { matchEditSchema } from '../lib/validation';
import { queryKeys as coreQueryKeys } from './useQueries';
import type {
  CricketFormat,
  CricketMatch,
  ImportScope,
  MatchBatting,
  MatchBowling,
  MatchDataSource,
  MatchDelivery,
  MatchExtras,
  MatchFallOfWicket,
  MatchFullScorecard,
  MatchImportJob,
  MatchInnings,
  MatchPartnership,
  MatchProviderData,
  MatchStatus,
  NormalizedScorecardPayload,
  Player,
  PlayerExternalId,
  PlayerTournamentStats,
  Team,
  Tournament,
  TournamentTeam,
} from '../types/database';

export const matchQueryKeys = {
  matches: (filters?: MatchFilters) => ['matches', filters ?? {}] as const,
  scorecard: (matchId?: string) => ['match-scorecard', matchId] as const,
  teamInsights: (match: CricketMatch) =>
    [
      'match-team-insights',
      match.id,
      match.home_team_id,
      match.home_team_name,
      match.away_team_id,
      match.away_team_name,
      match.match_date,
    ] as const,
  scorecardPlayerImages: (playerIds: string[]) =>
    ['scorecard-player-images', playerIds] as const,
  deliveries: (matchId?: string) => ['match-deliveries', matchId] as const,
  squad: (matchId?: string) => ['match-squad', matchId] as const,
  importJobs: ['match-import-jobs'] as const,
  externalIds: ['player-external-ids'] as const,
  dashboardMetrics: ['match-dashboard-metrics'] as const,
  providerStatus: ['provider-status'] as const,
  playerScores: (playerId?: string) => ['player-match-scores', playerId] as const,
  yearMatchStats: (year?: string, signature?: string) =>
    ['year-match-stats', year ?? '', signature ?? ''] as const,
  playerMatchActivity: ['player-match-activity'] as const,
};

export interface MatchFilters {
  leagueId?: string;
  tournamentId?: string;
  season?: string;
  format?: CricketFormat | '';
  teamSearch?: string;
  status?: MatchStatus | '';
  dataSource?: string;
  search?: string;
}

export type MatchTeamInsight = Pick<
  CricketMatch,
  | 'id'
  | 'title'
  | 'match_number'
  | 'format'
  | 'series_name'
  | 'season'
  | 'match_date'
  | 'status'
  | 'home_team_id'
  | 'away_team_id'
  | 'home_team_name'
  | 'away_team_name'
  | 'winning_team'
  | 'match_result'
  | 'tournament'
  | 'home_team'
  | 'away_team'
  | 'innings'
>;

export function isMissingMatchSchema(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('could not find the table') ||
    (lower.includes('relation') && lower.includes('does not exist')) ||
    lower.includes('schema cache')
  );
}

async function getBearerHeader(): Promise<string> {
  const sb = getSupabase();
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('Admin session expired. Please sign in again.');
  }
  return `Bearer ${token}`;
}

export async function fetchFromProviderProxy(params: {
  provider: 'cricsheet' | 'cricapi' | 'custom_provider' | 'espncricinfo_authorized' | 'cricbuzz_scraper';
  endpoint: string;
  query?: Record<string, string | number | boolean>;
}): Promise<unknown> {
  const auth = await getBearerHeader();
  const attempts = params.provider === 'cricbuzz_scraper' ? 2 : 1;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const res = await fetch('/api/providers/fetch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: auth,
        },
        body: JSON.stringify(params),
      });
      const rawBody = await res.text();
      let body: { data?: unknown; error?: string } = {};
      try {
        body = JSON.parse(rawBody) as { data?: unknown; error?: string };
      } catch {
        if (res.ok) throw new Error('Provider proxy returned an invalid response.');
      }
      if (!res.ok) {
        const error = new Error(body.error || rawBody.trim().slice(0, 300) || `Provider request failed (${res.status})`);
        if (res.status !== 502 || attempt + 1 >= attempts) throw error;
        lastError = error;
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        continue;
      }
      return body.data;
    } catch (error) {
      lastError = error;
      const retryable = error instanceof TypeError || /502|network|fetch failed/i.test(error instanceof Error ? error.message : String(error));
      if (!retryable || attempt + 1 >= attempts) throw error;
      await new Promise((resolve) => window.setTimeout(resolve, 1200));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Provider request failed.');
}

export interface ProviderStatusResponse {
  cricsheet: boolean;
  cricsheetBaseUrl: string;
  cricapi: boolean;
  custom_provider: boolean;
  espncricinfo_authorized: boolean;
  cricbuzz_scraper: boolean;
}

const DEFAULT_PROVIDER_STATUS: ProviderStatusResponse = {
  cricsheet: true,
  cricsheetBaseUrl: 'https://cricsheet.org/downloads/',
  cricapi: false,
  custom_provider: false,
  espncricinfo_authorized: false,
  cricbuzz_scraper: false,
};

export function useProviderStatus(enabled = true) {
  return useQuery<ProviderStatusResponse>({
    queryKey: matchQueryKeys.providerStatus,
    enabled: isSupabaseConfigured && enabled,
    queryFn: async () => {
      try {
        const auth = await getBearerHeader();
        const res = await fetch('/api/providers/status', {
          headers: { Authorization: auth },
        });
        if (!res.ok) {
          return DEFAULT_PROVIDER_STATUS;
        }
        return (await res.json()) as ProviderStatusResponse;
      } catch {
        return DEFAULT_PROVIDER_STATUS;
      }
    },
  });
}

export function useMatches(filters?: MatchFilters) {
  return useQuery<CricketMatch[]>({
    queryKey: matchQueryKeys.matches(filters),
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      const sb = getSupabase();
      let rows: CricketMatch[];
      try {
        rows = await fetchAllPages<CricketMatch>(async (from, to) => {
          let query = sb
            .from('matches')
            .select(
              `
              *,
              league:leagues(id, code, name),
              tournament:tournaments(id, name, short_code, format, season),
              home_team:teams!matches_home_team_id_fkey(id, name, short_code, color_hex, logo_url),
              away_team:teams!matches_away_team_id_fkey(id, name, short_code, color_hex, logo_url),
              home_tournament_team:tournament_teams!matches_home_tournament_team_id_fkey(id, name, short_code, color_hex, logo_url),
              away_tournament_team:tournament_teams!matches_away_tournament_team_id_fkey(id, name, short_code, color_hex, logo_url),
              innings:match_innings(id, innings_number, batting_team_name, bowling_team_name, total_runs, total_wickets, overs, run_rate, target_runs, declared, super_over)
            `
            )
            .order('match_date', { ascending: false })
            .order('created_at', { ascending: false })
            .order('id', { ascending: true });

          if (filters?.leagueId) query = query.eq('league_id', filters.leagueId);
          if (filters?.tournamentId) query = query.eq('tournament_id', filters.tournamentId);
          if (filters?.season) query = query.eq('season', filters.season);
          if (filters?.format) query = query.eq('format', filters.format);
          if (filters?.status) query = query.eq('status', filters.status);
          if (filters?.dataSource) query = query.eq('data_source', filters.dataSource);

          const result = await query.range(from, to);
          return {
            data: result.data as CricketMatch[] | null,
            error: result.error,
          };
        });
      } catch (error) {
        if (isMissingMatchSchema(error instanceof Error ? error.message : '')) return [];
        throw error;
      }

      if (filters?.teamSearch?.trim()) {
        const term = filters.teamSearch.trim().toLowerCase();
        rows = rows.filter(
          (m) =>
            m.home_team_name.toLowerCase().includes(term) ||
            m.away_team_name.toLowerCase().includes(term) ||
            m.home_team?.short_code?.toLowerCase().includes(term) ||
            m.away_team?.short_code?.toLowerCase().includes(term)
        );
      }
      if (filters?.search?.trim()) {
        const term = filters.search.trim().toLowerCase();
        rows = rows.filter(
          (m) =>
            m.title.toLowerCase().includes(term) ||
            m.venue.toLowerCase().includes(term) ||
            m.series_name.toLowerCase().includes(term) ||
            (m.external_match_id ?? '').toLowerCase().includes(term)
        );
      }
      return rows;
    },
  });
}

export function useExistingMatchKeys(enabled = true) {
  return useQuery<string[]>({
    queryKey: ['match-import-existing-keys'],
    enabled: isSupabaseConfigured && enabled,
    queryFn: async () => {
      const sb = getSupabase();
      const rows = await fetchAllPages<{
        data_source: string | null;
        external_match_id: string | null;
      }>((from, to) =>
        sb
          .from('matches')
          .select('data_source, external_match_id')
          .not('external_match_id', 'is', null)
          .order('id', { ascending: true })
          .range(from, to)
      );
      return rows
        .filter((row) => row.data_source && row.external_match_id)
        .map((row) => `${row.data_source}::${row.external_match_id}`);
    },
  });
}

function quotePostgrestValue(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function firstRelation<T>(relation: T | T[] | null | undefined): T | null {
  return Array.isArray(relation) ? relation[0] ?? null : relation ?? null;
}

export function useMatchTeamInsights(match: CricketMatch, enabled = true) {
  return useQuery<MatchTeamInsight[]>({
    queryKey: matchQueryKeys.teamInsights(match),
    enabled:
      isSupabaseConfigured &&
      enabled &&
      Boolean(match.home_team_name && match.away_team_name && match.match_date),
    queryFn: async () => {
      const sb = getSupabase();
      const teams = [
        { id: match.home_team_id, name: match.home_team_name },
        { id: match.away_team_id, name: match.away_team_name },
      ];
      const teamFilters = teams.flatMap((team) => [
        `home_team_name.eq.${quotePostgrestValue(team.name)}`,
        `away_team_name.eq.${quotePostgrestValue(team.name)}`,
        ...(team.id ? [`home_team_id.eq.${team.id}`, `away_team_id.eq.${team.id}`] : []),
      ]);
      const { data, error } = await sb
        .from('matches')
        .select(
          `
          id, title, match_number, format, series_name, season, match_date, status,
          home_team_id, away_team_id, home_team_name, away_team_name,
          winning_team, match_result,
          tournament:tournaments(id, name, short_code, format, season),
          home_team:teams!matches_home_team_id_fkey(id, name, short_code, color_hex, logo_url),
          away_team:teams!matches_away_team_id_fkey(id, name, short_code, color_hex, logo_url),
          innings:match_innings(id, match_id, innings_number, batting_team_name, bowling_team_name, total_runs, total_wickets, overs, run_rate, target_runs, declared, super_over)
        `
        )
        .or(teamFilters.join(','))
        .lte('match_date', match.match_date)
        .order('match_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(300);

      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        id: row.id,
        title: row.title,
        match_number: row.match_number,
        format: row.format,
        series_name: row.series_name,
        season: row.season,
        match_date: row.match_date,
        status: row.status,
        home_team_id: row.home_team_id,
        away_team_id: row.away_team_id,
        home_team_name: row.home_team_name,
        away_team_name: row.away_team_name,
        winning_team: row.winning_team,
        match_result: row.match_result,
        tournament: firstRelation(row.tournament),
        home_team: firstRelation(row.home_team),
        away_team: firstRelation(row.away_team),
        innings: row.innings,
      }));
    },
  });
}

export function useAllMatchesForResults() {
  return useQuery<CricketMatch[]>({
    queryKey: ['matches', 'results-all'] as const,
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      const sb = getSupabase();
      try {
        return await fetchAllPages<CricketMatch>(async (from, to) => {
          const result = await sb
            .from('matches')
            .select(
              `
              *,
              league:leagues(id, code, name, season),
              tournament:tournaments(id, name, short_code, format, season),
              home_team:teams!matches_home_team_id_fkey(id, name, short_code, color_hex, logo_url),
              away_team:teams!matches_away_team_id_fkey(id, name, short_code, color_hex, logo_url),
              home_tournament_team:tournament_teams!matches_home_tournament_team_id_fkey(id, name, short_code, color_hex, logo_url),
              away_tournament_team:tournament_teams!matches_away_tournament_team_id_fkey(id, name, short_code, color_hex, logo_url),
              innings:match_innings(id, innings_number, batting_team_name, bowling_team_name, total_runs, total_wickets, overs, run_rate, target_runs, declared, super_over)
            `
            )
            .order('match_date', { ascending: false })
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to);
          return {
            data: result.data as CricketMatch[] | null,
            error: result.error,
          };
        });
      } catch (error) {
        if (isMissingMatchSchema(error instanceof Error ? error.message : '')) return [];
        throw error;
      }
    },
  });
}

export interface YearBattingRow {
  match_id: string;
  innings_id: string;
  player_id: string | null;
  player_name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  is_not_out: boolean;
  did_not_bat: boolean;
}

export interface YearBowlingRow {
  match_id: string;
  innings_id: string;
  player_id: string | null;
  player_name: string;
  overs: string;
  balls_bowled: number;
  runs_conceded: number;
  wickets: number;
}

export function useYearMatchStats(year: string | undefined, matchIds: string[]) {
  const signature = matchIds.length > 0 ? `${matchIds.length}:${matchIds[0]}:${matchIds[matchIds.length - 1]}` : '';
  return useQuery<{ batting: YearBattingRow[]; bowling: YearBowlingRow[] }>({
    queryKey: matchQueryKeys.yearMatchStats(year, signature),
    enabled: isSupabaseConfigured && Boolean(year) && matchIds.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      const chunkSize = 80;
      const pageSize = 1000;
      const batting: YearBattingRow[] = [];
      const bowling: YearBowlingRow[] = [];

      const fetchChunk = async <T,>(
        table: 'match_batting' | 'match_bowling',
        selectCols: string,
        ids: string[]
      ): Promise<T[]> => {
        const rows: T[] = [];
        for (let from = 0; ; from += pageSize) {
          const to = from + pageSize - 1;
          const { data, error } = await sb
            .from(table)
            .select(selectCols)
            .in('match_id', ids)
            .order('id', { ascending: true })
            .range(from, to);

          if (error) {
            if (isMissingMatchSchema(error.message)) return [];
            throw new Error(error.message);
          }

          const batch = (data ?? []) as T[];
          rows.push(...batch);
          if (batch.length < pageSize) break;
        }
        return rows;
      };

      const chunks: string[][] = [];
      for (let i = 0; i < matchIds.length; i += chunkSize) {
        chunks.push(matchIds.slice(i, i + chunkSize));
      }

      const [batResults, bowlResults] = await Promise.all([
        Promise.all(
          chunks.map((ids) =>
            fetchChunk<YearBattingRow>(
              'match_batting',
              'match_id, innings_id, player_id, player_name, runs, balls, fours, sixes, is_not_out, did_not_bat',
              ids
            )
          )
        ),
        Promise.all(
          chunks.map((ids) =>
            fetchChunk<YearBowlingRow>(
              'match_bowling',
              'match_id, innings_id, player_id, player_name, overs, balls_bowled, runs_conceded, wickets',
              ids
            )
          )
        ),
      ]);

      for (const batch of batResults) batting.push(...batch);
      for (const batch of bowlResults) bowling.push(...batch);

      return { batting, bowling };
    },
  });
}

export interface PlayerMatchActivityEntry {
  lastDate: string;
  lastTeam: string;
  byYear: Record<string, { lastDate: string; lastTeam: string; teams: Record<string, string> }>;
}

export interface PlayerMatchActivity {
  byPlayer: Record<string, PlayerMatchActivityEntry>;
  years: string[];
  teamsByYear: Record<string, string[]>;
  allTeams: string[];
}

export function usePlayerMatchActivity() {
  return useQuery<PlayerMatchActivity>({
    queryKey: matchQueryKeys.playerMatchActivity,
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const empty: PlayerMatchActivity = {
        byPlayer: {},
        years: [],
        teamsByYear: {},
        allTeams: [],
      };
      try {
        const [matches, inningsRows, batRows, bowlRows] = await Promise.all([
          fetchAllTableRows<{ id: string; match_date: string | null; season: string | null }>(
            'matches',
            'id, match_date, season',
            { orderBy: 'id' }
          ),
          fetchAllTableRows<{
            id: string;
            batting_team_name: string | null;
            bowling_team_name: string | null;
          }>('match_innings', 'id, batting_team_name, bowling_team_name', { orderBy: 'id' }),
          fetchAllTableRows<{
            player_id: string | null;
            match_id: string;
            innings_id: string | null;
          }>('match_batting', 'player_id, match_id, innings_id', { orderBy: 'id' }),
          fetchAllTableRows<{
            player_id: string | null;
            match_id: string;
            innings_id: string | null;
          }>('match_bowling', 'player_id, match_id, innings_id', { orderBy: 'id' }),
        ]);

        const matchMetaById = new Map<string, { date: string; year: string }>();
        const yearSet = new Set<string>();
        for (const m of matches) {
          const date = (m.match_date ?? '').slice(0, 10);
          const yearMatch =
            (m.match_date ?? '').match(/^(\d{4})/) ?? (m.season ?? '').match(/(\d{4})/);
          const year = yearMatch ? yearMatch[1] : '';
          if (year) yearSet.add(year);
          if (date || year) {
            matchMetaById.set(m.id, { date, year });
          }
        }

        const inningsById = new Map<
          string,
          { battingTeam: string; bowlingTeam: string }
        >();
        for (const inn of inningsRows) {
          inningsById.set(inn.id, {
            battingTeam: (inn.batting_team_name ?? '').trim(),
            bowlingTeam: (inn.bowling_team_name ?? '').trim(),
          });
        }

        const byPlayer: Record<string, PlayerMatchActivityEntry> = {};
        const teamsByYearSet = new Map<string, Set<string>>();
        const allTeamSet = new Set<string>();

        const record = (
          row: { player_id: string | null; match_id: string; innings_id: string | null },
          side: 'bat' | 'bowl'
        ) => {
          if (!row.player_id) return;
          const meta = matchMetaById.get(row.match_id);
          if (!meta) return;
          const inn = row.innings_id ? inningsById.get(row.innings_id) : undefined;
          const teamName = inn ? (side === 'bat' ? inn.battingTeam : inn.bowlingTeam) : '';

          let entry = byPlayer[row.player_id];
          if (!entry) {
            entry = { lastDate: '', lastTeam: '', byYear: {} };
            byPlayer[row.player_id] = entry;
          }

          if (meta.date && (!entry.lastDate || meta.date >= entry.lastDate)) {
            if (!entry.lastDate || meta.date > entry.lastDate || (!entry.lastTeam && teamName)) {
              entry.lastDate = meta.date;
              if (teamName) entry.lastTeam = teamName;
            }
          }

          if (meta.year) {
            let yEntry = entry.byYear[meta.year];
            if (!yEntry) {
              yEntry = { lastDate: '', lastTeam: '', teams: {} };
              entry.byYear[meta.year] = yEntry;
            }
            if (meta.date && (!yEntry.lastDate || meta.date > yEntry.lastDate)) {
              yEntry.lastDate = meta.date;
              if (teamName) yEntry.lastTeam = teamName;
            } else if (!yEntry.lastTeam && teamName) {
              yEntry.lastTeam = teamName;
            }

            if (teamName) {
              allTeamSet.add(teamName);
              let tSet = teamsByYearSet.get(meta.year);
              if (!tSet) {
                tSet = new Set<string>();
                teamsByYearSet.set(meta.year, tSet);
              }
              tSet.add(teamName);
              const prevTeamDate = yEntry.teams[teamName] ?? '';
              if (!prevTeamDate || meta.date > prevTeamDate) {
                yEntry.teams[teamName] = meta.date;
              }
            }
          }
        };

        for (const row of batRows) record(row, 'bat');
        for (const row of bowlRows) record(row, 'bowl');

        const years = [...yearSet].sort((a, b) => b.localeCompare(a));
        const teamsByYear: Record<string, string[]> = {};
        for (const [y, tSet] of teamsByYearSet.entries()) {
          teamsByYear[y] = [...tSet].sort((a, b) => a.localeCompare(b));
        }

        return {
          byPlayer,
          years,
          teamsByYear,
          allTeams: [...allTeamSet].sort((a, b) => a.localeCompare(b)),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (isMissingMatchSchema(msg)) return empty;
        throw err;
      }
    },
  });
}

export function useMatchScorecard(matchId?: string) {
  return useQuery<MatchFullScorecard | null>({
    queryKey: matchQueryKeys.scorecard(matchId),
    enabled: isSupabaseConfigured && Boolean(matchId),
    queryFn: async () => {
      if (!matchId) return null;
      const sb = getSupabase();

      const [
        matchRes,
        inningsRows,
        battingRows,
        bowlingRows,
        extrasRows,
        fowRows,
        partRows,
        delCountRes,
        providerDataRes,
      ] =
        await Promise.all([
          sb
            .from('matches')
            .select(
              `
              *,
              league:leagues(id, code, name, country),
              tournament:tournaments(id, name, short_code, format, season),
              home_team:teams!matches_home_team_id_fkey(id, name, short_code, color_hex, logo_url),
              away_team:teams!matches_away_team_id_fkey(id, name, short_code, color_hex, logo_url),
              home_tournament_team:tournament_teams!matches_home_tournament_team_id_fkey(id, name, short_code, color_hex, logo_url),
              away_tournament_team:tournament_teams!matches_away_tournament_team_id_fkey(id, name, short_code, color_hex, logo_url)
            `
            )
            .eq('id', matchId)
            .maybeSingle(),
          fetchAllPages<MatchInnings>((from, to) =>
            sb
              .from('match_innings')
              .select('*')
              .eq('match_id', matchId)
              .order('innings_number', { ascending: true })
              .order('id', { ascending: true })
              .range(from, to)
          ),
          fetchAllPages<MatchBatting>((from, to) =>
            sb
              .from('match_batting')
              .select('*')
              .eq('match_id', matchId)
              .order('batting_position', { ascending: true })
              .order('id', { ascending: true })
              .range(from, to)
          ),
          fetchAllPages<MatchBowling>((from, to) =>
            sb
              .from('match_bowling')
              .select('*')
              .eq('match_id', matchId)
              .order('bowling_order', { ascending: true })
              .order('id', { ascending: true })
              .range(from, to)
          ),
          fetchAllPages<MatchExtras>((from, to) =>
            sb
              .from('match_extras')
              .select('*')
              .eq('match_id', matchId)
              .order('id', { ascending: true })
              .range(from, to)
          ),
          fetchAllPages<MatchFallOfWicket>((from, to) =>
            sb
              .from('match_fall_of_wickets')
              .select('*')
              .eq('match_id', matchId)
              .order('wicket_number', { ascending: true })
              .order('id', { ascending: true })
              .range(from, to)
          ),
          fetchAllPages<MatchPartnership>((from, to) =>
            sb
              .from('match_partnerships')
              .select('*')
              .eq('match_id', matchId)
              .order('wicket_number', { ascending: true })
              .order('id', { ascending: true })
              .range(from, to)
          ),
          sb
            .from('match_deliveries')
            .select('id', { count: 'exact', head: true })
            .eq('match_id', matchId),
          sb
            .from('match_provider_data')
            .select('*')
            .eq('match_id', matchId)
            .maybeSingle(),
        ]);

      if (matchRes.error) throw new Error(matchRes.error.message);
      if (!matchRes.data) return null;
      if (providerDataRes.error && !isMissingMatchSchema(providerDataRes.error.message)) {
        throw new Error(providerDataRes.error.message);
      }
      const match = matchRes.data as CricketMatch;
      if (match.venue_id) {
        const { data: venue, error: venueError } = await sb
          .from('venues')
          .select('*')
          .eq('id', match.venue_id)
          .maybeSingle();
        if (venueError && !isMissingMatchSchema(venueError.message)) throw new Error(venueError.message);
        match.venue_record = venue;
      }

      const hydratedInnings: MatchInnings[] = inningsRows.map((inn) => ({
        ...inn,
        batting: battingRows.filter((b) => b.innings_id === inn.id),
        bowling: bowlingRows.filter((bw) => bw.innings_id === inn.id),
        extras: extrasRows.find((ex) => ex.innings_id === inn.id) ?? null,
        fall_of_wickets: fowRows.filter((f) => f.innings_id === inn.id),
        partnerships: partRows.filter((p) => p.innings_id === inn.id),
      }));

      return {
        match,
        innings: hydratedInnings,
        deliveriesCount: delCountRes.count ?? 0,
        providerData: (providerDataRes.data ?? null) as MatchProviderData | null,
      };
    },
  });
}

export interface MatchPlayerImageInfo {
  cardImageUrl: string | null;
}

function isMissingOptionalColumn(message: string, column: string): boolean {
  const lowerMessage = message.toLowerCase();
  return (
    lowerMessage.includes(column) &&
    ['column', 'schema cache', 'does not exist', 'could not find'].some((phrase) =>
      lowerMessage.includes(phrase)
    )
  );
}

export function useMatchPlayerImages(playerIds: string[]) {
  const uniquePlayerIds = Array.from(new Set(playerIds.filter(Boolean))).sort();

  return useQuery<Record<string, MatchPlayerImageInfo>>({
    queryKey: matchQueryKeys.scorecardPlayerImages(uniquePlayerIds),
    enabled: isSupabaseConfigured && uniquePlayerIds.length > 0,
    queryFn: async () => {
      const sb = getSupabase();
      let includeCardImage = true;
      let players: Array<Record<string, unknown>> = [];
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const { data, error } = await sb
          .from('players')
          .select<string, Record<string, unknown>>(
            `id${includeCardImage ? ', card_image_url' : ''}`
          )
          .in('id', uniquePlayerIds);
        if (!error) {
          players = (data ?? []) as Array<Record<string, unknown>>;
          break;
        }
        const message = error.message.toLowerCase();
        const missingCardImage =
          includeCardImage && isMissingOptionalColumn(message, 'card_image_url');
        if (!missingCardImage) {
          throw new Error(error.message);
        }
        includeCardImage = false;
        if (attempt === 2) throw new Error(error.message);
      }
      return Object.fromEntries(
        players.map((player) => {
          return [
            String(player.id),
            {
              cardImageUrl: (player.card_image_url as string | null | undefined) ?? null,
            },
          ];
        })
      );
    },
  });
}

export function useMatchDeliveries(matchId?: string, enabled = false) {
  return useQuery<MatchDelivery[]>({
    queryKey: matchQueryKeys.deliveries(matchId),
    enabled: isSupabaseConfigured && Boolean(matchId) && enabled,
    queryFn: async () => {
      if (!matchId) return [];
      const sb = getSupabase();
      return fetchAllPages<MatchDelivery>((from, to) =>
        sb
          .from('match_deliveries')
          .select('*')
          .eq('match_id', matchId)
          .order('over_number', { ascending: true })
          .order('ball_number', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
      );
    },
  });
}

export interface SquadPlayerInfo {
  id: string;
  name: string;
  full_name?: string | null;
  nationality?: string;
  role: 'BAT' | 'BOWL' | 'AR' | 'WK';
  image_url: string | null;
  is_overseas: boolean;
  batting_style?: string | null;
  bowling_style?: string | null;
}

export interface SquadBenchCandidate {
  playerId: string | null;
  name: string;
  info: SquadPlayerInfo | null;
}

export interface MatchSquadData {
  playersById: Record<string, SquadPlayerInfo>;
  playersByNormName: Record<string, SquadPlayerInfo>;
  benchLeft: SquadBenchCandidate[];
  benchRight: SquadBenchCandidate[];
}

function normSquadText(val?: string | null): string {
  return (val ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function useMatchPlayingXIPlayers(params: {
  matchId?: string;
  playerIds: string[];
  enabled: boolean;
}) {
  const { matchId, playerIds, enabled } = params;
  const uniqueIds = [...new Set(playerIds.filter(Boolean))];

  return useQuery<{
    playersById: Record<string, SquadPlayerInfo>;
    playersByNormName: Record<string, SquadPlayerInfo>;
  }>({
    queryKey: [...matchQueryKeys.squad(matchId), 'xi', uniqueIds.length],
    enabled: isSupabaseConfigured && Boolean(matchId) && enabled && uniqueIds.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      const playersById: Record<string, SquadPlayerInfo> = {};
      const playersByNormName: Record<string, SquadPlayerInfo> = {};
      const ambiguousNames = new Set<string>();
      const cols = 'id, name, full_name, nationality, role, image_url, is_overseas, batting_style, bowling_style';

      for (let i = 0; i < uniqueIds.length; i += 150) {
        const chunk = uniqueIds.slice(i, i + 150);
        const { data, error } = await sb.from('players').select(cols).in('id', chunk);
        if (error) throw new Error(error.message);
        for (const p of (data ?? []) as SquadPlayerInfo[]) {
          playersById[p.id] = p;
          const norm = normSquadText(p.name);
          if (!norm || ambiguousNames.has(norm)) continue;
          if (playersByNormName[norm] && playersByNormName[norm].id !== p.id) {
            delete playersByNormName[norm];
            ambiguousNames.add(norm);
            continue;
          }
          playersByNormName[norm] = p;
        }
      }

      return { playersById, playersByNormName };
    },
  });
}

export function useMatchSquadPlayers(params: {
  matchId?: string;
  matchYear?: string;
  tournamentId?: string | null;
  format?: CricketFormat;
  leftTeamName: string;
  rightTeamName: string;
  playerIds: string[];
  playingPlayerIds: string[];
  playingNames: string[];
  enabled: boolean;
}) {
  const {
    matchId,
    matchYear,
    tournamentId,
    format,
    leftTeamName,
    rightTeamName,
    playerIds,
    playingPlayerIds,
    playingNames,
    enabled,
  } = params;
  const uniqueIds = [...new Set(playerIds.filter(Boolean))];
  const leftNorm = normSquadText(leftTeamName);
  const rightNorm = normSquadText(rightTeamName);

  return useQuery<MatchSquadData>({
    queryKey: [
      ...matchQueryKeys.squad(matchId),
      'bench',
      matchYear ?? '',
      tournamentId ?? '',
      format ?? '',
      leftNorm,
      rightNorm,
      uniqueIds.length,
    ],
    enabled: isSupabaseConfigured && Boolean(matchId) && enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      const playersById: Record<string, SquadPlayerInfo> = {};
      const playersByNormName: Record<string, SquadPlayerInfo> = {};
      const ambiguousNames = new Set<string>();

      const register = (p: SquadPlayerInfo) => {
        playersById[p.id] = p;
        const norm = normSquadText(p.name);
        if (!norm || ambiguousNames.has(norm)) return;
        if (playersByNormName[norm] && playersByNormName[norm].id !== p.id) {
          delete playersByNormName[norm];
          ambiguousNames.add(norm);
          return;
        }
        playersByNormName[norm] = p;
      };

      const cols = 'id, name, full_name, nationality, role, image_url, is_overseas, batting_style, bowling_style';

      const fetchPlayersByIds = async (ids: string[]) => {
        const missing = [...new Set(ids.filter((id) => id && !playersById[id]))];
        for (let i = 0; i < missing.length; i += 150) {
          const chunk = missing.slice(i, i + 150);
          const { data, error } = await sb.from('players').select(cols).in('id', chunk);
          if (error) throw new Error(error.message);
          for (const p of (data ?? []) as SquadPlayerInfo[]) {
            register(p);
          }
        }
      };

      // Fetch all players directly referenced in the current match Playing XI
      if (uniqueIds.length > 0) {
        await fetchPlayersByIds(uniqueIds);
      }

      const playingIdSet = new Set(playingPlayerIds.filter(Boolean));
      const playingNameSet = new Set(playingNames.map(normSquadText).filter(Boolean));

      const leftMap = new Map<string, { playerId: string | null; name: string }>();
      const rightMap = new Map<string, { playerId: string | null; name: string }>();

      const recordAppearance = (
        target: Map<string, { playerId: string | null; name: string }>,
        playerId: string | null,
        name: string
      ) => {
        const cleanName = (name || '').trim();
        const normName = normSquadText(cleanName);
        if (!playerId && !normName) return;
        if (playerId && playingIdSet.has(playerId)) return;
        if (normName && playingNameSet.has(normName)) return;
        const key = playerId ? `id:${playerId}` : `name:${normName}`;
        if (target.has(key)) return;
        // Guard against duplicate entry by name when same player also appeared without/with ID
        if (normName) {
          for (const [existingKey, existing] of target.entries()) {
            if (normSquadText(existing.name) === normName) {
              if (!existing.playerId && playerId) {
                target.delete(existingKey);
                target.set(key, { playerId, name: cleanName });
              }
              return;
            }
          }
        }
        target.set(key, { playerId, name: cleanName });
      };

      // Fetch matches in the same year (scoped by tournament when present, else format)
      const validYear = Boolean(matchYear && /^\d{4}$/.test(matchYear));
      if (validYear && (leftNorm || rightNorm)) {
        const yearStart = `${matchYear}-01-01`;
        const yearEnd = `${matchYear}-12-31`;

        const orFilters: string[] = [];
        for (const teamName of [leftTeamName, rightTeamName]) {
          const safe = (teamName || '').trim().replace(/"/g, '');
          if (safe) {
            orFilters.push(`home_team_name.ilike."${safe}"`);
            orFilters.push(`away_team_name.ilike."${safe}"`);
          }
        }

        if (orFilters.length > 0) {
          const buildMatchQuery = () => {
            let query = sb
              .from('matches')
              .select('id, home_team_name, away_team_name')
              .gte('match_date', yearStart)
              .lte('match_date', yearEnd)
              .or(orFilters.join(','))
              .order('id', { ascending: true });

            if (tournamentId) {
              query = query.eq('tournament_id', tournamentId);
            } else if (format) {
              query = query.eq('format', format);
            }
            return query;
          };

          const yearMatches = await fetchAllPages<{ id: string; home_team_name: string; away_team_name: string }>(
            (from, to) => buildMatchQuery().range(from, to)
          );
          if (yearMatches.length > 0) {
            const matchIds = (yearMatches as Array<{ id: string }>)
              .map((m) => m.id)
              .filter((id) => id && id !== matchId);

            if (matchIds.length > 0) {
              const allInnings: Array<{
                id: string;
                batting_team_name: string;
                bowling_team_name: string;
              }> = [];

              for (let i = 0; i < matchIds.length; i += 80) {
                const chunk = matchIds.slice(i, i + 80);
                const innData = await fetchAllPages<{
                  id: string;
                  batting_team_name: string;
                  bowling_team_name: string;
                }>((from, to) =>
                  sb
                    .from('match_innings')
                    .select('id, batting_team_name, bowling_team_name')
                    .in('match_id', chunk)
                    .order('id', { ascending: true })
                    .range(from, to)
                );
                allInnings.push(...innData);
              }

              const leftBatInnsIds: string[] = [];
              const leftBowlInnsIds: string[] = [];
              const rightBatInnsIds: string[] = [];
              const rightBowlInnsIds: string[] = [];

              for (const inn of allInnings) {
                const batNorm = normSquadText(inn.batting_team_name);
                const bowlNorm = normSquadText(inn.bowling_team_name);
                if (leftNorm && batNorm === leftNorm) leftBatInnsIds.push(inn.id);
                if (leftNorm && bowlNorm === leftNorm) leftBowlInnsIds.push(inn.id);
                if (rightNorm && batNorm === rightNorm) rightBatInnsIds.push(inn.id);
                if (rightNorm && bowlNorm === rightNorm) rightBowlInnsIds.push(inn.id);
              }

              const fetchAppearances = async (
                table: 'match_batting' | 'match_bowling',
                innsIds: string[],
                target: Map<string, { playerId: string | null; name: string }>
              ) => {
                for (let i = 0; i < innsIds.length; i += 80) {
                  const chunk = innsIds.slice(i, i + 80);
                  const rows = await fetchAllPages<{
                    player_id: string | null;
                    player_name: string;
                  }>((from, to) =>
                    sb
                      .from(table)
                      .select('player_id, player_name')
                      .in('innings_id', chunk)
                      .order('id', { ascending: true })
                      .range(from, to)
                  );
                  for (const row of rows) {
                    recordAppearance(target, row.player_id, row.player_name);
                  }
                }
              };

              await Promise.all([
                fetchAppearances('match_batting', leftBatInnsIds, leftMap),
                fetchAppearances('match_bowling', leftBowlInnsIds, leftMap),
                fetchAppearances('match_batting', rightBatInnsIds, rightMap),
                fetchAppearances('match_bowling', rightBowlInnsIds, rightMap),
              ]);
            }
          }
        }
      }

      // Fetch player profile info (avatar, role, overseas) for all discovered bench IDs
      const benchIds = [...leftMap.values(), ...rightMap.values()]
        .map((x) => x.playerId)
        .filter((id): id is string => Boolean(id));
      if (benchIds.length > 0) {
        await fetchPlayersByIds(benchIds);
      }

      const toCandidates = (
        map: Map<string, { playerId: string | null; name: string }>
      ): SquadBenchCandidate[] =>
        [...map.values()]
          .map((item) => {
            const info =
              (item.playerId ? playersById[item.playerId] : undefined) ??
              playersByNormName[normSquadText(item.name)] ??
              null;
            return {
              playerId: info?.id ?? item.playerId,
              name: item.name || info?.name || 'Unknown',
              info,
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name));

      return {
        playersById,
        playersByNormName,
        benchLeft: toCandidates(leftMap),
        benchRight: toCandidates(rightMap),
      };
    },
  });
}

export interface PreviousTeamLineup {
  matchId: string;
  matchDate: string | null;
  playerIds: string[];
  playerNames: string[];
}

export interface MatchPreviousLineupsData {
  left: PreviousTeamLineup | null;
  right: PreviousTeamLineup | null;
}

export function useMatchPreviousLineups(params: {
  matchId?: string;
  matchDate?: string | null;
  matchYear?: string;
  tournamentId?: string | null;
  format?: CricketFormat;
  leftTeamName: string;
  rightTeamName: string;
  enabled: boolean;
}) {
  const {
    matchId,
    matchDate,
    matchYear,
    tournamentId,
    format,
    leftTeamName,
    rightTeamName,
    enabled,
  } = params;
  const leftNorm = normSquadText(leftTeamName);
  const rightNorm = normSquadText(rightTeamName);
  const dateKey = (matchDate ?? '').slice(0, 10);

  return useQuery<MatchPreviousLineupsData>({
    queryKey: [
      ...matchQueryKeys.squad(matchId),
      'prev-xi',
      dateKey,
      matchYear ?? '',
      tournamentId ?? '',
      format ?? '',
      leftNorm,
      rightNorm,
    ],
    enabled:
      isSupabaseConfigured &&
      Boolean(matchId) &&
      Boolean(leftNorm || rightNorm) &&
      enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      const buildQuery = () => {
        let query = sb
          .from('matches')
          .select('id, match_date, season, format, tournament_id, home_team_name, away_team_name')
          .neq('id', matchId!)
          .order('match_date', { ascending: false })
          .order('id', { ascending: true });

        if (tournamentId) {
          query = query.eq('tournament_id', tournamentId);
        } else if (format) {
          query = query.eq('format', format);
        }

        if (dateKey) query = query.lte('match_date', dateKey);
        return query;
      }

      type CandidateMatch = {
        id: string;
        match_date: string | null;
        season: string | null;
        home_team_name: string | null;
        away_team_name: string | null;
      };

      let matchRows: CandidateMatch[];
      try {
        matchRows = await fetchAllPages<CandidateMatch>((from, to) =>
          buildQuery().range(from, to)
        );
      } catch (error) {
        if (isMissingMatchSchema(error instanceof Error ? error.message : '')) {
          return { left: null, right: null };
        }
        throw error;
      }

      const candidates = matchRows.filter((m) => {
        if (dateKey && m.match_date && m.match_date.slice(0, 10) >= dateKey) {
          return false;
        }
        if (!tournamentId && matchYear) {
          const yMatch =
            (m.match_date ?? '').match(/^(\d{4})/) ?? (m.season ?? '').match(/(\d{4})/);
          if (yMatch && yMatch[1] !== matchYear) return false;
        }
        return true;
      });

      const findPrevForTeam = (teamNorm: string): CandidateMatch | null => {
        if (!teamNorm) return null;
        for (const m of candidates) {
          if (
            normSquadText(m.home_team_name) === teamNorm ||
            normSquadText(m.away_team_name) === teamNorm
          ) {
            return m;
          }
        }
        return null;
      };

      const prevLeftMatch = findPrevForTeam(leftNorm);
      const prevRightMatch = findPrevForTeam(rightNorm);

      const targetMatchIds = [
        ...new Set(
          [prevLeftMatch?.id, prevRightMatch?.id].filter((id): id is string => Boolean(id))
        ),
      ];
      if (targetMatchIds.length === 0) {
        return { left: null, right: null };
      }

      const [innRows, batRows, bowlRows] = await Promise.all([
        fetchAllPages((from, to) =>
          sb
            .from('match_innings')
            .select('id, match_id, batting_team_name, bowling_team_name, super_over')
            .in('match_id', targetMatchIds)
            .order('id', { ascending: true })
            .range(from, to)
        ),
        fetchAllPages((from, to) =>
          sb
            .from('match_batting')
            .select('match_id, innings_id, player_id, player_name')
            .in('match_id', targetMatchIds)
            .order('id', { ascending: true })
            .range(from, to)
        ),
        fetchAllPages((from, to) =>
          sb
            .from('match_bowling')
            .select('match_id, innings_id, player_id, player_name')
            .in('match_id', targetMatchIds)
            .order('id', { ascending: true })
            .range(from, to)
        ),
      ]);

      const regInnings = (
        innRows as Array<{
          id: string;
          match_id: string;
          batting_team_name: string | null;
          bowling_team_name: string | null;
          super_over: boolean | null;
        }>
      ).filter((i) => !i.super_over);

      const battingRows = batRows as Array<{
        match_id: string;
        innings_id: string;
        player_id: string | null;
        player_name: string;
      }>;
      const bowlingRows = bowlRows as Array<{
        match_id: string;
        innings_id: string;
        player_id: string | null;
        player_name: string;
      }>;

      const buildLineup = (
        prevMatch: CandidateMatch | null,
        teamNorm: string
      ): PreviousTeamLineup | null => {
        if (!prevMatch || !teamNorm) return null;
        const mInnings = regInnings.filter((i) => i.match_id === prevMatch.id);
        const batInnIds = new Set(
          mInnings
            .filter((i) => normSquadText(i.batting_team_name) === teamNorm)
            .map((i) => i.id)
        );
        const bowlInnIds = new Set(
          mInnings
            .filter((i) => normSquadText(i.bowling_team_name) === teamNorm)
            .map((i) => i.id)
        );

        const idSet = new Set<string>();
        const nameSet = new Set<string>();
        const add = (playerId: string | null, name: string) => {
          if (playerId) idSet.add(playerId);
          const n = normSquadText(name);
          if (n) nameSet.add(n);
        };

        for (const r of battingRows) {
          if (r.match_id === prevMatch.id && batInnIds.has(r.innings_id)) {
            add(r.player_id, r.player_name);
          }
        }
        for (const r of bowlingRows) {
          if (r.match_id === prevMatch.id && bowlInnIds.has(r.innings_id)) {
            add(r.player_id, r.player_name);
          }
        }

        if (idSet.size === 0 && nameSet.size === 0) return null;

        return {
          matchId: prevMatch.id,
          matchDate: prevMatch.match_date,
          playerIds: [...idSet],
          playerNames: [...nameSet],
        };
      };

      return {
        left: buildLineup(prevLeftMatch, leftNorm),
        right: buildLineup(prevRightMatch, rightNorm),
      };
    },
  });
}

export function useMatchImportJobs(enabled = true) {
  return useQuery<MatchImportJob[]>({
    queryKey: matchQueryKeys.importJobs,
    enabled: isSupabaseConfigured && enabled,
    queryFn: async () => {
      const sb = getSupabase();
      try {
        return await fetchAllPages<MatchImportJob>((from, to) =>
          sb
            .from('match_import_jobs')
            .select('*')
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to)
        );
      } catch (error) {
        if (isMissingMatchSchema(error instanceof Error ? error.message : '')) return [];
        throw error;
      }
    },
  });
}

export function usePlayerExternalIds(enabled = true) {
  return useQuery<PlayerExternalId[]>({
    queryKey: matchQueryKeys.externalIds,
    enabled: isSupabaseConfigured && enabled,
    queryFn: async () => {
      const sb = getSupabase();
      try {
        return await fetchAllPages<PlayerExternalId>((from, to) =>
          sb
            .from('player_external_ids')
            .select('*')
            .order('id', { ascending: true })
            .range(from, to)
        );
      } catch (error) {
        if (isMissingMatchSchema(error instanceof Error ? error.message : '')) return [];
        throw error;
      }
    },
  });
}

export interface MatchDashboardMetrics {
  schemaReady: boolean;
  totalMatchesImported: number;
  tournamentsCovered: number;
  totalScorecards: number;
  lastImportDate: string | null;
  failedImports: number;
  missingPlayerMappings: number;
  unaggregatedMatches: number;
  statsLastAggregatedAt: string | null;
}

export function useMatchDashboardMetrics(enabled = true) {
  return useQuery<MatchDashboardMetrics>({
    queryKey: matchQueryKeys.dashboardMetrics,
    enabled: isSupabaseConfigured && enabled,
    queryFn: async () => {
      type MatchMetricRow = {
        id: string;
        tournament_id: string | null;
        status: string;
        stats_aggregated: boolean;
        stats_aggregated_at: string | null;
        data_source: string;
        created_at: string;
      };
      type ImportJobMetricRow = {
        id: string;
        status: string;
        failed_matches: number;
        completed_at: string | null;
        created_at: string;
      };

      let matches: MatchMetricRow[];
      let jobs: ImportJobMetricRow[];
      let unlinkedBatRows: Array<{ player_name: string }>;
      let unlinkedBowlRows: Array<{ player_name: string }>;
      let inningsRows: Array<{ match_id: string }>;
      try {
        [matches, jobs, unlinkedBatRows, unlinkedBowlRows, inningsRows] = await Promise.all([
          fetchAllTableRows<MatchMetricRow>(
            'matches',
            'id, tournament_id, status, stats_aggregated, stats_aggregated_at, data_source, created_at'
          ),
          fetchAllTableRows<ImportJobMetricRow>(
            'match_import_jobs',
            'id, status, failed_matches, completed_at, created_at',
            { orderBy: 'created_at', ascending: false }
          ),
          fetchAllTableRows<{ player_name: string }>(
            'match_batting',
            'player_name',
            { isNull: 'player_id', eq: ['did_not_bat', false] }
          ),
          fetchAllTableRows<{ player_name: string }>(
            'match_bowling',
            'player_name',
            { isNull: 'player_id' }
          ),
          fetchAllTableRows<{ match_id: string }>('match_innings', 'match_id'),
        ]);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (isMissingMatchSchema(message)) {
          return {
            schemaReady: false,
            totalMatchesImported: 0,
            tournamentsCovered: 0,
            totalScorecards: 0,
            lastImportDate: null,
            failedImports: 0,
            missingPlayerMappings: 0,
            unaggregatedMatches: 0,
            statsLastAggregatedAt: null,
          };
        }
        throw error;
      }

      const tournamentIds = new Set(
        matches.map((m) => m.tournament_id).filter(Boolean)
      );
      const scorecardMatchIds = new Set(inningsRows.map((i) => i.match_id));

      const missingNames = new Set<string>();
      for (const r of unlinkedBatRows) {
        if (r.player_name) missingNames.add(normalizePlayerName(r.player_name));
      }
      for (const r of unlinkedBowlRows) {
        if (r.player_name) missingNames.add(normalizePlayerName(r.player_name));
      }

      const failedImports = jobs.reduce((sum, j) => {
        if (j.status === 'failed' && j.failed_matches === 0) return sum + 1;
        return sum + (j.failed_matches ?? 0);
      }, 0);

      const unaggregatedMatches = matches.filter(
        (m) => m.status === 'Completed' && !m.stats_aggregated
      ).length;

      const latestAgg = matches
        .map((m) => m.stats_aggregated_at)
        .filter((v): v is string => Boolean(v))
        .sort()
        .pop() ?? null;

      return {
        schemaReady: true,
        totalMatchesImported: matches.length,
        tournamentsCovered: tournamentIds.size,
        totalScorecards: scorecardMatchIds.size,
        lastImportDate: jobs[0]?.completed_at ?? jobs[0]?.created_at ?? null,
        failedImports,
        missingPlayerMappings: missingNames.size,
        unaggregatedMatches,
        statsLastAggregatedAt: latestAgg,
      };
    },
  });
}

export async function fetchMatchExportBundle(params: {
  matches: CricketMatch[];
  players: Player[];
  includeDeliveries: boolean;
  careerFormat?: CricketFormat;
}) {
  const matchIds = params.matches.map((m) => m.id);
  if (matchIds.length === 0) {
    return {
      matches: [],
      innings: [],
      batting: [],
      bowling: [],
      extras: [],
      fallOfWickets: [],
      partnerships: [],
      deliveries: [],
      players: params.players,
      playerTournaments: await fetchAllTableRows<PlayerTournamentStats>(
        'player_tournaments',
        '*, tournament:tournaments(id, name, short_code, format, season)'
      ),
      careerFormat: params.careerFormat,
    };
  }

  const [innings, batting, bowling, extras, fallOfWickets, partnerships, playerTournaments, deliveries] =
    await Promise.all([
      fetchMatchTableRows<MatchInnings>('match_innings', '*', matchIds),
      fetchMatchTableRows<MatchBatting>('match_batting', '*', matchIds),
      fetchMatchTableRows<MatchBowling>('match_bowling', '*', matchIds),
      fetchMatchTableRows<MatchExtras>('match_extras', '*', matchIds),
      fetchMatchTableRows<MatchFallOfWicket>('match_fall_of_wickets', '*', matchIds),
      fetchMatchTableRows<MatchPartnership>('match_partnerships', '*', matchIds),
      fetchAllTableRows<PlayerTournamentStats>(
        'player_tournaments',
        '*, tournament:tournaments(id, name, short_code, format, season)'
      ),
      params.includeDeliveries
        ? fetchMatchTableRows<MatchDelivery>('match_deliveries', '*', matchIds)
        : Promise.resolve([] as MatchDelivery[]),
    ]);

  return {
    matches: params.matches,
    innings,
    batting,
    bowling,
    extras,
    fallOfWickets,
    partnerships,
    deliveries,
    players: params.players,
    playerTournaments,
    careerFormat: params.careerFormat,
  };
}

export interface PlayerMatchScoreEntry {
  match: CricketMatch;
  opponentName: string;
  playerTeamName: string;
  isPotm: boolean;
  fastestFiftyBalls: number | null;
  fastestHundredBalls: number | null;
  battingEntries: Array<MatchBatting & { innings: MatchInnings | null }>;
  bowlingEntries: Array<MatchBowling & { innings: MatchInnings | null }>;
  bowlingWicketEntries: Array<
    MatchBatting & { innings: MatchInnings | null; battingStyle: string | null }
  >;
}

export function usePlayerMatchScores(playerId?: string, enabled = true) {
  return useQuery<PlayerMatchScoreEntry[]>({
    queryKey: matchQueryKeys.playerScores(playerId),
    enabled: isSupabaseConfigured && Boolean(playerId) && enabled,
    queryFn: async () => {
      if (!playerId) return [];
      const sb = getSupabase();

      const selectFields = `
        *,
        innings:match_innings(id, innings_number, batting_team_name, bowling_team_name, total_runs, total_wickets, overs, declared, super_over),
        match:matches(
          id, title, format, season, series_name, match_number, league_id, tournament_id,
          home_team_name, away_team_name, venue, match_date, match_result,
          winning_team, player_of_match_player_id, player_of_match_name, status, data_source,
          league:leagues(id, code, name),
          tournament:tournaments(id, name, short_code, format, season),
          home_team:teams!matches_home_team_id_fkey(id, name, short_code, logo_url),
          away_team:teams!matches_away_team_id_fkey(id, name, short_code, logo_url),
          home_tournament_team:tournament_teams!matches_home_tournament_team_id_fkey(id, name, short_code, logo_url),
          away_tournament_team:tournament_teams!matches_away_tournament_team_id_fkey(id, name, short_code, logo_url)
        )
      `;

      type BatJoin = MatchBatting & { innings: MatchInnings | null; match: CricketMatch | null };
      type BowlJoin = MatchBowling & { innings: MatchInnings | null; match: CricketMatch | null };

      let batRows: BatJoin[];
      let bowlRows: BowlJoin[];
      let bowlingWicketRows: BatJoin[];
      try {
        [batRows, bowlRows, bowlingWicketRows] = await Promise.all([
          fetchAllPages<BatJoin>((from, to) =>
            sb
              .from('match_batting')
              .select(selectFields)
              .eq('player_id', playerId)
              .order('id', { ascending: true })
              .range(from, to)
          ),
          fetchAllPages<BowlJoin>((from, to) =>
            sb
              .from('match_bowling')
              .select(selectFields)
              .eq('player_id', playerId)
              .order('id', { ascending: true })
              .range(from, to)
          ),
          fetchAllPages<BatJoin>((from, to) =>
            sb
              .from('match_batting')
              .select(selectFields)
              .eq('bowler_player_id', playerId)
              .eq('is_not_out', false)
              .order('id', { ascending: true })
              .range(from, to)
          ),
        ]);
      } catch (error) {
        if (isMissingMatchSchema(error instanceof Error ? error.message : '')) return [];
        throw error;
      }

      const dismissedPlayerIds = [
        ...new Set(
          bowlingWicketRows
            .map((row) => row.player_id)
            .filter((dismissedPlayerId): dismissedPlayerId is string => Boolean(dismissedPlayerId))
        ),
      ];
      const battingStyleByPlayerId = new Map<string, string | null>();
      for (let i = 0; i < dismissedPlayerIds.length; i += 150) {
        const { data: styleRows, error: styleError } = await sb
          .from('players')
          .select('id, batting_style')
          .in('id', dismissedPlayerIds.slice(i, i + 150));
        if (styleError) throw new Error(styleError.message);
        for (const styleRow of styleRows ?? []) {
          battingStyleByPlayerId.set(styleRow.id, styleRow.batting_style);
        }
      }

      type PlayerDelivery = Pick<
        MatchDelivery,
        'id' | 'match_id' | 'innings_id' | 'over_number' | 'ball_number' | 'runs_batter' | 'extras_type'
      >;
      const potentialFiftyInnings = new Set(
        batRows
          .filter(
            (row) =>
              !row.did_not_bat &&
              !row.innings?.super_over &&
              Number(row.runs) >= 50
          )
          .map((row) => row.innings_id)
      );
      const potentialFiftyMatchIds = [
        ...new Set(
          batRows
            .filter((row) => potentialFiftyInnings.has(row.innings_id))
            .map((row) => row.match?.id)
            .filter((matchId): matchId is string => Boolean(matchId))
        ),
      ];
      const playerDeliveries: PlayerDelivery[] = [];
      try {
        for (let index = 0; index < potentialFiftyMatchIds.length; index += 100) {
          const matchIds = potentialFiftyMatchIds.slice(index, index + 100);
          playerDeliveries.push(
            ...(await fetchAllPages<PlayerDelivery>((from, to) =>
              sb
                .from('match_deliveries')
                .select('id, match_id, innings_id, over_number, ball_number, runs_batter, extras_type')
                .in('match_id', matchIds)
                .eq('batter_player_id', playerId)
                .order('over_number', { ascending: true })
                .order('ball_number', { ascending: true })
                .order('id', { ascending: true })
                .range(from, to)
            ))
          );
        }
      } catch (error) {
        if (!isMissingMatchSchema(error instanceof Error ? error.message : String(error))) {
          throw error;
        }
      }

      const deliveriesByInnings = new Map<string, PlayerDelivery[]>();
      for (const delivery of playerDeliveries) {
        if (!potentialFiftyInnings.has(delivery.innings_id)) continue;
        const inningsDeliveries = deliveriesByInnings.get(delivery.innings_id) ?? [];
        inningsDeliveries.push(delivery);
        deliveriesByInnings.set(delivery.innings_id, inningsDeliveries);
      }
      const fastestMilestonesByMatch = new Map<
        string,
        { fifty: number | null; hundred: number | null }
      >();
      for (const inningsDeliveries of deliveriesByInnings.values()) {
        inningsDeliveries.sort(
          (a, b) =>
            a.over_number - b.over_number ||
            a.ball_number - b.ball_number ||
            a.id.localeCompare(b.id)
        );
        let runs = 0;
        let ballsFaced = 0;
        let fastestFiftyBalls: number | null = null;
        let fastestHundredBalls: number | null = null;
        for (const delivery of inningsDeliveries) {
          runs += Number(delivery.runs_batter) || 0;
          if (!String(delivery.extras_type ?? '').toLowerCase().includes('wide')) ballsFaced += 1;
          if (runs >= 50 && fastestFiftyBalls === null) fastestFiftyBalls = ballsFaced;
          if (runs >= 100 && fastestHundredBalls === null) fastestHundredBalls = ballsFaced;
          if (fastestFiftyBalls !== null && fastestHundredBalls !== null) break;
        }
        if (fastestFiftyBalls !== null || fastestHundredBalls !== null) {
          const matchId = inningsDeliveries[0]?.match_id;
          if (!matchId) continue;
          const fastest = fastestMilestonesByMatch.get(matchId) ?? {
            fifty: null,
            hundred: null,
          };
          fastestMilestonesByMatch.set(matchId, {
            fifty:
              fastestFiftyBalls === null
                ? fastest.fifty
                : fastest.fifty === null
                  ? fastestFiftyBalls
                  : Math.min(fastest.fifty, fastestFiftyBalls),
            hundred:
              fastestHundredBalls === null
                ? fastest.hundred
                : fastest.hundred === null
                  ? fastestHundredBalls
                  : Math.min(fastest.hundred, fastestHundredBalls),
          });
        }
      }

      const byMatch = new Map<string, PlayerMatchScoreEntry>();

      const getOrCreate = (m: CricketMatch): PlayerMatchScoreEntry => {
        let entry = byMatch.get(m.id);
        if (!entry) {
          entry = {
            match: m,
            opponentName: '',
            playerTeamName: '',
            isPotm: m.player_of_match_player_id === playerId,
            fastestFiftyBalls: fastestMilestonesByMatch.get(m.id)?.fifty ?? null,
            fastestHundredBalls: fastestMilestonesByMatch.get(m.id)?.hundred ?? null,
            battingEntries: [],
            bowlingEntries: [],
            bowlingWicketEntries: [],
          };
          byMatch.set(m.id, entry);
        }
        return entry;
      };
      const isNamedPlayerOfMatch = (match: CricketMatch, playerName: string) => {
        const normalizeName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
        const playerOfMatchName = normalizeName(match.player_of_match_name ?? '');
        return Boolean(playerOfMatchName) && playerOfMatchName === normalizeName(playerName);
      };

      for (const row of batRows) {
        if (!row.match) continue;
        const entry = getOrCreate(row.match);
        if (isNamedPlayerOfMatch(row.match, row.player_name)) entry.isPotm = true;
        entry.battingEntries.push(row);
        if (!entry.playerTeamName && row.innings?.batting_team_name) {
          entry.playerTeamName = row.innings.batting_team_name;
          entry.opponentName = row.innings.bowling_team_name;
        }
      }

      for (const row of bowlRows) {
        if (!row.match) continue;
        const entry = getOrCreate(row.match);
        if (isNamedPlayerOfMatch(row.match, row.player_name)) entry.isPotm = true;
        entry.bowlingEntries.push(row);
        if (!entry.playerTeamName && row.innings?.bowling_team_name) {
          entry.playerTeamName = row.innings.bowling_team_name;
          entry.opponentName = row.innings.batting_team_name;
        }
      }

      for (const row of bowlingWicketRows) {
        if (!row.match) continue;
        const entry = getOrCreate(row.match);
        entry.bowlingWicketEntries.push({
          ...row,
          battingStyle: row.player_id ? battingStyleByPlayerId.get(row.player_id) ?? null : null,
        });
      }

      const entries = [...byMatch.values()].map((entry) => {
        const fastest = fastestMilestonesByMatch.get(entry.match.id);
        entry.fastestFiftyBalls = fastest?.fifty ?? null;
        entry.fastestHundredBalls = fastest?.hundred ?? null;
        entry.battingEntries.sort(
          (a, b) => (a.innings?.innings_number ?? 0) - (b.innings?.innings_number ?? 0)
        );
        entry.bowlingEntries.sort(
          (a, b) => (a.innings?.innings_number ?? 0) - (b.innings?.innings_number ?? 0)
        );
        entry.bowlingWicketEntries.sort(
          (a, b) => (a.innings?.innings_number ?? 0) - (b.innings?.innings_number ?? 0)
        );
        if (!entry.opponentName) {
          entry.opponentName = `${entry.match.home_team_name} vs ${entry.match.away_team_name}`;
        }
        return entry;
      });

      entries.sort((a, b) => {
        const dateCmp = (b.match.match_date || '').localeCompare(a.match.match_date || '');
        if (dateCmp !== 0) return dateCmp;
        return (b.match.created_at || '').localeCompare(a.match.created_at || '');
      });

      return entries;
    },
  });
}

// ============================================================================
// MUTATIONS
// ============================================================================

export function useUpsertMatchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id?: string; values: unknown }) => {
      const sb = getSupabase();
      const parsed = matchEditSchema.parse(input.values);

      if (input.id) {
        const { data, error } = await sb
          .from('matches')
          .update(parsed)
          .eq('id', input.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        return data as CricketMatch;
      }

      const { data, error } = await sb
        .from('matches')
        .insert(parsed)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as CricketMatch;
    },
    onSuccess: (match) => {
      qc.invalidateQueries({ queryKey: ['matches'] });
      qc.invalidateQueries({ queryKey: matchQueryKeys.scorecard(match.id) });
      qc.invalidateQueries({ queryKey: matchQueryKeys.dashboardMetrics });
    },
  });
}

export function useUpdateMatchTeamLinksMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      matchId: string;
      homeTeamId: string | null;
      awayTeamId: string | null;
    }) => {
      const sb = getSupabase();
      const { error } = await sb
        .from('matches')
        .update({
          home_team_id: input.homeTeamId,
          away_team_id: input.awayTeamId,
        })
        .eq('id', input.matchId);
      if (error) throw new Error(error.message);
      return input;
    },
    onSuccess: ({ matchId }) => {
      qc.invalidateQueries({ queryKey: ['matches'] });
      qc.invalidateQueries({ queryKey: matchQueryKeys.scorecard(matchId) });
    },
  });
}

export function useDeleteMatchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (matchId: string) => {
      const sb = getSupabase();
      const { error } = await sb.from('matches').delete().eq('id', matchId);
      if (error) throw new Error(error.message);
      return matchId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['matches'] });
      qc.invalidateQueries({ queryKey: matchQueryKeys.dashboardMetrics });
      qc.invalidateQueries({ queryKey: ['player-match-scores'] });
    },
  });
}

export interface SaveScorecardInningsInput {
  id?: string;
  innings_number: number;
  batting_team_name: string;
  bowling_team_name: string;
  total_runs: number;
  total_wickets: number;
  overs: string;
  run_rate: number;
  target_runs: number | null;
  declared: boolean;
  super_over: boolean;
  batting: Array<{
    player_id: string | null;
    player_name: string;
    batting_position: number;
    dismissal_text: string;
    dismissal_kind: string;
    bowler_player_id: string | null;
    bowler_name: string;
    fielder_player_id: string | null;
    fielder_name: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strike_rate: number;
    is_not_out: boolean;
    did_not_bat: boolean;
  }>;
  bowling: Array<{
    player_id: string | null;
    player_name: string;
    bowling_order: number;
    overs: string;
    balls_bowled: number;
    maidens: number;
    runs_conceded: number;
    wickets: number;
    economy: number;
    wides: number;
    no_balls: number;
    dots: number;
  }>;
  extras: {
    byes: number;
    leg_byes: number;
    wides: number;
    no_balls: number;
    penalty: number;
    total_extras: number;
  };
  fall_of_wickets: Array<{
    wicket_number: number;
    score: number;
    overs: string;
    out_player_id: string | null;
    out_player_name: string;
  }>;
  partnerships: Array<{
    wicket_number: number;
    batter1_player_id: string | null;
    batter1_name: string;
    batter2_player_id: string | null;
    batter2_name: string;
    runs: number;
    balls: number;
    batter1_runs: number;
    batter2_runs: number;
  }>;
}

export interface SaveMatchScorecardInput {
  matchId: string;
  innings: SaveScorecardInningsInput[];
  matchSummaryPatch?: {
    toss_winner?: string;
    toss_decision?: string;
    match_result?: string;
    winning_team?: string;
    player_of_match_player_id?: string | null;
    player_of_match_name?: string;
    status?: MatchStatus;
  };
}

export function useSaveMatchScorecardMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (input: SaveMatchScorecardInput) => {
      const sb = getSupabase();

      // Update match summary fields and mark stats_aggregated = false so player stats can be re-synced
      const matchPatch: Record<string, unknown> = {
        stats_aggregated: false,
      };
      if (input.matchSummaryPatch) {
        if (input.matchSummaryPatch.toss_winner !== undefined) {
          matchPatch.toss_winner = input.matchSummaryPatch.toss_winner;
        }
        if (input.matchSummaryPatch.toss_decision !== undefined) {
          matchPatch.toss_decision = input.matchSummaryPatch.toss_decision;
        }
        if (input.matchSummaryPatch.match_result !== undefined) {
          matchPatch.match_result = input.matchSummaryPatch.match_result;
        }
        if (input.matchSummaryPatch.winning_team !== undefined) {
          matchPatch.winning_team = input.matchSummaryPatch.winning_team;
        }
        if (input.matchSummaryPatch.player_of_match_player_id !== undefined) {
          matchPatch.player_of_match_player_id =
            input.matchSummaryPatch.player_of_match_player_id;
        }
        if (input.matchSummaryPatch.player_of_match_name !== undefined) {
          matchPatch.player_of_match_name = input.matchSummaryPatch.player_of_match_name;
        }
        if (input.matchSummaryPatch.status !== undefined) {
          matchPatch.status = input.matchSummaryPatch.status;
        }
      }

      const { error: mErr } = await sb
        .from('matches')
        .update(matchPatch)
        .eq('id', input.matchId);
      if (mErr) throw new Error(mErr.message);

      // Load existing innings so we preserve deliveries attached to unchanged innings IDs
      const { data: existingInningsRows, error: exInnErr } = await sb
        .from('match_innings')
        .select('id, innings_number')
        .eq('match_id', input.matchId);
      if (exInnErr) throw new Error(exInnErr.message);

      const existingByNumber = new Map<number, string>();
      for (const row of (existingInningsRows ?? []) as Array<{
        id: string;
        innings_number: number;
      }>) {
        existingByNumber.set(row.innings_number, row.id);
      }

      const keptInningsNumbers = new Set(input.innings.map((i) => i.innings_number));
      const inningsToDeleteIds = ((existingInningsRows ?? []) as Array<{
        id: string;
        innings_number: number;
      }>)
        .filter((r) => !keptInningsNumbers.has(r.innings_number))
        .map((r) => r.id);

      if (inningsToDeleteIds.length > 0) {
        const { error: delInnErr } = await sb
          .from('match_innings')
          .delete()
          .in('id', inningsToDeleteIds);
        if (delInnErr) throw new Error(delInnErr.message);
      }

      // Upsert each innings and replace its batting, bowling, extras, FOW, partnerships
      for (const inn of input.innings) {
        const targetId = inn.id ?? existingByNumber.get(inn.innings_number);
        const innPayload = {
          match_id: input.matchId,
          innings_number: inn.innings_number,
          batting_team_name: inn.batting_team_name.trim(),
          bowling_team_name: inn.bowling_team_name.trim(),
          total_runs: inn.total_runs,
          total_wickets: inn.total_wickets,
          overs: inn.overs.trim() || '0.0',
          run_rate: inn.run_rate,
          target_runs: inn.target_runs,
          declared: inn.declared,
          super_over: inn.super_over,
        };

        let inningsId: string;
        if (targetId) {
          const { data: upd, error: uErr } = await sb
            .from('match_innings')
            .update(innPayload)
            .eq('id', targetId)
            .select('id')
            .single();
          if (uErr || !upd) throw new Error(uErr?.message || 'Failed to update innings');
          inningsId = upd.id;
        } else {
          const { data: ins, error: iErr } = await sb
            .from('match_innings')
            .insert(innPayload)
            .select('id')
            .single();
          if (iErr || !ins) throw new Error(iErr?.message || 'Failed to create innings');
          inningsId = ins.id;
        }

        // Replace non-delivery child tables for this innings
        const [batDel, bowlDel, extDel, fowDel, partDel] = await Promise.all([
          sb.from('match_batting').delete().eq('innings_id', inningsId),
          sb.from('match_bowling').delete().eq('innings_id', inningsId),
          sb.from('match_extras').delete().eq('innings_id', inningsId),
          sb.from('match_fall_of_wickets').delete().eq('innings_id', inningsId),
          sb.from('match_partnerships').delete().eq('innings_id', inningsId),
        ]);
        const delErr = batDel.error || bowlDel.error || extDel.error || fowDel.error || partDel.error;
        if (delErr) throw new Error(delErr.message);

        const cleanBatting = inn.batting.filter((b) => b.player_name.trim().length > 0);
        const cleanBowling = inn.bowling.filter((bw) => bw.player_name.trim().length > 0);
        const cleanFow = inn.fall_of_wickets.filter(
          (f) => f.out_player_name.trim().length > 0
        );
        const cleanPart = inn.partnerships.filter(
          (p) => p.batter1_name.trim().length > 0 || p.batter2_name.trim().length > 0
        );

        const childWrites = [
          ...(cleanBatting.length > 0
            ? [
                sb.from('match_batting').insert(
                  cleanBatting.map((b, idx) => ({
                    match_id: input.matchId,
                    innings_id: inningsId,
                    player_id: b.player_id || null,
                    player_name: b.player_name.trim(),
                    batting_position: idx + 1,
                    dismissal_text:
                      b.dismissal_text.trim() || (b.is_not_out ? 'not out' : 'out'),
                    dismissal_kind:
                      b.dismissal_kind.trim() || (b.is_not_out ? 'not out' : 'out'),
                    bowler_player_id: b.bowler_player_id || null,
                    bowler_name: b.bowler_name.trim(),
                    fielder_player_id: b.fielder_player_id || null,
                    fielder_name: b.fielder_name.trim(),
                    runs: b.runs,
                    balls: b.balls,
                    fours: b.fours,
                    sixes: b.sixes,
                    strike_rate: b.strike_rate,
                    is_not_out: b.is_not_out,
                    did_not_bat: b.did_not_bat,
                  }))
                ),
              ]
            : []),
          ...(cleanBowling.length > 0
            ? [
                sb.from('match_bowling').insert(
                  cleanBowling.map((bw, idx) => ({
                    match_id: input.matchId,
                    innings_id: inningsId,
                    player_id: bw.player_id || null,
                    player_name: bw.player_name.trim(),
                    bowling_order: idx + 1,
                    overs: bw.overs.trim() || '0.0',
                    balls_bowled: bw.balls_bowled,
                    maidens: bw.maidens,
                    runs_conceded: bw.runs_conceded,
                    wickets: bw.wickets,
                    economy: bw.economy,
                    wides: bw.wides,
                    no_balls: bw.no_balls,
                    dots: bw.dots,
                  }))
                ),
              ]
            : []),
          sb.from('match_extras').insert({
            match_id: input.matchId,
            innings_id: inningsId,
            byes: inn.extras.byes,
            leg_byes: inn.extras.leg_byes,
            wides: inn.extras.wides,
            no_balls: inn.extras.no_balls,
            penalty: inn.extras.penalty,
            total_extras: inn.extras.total_extras,
          }),
          ...(cleanFow.length > 0
            ? [
                sb.from('match_fall_of_wickets').insert(
                  cleanFow.map((f, idx) => ({
                    match_id: input.matchId,
                    innings_id: inningsId,
                    wicket_number: f.wicket_number || idx + 1,
                    score: f.score,
                    overs: f.overs.trim() || '0.0',
                    out_player_id: f.out_player_id || null,
                    out_player_name: f.out_player_name.trim(),
                  }))
                ),
              ]
            : []),
          ...(cleanPart.length > 0
            ? [
                sb.from('match_partnerships').insert(
                  cleanPart.map((p, idx) => ({
                    match_id: input.matchId,
                    innings_id: inningsId,
                    wicket_number: p.wicket_number || idx + 1,
                    batter1_player_id: p.batter1_player_id || null,
                    batter1_name: p.batter1_name.trim(),
                    batter2_player_id: p.batter2_player_id || null,
                    batter2_name: p.batter2_name.trim(),
                    runs: p.runs,
                    balls: p.balls,
                    batter1_runs: p.batter1_runs,
                    batter2_runs: p.batter2_runs,
                  }))
                ),
              ]
            : []),
        ];
        const childResults = await Promise.all(childWrites);
        const childError = childResults.find((result) => result.error)?.error;
        if (childError) throw new Error(childError.message);
      }

      return input.matchId;
    },
    onSuccess: (matchId) => {
      qc.invalidateQueries({ queryKey: ['matches'] });
      qc.invalidateQueries({ queryKey: matchQueryKeys.scorecard(matchId) });
      qc.invalidateQueries({ queryKey: matchQueryKeys.dashboardMetrics });
      qc.invalidateQueries({ queryKey: ['player-match-scores'] });
    },
  });
}

export function useSavePlayerExternalMappingsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      mappings: Array<{
        player_id: string;
        data_source: string;
        external_player_id: string;
        external_name: string;
      }>
    ) => {
      if (mappings.length === 0) return;
      const sb = getSupabase();
      const { error } = await sb
        .from('player_external_ids')
        .upsert(mappings, { onConflict: 'data_source,external_player_id' });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: matchQueryKeys.externalIds });
      qc.invalidateQueries({ queryKey: matchQueryKeys.dashboardMetrics });
    },
  });
}

export interface PlayerResolutionChoice {
  playerId: string | null;
  externalPlayerId?: string;
  externalName: string;
  roleHint?: 'WK' | 'BAT' | 'AR' | 'BOWL';
  teamNames?: string[];
}

export function useBulkCreateMissingPlayersMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      dataSource: string;
      leagueId: string | null;
      defaultNationality?: string;
      teams: Team[];
      items: Array<{
        key: string;
        externalName: string;
        externalPlayerId?: string;
        roleHint?: 'WK' | 'BAT' | 'AR' | 'BOWL';
        teamNames?: string[];
      }>;
    }) => {
      if (input.items.length === 0) {
        return { created: 0, linkedExisting: 0, resolutions: {} as Record<string, string> };
      }
      const sb = getSupabase();
      const { data: livePlayers, error: lpErr } = await sb
        .from('players')
        .select('id, name');
      if (lpErr) throw new Error(lpErr.message);

      const existingByNorm = new Map<string, string>();
      for (const p of (livePlayers ?? []) as Array<{ id: string; name: string }>) {
        const norm = normalizePlayerName(p.name);
        if (norm && !existingByNorm.has(norm)) {
          existingByNorm.set(norm, p.id);
        }
      }

      const resolveTeamId = (teamName: string): string | null => {
        const clean = teamName.trim().toLowerCase();
        if (!clean) return null;
        const found = input.teams.find(
          (t) =>
            t.name.trim().toLowerCase() === clean ||
            t.short_code.trim().toLowerCase() === clean
        );
        return found?.id ?? null;
      };

      const resolutions: Record<string, string> = {};
      const toCreateByNorm = new Map<
        string,
        {
          items: typeof input.items;
          externalName: string;
          role: 'WK' | 'BAT' | 'AR' | 'BOWL';
          teamId: string | null;
        }
      >();
      let linkedExisting = 0;

      for (const item of input.items) {
        const norm = normalizePlayerName(item.externalName);
        if (!norm) continue;
        const existingId = existingByNorm.get(norm);
        if (existingId) {
          resolutions[item.key] = existingId;
          linkedExisting += 1;
          continue;
        }
        const batch = toCreateByNorm.get(norm);
        if (batch) {
          batch.items.push(item);
        } else {
          const teamId =
            (item.teamNames ?? [])
              .map((t) => resolveTeamId(t))
              .find((id): id is string => Boolean(id)) ?? null;
          toCreateByNorm.set(norm, {
            items: [item],
            externalName: item.externalName.trim(),
            role: item.roleHint ?? 'BAT',
            teamId,
          });
        }
      }

      const batchEntries = [...toCreateByNorm.entries()];
      const defaultNationality = input.defaultNationality?.trim() || 'Unknown';
      const externalMappings: Array<{
        player_id: string;
        data_source: string;
        external_player_id: string;
        external_name: string;
      }> = [];
      const teamLinks: Array<{ player_id: string; team_id: string }> = [];
      let created = 0;

      for (let idx = 0; idx < batchEntries.length; idx += 100) {
        const slice = batchEntries.slice(idx, idx + 100);
        const { data: insertedRows, error: insErr } = await sb
          .from('players')
          .insert(
            slice.map(([, entry]) => ({
              name: entry.externalName,
              role: entry.role,
              nationality: defaultNationality,
              is_overseas: false,
              credits: 8.5,
              league_id: input.leagueId || null,
              team_id: entry.teamId,
              is_active: true,
            }))
          )
          .select('id, name');
        if (insErr) throw new Error(insErr.message);

        const rows = (insertedRows ?? []) as Array<{ id: string; name: string }>;
        for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
          const row = rows[rIdx];
          const original = slice[rIdx]?.[1];
          created += 1;
          if (original) {
            for (const it of original.items) {
              resolutions[it.key] = row.id;
              if (it.externalPlayerId) {
                externalMappings.push({
                  player_id: row.id,
                  data_source: input.dataSource,
                  external_player_id: it.externalPlayerId,
                  external_name: it.externalName,
                });
              }
            }
            if (original.teamId) {
              teamLinks.push({ player_id: row.id, team_id: original.teamId });
            }
          }
        }
      }

      if (teamLinks.length > 0) {
        for (let idx = 0; idx < teamLinks.length; idx += 200) {
          await sb
            .from('player_teams')
            .upsert(teamLinks.slice(idx, idx + 200), {
              onConflict: 'player_id,team_id',
              ignoreDuplicates: true,
            });
        }
      }

      for (const item of input.items) {
        if (item.externalPlayerId && resolutions[item.key]) {
          const alreadyQueued = externalMappings.some(
            (m) => m.external_player_id === item.externalPlayerId
          );
          if (!alreadyQueued) {
            externalMappings.push({
              player_id: resolutions[item.key],
              data_source: input.dataSource,
              external_player_id: item.externalPlayerId,
              external_name: item.externalName,
            });
          }
        }
      }

      if (externalMappings.length > 0) {
        for (let idx = 0; idx < externalMappings.length; idx += 200) {
          await sb
            .from('player_external_ids')
            .upsert(externalMappings.slice(idx, idx + 200), {
              onConflict: 'data_source,external_player_id',
            });
        }
      }

      return { created, linkedExisting, resolutions };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['players'] });
      qc.invalidateQueries({ queryKey: matchQueryKeys.externalIds });
      qc.invalidateQueries({ queryKey: matchQueryKeys.dashboardMetrics });
    },
  });
}

function createTeamShortCode(name: string, reserved: Set<string>, maxLength: number): string {
  const tokens = normalizeTeamIdentity(name).split(' ').filter(Boolean);
  const initials = tokens.map((token) => token[0]).join('');
  const base = (initials.length >= 2 ? initials : tokens.join('').slice(0, 2))
    .toUpperCase()
    .slice(0, maxLength)
    .padEnd(2, 'X');
  let suffix = 0;
  let candidate = base;
  while (reserved.has(candidate.toLowerCase())) {
    suffix += 1;
    const suffixText = String(suffix);
    candidate = `${base.slice(0, Math.max(0, maxLength - suffixText.length))}${suffixText}`.slice(
      0,
      maxLength
    );
  }
  reserved.add(candidate.toLowerCase());
  return candidate;
}

export interface RunImportJobInput {
  jobName: string;
  dataSource: MatchDataSource | string;
  scope: ImportScope;
  tournamentId: string | null;
  leagueId: string | null;
  season: string;
  scorecards: NormalizedScorecardPayload[];
  duplicatePolicy: 'skip' | 'update';
  autoCreateMissingPlayers?: boolean;
  defaultPlayerNationality?: string;
  playerResolutions: Record<string, PlayerResolutionChoice>;
  teamResolutions?: Record<string, string | null>;
  teams: Team[];
  tournaments: Tournament[];
  batchSize?: number;
  signal?: AbortSignal;
  onProgress?: (state: {
    processed: number;
    total: number;
    imported: number;
    updated: number;
    skipped: number;
    failed: number;
    currentTitle: string;
  }) => void;
}

export interface RunImportJobResult {
  jobId: string | null;
  status: MatchImportJob['status'];
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  teamsCreated: number;
  playersCreated: number;
  playersLinkedExisting: number;
  errors: Array<{ externalMatchId?: string; title?: string; message: string }>;
}

export function useRunMatchImportJobMutation() {
  const qc = useQueryClient();

  return useMutation<RunImportJobResult, Error, RunImportJobInput>({
    mutationFn: async (input) => {
      const sb = getSupabase();
      const {
        data: { user },
      } = await sb.auth.getUser();

      // Clone resolutions so we can populate auto-linked / auto-created player IDs safely
      const resolvedMap: Record<string, PlayerResolutionChoice> = {};
      for (const [k, v] of Object.entries(input.playerResolutions)) {
        resolvedMap[k] = { ...v };
      }

      const resolvePlayerId = (
        name: string,
        extId?: string
      ): string | null => {
        if (!name.trim()) return null;
        const byExtKey = extId ? `id:${extId}` : '';
        const byNameKey = `name:${normalizePlayerName(name)}`;
        if (byExtKey && resolvedMap[byExtKey]?.playerId) {
          return resolvedMap[byExtKey].playerId;
        }
        if (resolvedMap[byNameKey]?.playerId) {
          return resolvedMap[byNameKey].playerId;
        }
        // Check fallback iteration if external ID key wasn't provided on delivery/batsman row
        const normTarget = normalizePlayerName(name);
        for (const choice of Object.values(resolvedMap)) {
          if (choice.playerId && normalizePlayerName(choice.externalName) === normTarget) {
            return choice.playerId;
          }
        }
        return null;
      };

      const selectedTournament = input.tournaments.find(
        (t) => t.id === input.tournamentId
      );
      let resolvedTeams = [...input.teams];
      const createdTeamIdsBySource = new Map<string, string>();
      const resolvedTournamentTeams = new Map<string, TournamentTeam[]>();
      if (selectedTournament) {
        resolvedTournamentTeams.set(selectedTournament.id, [...(selectedTournament.teams ?? [])]);
      }
      const resolveTeamId = (teamName: string, leagueId = input.leagueId): string | null => {
        const clean = normalizeTeamIdentity(teamName);
        if (!clean || !leagueId) return null;
        const candidates = resolvedTeams.filter((team) => team.league_id === leagueId);
        const selectedId = input.teamResolutions?.[teamName];
        if (selectedId === '__create_new__') {
          return createdTeamIdsBySource.get(normalizeTeamIdentity(teamName)) ?? null;
        }
        if (selectedId && candidates.some((team) => team.id === selectedId)) return selectedId;
        return getUniqueTeamIdentityMatch(teamName, candidates)?.id ?? null;
      };
      const resolveTournamentTeamId = (
        teamName: string,
        tournamentId = input.tournamentId
      ): string | null => {
        if (!tournamentId) return null;
        const clean = normalizeTeamIdentity(teamName);
        if (!clean) return null;
        return getUniqueTeamIdentityMatch(
          teamName,
          resolvedTournamentTeams.get(tournamentId) ?? []
        )?.id ?? null;
      };

      const logs: MatchImportJob['logs'] = [];
      const errors: MatchImportJob['errors'] = [];
      const addLog = (level: 'info' | 'warn' | 'error', message: string) => {
        logs.push({ timestamp: new Date().toISOString(), level, message });
      };

      const leagueTeamNames = new Map<string, Map<string, string>>();
      const tournamentTeamNames = new Map<string, Map<string, string>>();
      const addTeamName = (
        target: Map<string, Map<string, string>>,
        contextId: string | null | undefined,
        teamName: string | null | undefined
      ) => {
        const cleanName = teamName?.trim() ?? '';
        const normalized = normalizeTeamIdentity(cleanName);
        if (!contextId || !normalized) return;
        const names = target.get(contextId) ?? new Map<string, string>();
        names.set(normalized, cleanName);
        target.set(contextId, names);
      };

      for (const scorecard of input.scorecards) {
        const scorecardLeagueId = scorecard.league_id ?? input.leagueId;
        const scorecardTournamentId = scorecard.tournament_id ?? input.tournamentId;
        const scorecardTeamNames = [
          scorecard.home_team_name,
          scorecard.away_team_name,
          ...scorecard.innings.flatMap((innings) => [
            innings.batting_team_name,
            innings.bowling_team_name,
          ]),
        ];
        for (const teamName of scorecardTeamNames) {
          addTeamName(leagueTeamNames, scorecardLeagueId, teamName);
          addTeamName(tournamentTeamNames, scorecardTournamentId, teamName);
        }
      }

      const leagueIds = [...leagueTeamNames.keys()];
      const playerLeagueId =
        input.leagueId ?? (leagueIds.length === 1 ? leagueIds[0] : null);
      for (const choice of Object.values(resolvedMap)) {
        for (const teamName of choice.teamNames ?? []) {
          addTeamName(leagueTeamNames, playerLeagueId, teamName);
        }
      }

      let teamsCreated = 0;
      for (const [leagueId, names] of leagueTeamNames) {
        const { data: existingRows, error: existingError } = await sb
          .from('teams')
          .select('id, league_id, name, short_code, color_hex, logo_url, is_active')
          .eq('league_id', leagueId);
        if (existingError) {
          throw new Error(`Unable to inspect league teams: ${existingError.message}`);
        }
        const existingTeams = (existingRows ?? []) as Team[];
        const teamExists = (name: string, rows: Team[]) => {
          const selectedId = input.teamResolutions?.[name];
          if (selectedId === '__create_new__') return false;
          if (selectedId && rows.some((team) => team.id === selectedId)) return true;
          return getUniqueTeamIdentityMatch(name, rows) !== null;
        };
        const reservedCodes = new Set(
          existingTeams.map((team) => team.short_code.trim().toLowerCase())
        );
        const missingNames = [...names.values()].filter(
          (name) => !teamExists(name, existingTeams)
        );
        let createdTeams: Team[] = [];
        if (missingNames.length > 0) {
          const { data, error } = await sb
            .from('teams')
            .insert(
              missingNames.map((name) => ({
                league_id: leagueId,
                name,
                short_code: createTeamShortCode(name, reservedCodes, 6),
              }))
            )
            .select('id, league_id, name, short_code, color_hex, logo_url, is_active');
          if (error) {
            throw new Error(`Unable to create missing league teams: ${error.message}`);
          }
          createdTeams = (data ?? []) as Team[];
          for (const team of createdTeams) {
            createdTeamIdsBySource.set(normalizeTeamIdentity(team.name), team.id);
          }
          teamsCreated += createdTeams.length;
        }
        resolvedTeams = [
          ...resolvedTeams.filter((team) => team.league_id !== leagueId),
          ...existingTeams,
          ...createdTeams,
        ];
      }

      for (const [tournamentId, names] of tournamentTeamNames) {
        const { data: existingRows, error: existingError } = await sb
          .from('tournament_teams')
          .select('id, tournament_id, name, short_code, color_hex, logo_url')
          .eq('tournament_id', tournamentId);
        if (existingError) {
          throw new Error(`Unable to inspect tournament teams: ${existingError.message}`);
        }
        const existingTournamentTeams = (existingRows ?? []) as TournamentTeam[];
        const teamExists = (name: string) => {
          return getUniqueTeamIdentityMatch(name, existingTournamentTeams) !== null;
        };
        const reservedCodes = new Set(
          existingTournamentTeams.map((team) => team.short_code.trim().toLowerCase())
        );
        const missingNames = [...names.values()].filter((name) => !teamExists(name));
        let createdTournamentTeams: TournamentTeam[] = [];
        if (missingNames.length > 0) {
          const { data, error } = await sb
            .from('tournament_teams')
            .insert(
              missingNames.map((name) => ({
                tournament_id: tournamentId,
                name,
                short_code: createTeamShortCode(name, reservedCodes, 10),
              }))
            )
            .select('id, tournament_id, name, short_code, color_hex, logo_url');
          if (error) {
            throw new Error(`Unable to create missing tournament teams: ${error.message}`);
          }
          createdTournamentTeams = (data ?? []) as TournamentTeam[];
          teamsCreated += createdTournamentTeams.length;
        }
        resolvedTournamentTeams.set(tournamentId, [
          ...existingTournamentTeams,
          ...createdTournamentTeams,
        ]);
      }

      if (teamsCreated > 0) {
        addLog('info', `Auto-created ${teamsCreated} missing league or tournament teams.`);
      }

      let playersCreated = 0;
      let playersLinkedExisting = 0;
      const teamLinkRows: Array<{ player_id: string; team_id: string }> = [];

      // 0. Auto-link existing players (by exact normalized name) and auto-create missing ones when enabled
      const shouldAutoCreate = input.autoCreateMissingPlayers !== false;
      const unresolvedEntries = Object.entries(resolvedMap).filter(
        ([, r]) => !r.playerId && r.externalName.trim().length > 0
      );

      if (shouldAutoCreate && unresolvedEntries.length > 0) {
        const { data: livePlayers, error: lpErr } = await sb
          .from('players')
          .select('id, name');
        if (lpErr) {
          throw new Error(`Unable to inspect existing players: ${lpErr.message}`);
        }

        const existingByNorm = new Map<string, string>();
        for (const p of (livePlayers ?? []) as Array<{ id: string; name: string }>) {
          const norm = normalizePlayerName(p.name);
          if (norm && !existingByNorm.has(norm)) {
            existingByNorm.set(norm, p.id);
          }
        }

        const toCreateByNorm = new Map<
          string,
          {
            keys: string[];
            externalName: string;
            role: 'WK' | 'BAT' | 'AR' | 'BOWL';
            teamId: string | null;
          }
        >();

        for (const [key, choice] of unresolvedEntries) {
          const norm = normalizePlayerName(choice.externalName);
          if (!norm) continue;
          const existingId = existingByNorm.get(norm);
          if (existingId) {
            resolvedMap[key].playerId = existingId;
            playersLinkedExisting += 1;
            continue;
          }
          const existingBatch = toCreateByNorm.get(norm);
          if (existingBatch) {
            existingBatch.keys.push(key);
          } else {
            const firstTeamId = (choice.teamNames ?? [])
              .map((t) => resolveTeamId(t, playerLeagueId ?? input.leagueId))
              .find((id): id is string => Boolean(id)) ?? null;
            toCreateByNorm.set(norm, {
              keys: [key],
              externalName: choice.externalName.trim(),
              role: choice.roleHint ?? 'BAT',
              teamId: firstTeamId,
            });
          }
        }

        const batchEntries = [...toCreateByNorm.entries()];
        const defaultNationality = input.defaultPlayerNationality?.trim() || 'Unknown';
        for (let idx = 0; idx < batchEntries.length; idx += 100) {
          if (input.signal?.aborted) break;
          const slice = batchEntries.slice(idx, idx + 100);
          input.onProgress?.({
            processed: 0,
            total: input.scorecards.length,
            imported: 0,
            updated: 0,
            skipped: 0,
            failed: 0,
            currentTitle: `Creating players ${idx + 1}–${Math.min(idx + 100, batchEntries.length)} of ${batchEntries.length}…`,
          });

          const insertPayload = slice.map(([, entry]) => ({
            name: entry.externalName,
            role: entry.role,
            nationality: defaultNationality,
            is_overseas: false,
            credits: 8.5,
            league_id: input.leagueId || playerLeagueId || null,
            team_id: entry.teamId,
            is_active: true,
          }));

          const { data: insertedRows, error: insErr } = await sb
            .from('players')
            .insert(insertPayload)
            .select('id, name');
          if (insErr) {
            throw new Error(`Failed to auto-create players: ${insErr.message}`);
          }

          const rows = (insertedRows ?? []) as Array<{ id: string; name: string }>;
          for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
            const created = rows[rIdx];
            const originalEntry = slice[rIdx]?.[1];
            const norm = normalizePlayerName(created.name);
            existingByNorm.set(norm, created.id);
            playersCreated += 1;

            if (originalEntry) {
              for (const key of originalEntry.keys) {
                resolvedMap[key].playerId = created.id;
              }
              if (originalEntry.teamId) {
                teamLinkRows.push({
                  player_id: created.id,
                  team_id: originalEntry.teamId,
                });
              }
            }
          }
        }

        if (playersCreated > 0 || playersLinkedExisting > 0) {
          addLog(
            'info',
            `Auto-resolved players: ${playersCreated} created, ${playersLinkedExisting} linked to existing records.`
          );
        }
      }

      const uniqueTeamLinks = new Map<string, { player_id: string; team_id: string }>();
      for (const choice of Object.values(resolvedMap)) {
        if (!choice.playerId) continue;
        for (const teamName of choice.teamNames ?? []) {
          const teamId = resolveTeamId(teamName, playerLeagueId ?? input.leagueId);
          if (teamId) {
            uniqueTeamLinks.set(`${choice.playerId}:${teamId}`, {
              player_id: choice.playerId,
              team_id: teamId,
            });
          }
        }
      }
      for (const teamLink of teamLinkRows) {
        uniqueTeamLinks.set(`${teamLink.player_id}:${teamLink.team_id}`, teamLink);
      }
      const teamLinksToSave = [...uniqueTeamLinks.values()];
      for (let idx = 0; idx < teamLinksToSave.length; idx += 200) {
        const { error: ptErr } = await sb
          .from('player_teams')
          .upsert(teamLinksToSave.slice(idx, idx + 200), {
            onConflict: 'player_id,team_id',
            ignoreDuplicates: true,
          });
        if (ptErr) {
          addLog('warn', `player_teams sync warning: ${ptErr.message}`);
        }
      }

      const missingMappingsCount = Object.values(resolvedMap).filter(
        (r) => !r.playerId
      ).length;

      const externalIdsBySource = new Map<string, Set<string>>();
      for (const scorecard of input.scorecards) {
        const ids = externalIdsBySource.get(scorecard.data_source) ?? new Set<string>();
        ids.add(scorecard.external_match_id);
        externalIdsBySource.set(scorecard.data_source, ids);
      }

      const duplicateLookupBatches = [...externalIdsBySource.entries()].flatMap(
        ([dataSource, externalIds]) => {
          const ids = [...externalIds];
          return Array.from({ length: Math.ceil(ids.length / 200) }, (_, index) => ({
            dataSource,
            ids: ids.slice(index * 200, (index + 1) * 200),
          }));
        }
      );
      const existingMatchesByKey = new Map<string, { id: string; venue_id: string | null }>();
      const duplicateExistingMatchKeys = new Set<string>();
      input.onProgress?.({
        processed: 0,
        total: input.scorecards.length,
        imported: 0,
        updated: 0,
        skipped: 0,
        failed: 0,
        currentTitle: 'Checking existing matches in batches…',
      });
      for (let idx = 0; idx < duplicateLookupBatches.length; idx += 3) {
        const batch = duplicateLookupBatches.slice(idx, idx + 3);
        const results = await Promise.all(
          batch.map(({ dataSource, ids }) =>
            sb
              .from('matches')
              .select('id, data_source, external_match_id, venue_id')
              .eq('data_source', dataSource)
              .in('external_match_id', ids)
          )
        );
        for (const { data, error } of results) {
          if (error) throw new Error(error.message);

          for (const match of data ?? []) {
            const key = `${match.data_source}::${match.external_match_id}`;
            if (existingMatchesByKey.has(key)) {
              duplicateExistingMatchKeys.add(key);
              continue;
            }
            existingMatchesByKey.set(key, { id: match.id, venue_id: match.venue_id ?? null });
          }
        }
      }

      // 1. Save verified player_external_ids first (chunked for large imports)
      const toPersistMappings = Object.values(resolvedMap)
        .filter((r) => Boolean(r.playerId) && Boolean(r.externalPlayerId))
        .map((r) => ({
          player_id: r.playerId!,
          data_source: String(input.dataSource),
          external_player_id: r.externalPlayerId!,
          external_name: r.externalName,
        }));

      if (toPersistMappings.length > 0) {
        let mapSaved = 0;
        let mapWarn: string | null = null;
        for (let idx = 0; idx < toPersistMappings.length; idx += 200) {
          const { error: mapErr } = await sb
            .from('player_external_ids')
            .upsert(toPersistMappings.slice(idx, idx + 200), {
              onConflict: 'data_source,external_player_id',
            });
          if (mapErr) {
            mapWarn = mapErr.message;
          } else {
            mapSaved += Math.min(200, toPersistMappings.length - idx);
          }
        }
        if (mapWarn) {
          addLog('warn', `External player ID save warning: ${mapWarn}`);
        } else {
          addLog('info', `Saved ${mapSaved} external player ID mappings.`);
        }
      }

      // 2. Create job record in match_import_jobs
      let jobId: string | null = null;
      const { data: createdJob, error: jobErr } = await sb
        .from('match_import_jobs')
        .insert({
          job_name: input.jobName,
          data_source: String(input.dataSource),
          scope: input.scope,
          tournament_id: input.tournamentId,
          season: input.season,
          status: 'running',
          total_matches: input.scorecards.length,
          missing_player_mappings: missingMappingsCount,
          created_by: user?.id ?? null,
          logs,
        })
        .select('id')
        .single();

      if (!jobErr && createdJob) {
        jobId = createdJob.id;
      }

      let imported = 0;
      let updated = 0;
      let skipped = 0;
      let failed = 0;
      let processed = 0;
      let cancelled = false;

      const batchSize = Math.max(1, input.batchSize ?? 5);

      for (let i = 0; i < input.scorecards.length; i += batchSize) {
        if (input.signal?.aborted) {
          cancelled = true;
          addLog('warn', 'Import cancelled by administrator.');
          break;
        }

        const chunk = input.scorecards.slice(i, i + batchSize);
        for (const sc of chunk) {
          if (input.signal?.aborted) {
            cancelled = true;
            break;
          }

          processed += 1;
          input.onProgress?.({
            processed,
            total: input.scorecards.length,
            imported,
            updated,
            skipped,
            failed,
            currentTitle: sc.title,
          });

          try {
            const externalMatchKey = `${sc.data_source}::${sc.external_match_id}`;
            if (duplicateExistingMatchKeys.has(externalMatchKey)) {
              throw new Error(
                `Multiple matches found for external ID ${sc.external_match_id}.`
              );
            }
            const existingMatch = existingMatchesByKey.get(externalMatchKey) ?? null;

            if (existingMatch && input.duplicatePolicy === 'skip') {
              skipped += 1;
              addLog(
                'info',
                `Skipped duplicate match "${sc.title}" (${sc.external_match_id}).`
              );
              continue;
            }

            let venueId: string | null = existingMatch?.venue_id ?? null;
            if (sc.data_source === 'cricbuzz_scraper' && sc.venue.trim()) {
              const rawVenueValue = sc.raw_metadata?.cricbuzz_venue;
              const venueDetails = rawVenueValue && typeof rawVenueValue === 'object' && !Array.isArray(rawVenueValue)
                ? rawVenueValue as Record<string, unknown>
                : {};
              const coordinates = venueDetails.coordinates && typeof venueDetails.coordinates === 'object'
                ? venueDetails.coordinates as Record<string, unknown>
                : {};
              const rawVenueId = venueDetails.id ?? venueDetails.venue_id ?? venueDetails.venueId;
              const externalVenueId = rawVenueId === undefined || rawVenueId === null ? null : String(rawVenueId);
              const latitudeValue = Number(coordinates.latitude ?? venueDetails.latitude);
              const longitudeValue = Number(coordinates.longitude ?? venueDetails.longitude);
              const venuePayload = {
                cricbuzz_venue_id: externalVenueId,
                name: sc.venue.trim(),
                city: String(venueDetails.city ?? ''),
                timezone: String(venueDetails.timezone ?? ''),
                latitude: Number.isFinite(latitudeValue) ? latitudeValue : null,
                longitude: Number.isFinite(longitudeValue) ? longitudeValue : null,
                raw_metadata: venueDetails,
              };
              let existingVenue: { id: string } | null = null;
              if (externalVenueId) {
                const { data, error } = await sb.from('venues').select('id').eq('cricbuzz_venue_id', externalVenueId).maybeSingle();
                if (error) throw new Error(`Unable to match Cricbuzz venue: ${error.message}`);
                existingVenue = data;
              }
              if (!existingVenue) {
                const { data, error } = await sb.from('venues').select('id').eq('name', sc.venue.trim()).limit(2);
                if (error) throw new Error(`Unable to match venue: ${error.message}`);
                if (data?.length === 1) existingVenue = data[0];
              }
              const venueResult = existingVenue
                ? await sb.from('venues').update(venuePayload).eq('id', existingVenue.id).select('id').single()
                : await sb.from('venues').insert(venuePayload).select('id').single();
              if (venueResult.error || !venueResult.data) {
                throw new Error(`Unable to save match venue: ${venueResult.error?.message ?? 'No venue record returned'}`);
              }
              venueId = venueResult.data.id;
            }

            const matchPayload = {
              external_match_id: sc.external_match_id,
              data_source: sc.data_source,
              league_id: sc.league_id ?? input.leagueId ?? null,
              tournament_id: sc.tournament_id ?? input.tournamentId ?? null,
              venue_id: venueId,
              season: sc.season || input.season,
              series_name: sc.series_name,
              format: sc.format,
              match_number: sc.match_number,
              title: sc.title,
              home_team_id: resolveTeamId(
                sc.home_team_name,
                sc.league_id ?? input.leagueId
              ),
              away_team_id: resolveTeamId(
                sc.away_team_name,
                sc.league_id ?? input.leagueId
              ),
              home_tournament_team_id: resolveTournamentTeamId(
                sc.home_team_name,
                sc.tournament_id ?? input.tournamentId
              ),
              away_tournament_team_id: resolveTournamentTeamId(
                sc.away_team_name,
                sc.tournament_id ?? input.tournamentId
              ),
              home_team_name: sc.home_team_name,
              away_team_name: sc.away_team_name,
              venue: sc.venue,
              match_date: sc.match_date,
              toss_winner: sc.toss_winner,
              toss_decision: sc.toss_decision,
              match_result: sc.match_result,
              winning_team: sc.winning_team,
              player_of_match_player_id: sc.player_of_match_name
                ? resolvePlayerId(
                    sc.player_of_match_name,
                    sc.player_registry?.[sc.player_of_match_name]
                  )
                : null,
              player_of_match_name: sc.player_of_match_name,
              status: sc.status,
              stats_aggregated: false,
              raw_metadata: sc.raw_metadata ?? {},
            };

            let matchId: string;
            if (existingMatch) {
              const { data: upd, error: updErr } = await sb
                .from('matches')
                .update(matchPayload)
                .eq('id', existingMatch.id)
                .select('id')
                .single();
              if (updErr || !upd) throw new Error(updErr?.message || 'Match update failed');
              matchId = upd.id;
              existingMatchesByKey.set(externalMatchKey, { id: matchId, venue_id: venueId });

              // Clear existing child innings (cascade deletes batting, bowling, extras, fow, partnerships, deliveries)
              const { error: delInnErr } = await sb
                .from('match_innings')
                .delete()
                .eq('match_id', matchId);
              if (delInnErr) throw new Error(delInnErr.message);
              updated += 1;
            } else {
              const { data: ins, error: insErr } = await sb
                .from('matches')
                .insert(matchPayload)
                .select('id')
                .single();
              if (insErr || !ins) throw new Error(insErr?.message || 'Match insert failed');
              matchId = ins.id;
              existingMatchesByKey.set(externalMatchKey, { id: matchId, venue_id: venueId });
              imported += 1;
            }

            // Insert innings & child tables
            for (const inn of sc.innings) {
              const { data: innRow, error: innErr } = await sb
                .from('match_innings')
                .insert({
                  match_id: matchId,
                  innings_number: inn.innings_number,
                  batting_team_name: inn.batting_team_name,
                  bowling_team_name: inn.bowling_team_name,
                  total_runs: inn.total_runs,
                  total_wickets: inn.total_wickets,
                  overs: inn.overs,
                  run_rate: inn.run_rate,
                  target_runs: inn.target_runs,
                  declared: inn.declared,
                  super_over: inn.super_over,
                })
                .select('id')
                .single();

              if (innErr || !innRow) {
                throw new Error(innErr?.message || 'Failed to insert innings');
              }

              const inningsId = innRow.id;

              if (inn.batting.length > 0) {
                const { error: batErr } = await sb.from('match_batting').insert(
                  inn.batting.map((b) => ({
                    match_id: matchId,
                    innings_id: inningsId,
                    player_id: resolvePlayerId(
                      b.player_name,
                      b.external_player_id ?? sc.player_registry?.[b.player_name]
                    ),
                    player_name: b.player_name,
                    batting_position: b.batting_position,
                    dismissal_text: b.dismissal_text,
                    dismissal_kind: b.dismissal_kind,
                    bowler_player_id: b.bowler_name
                      ? resolvePlayerId(
                          b.bowler_name,
                          sc.player_registry?.[b.bowler_name]
                        )
                      : null,
                    bowler_name: b.bowler_name,
                    fielder_player_id: b.fielder_name
                      ? resolvePlayerId(
                          b.fielder_name,
                          sc.player_registry?.[b.fielder_name]
                        )
                      : null,
                    fielder_name: b.fielder_name,
                    runs: b.runs,
                    balls: b.balls,
                    fours: b.fours,
                    sixes: b.sixes,
                    strike_rate: b.strike_rate,
                    is_not_out: b.is_not_out,
                    did_not_bat: b.did_not_bat,
                  }))
                );
                if (batErr) throw new Error(batErr.message);
              }

              if (inn.bowling.length > 0) {
                const { error: bowlErr } = await sb.from('match_bowling').insert(
                  inn.bowling.map((bw) => ({
                    match_id: matchId,
                    innings_id: inningsId,
                    player_id: resolvePlayerId(
                      bw.player_name,
                      bw.external_player_id ?? sc.player_registry?.[bw.player_name]
                    ),
                    player_name: bw.player_name,
                    bowling_order: bw.bowling_order,
                    overs: bw.overs,
                    balls_bowled: bw.balls_bowled,
                    maidens: bw.maidens,
                    runs_conceded: bw.runs_conceded,
                    wickets: bw.wickets,
                    economy: bw.economy,
                    wides: bw.wides,
                    no_balls: bw.no_balls,
                    dots: bw.dots,
                  }))
                );
                if (bowlErr) throw new Error(bowlErr.message);
              }

              const { error: extErr } = await sb.from('match_extras').insert({
                match_id: matchId,
                innings_id: inningsId,
                ...inn.extras,
              });
              if (extErr) throw new Error(extErr.message);

              if (inn.fall_of_wickets.length > 0) {
                const { error: fowErr } = await sb
                  .from('match_fall_of_wickets')
                  .insert(
                    inn.fall_of_wickets.map((f) => ({
                      match_id: matchId,
                      innings_id: inningsId,
                      wicket_number: f.wicket_number,
                      score: f.score,
                      overs: f.overs,
                      out_player_id: resolvePlayerId(
                        f.out_player_name,
                        sc.player_registry?.[f.out_player_name]
                      ),
                      out_player_name: f.out_player_name,
                    }))
                  );
                if (fowErr) throw new Error(fowErr.message);
              }

              if (inn.partnerships.length > 0) {
                const { error: partErr } = await sb
                  .from('match_partnerships')
                  .insert(
                    inn.partnerships.map((p) => ({
                      match_id: matchId,
                      innings_id: inningsId,
                      wicket_number: p.wicket_number,
                      batter1_player_id: resolvePlayerId(
                        p.batter1_name,
                        sc.player_registry?.[p.batter1_name]
                      ),
                      batter1_name: p.batter1_name,
                      batter2_player_id:
                        p.batter2_name && p.batter2_name !== '-'
                          ? resolvePlayerId(
                              p.batter2_name,
                              sc.player_registry?.[p.batter2_name]
                            )
                          : null,
                      batter2_name: p.batter2_name,
                      runs: p.runs,
                      balls: p.balls,
                      batter1_runs: p.batter1_runs,
                      batter2_runs: p.batter2_runs,
                    }))
                  );
                if (partErr) throw new Error(partErr.message);
              }

              if (inn.deliveries.length > 0) {
                // Chunk deliveries in batches of 300 to respect Supabase payload limits
                for (let dIdx = 0; dIdx < inn.deliveries.length; dIdx += 300) {
                  const slice = inn.deliveries.slice(dIdx, dIdx + 300);
                  const { error: delErr } = await sb
                    .from('match_deliveries')
                    .insert(
                      slice.map((d) => ({
                        match_id: matchId,
                        innings_id: inningsId,
                        over_number: d.over_number,
                        ball_number: d.ball_number,
                        batter_player_id: resolvePlayerId(
                          d.batter_name,
                          d.batter_external_id
                        ),
                        batter_name: d.batter_name,
                        non_striker_name: d.non_striker_name,
                        bowler_player_id: resolvePlayerId(
                          d.bowler_name,
                          d.bowler_external_id
                        ),
                        bowler_name: d.bowler_name,
                        runs_batter: d.runs_batter,
                        runs_extras: d.runs_extras,
                        runs_total: d.runs_total,
                        extras_type: d.extras_type,
                        is_wicket: d.is_wicket,
                        wicket_kind: d.wicket_kind,
                        player_out_name: d.player_out_name,
                      }))
                    );
                  if (delErr) throw new Error(delErr.message);
                }
              }
            }

            addLog(
              'info',
              `${existingMatch ? 'Updated' : 'Imported'} "${sc.title}" (${sc.innings.length} innings).`
            );
          } catch (err) {
            failed += 1;
            const msg = err instanceof Error ? err.message : 'Unknown error';
            errors.push({
              externalMatchId: sc.external_match_id,
              title: sc.title,
              message: msg,
            });
            addLog('error', `Failed "${sc.title}": ${msg}`);
          }
        }
      }

      const finalStatus: MatchImportJob['status'] = cancelled
        ? 'cancelled'
        : failed === input.scorecards.length && input.scorecards.length > 0
        ? 'failed'
        : failed > 0
        ? 'partial'
        : 'completed';

      if (jobId) {
        await sb
          .from('match_import_jobs')
          .update({
            status: finalStatus,
            processed_matches: processed,
            imported_matches: imported,
            updated_matches: updated,
            skipped_matches: skipped,
            failed_matches: failed,
            logs,
            errors,
            completed_at: new Date().toISOString(),
          })
          .eq('id', jobId);
      }

      return {
        jobId,
        status: finalStatus,
        imported,
        updated,
        skipped,
        failed,
        teamsCreated,
        playersCreated,
        playersLinkedExisting,
        errors,
      };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['matches'] });
      qc.invalidateQueries({ queryKey: ['teams'] });
      qc.invalidateQueries({ queryKey: ['tournaments'] });
      qc.invalidateQueries({ queryKey: ['players'] });
      qc.invalidateQueries({ queryKey: ['player'] });
      qc.invalidateQueries({ queryKey: ['player-match-scores'] });
      qc.invalidateQueries({ queryKey: ['match-import-existing-keys'] });
      qc.invalidateQueries({ queryKey: matchQueryKeys.importJobs });
      qc.invalidateQueries({ queryKey: matchQueryKeys.dashboardMetrics });
      qc.invalidateQueries({ queryKey: matchQueryKeys.externalIds });
    },
  });
}

const SUPABASE_PAGE_SIZE = 1000;

async function fetchAllPages<T>(
  fetchPage: (
    from: number,
    to: number
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>
): Promise<T[]> {
  const all: T[] = [];

  const firstPage = await fetchPage(0, SUPABASE_PAGE_SIZE - 1);
  if (firstPage.error) throw new Error(firstPage.error.message);
  const firstRows = firstPage.data ?? [];
  all.push(...firstRows);
  if (firstRows.length < SUPABASE_PAGE_SIZE) return all;

  const pagesPerBatch = 3;
  for (let from = SUPABASE_PAGE_SIZE; ; from += SUPABASE_PAGE_SIZE * pagesPerBatch) {
    const pages = await Promise.all(
      Array.from({ length: pagesPerBatch }, (_, index) => {
        const pageFrom = from + index * SUPABASE_PAGE_SIZE;
        return fetchPage(pageFrom, pageFrom + SUPABASE_PAGE_SIZE - 1);
      })
    );
    for (const { data, error } of pages) {
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      all.push(...rows);
      if (rows.length < SUPABASE_PAGE_SIZE) return all;
    }
  }
}

async function fetchAllTableRows<T>(
  table: string,
  select: string,
  opts?: {
    eq?: [string, string | boolean];
    in?: [string, string[]];
    isNull?: string;
    orderBy?: string;
    ascending?: boolean;
  }
): Promise<T[]> {
  const sb = getSupabase();
  return fetchAllPages<T>(async (from, to) => {
    let query = sb.from(table).select(select);
    if (opts?.eq) query = query.eq(opts.eq[0], opts.eq[1]);
    if (opts?.in) query = query.in(opts.in[0], opts.in[1]);
    if (opts?.isNull) query = query.is(opts.isNull, null);
    const orderBy = opts?.orderBy ?? 'id';
    query = query.order(orderBy, { ascending: opts?.ascending ?? true });
    if (orderBy !== 'id') query = query.order('id', { ascending: true });
    const result = await query.range(from, to);
    return {
      data: result.data as T[] | null,
      error: result.error,
    };
  });
}

async function fetchMatchTableRows<T>(
  table: string,
  select: string,
  matchIds: string[]
): Promise<T[]> {
  const rows: T[] = [];
  const matchIdBatchSize = 100;
  for (let index = 0; index < matchIds.length; index += matchIdBatchSize) {
    const matchIdBatch = matchIds.slice(index, index + matchIdBatchSize);
    rows.push(
      ...(await fetchAllTableRows<T>(table, select, {
        in: ['match_id', matchIdBatch],
      }))
    );
  }
  return rows;
}

export function useRecalculatePlayerStatsMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (params?: {
      mode?: AggregationMode;
      onProgress?: (message: string) => void;
      onlyPlayerIds?: string[];
      onlyMatchIds?: string[];
    }) => {
      const sb = getSupabase();
      const mode = params?.mode ?? 'preserve_manual';
      const notify = (msg: string) => params?.onProgress?.(msg);

      notify('Loading all players, matches, and scorecards…');
      const [players, matches, innings, batting, bowling, tournsRaw, tTeams, existingPtRows] =
        await Promise.all([
          fetchAllTableRows<Player>('players', '*', { orderBy: 'id' }),
          fetchAllTableRows<CricketMatch>('matches', '*', {
            eq: ['status', 'Completed'],
            orderBy: 'id',
          }),
          fetchAllTableRows<MatchInnings>('match_innings', '*', { orderBy: 'id' }),
          fetchAllTableRows<MatchBatting>('match_batting', '*', { orderBy: 'id' }),
          fetchAllTableRows<MatchBowling>('match_bowling', '*', { orderBy: 'id' }),
          fetchAllTableRows<Tournament>('tournaments', '*', { orderBy: 'id' }),
          fetchAllTableRows<{
            id: string;
            tournament_id: string;
            name: string;
            short_code: string;
            color_hex: string;
            logo_url: string | null;
          }>('tournament_teams', '*', { orderBy: 'id' }),
          fetchAllTableRows<{
            id: string;
            player_id: string;
            tournament_id: string;
            stats_source?: string;
          }>('player_tournaments', 'id, player_id, tournament_id, stats_source', {
            orderBy: 'id',
          }),
        ]);

      const tournaments: Tournament[] = tournsRaw.map((t) => ({
        ...t,
        teams: tTeams.filter((tm) => tm.tournament_id === t.id),
      }));

      notify(
        `Calculating stats from ${matches.length} matches (${batting.length} batting, ${bowling.length} bowling rows)…`
      );
      const onlyPlayerIds = params?.onlyPlayerIds;
      const onlyMatchIds = params?.onlyMatchIds;
      const playerIdsToRecalculate = onlyPlayerIds
        ? new Set(onlyPlayerIds)
        : undefined;
      const engineRes = computeDerivedPlayerAggregates({
        players,
        matches,
        innings,
        batting,
        bowling,
        tournaments,
        mode,
        playerIdsToRecalculate,
      });
      const playerUpdates = playerIdsToRecalculate
        ? engineRes.playerUpdates.filter((update) =>
            playerIdsToRecalculate.has(update.playerId)
          )
        : engineRes.playerUpdates;
      const affectedTournamentIds = new Set(
        playerUpdates.flatMap((update) =>
          update.tournamentRows.map((row) => row.tournamentId)
        )
      );
      const matchesToMark = onlyMatchIds
        ? matches.filter((m) => onlyMatchIds.includes(m.id))
        : matches;

      const existingPtMap = new Map<
        string,
        { id: string; stats_source: string }
      >();
      for (const row of existingPtRows) {
        existingPtMap.set(`${row.player_id}:${row.tournament_id}`, {
          id: row.id,
          stats_source: row.stats_source ?? 'manual',
        });
      }

      // Update players in controlled parallel batches of 10
      const totalUpdates = playerUpdates.length;
      const chunkSize = 10;
      for (let i = 0; i < totalUpdates; i += chunkSize) {
        const slice = playerUpdates.slice(i, i + chunkSize);
        notify(
          `Updating players ${Math.min(i + chunkSize, totalUpdates)} / ${totalUpdates}…`
        );
        await Promise.all(
          slice.map(async (upd) => {
            const { error: pErr } = await sb
              .from('players')
              .update({
                ...upd.t20Patch,
                format_stats: upd.formatStats,
                stats_provenance: upd.statsProvenance,
                manual_stats_baseline: upd.manualStatsBaseline,
              })
              .eq('id', upd.playerId);

            if (pErr) throw new Error(pErr.message);

            // Update derived tournament stats without silently overwriting manual-only tournament entries
            for (const tr of upd.tournamentRows) {
              const key = `${upd.playerId}:${tr.tournamentId}`;
              const existing = existingPtMap.get(key);
              if (
                existing &&
                existing.stats_source === 'manual' &&
                mode === 'preserve_manual'
              ) {
                continue;
              }

              let ptId = existing?.id;
              const ptPayload = {
                player_id: upd.playerId,
                tournament_id: tr.tournamentId,
                format: tr.format,
                stats_source: 'imported' as const,
                matches: tr.stats.matches ?? 0,
                innings: tr.stats.innings,
                runs: tr.stats.runs,
                strike_rate: tr.stats.strike_rate,
                avg: tr.stats.avg,
                fours: tr.stats.fours,
                sixes: tr.stats.sixes,
                fifties: tr.stats.fifties,
                hundreds: tr.stats.hundreds,
                not_outs: tr.stats.not_outs,
                highest: tr.stats.highest,
                wickets: tr.stats.wickets,
                overs: tr.stats.overs ?? '0.0',
                maidens: tr.stats.maidens ?? 0,
                runs_conceded: tr.stats.runs_conceded ?? 0,
                bowling_avg: tr.stats.bowling_avg,
                best_bowling: tr.stats.best_bowling,
                economy: tr.stats.economy,
                bowling_strike_rate: tr.stats.bowling_strike_rate,
                three_wickets: tr.stats.three_wickets ?? 0,
                four_wickets: tr.stats.four_wickets ?? 0,
                five_wickets: tr.stats.five_wickets ?? 0,
                catches: tr.stats.catches ?? 0,
                run_outs: tr.stats.run_outs ?? 0,
                stumpings: tr.stats.stumpings ?? 0,
                potm_awards: tr.stats.potm_awards ?? 0,
              };

              if (ptId) {
                const { error: uErr } = await sb
                  .from('player_tournaments')
                  .update(ptPayload)
                  .eq('id', ptId);
                if (uErr) throw new Error(uErr.message);
                await sb
                  .from('player_tournament_performances')
                  .delete()
                  .eq('player_tournament_id', ptId);
              } else {
                const { data: insPt, error: iErr } = await sb
                  .from('player_tournaments')
                  .insert(ptPayload)
                  .select('id')
                  .single();
                if (iErr || !insPt) throw new Error(iErr?.message || 'Insert failed');
                ptId = insPt.id;
              }

              if (ptId && tr.stats.performances.length > 0) {
                const { error: perfErr } = await sb
                  .from('player_tournament_performances')
                  .insert(
                    tr.stats.performances.map((perf, idx) => ({
                      player_tournament_id: ptId,
                      tournament_team_id: perf.tournament_team_id,
                      batting_figure: perf.batting_figure,
                      bowling_figure: perf.bowling_figure,
                      display_order: idx,
                    }))
                  );
                if (perfErr) throw new Error(perfErr.message);
              }
            }
          })
        );
      }

      // Mark Completed matches as aggregated in chunks of 100
      if (matchesToMark.length > 0) {
        notify(`Marking ${matchesToMark.length} completed matches as synced…`);
        const nowIso = new Date().toISOString();
        const matchIds = matchesToMark.map((m) => m.id);
        for (let i = 0; i < matchIds.length; i += 100) {
          const { error: mErr } = await sb
            .from('matches')
            .update({ stats_aggregated: true, stats_aggregated_at: nowIso })
            .in('id', matchIds.slice(i, i + 100));
          if (mErr) throw new Error(mErr.message);
        }
      }

      return {
        ...engineRes,
        playerUpdates,
        completedMatchesCount: matchesToMark.length,
        playersAffected: playerUpdates.length,
        tournamentsAffected: affectedTournamentIds.size,
      };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['players'] });
      qc.invalidateQueries({ queryKey: ['player'] });
      qc.invalidateQueries({ queryKey: ['player-tournaments'] });
      qc.invalidateQueries({ queryKey: ['matches'] });
      qc.invalidateQueries({ queryKey: matchQueryKeys.dashboardMetrics });
      qc.invalidateQueries({ queryKey: coreQueryKeys.leagues(false) });
    },
  });
}
