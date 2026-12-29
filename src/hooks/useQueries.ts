import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CRICKET_FORMATS } from '../lib/constants';
import {
  compactFormatStatsForStorage,
  hasFormatStats,
  sanitizeFormatCareerStats,
} from '../lib/formatStats';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import type {
  PlayerInsertPayload,
  PlayerUpdatePayload,
} from '../lib/excelPlayers';
import type {
  CricketFormat,
  League,
  LeagueFormat,
  LeagueWithCounts,
  NationalityFlag,
  Player,
  PlayerFormatStatsMap,
  PlayerRole,
  PlayerTeamSummary,
  PlayerTournamentPerformance,
  PlayerTournamentStats,
  Team,
  Tournament,
  TournamentTeam,
} from '../types/database';

export const queryKeys = {
  leagues: (activeOnly?: boolean) => ['leagues', { activeOnly }] as const,
  leagueByCode: (code: string) => ['league', code.toUpperCase()] as const,
  teams: (leagueId?: string, activeOnly?: boolean) => ['teams', { leagueId, activeOnly }] as const,
  players: (leagueId?: string, activeOnly?: boolean, directoryOnly?: boolean) =>
    ['players', { leagueId, activeOnly, directoryOnly }] as const,
  playerById: (playerId?: string) => ['player', playerId] as const,
  tournaments: (activeOnly?: boolean) => ['tournaments', { activeOnly }] as const,
  playerTournaments: (playerId?: string) => ['player-tournaments', playerId] as const,
  nationalityFlags: ['nationality-flags'] as const,
  adminSquadCount: ['admin-squad-count'] as const,
};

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
  const rows: T[] = [];

  const firstPage = await fetchPage(0, SUPABASE_PAGE_SIZE - 1);
  if (firstPage.error) throw new Error(firstPage.error.message);
  const firstRows = firstPage.data ?? [];
  rows.push(...firstRows);
  if (firstRows.length < SUPABASE_PAGE_SIZE) return rows;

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
      const pageRows = data ?? [];
      rows.push(...pageRows);
      if (pageRows.length < SUPABASE_PAGE_SIZE) return rows;
    }
  }
}

export function useLeagues(activeOnly = false, enabled = true) {
  return useQuery<LeagueWithCounts[]>({
    queryKey: queryKeys.leagues(activeOnly),
    enabled: isSupabaseConfigured && enabled,
    queryFn: async () => {
      const sb = getSupabase();
      const buildLeagueQuery = () => {
        let query = sb
          .from('leagues')
          .select('id, code, name, country, season, format, logo_url, is_active, created_at, updated_at')
          .order('code', { ascending: true });
        if (activeOnly) query = query.eq('is_active', true);
        return query;
      };

      const [leagueRows, teamRows, playerRows, playerTeamRows] = await Promise.all([
        fetchAllPages((from, to) => buildLeagueQuery().range(from, to)),
        fetchAllPages((from, to) =>
          sb.from('teams').select('id, league_id, is_active').order('id').range(from, to)
        ),
        fetchAllPages((from, to) =>
          sb.from('players').select('id, league_id, is_active').order('id').range(from, to)
        ),
        (async () => {
          try {
            return await fetchAllPages((from, to) =>
              sb
                .from('player_teams')
                .select('player_id, team:teams(league_id)')
                .order('player_id')
                .order('team_id')
                .range(from, to)
            );
          } catch (error) {
            if (isMissingPlayerTeamsTable(error instanceof Error ? error.message : '')) return [];
            throw error;
          }
        })(),
      ]);

      const teamCounts = new Map<string, number>();
      for (const t of teamRows) {
        if (!activeOnly || t.is_active) {
          teamCounts.set(t.league_id, (teamCounts.get(t.league_id) ?? 0) + 1);
        }
      }

      const activePlayerSet = new Set<string>();
      const leaguePlayerIds = new Map<string, Set<string>>();

      const addLeaguePlayer = (lId: string, pId: string) => {
        let set = leaguePlayerIds.get(lId);
        if (!set) {
          set = new Set<string>();
          leaguePlayerIds.set(lId, set);
        }
        set.add(pId);
      };

      for (const p of playerRows) {
        if (p.is_active) {
          activePlayerSet.add(p.id);
        }
        if ((!activeOnly || p.is_active) && p.league_id) {
          addLeaguePlayer(p.league_id, p.id);
        }
      }

      for (const pt of playerTeamRows as Array<{
        player_id: string;
        team: { league_id?: string | null } | Array<{ league_id?: string | null }> | null;
      }>) {
        if (activeOnly && !activePlayerSet.has(pt.player_id)) continue;
        const teamObj = Array.isArray(pt.team) ? pt.team[0] : pt.team;
        if (teamObj?.league_id) {
          addLeaguePlayer(teamObj.league_id, pt.player_id);
        }
      }

      return leagueRows.map((league) => ({
        ...league,
        team_count: teamCounts.get(league.id) ?? 0,
        player_count: leaguePlayerIds.get(league.id)?.size ?? 0,
      }));
    },
  });
}

export function useLeagueByCode(code: string) {
  return useQuery<League | null>({
    queryKey: queryKeys.leagueByCode(code),
    enabled: isSupabaseConfigured && Boolean(code),
    queryFn: async () => {
      const sb = getSupabase();
      const { data, error } = await sb
        .from('leagues')
        .select('id, code, name, country, season, format, logo_url, is_active, created_at, updated_at')
        .eq('code', code.toUpperCase())
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

export function useTeams(leagueId?: string, activeOnly = false) {
  return useQuery<Team[]>({
    queryKey: queryKeys.teams(leagueId, activeOnly),
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      const sb = getSupabase();
      const buildQuery = (includeJersey: boolean) => {
        let query = sb
          .from('teams')
          .select<string, Record<string, unknown>>(
            `id, league_id, name, short_code, color_hex, logo_url${includeJersey ? ', jersey_image_url' : ''}, is_active, created_at, updated_at, league:leagues(id, code, name)`
          )
          .order('name', { ascending: true })
          .order('id', { ascending: true });

        if (leagueId) query = query.eq('league_id', leagueId);
        if (activeOnly) query = query.eq('is_active', true);
        return query;
      };

      let data: Array<Record<string, unknown>>;
      try {
        data = await fetchAllPages((from, to) => buildQuery(true).range(from, to));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!isMissingTeamJerseyColumn(message)) throw error;
        data = await fetchAllPages((from, to) => buildQuery(false).range(from, to));
      }
      return data.map((row) => ({
        ...row,
        jersey_image_url:
          (row.jersey_image_url as string | null | undefined) ?? null,
        league: Array.isArray(row.league) ? row.league[0] : row.league,
      })) as Team[];
    },
  });
}

function getPlayerCols(
  includeRating: boolean,
  includeBestBowling: boolean,
  includeFormatStats: boolean,
  includeCardImage: boolean,
  includeBannerImage: boolean,
  includeFullName: boolean,
  includeDateOfBirth: boolean,
  includeBio: boolean,
  includeBioSource: boolean
): string {
  const cols = [
    `id, team_id, league_id, name, ${includeFullName ? 'full_name, ' : ''}role, nationality, is_overseas, credits`,
    ...(includeDateOfBirth ? ['date_of_birth'] : []),
    ...(includeBio ? ['bio'] : []),
    ...(includeBioSource ? ['bio_source_title', 'bio_source_url'] : []),
    ...(includeRating ? ['overall_rating'] : []),
    'image_url',
    ...(includeCardImage ? ['card_image_url'] : []),
    ...(includeBannerImage ? ['banner_image_url'] : []),
    'batting_style, bowling_style',
    't20_matches, t20_innings, t20_runs, t20_not_outs, t20_highest, t20_avg, t20_50s, t20_100s, t20_strike_rate, t20_4s, t20_6s',
    't20_wickets, t20_economy, t20_bowling_avg',
    ...(includeBestBowling ? ['t20_best_bowling'] : []),
    ...(includeFormatStats ? ['format_stats'] : []),
    'is_active, created_at, updated_at',
  ];
  return cols.join(', ');
}

function isMissingOverallRatingColumn(message?: string): boolean {
  return Boolean(message && message.toLowerCase().includes('overall_rating'));
}

function isMissingBestBowlingColumn(message?: string): boolean {
  return Boolean(message && message.toLowerCase().includes('t20_best_bowling'));
}

function isMissingFormatStatsColumn(message?: string): boolean {
  return Boolean(message && message.toLowerCase().includes('format_stats'));
}

function isMissingCardImageColumn(message?: string): boolean {
  return Boolean(message && message.toLowerCase().includes('card_image_url'));
}

function isMissingBannerImageColumn(message?: string): boolean {
  return Boolean(message && message.toLowerCase().includes('banner_image_url'));
}

function isMissingFullNameColumn(message?: string): boolean {
  return Boolean(message && message.toLowerCase().includes('full_name'));
}

function isMissingDateOfBirthColumn(message?: string): boolean {
  return Boolean(message && message.toLowerCase().includes('date_of_birth'));
}

function isMissingBioColumn(message?: string): boolean {
  return Boolean(message && /\bbio\b/i.test(message));
}

function isMissingBioSourceColumn(message?: string): boolean {
  return Boolean(
    message &&
      (message.toLowerCase().includes('bio_source_title') ||
        message.toLowerCase().includes('bio_source_url'))
  );
}

function isMissingTeamJerseyColumn(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('jersey_image_url') &&
    (lower.includes('column') ||
      lower.includes('schema cache') ||
      lower.includes('does not exist') ||
      lower.includes('could not find'))
  );
}

function isMissingPlayerTeamScorecardImageColumn(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('scorecard_image_url') &&
    (lower.includes('column') ||
      lower.includes('schema cache') ||
      lower.includes('does not exist') ||
      lower.includes('could not find'))
  );
}

function isMissingPlayerTeamSeasonsColumn(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('seasons') &&
    (lower.includes('column') ||
      lower.includes('schema cache') ||
      lower.includes('does not exist') ||
      lower.includes('could not find'))
  );
}

function isMissingPlayerTeamsTable(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('player_teams') &&
    (lower.includes('does not exist') ||
      lower.includes('could not find the table') ||
      lower.includes('schema cache'))
  );
}

function parseTeamSummary(raw: unknown): PlayerTeamSummary | null {
  const obj = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null | undefined;
  if (!obj || typeof obj.id !== 'string') return null;
  const rawLeague = Array.isArray(obj.league) ? obj.league[0] : obj.league;
  return {
    id: obj.id,
    league_id: (obj.league_id as string | null | undefined) ?? null,
    name: String(obj.name ?? ''),
    short_code: String(obj.short_code ?? ''),
    color_hex: String(obj.color_hex ?? '#007AFF'),
    logo_url: (obj.logo_url as string | null | undefined) ?? null,
    jersey_image_url: (obj.jersey_image_url as string | null | undefined) ?? null,
    league: (rawLeague as PlayerTeamSummary['league']) ?? null,
  };
}

async function fetchPlayerTeamsMap(
  sb: ReturnType<typeof getSupabase>,
  playerId?: string,
  playerIds?: string[],
  includeLeague = true
): Promise<Map<string, PlayerTeamSummary[]>> {
  const map = new Map<string, PlayerTeamSummary[]>();
  if (playerIds && playerIds.length === 0) return map;
  const buildQuery = (
    ids: string[] | undefined,
    includeJersey: boolean,
    includeScorecardImage: boolean,
    includeSeasons: boolean
  ) => {
    const teamColumns = [
      'id',
      'league_id',
      'name',
      'short_code',
      'color_hex',
      'logo_url',
      ...(includeJersey ? ['jersey_image_url'] : []),
    ].join(', ');
    let query = sb
      .from('player_teams')
      .select<string, Record<string, unknown>>(
        includeLeague
          ? `player_id, team_id${includeScorecardImage ? ', scorecard_image_url' : ''}${includeSeasons ? ', seasons' : ''}, team:teams(${teamColumns}, league:leagues(id, code, name))`
          : `player_id, team_id${includeScorecardImage ? ', scorecard_image_url' : ''}${includeSeasons ? ', seasons' : ''}, team:teams(${teamColumns})`
      )
      .order('player_id')
      .order('team_id');
    if (playerId) query = query.eq('player_id', playerId);
    else if (ids) query = query.in('player_id', ids);
    return query;
  };
  let data: Array<{
    player_id: string;
    scorecard_image_url?: string | null;
    seasons?: number[] | null;
    team: unknown;
  }> = [];
  const fetchTeams = async (
    includeJersey: boolean,
    includeScorecardImage: boolean,
    includeSeasons: boolean
  ) => {
    if (playerIds) {
      const rows: Array<{
        player_id: string;
        scorecard_image_url?: string | null;
        seasons?: number[] | null;
        team: unknown;
      }> = [];
      for (let index = 0; index < playerIds.length; index += 500) {
        const ids = playerIds.slice(index, index + 500);
        const pageRows = await fetchAllPages<Record<string, unknown>>((from, to) =>
          buildQuery(ids, includeJersey, includeScorecardImage, includeSeasons).range(from, to)
        );
        rows.push(
          ...pageRows.map((row) => ({
            player_id: String(row.player_id ?? ''),
            scorecard_image_url: (row.scorecard_image_url as string | null | undefined) ?? null,
            seasons: (row.seasons as number[] | null | undefined) ?? null,
            team: row.team,
          }))
        );
      }
      return rows;
    }
    const pageRows = await fetchAllPages<Record<string, unknown>>((from, to) =>
      buildQuery(undefined, includeJersey, includeScorecardImage, includeSeasons).range(from, to)
    );
    return pageRows.map((row) => ({
      player_id: String(row.player_id ?? ''),
      scorecard_image_url: (row.scorecard_image_url as string | null | undefined) ?? null,
      seasons: (row.seasons as number[] | null | undefined) ?? null,
      team: row.team,
    }));
  };
  let includeJersey = true;
  let includeScorecardImage = true;
  let includeSeasons = true;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      data = await fetchTeams(includeJersey, includeScorecardImage, includeSeasons);
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (isMissingPlayerTeamsTable(message)) return map;
      if (includeScorecardImage && isMissingPlayerTeamScorecardImageColumn(message)) {
        includeScorecardImage = false;
      } else if (includeSeasons && isMissingPlayerTeamSeasonsColumn(message)) {
        includeSeasons = false;
      } else if (includeJersey && isMissingTeamJerseyColumn(message)) {
        includeJersey = false;
      } else {
        throw error;
      }
      if (attempt === 3) throw error;
    }
  }
  for (const row of data) {
    const summary = parseTeamSummary(row.team);
    if (!summary) continue;
    const list = map.get(row.player_id) ?? [];
    if (!list.some((t) => t.id === summary.id)) {
      list.push({
        ...summary,
        scorecard_image_url: row.scorecard_image_url ?? null,
        seasons: row.seasons ?? [],
      });
    }
    map.set(row.player_id, list);
  }
  return map;
}

async function syncPlayerTeams(
  sb: ReturnType<typeof getSupabase>,
  playerId: string,
  teamIds: string[],
  scorecardImageUrls?: Record<string, string | null>,
  teamSeasons?: Record<string, number[]>
): Promise<void> {
  const uniqueIds = Array.from(new Set(teamIds.filter(Boolean)));
  const { data: existingRows, error: existingError } = await sb
    .from('player_teams')
    .select('team_id')
    .eq('player_id', playerId);
  if (existingError) {
    if (isMissingPlayerTeamsTable(existingError.message)) {
      const hasTeamSeasons = Object.values(teamSeasons ?? {}).some((years) => years.length > 0);
      if (
        uniqueIds.length > 1 ||
        Object.values(scorecardImageUrls ?? {}).some((url) => Boolean(url?.trim())) ||
        hasTeamSeasons
      ) {
        throw new Error(
          'Run supabase/migrations/008_player_teams.sql, supabase/migrations/018_player_team_scorecard_image.sql, and supabase/migrations/021_player_team_seasons.sql in your Supabase SQL Editor to save team assignments, scorecard images, and team years.'
        );
      }
      return;
    }
    throw new Error(existingError.message);
  }
  const desiredIds = new Set(uniqueIds);
  const removedIds = (existingRows ?? [])
    .map((row) => String(row.team_id))
    .filter((teamId) => !desiredIds.has(teamId));

  if (uniqueIds.length > 0) {
    const hasTeamImages = Object.values(scorecardImageUrls ?? {}).some((url) =>
      Boolean(url?.trim())
    );
    const hasTeamSeasons = Object.values(teamSeasons ?? {}).some((years) => years.length > 0);
    let includeImages = scorecardImageUrls !== undefined;
    let includeSeasons = teamSeasons !== undefined;
    let saved = false;
    let lastError = '';
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const rows = uniqueIds.map((teamId) => ({
        player_id: playerId,
        team_id: teamId,
        ...(includeImages
          ? { scorecard_image_url: scorecardImageUrls?.[teamId]?.trim() || null }
          : {}),
        ...(includeSeasons ? { seasons: teamSeasons?.[teamId] ?? [] } : {}),
      }));
      const { error } = await sb
        .from('player_teams')
        .upsert(rows, { onConflict: 'player_id,team_id' });
      if (!error) {
        saved = true;
        break;
      }

      lastError = error.message;
      if (includeImages && isMissingPlayerTeamScorecardImageColumn(error.message)) {
        if (hasTeamImages) {
          throw new Error(
            'Run supabase/migrations/018_player_team_scorecard_image.sql in your Supabase SQL Editor to save team-specific scorecard images.'
          );
        }
        includeImages = false;
      } else if (includeSeasons && isMissingPlayerTeamSeasonsColumn(error.message)) {
        if (hasTeamSeasons) {
          throw new Error(
            'Run supabase/migrations/021_player_team_seasons.sql in your Supabase SQL Editor to save player team years.'
          );
        }
        includeSeasons = false;
      } else {
        throw new Error(error.message);
      }
    }
    if (!saved) throw new Error(lastError);
  }

  if (removedIds.length > 0) {
    const { error } = await sb
      .from('player_teams')
      .delete()
      .eq('player_id', playerId)
      .in('team_id', removedIds);
    if (error) throw new Error(error.message);
  }
}

function isMissingTournamentsTables(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    (lower.includes('tournaments') ||
      lower.includes('tournament_teams') ||
      lower.includes('player_tournaments') ||
      lower.includes('player_tournament_performances')) &&
    (lower.includes('does not exist') ||
      lower.includes('could not find the table') ||
      lower.includes('schema cache'))
  );
}

async function fetchPlayerTournamentsForPlayer(
  sb: ReturnType<typeof getSupabase>,
  playerId: string
): Promise<PlayerTournamentStats[]> {
  let data: Array<Record<string, unknown>>;
  try {
    data = await fetchAllPages<Record<string, unknown>>((from, to) =>
      sb
        .from('player_tournaments')
        .select(
          `
          id, player_id, tournament_id, format, innings, runs, strike_rate, avg,
          fours, sixes, fifties, hundreds, not_outs, highest,
          wickets, bowling_avg, best_bowling, economy, bowling_strike_rate, display_order,
          tournament:tournaments(id, name, short_code, format, season),
          performances:player_tournament_performances(
            id, player_tournament_id, tournament_team_id, batting_figure, bowling_figure, display_order,
            team:tournament_teams(id, tournament_id, name, short_code, color_hex, logo_url)
          )
        `
        )
        .eq('player_id', playerId)
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to)
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (isMissingTournamentsTables(message)) return [];
    throw error;
  }

  return data.map((row) => {
    const rawTournament = Array.isArray(row.tournament) ? row.tournament[0] : row.tournament;
    const rawPerfs = Array.isArray(row.performances)
      ? (row.performances as Array<Record<string, unknown>>)
      : [];
    const performances: PlayerTournamentPerformance[] = rawPerfs
      .map((perf) => {
        const rawTeam = Array.isArray(perf.team) ? perf.team[0] : perf.team;
        return {
          id: typeof perf.id === 'string' ? perf.id : undefined,
          player_tournament_id:
            typeof perf.player_tournament_id === 'string' ? perf.player_tournament_id : undefined,
          tournament_team_id: String(perf.tournament_team_id ?? ''),
          batting_figure: String(perf.batting_figure ?? ''),
          bowling_figure: String(perf.bowling_figure ?? ''),
          display_order: Number(perf.display_order ?? 0),
          team: (rawTeam as TournamentTeam | null | undefined) ?? null,
        };
      })
      .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));

    return {
      id: typeof row.id === 'string' ? row.id : undefined,
      player_id: typeof row.player_id === 'string' ? row.player_id : undefined,
      tournament_id: String(row.tournament_id ?? ''),
      format: String(row.format ?? 'T20') as CricketFormat,
      innings: Number(row.innings ?? 0),
      runs: Number(row.runs ?? 0),
      strike_rate: Number(row.strike_rate ?? 0),
      avg: Number(row.avg ?? 0),
      fours: Number(row.fours ?? 0),
      sixes: Number(row.sixes ?? 0),
      fifties: Number(row.fifties ?? 0),
      hundreds: Number(row.hundreds ?? 0),
      not_outs: Number(row.not_outs ?? 0),
      highest: String(row.highest ?? '0'),
      wickets: Number(row.wickets ?? 0),
      bowling_avg: Number(row.bowling_avg ?? 0),
      best_bowling: String(row.best_bowling ?? '0/0'),
      economy: Number(row.economy ?? 0),
      bowling_strike_rate: Number(row.bowling_strike_rate ?? 0),
      display_order: Number(row.display_order ?? 0),
      tournament:
        (rawTournament as Pick<
          Tournament,
          'id' | 'name' | 'short_code' | 'format' | 'season'
        > | null) ?? null,
      performances,
    };
  });
}

async function syncPlayerTournaments(
  sb: ReturnType<typeof getSupabase>,
  playerId: string,
  entries: PlayerTournamentStats[]
): Promise<void> {
  const { error: delErr } = await sb
    .from('player_tournaments')
    .delete()
    .eq('player_id', playerId);

  if (delErr) {
    if (isMissingTournamentsTables(delErr.message)) {
      if (entries.length > 0) {
        throw new Error(
          'Run supabase/migrations/011_tournaments.sql in your Supabase SQL Editor to save player recent tournament stats.'
        );
      }
      return;
    }
    throw new Error(delErr.message);
  }

  if (entries.length === 0) return;

  const parentPayload = entries.map((entry, idx) => ({
    player_id: playerId,
    tournament_id: entry.tournament_id,
    format: entry.format,
    innings: Number(entry.innings ?? 0),
    runs: Number(entry.runs ?? 0),
    strike_rate: Number(entry.strike_rate ?? 0),
    avg: Number(entry.avg ?? 0),
    fours: Number(entry.fours ?? 0),
    sixes: Number(entry.sixes ?? 0),
    fifties: Number(entry.fifties ?? 0),
    hundreds: Number(entry.hundreds ?? 0),
    not_outs: Number(entry.not_outs ?? 0),
    highest: (entry.highest ?? '0').trim() || '0',
    wickets: Number(entry.wickets ?? 0),
    bowling_avg: Number(entry.bowling_avg ?? 0),
    best_bowling: (entry.best_bowling ?? '0/0').trim() || '0/0',
    economy: Number(entry.economy ?? 0),
    bowling_strike_rate: Number(entry.bowling_strike_rate ?? 0),
    display_order: idx,
  }));

  const { data: insertedRows, error: insErr } = await sb
    .from('player_tournaments')
    .insert(parentPayload)
    .select('id, tournament_id');

  if (insErr) throw new Error(insErr.message);

  const idByTournamentId = new Map<string, string>();
  for (const row of insertedRows ?? []) {
    idByTournamentId.set(String(row.tournament_id), String(row.id));
  }

  const perfRows: Array<{
    player_tournament_id: string;
    tournament_team_id: string;
    batting_figure: string;
    bowling_figure: string;
    display_order: number;
  }> = [];

  for (const entry of entries) {
    const ptId = idByTournamentId.get(entry.tournament_id);
    if (!ptId) continue;
    (entry.performances ?? []).forEach((perf, pIdx) => {
      if (!perf.tournament_team_id) return;
      perfRows.push({
        player_tournament_id: ptId,
        tournament_team_id: perf.tournament_team_id,
        batting_figure: perf.batting_figure.trim(),
        bowling_figure: perf.bowling_figure.trim(),
        display_order: pIdx,
      });
    });
  }

  if (perfRows.length > 0) {
    const { error: perfErr } = await sb
      .from('player_tournament_performances')
      .insert(perfRows);
    if (perfErr) throw new Error(perfErr.message);
  }
}

function normalizePlayerRow(
  row: Record<string, unknown>,
  extraTeams?: PlayerTeamSummary[],
  contextualLeagueId?: string
): Player {
  const rawRating = row.overall_rating;
  const overallRating =
    rawRating === null || rawRating === undefined || rawRating === ''
      ? null
      : Number(rawRating);

  const baseTeam = parseTeamSummary(row.team);
  const mergedTeams: PlayerTeamSummary[] = [];
  if (extraTeams && extraTeams.length > 0) {
    for (const t of extraTeams) {
      if (!mergedTeams.some((m) => m.id === t.id)) {
        mergedTeams.push(t);
      }
    }
  }
  if (baseTeam && !mergedTeams.some((m) => m.id === baseTeam.id)) {
    mergedTeams.unshift(baseTeam);
  }

  const contextualTeam = contextualLeagueId
    ? mergedTeams.find((t) => t.league_id === contextualLeagueId) ?? baseTeam ?? mergedTeams[0] ?? null
    : baseTeam ?? mergedTeams[0] ?? null;

  const teamIds = mergedTeams.map((t) => t.id);

  const t20Matches = Number(row.t20_matches ?? 0);
  const t20Innings = Number(row.t20_innings ?? 0);
  const t20Runs = Number(row.t20_runs ?? 0);
  const t20NotOuts = Number(row.t20_not_outs ?? 0);
  const t20Highest = String(row.t20_highest ?? '0');
  const t20Avg = Number(row.t20_avg ?? 0);
  const t2050s = Number(row.t20_50s ?? 0);
  const t20100s = Number(row.t20_100s ?? 0);
  const t20StrikeRate = Number(row.t20_strike_rate ?? 0);
  const t204s = Number(row.t20_4s ?? 0);
  const t206s = Number(row.t20_6s ?? 0);
  const t20Wickets = Number(row.t20_wickets ?? 0);
  const t20Economy = Number(row.t20_economy ?? 0);
  const t20BowlingAvg = Number(row.t20_bowling_avg ?? 0);
  const t20BestBowling = String(row.t20_best_bowling ?? '0/0');

  const rawFormatStats =
    row.format_stats && typeof row.format_stats === 'object' && !Array.isArray(row.format_stats)
      ? (row.format_stats as Record<string, unknown>)
      : {};
  const parsedFormatStats: PlayerFormatStatsMap = {};
  for (const fmt of CRICKET_FORMATS) {
    const rawEntry = rawFormatStats[fmt];
    if (rawEntry && typeof rawEntry === 'object') {
      const clean = sanitizeFormatCareerStats(rawEntry as Record<string, unknown>);
      if (hasFormatStats(clean)) {
        parsedFormatStats[fmt] = clean;
      }
    }
  }
  if (!parsedFormatStats.T20) {
    const t20Fallback = sanitizeFormatCareerStats({
      matches: t20Matches,
      innings: t20Innings,
      runs: t20Runs,
      not_outs: t20NotOuts,
      highest: t20Highest,
      avg: t20Avg,
      fifties: t2050s,
      hundreds: t20100s,
      strike_rate: t20StrikeRate,
      fours: t204s,
      sixes: t206s,
      wickets: t20Wickets,
      economy: t20Economy,
      bowling_avg: t20BowlingAvg,
      best_bowling: t20BestBowling,
    });
    if (hasFormatStats(t20Fallback)) {
      parsedFormatStats.T20 = t20Fallback;
    }
  }

  return {
    ...(row as unknown as Player),
    team_id: (row.team_id as string | null) ?? contextualTeam?.id ?? null,
    league_id: (row.league_id as string | null) ?? null,
    team_ids: teamIds,
    teams: mergedTeams,
    credits: Number(row.credits ?? 0),
    overall_rating: Number.isFinite(overallRating) ? overallRating : null,
    card_image_url: (row.card_image_url as string | null | undefined) ?? null,
    banner_image_url: (row.banner_image_url as string | null | undefined) ?? null,
    batting_style: (row.batting_style as string | null) ?? null,
    bowling_style: (row.bowling_style as string | null) ?? null,
    t20_matches: t20Matches,
    t20_innings: t20Innings,
    t20_runs: t20Runs,
    t20_not_outs: t20NotOuts,
    t20_highest: t20Highest,
    t20_avg: t20Avg,
    t20_50s: t2050s,
    t20_100s: t20100s,
    t20_strike_rate: t20StrikeRate,
    t20_4s: t204s,
    t20_6s: t206s,
    t20_wickets: t20Wickets,
    t20_economy: t20Economy,
    t20_bowling_avg: t20BowlingAvg,
    t20_best_bowling: t20BestBowling,
    format_stats: parsedFormatStats,
    team: contextualTeam
      ? {
          id: contextualTeam.id,
          name: contextualTeam.name,
          short_code: contextualTeam.short_code,
          color_hex: contextualTeam.color_hex,
          logo_url: contextualTeam.logo_url,
          jersey_image_url: contextualTeam.jersey_image_url ?? null,
        }
      : null,
    league: Array.isArray(row.league)
      ? ((row.league[0] as Player['league']) ?? null)
      : ((row.league as Player['league']) ?? null),
  };
}

export function usePlayers(
  leagueId?: string,
  activeOnly = false,
  directoryOnly = false
) {
  return useQuery<Player[]>({
    queryKey: queryKeys.players(leagueId, activeOnly, directoryOnly),
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      const sb = getSupabase();
      const buildQuery = (cols: string, includeTeamJersey: boolean) => {
        const relations = directoryOnly
          ? `team:teams!players_team_id_fkey(id, league_id, name, short_code, color_hex, logo_url${includeTeamJersey ? ', jersey_image_url' : ''})`
          : `team:teams!players_team_id_fkey(id, league_id, name, short_code, color_hex, logo_url${includeTeamJersey ? ', jersey_image_url' : ''}), league:leagues(id, code, name)`;
        let query = sb
          .from('players')
          .select<string, Record<string, unknown>>(
            `${cols}, ${relations}`
          )
          .order('name', { ascending: true })
          .order('id', { ascending: true });

        if (activeOnly) query = query.eq('is_active', true);
        return query;
      };

      const runPlayers = async () => {
        let includeRating = true;
        let includeBest = true;
        let includeFormatStats = true;
        let includeCardImage = true;
        let includeBannerImage = !directoryOnly;
        let includeFullName = true;
        let includeDateOfBirth = true;
        let includeBio = true;
        let includeBioSource = true;
        let includeTeamJersey = true;
        for (let attempt = 0; attempt < 11; attempt += 1) {
          try {
            return await fetchAllPages((from, to) =>
              buildQuery(
                getPlayerCols(
                  includeRating,
                  includeBest,
                  includeFormatStats,
                  includeCardImage,
                  includeBannerImage,
                  includeFullName,
                  includeDateOfBirth,
                  includeBio,
                  includeBioSource
                ),
                includeTeamJersey
              ).range(from, to)
            );
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            const missingRating = includeRating && isMissingOverallRatingColumn(message);
            const missingBest = includeBest && isMissingBestBowlingColumn(message);
            const missingFormat = includeFormatStats && isMissingFormatStatsColumn(message);
            const missingCardImage = includeCardImage && isMissingCardImageColumn(message);
            const missingBannerImage = includeBannerImage && isMissingBannerImageColumn(message);
            const missingFullName = includeFullName && isMissingFullNameColumn(message);
            const missingDateOfBirth =
              includeDateOfBirth && isMissingDateOfBirthColumn(message);
            const missingBio = includeBio && isMissingBioColumn(message);
            const missingBioSource =
              includeBioSource && isMissingBioSourceColumn(message);
            const missingTeamJersey =
              includeTeamJersey && isMissingTeamJerseyColumn(message);
            if (
              !missingRating &&
              !missingBest &&
              !missingFormat &&
              !missingCardImage &&
              !missingBannerImage &&
              !missingFullName &&
              !missingDateOfBirth &&
              !missingBio &&
              !missingBioSource &&
              !missingTeamJersey
            ) {
              throw error;
            }
            if (missingRating) includeRating = false;
            if (missingBest) includeBest = false;
            if (missingFormat) includeFormatStats = false;
            if (missingCardImage) includeCardImage = false;
            if (missingBannerImage) includeBannerImage = false;
            if (missingFullName) includeFullName = false;
            if (missingDateOfBirth) includeDateOfBirth = false;
            if (missingBio) includeBio = false;
            if (missingBioSource) includeBioSource = false;
            if (missingTeamJersey) includeTeamJersey = false;
          }
        }
        throw new Error('Unable to load players after checking supported database columns.');
      };

      const playerRowsPromise = runPlayers();
      const playerTeamsPromise = directoryOnly
        ? playerRowsPromise.then((rows) =>
            fetchPlayerTeamsMap(
              sb,
              undefined,
              rows.map((row) => String((row as Record<string, unknown>).id ?? '')).filter(Boolean),
              false
            )
          )
        : fetchPlayerTeamsMap(sb);
      const [playerRows, playerTeamsMap] = await Promise.all([
        playerRowsPromise,
        playerTeamsPromise,
      ]);

      const normalized = playerRows.map((row) => {
        const record = row as unknown as Record<string, unknown>;
        const id = String(record.id ?? '');
        return normalizePlayerRow(record, playerTeamsMap.get(id), leagueId);
      });

      if (!leagueId) return normalized;
      return normalized.filter(
        (p) =>
          p.league_id === leagueId ||
          (p.teams ?? []).some((t) => t.league_id === leagueId)
      );
    },
  });
}

export function usePlayerById(playerId?: string) {
  return useQuery<Player | null>({
    queryKey: queryKeys.playerById(playerId),
    enabled: isSupabaseConfigured && Boolean(playerId),
    queryFn: async () => {
      const sb = getSupabase();
      const runQuery = (cols: string, includeTeamJersey: boolean) =>
        sb
          .from('players')
          .select<string, Record<string, unknown>>(
            `${cols}, team:teams!players_team_id_fkey(id, league_id, name, short_code, color_hex, logo_url${includeTeamJersey ? ', jersey_image_url' : ''}), league:leagues(id, code, name)`
          )
          .eq('id', playerId as string)
          .maybeSingle();

      const runPlayer = async () => {
        let includeRating = true;
        let includeBest = true;
        let includeFormatStats = true;
        let includeCardImage = true;
        let includeBannerImage = true;
        let includeFullName = true;
        let includeDateOfBirth = true;
        let includeBio = true;
        let includeBioSource = true;
        let includeTeamJersey = true;
        let res = await runQuery(
          getPlayerCols(
            includeRating,
            includeBest,
            includeFormatStats,
            includeCardImage,
            includeBannerImage,
            includeFullName,
            includeDateOfBirth,
            includeBio,
            includeBioSource
          ),
          includeTeamJersey
        );
        for (let attempt = 0; attempt < 11 && res.error; attempt += 1) {
          const missingRating = includeRating && isMissingOverallRatingColumn(res.error.message);
          const missingBest = includeBest && isMissingBestBowlingColumn(res.error.message);
          const missingFormat = includeFormatStats && isMissingFormatStatsColumn(res.error.message);
          const missingCardImage = includeCardImage && isMissingCardImageColumn(res.error.message);
          const missingBannerImage = includeBannerImage && isMissingBannerImageColumn(res.error.message);
          const missingFullName = includeFullName && isMissingFullNameColumn(res.error.message);
          const missingDateOfBirth =
            includeDateOfBirth && isMissingDateOfBirthColumn(res.error.message);
          const missingBio = includeBio && isMissingBioColumn(res.error.message);
          const missingBioSource =
            includeBioSource && isMissingBioSourceColumn(res.error.message);
          const missingTeamJersey =
            includeTeamJersey && isMissingTeamJerseyColumn(res.error.message);
          if (
            !missingRating &&
            !missingBest &&
            !missingFormat &&
            !missingCardImage &&
            !missingBannerImage &&
            !missingFullName &&
            !missingDateOfBirth &&
            !missingBio &&
            !missingBioSource &&
            !missingTeamJersey
          ) {
            break;
          }
          if (missingRating) includeRating = false;
          if (missingBest) includeBest = false;
          if (missingFormat) includeFormatStats = false;
          if (missingCardImage) includeCardImage = false;
          if (missingBannerImage) includeBannerImage = false;
          if (missingFullName) includeFullName = false;
          if (missingDateOfBirth) includeDateOfBirth = false;
          if (missingBio) includeBio = false;
          if (missingBioSource) includeBioSource = false;
          if (missingTeamJersey) includeTeamJersey = false;
          res = await runQuery(
            getPlayerCols(
              includeRating,
              includeBest,
              includeFormatStats,
              includeCardImage,
              includeBannerImage,
              includeFullName,
              includeDateOfBirth,
              includeBio,
              includeBioSource
            ),
            includeTeamJersey
          );
        }
        return res;
      };

      const [res, playerTeamsMap, recentTournaments] = await Promise.all([
        runPlayer(),
        fetchPlayerTeamsMap(sb, playerId),
        fetchPlayerTournamentsForPlayer(sb, playerId as string),
      ]);

      if (res.error) throw new Error(res.error.message);
      if (!res.data) return null;
      const record = res.data as unknown as Record<string, unknown>;
      const normalized = normalizePlayerRow(record, playerTeamsMap.get(String(record.id ?? '')));
      return {
        ...normalized,
        recent_tournaments: recentTournaments,
      };
    },
  });
}

export function usePlayerTournaments(playerId?: string) {
  return useQuery<PlayerTournamentStats[]>({
    queryKey: queryKeys.playerTournaments(playerId),
    enabled: isSupabaseConfigured && Boolean(playerId),
    queryFn: async () => {
      const sb = getSupabase();
      return fetchPlayerTournamentsForPlayer(sb, playerId as string);
    },
  });
}

export function useAdminSquadCount(enabled: boolean) {
  return useQuery<number>({
    queryKey: queryKeys.adminSquadCount,
    enabled: isSupabaseConfigured && enabled,
    queryFn: async () => {
      const sb = getSupabase();
      const { data, error } = await sb.rpc('get_admin_squad_count');
      if (error) throw new Error(error.message);
      return Number(data ?? 0);
    },
  });
}

export function useUpsertLeagueMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id?: string;
      code: string;
      name: string;
      country: string;
      season: string;
      format: LeagueFormat;
      logo_url?: string | null;
      is_active: boolean;
    }) => {
      const sb = getSupabase();
      const payload = {
        code: input.code.trim().toUpperCase(),
        name: input.name.trim(),
        country: input.country.trim(),
        season: input.season.trim(),
        format: input.format,
        logo_url: input.logo_url?.trim() || null,
        is_active: input.is_active,
      };
      if (input.id) {
        const { error } = await sb.from('leagues').update(payload).eq('id', input.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await sb.from('leagues').insert(payload);
        if (error) throw new Error(error.message);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leagues'] });
      qc.invalidateQueries({ queryKey: ['league'] });
    },
  });
}

export function useToggleLeagueActiveMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; is_active: boolean }) => {
      const sb = getSupabase();
      const { error } = await sb
        .from('leagues')
        .update({ is_active: input.is_active })
        .eq('id', input.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leagues'] });
    },
  });
}

export function useDeleteLeagueMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = getSupabase();
      const { error } = await sb.from('leagues').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leagues'] });
      qc.invalidateQueries({ queryKey: ['teams'] });
      qc.invalidateQueries({ queryKey: ['players'] });
    },
  });
}

export function useUpsertTeamMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id?: string;
      league_id: string;
      name: string;
      short_code: string;
      color_hex: string;
      logo_url?: string | null;
      jersey_image_url?: string | null;
      is_active: boolean;
    }) => {
      const sb = getSupabase();
      const basePayload = {
        league_id: input.league_id,
        name: input.name.trim(),
        short_code: input.short_code.trim().toUpperCase(),
        color_hex: input.color_hex.trim(),
        logo_url: input.logo_url?.trim() || null,
        is_active: input.is_active,
      };
      const jerseyImageUrl = input.jersey_image_url?.trim() || null;
      const save = async (includeJersey: boolean) => {
        const payload = includeJersey
          ? { ...basePayload, jersey_image_url: jerseyImageUrl }
          : basePayload;
        const { error } = input.id
          ? await sb.from('teams').update(payload).eq('id', input.id)
          : await sb.from('teams').insert(payload);
        if (error) throw new Error(error.message);
      };
      try {
        await save(true);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!isMissingTeamJerseyColumn(message)) throw error;
        if (jerseyImageUrl) {
          throw new Error(
            'Run supabase/migrations/016_team_jersey_image.sql before saving a team jersey image.'
          );
        }
        await save(false);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['teams'] });
      qc.invalidateQueries({ queryKey: ['leagues'] });
      qc.invalidateQueries({ queryKey: ['players'] });
    },
  });
}

export function useToggleTeamActiveMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; is_active: boolean }) => {
      const sb = getSupabase();
      const { error } = await sb
        .from('teams')
        .update({ is_active: input.is_active })
        .eq('id', input.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['teams'] });
      qc.invalidateQueries({ queryKey: ['leagues'] });
    },
  });
}

export function useDeleteTeamMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = getSupabase();
      const { error } = await sb.from('teams').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['teams'] });
      qc.invalidateQueries({ queryKey: ['leagues'] });
      qc.invalidateQueries({ queryKey: ['players'] });
    },
  });
}

export function useUpsertPlayerMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id?: string;
      league_id?: string | null;
      team_id?: string | null;
      team_ids?: string[];
      name: string;
      full_name?: string | null;
      date_of_birth?: string | null;
      bio?: string | null;
      bio_source_title?: string | null;
      bio_source_url?: string | null;
      role: PlayerRole;
      nationality: string;
      is_overseas: boolean;
      credits?: number;
      overall_rating?: number | null;
      image_url?: string | null;
      card_image_url?: string | null;
      scorecard_image_urls?: Record<string, string | null>;
      team_seasons?: Record<string, number[]>;
      banner_image_url?: string | null;
      batting_style?: string | null;
      bowling_style?: string | null;
      t20_matches: number;
      t20_innings: number;
      t20_runs: number;
      t20_not_outs: number;
      t20_highest: string;
      t20_avg: number;
      t20_50s: number;
      t20_100s: number;
      t20_strike_rate: number;
      t20_4s: number;
      t20_6s: number;
      t20_wickets: number;
      t20_economy: number;
      t20_bowling_avg: number;
      t20_best_bowling?: string;
      format_stats?: PlayerFormatStatsMap;
      recent_tournaments?: PlayerTournamentStats[];
      is_active: boolean;
    }) => {
      const sb = getSupabase();
      const resolvedTeamIds = Array.from(
        new Set(
          (input.team_ids !== undefined
            ? input.team_ids
            : input.team_id
            ? [input.team_id]
            : []
          ).filter(Boolean)
        )
      );
      const primaryTeamId = resolvedTeamIds[0] ?? input.team_id ?? null;

      const t20FromFormat = input.format_stats?.T20;
      const t20Matches = t20FromFormat ? t20FromFormat.matches : Number(input.t20_matches);
      const t20Innings = t20FromFormat ? t20FromFormat.innings : Number(input.t20_innings);
      const t20Runs = t20FromFormat ? t20FromFormat.runs : Number(input.t20_runs);
      const t20NotOuts = t20FromFormat ? t20FromFormat.not_outs : Number(input.t20_not_outs);
      const t20Highest = (t20FromFormat ? t20FromFormat.highest : input.t20_highest).trim() || '0';
      const t20Avg = t20FromFormat ? t20FromFormat.avg : Number(input.t20_avg);
      const t2050s = t20FromFormat ? t20FromFormat.fifties : Number(input.t20_50s);
      const t20100s = t20FromFormat ? t20FromFormat.hundreds : Number(input.t20_100s);
      const t20StrikeRate = t20FromFormat ? t20FromFormat.strike_rate : Number(input.t20_strike_rate);
      const t204s = t20FromFormat ? t20FromFormat.fours : Number(input.t20_4s);
      const t206s = t20FromFormat ? t20FromFormat.sixes : Number(input.t20_6s);
      const t20Wickets = t20FromFormat ? t20FromFormat.wickets : Number(input.t20_wickets);
      const t20Economy = t20FromFormat ? t20FromFormat.economy : Number(input.t20_economy);
      const t20BowlingAvg = t20FromFormat ? t20FromFormat.bowling_avg : Number(input.t20_bowling_avg);
      const bestBowlingVal =
        (t20FromFormat ? t20FromFormat.best_bowling : input.t20_best_bowling ?? '').trim() ||
        '0/0';

      const compactedFormatStats = compactFormatStatsForStorage({
        ...(input.format_stats ?? {}),
        T20: sanitizeFormatCareerStats({
          matches: t20Matches,
          innings: t20Innings,
          runs: t20Runs,
          not_outs: t20NotOuts,
          highest: t20Highest,
          avg: t20Avg,
          fifties: t2050s,
          hundreds: t20100s,
          strike_rate: t20StrikeRate,
          fours: t204s,
          sixes: t206s,
          wickets: t20Wickets,
          economy: t20Economy,
          bowling_avg: t20BowlingAvg,
          best_bowling: bestBowlingVal,
        }),
      });
      const hasExtraFormats = (['T20I', 'ODI', 'TEST', 'T10'] as const).some((fmt) =>
        Boolean(compactedFormatStats[fmt])
      );

      const basePayload = {
        league_id: input.league_id || null,
        team_id: primaryTeamId,
        name: input.name.trim(),
        role: input.role,
        nationality: input.nationality.trim(),
        is_overseas: input.is_overseas,
        credits: Number(input.credits ?? 8.5),
        image_url: input.image_url?.trim() || null,
        batting_style: input.batting_style?.trim() || null,
        bowling_style: input.bowling_style?.trim() || null,
        t20_matches: t20Matches,
        t20_innings: t20Innings,
        t20_runs: t20Runs,
        t20_not_outs: t20NotOuts,
        t20_highest: t20Highest,
        t20_avg: t20Avg,
        t20_50s: t2050s,
        t20_100s: t20100s,
        t20_strike_rate: t20StrikeRate,
        t20_4s: t204s,
        t20_6s: t206s,
        t20_wickets: t20Wickets,
        t20_economy: t20Economy,
        t20_bowling_avg: t20BowlingAvg,
        is_active: input.is_active,
      };
      const overallRatingVal =
        input.overall_rating === null || input.overall_rating === undefined
          ? null
          : Number(input.overall_rating);
      const cardImageVal = input.card_image_url?.trim() || null;
      const bannerImageVal = input.banner_image_url?.trim() || null;

      const buildPayload = (
        withRating: boolean,
        withBest: boolean,
        withFormatStats: boolean,
        withCardImage: boolean,
        withBannerImage: boolean,
        withFullName: boolean,
        withDateOfBirth: boolean,
        withBio: boolean,
        withBioSource: boolean
      ) => ({
        ...basePayload,
        ...(withFullName ? { full_name: input.full_name?.trim() || null } : {}),
        ...(withDateOfBirth ? { date_of_birth: input.date_of_birth || null } : {}),
        ...(withBio ? { bio: input.bio?.trim() || null } : {}),
        ...(withBioSource
          ? {
              bio_source_title: input.bio_source_title?.trim() || null,
              bio_source_url: input.bio_source_url?.trim() || null,
            }
          : {}),
        ...(withRating ? { overall_rating: overallRatingVal } : {}),
        ...(withBest ? { t20_best_bowling: bestBowlingVal } : {}),
        ...(withFormatStats ? { format_stats: compactedFormatStats } : {}),
        ...(withCardImage ? { card_image_url: cardImageVal } : {}),
        ...(withBannerImage ? { banner_image_url: bannerImageVal } : {}),
      });

      const writePayload = async (body: Record<string, unknown>) =>
        input.id
          ? sb.from('players').update(body).eq('id', input.id).select('id').single()
          : sb.from('players').insert(body).select('id').single();

      let withRating = true;
      let withBest = true;
      let withFormatStats = true;
      let withCardImage = true;
      let withBannerImage = true;
      let withFullName = true;
      let withDateOfBirth = true;
      let withBio = true;
      let withBioSource = true;
      let res = await writePayload(
        buildPayload(
          withRating,
          withBest,
          withFormatStats,
          withCardImage,
          withBannerImage,
          withFullName,
          withDateOfBirth,
          withBio,
          withBioSource
        )
      );

      for (let attempt = 0; attempt < 9 && res.error; attempt += 1) {
        if (withRating && isMissingOverallRatingColumn(res.error.message)) {
          if (overallRatingVal !== null) {
            throw new Error(
              'Run supabase/migrations/004_player_overall_rating.sql in your Supabase SQL Editor to save overall ratings.'
            );
          }
          withRating = false;
        } else if (withBest && isMissingBestBowlingColumn(res.error.message)) {
          if (bestBowlingVal !== '0/0' && bestBowlingVal !== '-') {
            throw new Error(
              'Run supabase/migrations/006_player_best_bowling.sql in your Supabase SQL Editor to save best bowling figures.'
            );
          }
          withBest = false;
        } else if (withFormatStats && isMissingFormatStatsColumn(res.error.message)) {
          if (hasExtraFormats) {
            throw new Error(
              'Run supabase/migrations/010_player_format_stats.sql in your Supabase SQL Editor to save ODI, T20I, TEST, and T10 stats.'
            );
          }
          withFormatStats = false;
        } else if (withCardImage && isMissingCardImageColumn(res.error.message)) {
          if (cardImageVal !== null) {
            throw new Error(
              'Run supabase/migrations/012_player_card_image.sql in your Supabase SQL Editor to save separate card images.'
            );
          }
          withCardImage = false;
        } else if (withBannerImage && isMissingBannerImageColumn(res.error.message)) {
          if (bannerImageVal !== null) {
            throw new Error(
              'Run supabase/migrations/015_player_banner_image.sql in your Supabase SQL Editor to save player banner images.'
            );
          }
          withBannerImage = false;
        } else if (withFullName && isMissingFullNameColumn(res.error.message)) {
          if (input.full_name?.trim()) {
            throw new Error(
              'Run supabase/migrations/017_player_full_name.sql in your Supabase SQL Editor to save player full names.'
            );
          }
          withFullName = false;
        } else if (withDateOfBirth && isMissingDateOfBirthColumn(res.error.message)) {
          if (input.date_of_birth) {
            throw new Error(
              'Run supabase/migrations/019_player_date_of_birth.sql in your Supabase SQL Editor to save player dates of birth.'
            );
          }
          withDateOfBirth = false;
        } else if (withBio && isMissingBioColumn(res.error.message)) {
          if (input.bio?.trim()) {
            throw new Error(
              'Run supabase/migrations/009_player_bio.sql in your Supabase SQL Editor to save player bios.'
            );
          }
          withBio = false;
        } else if (withBioSource && isMissingBioSourceColumn(res.error.message)) {
          if (input.bio_source_title?.trim() || input.bio_source_url?.trim()) {
            throw new Error(
              'Run supabase/migrations/020_player_bio_source.sql in your Supabase SQL Editor to save Wikipedia bio attribution.'
            );
          }
          withBioSource = false;
        } else {
          break;
        }
        res = await writePayload(
          buildPayload(
            withRating,
            withBest,
            withFormatStats,
            withCardImage,
            withBannerImage,
            withFullName,
            withDateOfBirth,
            withBio,
            withBioSource
          )
        );
      }
      if (res.error) throw new Error(res.error.message);

      const savedPlayerId = res.data?.id ?? input.id;
      if (savedPlayerId) {
        await syncPlayerTeams(
          sb,
          savedPlayerId,
          resolvedTeamIds,
          input.scorecard_image_urls,
          input.team_seasons
        );
        if (input.recent_tournaments !== undefined) {
          await syncPlayerTournaments(sb, savedPlayerId, input.recent_tournaments);
        }
      }
      return savedPlayerId;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['players'] });
      qc.invalidateQueries({ queryKey: ['player'] });
      qc.invalidateQueries({ queryKey: ['scorecard-player-images'] });
      qc.invalidateQueries({ queryKey: ['leagues'] });
      qc.invalidateQueries({ queryKey: ['player-tournaments'] });
      if (variables.id) {
        qc.invalidateQueries({ queryKey: queryKeys.playerTournaments(variables.id) });
      }
    },
  });
}

export function useBulkInsertPlayersMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      rows: Array<{
        league_id: string | null;
        team_id: string | null;
        name: string;
        role: PlayerRole;
        nationality: string;
        is_overseas: boolean;
        credits?: number;
        overall_rating?: number | null;
        image_url: string | null;
        card_image_url?: string | null;
        batting_style: string | null;
        bowling_style: string | null;
        t20_matches: number;
        t20_innings: number;
        t20_runs: number;
        t20_not_outs: number;
        t20_highest: string;
        t20_avg: number;
        t20_50s: number;
        t20_100s: number;
        t20_strike_rate: number;
        t20_4s: number;
        t20_6s: number;
        t20_wickets: number;
        t20_economy: number;
        t20_bowling_avg: number;
        t20_best_bowling?: string;
        is_active: boolean;
      }>
    ) => {
      const sb = getSupabase();
      const normalizedRows = rows.map((r) => ({
        ...r,
        credits: Number(r.credits ?? 8.5),
        overall_rating:
          r.overall_rating === null || r.overall_rating === undefined
            ? null
            : Number(r.overall_rating),
        card_image_url: r.card_image_url?.trim() || null,
        t20_best_bowling: (r.t20_best_bowling ?? '').trim() || '0/0',
      }));

      let includeRating = true;
      let includeBest = true;
      let includeCardImage = true;

      const buildRows = (
        batch: typeof normalizedRows,
        withRating: boolean,
        withBest: boolean,
        withCardImage: boolean
      ) =>
        batch.map((row) => {
          const copy: Record<string, unknown> = { ...row };
          if (!withRating) delete copy.overall_rating;
          if (!withBest) delete copy.t20_best_bowling;
          if (!withCardImage) delete copy.card_image_url;
          return copy;
        });

      const insertBatchSize = 100;
      for (let offset = 0; offset < normalizedRows.length; offset += insertBatchSize) {
        const batch = normalizedRows.slice(offset, offset + insertBatchSize);
        let { error } = await sb
          .from('players')
          .insert(buildRows(batch, includeRating, includeBest, includeCardImage));

        for (let attempt = 0; attempt < 3 && error; attempt += 1) {
          if (includeRating && isMissingOverallRatingColumn(error.message)) {
            if (normalizedRows.some((r) => r.overall_rating !== null)) {
              throw new Error(
                'Run supabase/migrations/004_player_overall_rating.sql in your Supabase SQL Editor to import overall ratings.'
              );
            }
            includeRating = false;
          } else if (includeBest && isMissingBestBowlingColumn(error.message)) {
            if (
              normalizedRows.some(
                (r) => r.t20_best_bowling !== '0/0' && r.t20_best_bowling !== '-'
              )
            ) {
              throw new Error(
                'Run supabase/migrations/006_player_best_bowling.sql in your Supabase SQL Editor to import best bowling figures.'
              );
            }
            includeBest = false;
          } else if (includeCardImage && isMissingCardImageColumn(error.message)) {
            if (normalizedRows.some((r) => r.card_image_url !== null)) {
              throw new Error(
                'Run supabase/migrations/012_player_card_image.sql in your Supabase SQL Editor to import separate card images.'
              );
            }
            includeCardImage = false;
          } else {
            break;
          }
          const retry = await sb
            .from('players')
            .insert(buildRows(batch, includeRating, includeBest, includeCardImage));
          error = retry.error;
        }

        if (error) {
          const end = offset + batch.length;
          throw new Error(
            `Failed to import players ${offset + 1}-${end} of ${normalizedRows.length}; earlier batches may already be saved: ${error.message}`
          );
        }
      }
      return rows.length;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['players'] });
      qc.invalidateQueries({ queryKey: ['leagues'] });
    },
  });
}

export function useBulkUpsertPlayersMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      inserts: PlayerInsertPayload[];
      updates: PlayerUpdatePayload[];
    }) => {
      const sb = getSupabase();

      if (input.inserts.length > 0) {
        const insertTeamLists = input.inserts.map((r) =>
          Array.from(
            new Set(
              (r.team_ids !== undefined
                ? r.team_ids
                : r.team_id
                ? [r.team_id]
                : []
              ).filter(Boolean)
            )
          )
        );
        const normalizedRows = input.inserts.map((r, idx) => {
          const { team_ids: _ignoredTeamIds, ...rest } = r;
          return {
            ...rest,
            team_id: insertTeamLists[idx][0] ?? r.team_id ?? null,
            credits: 8.5,
            overall_rating:
              r.overall_rating === null || r.overall_rating === undefined
                ? null
                : Number(r.overall_rating),
            card_image_url: r.card_image_url?.trim() || null,
            t20_best_bowling: (r.t20_best_bowling ?? '').trim() || '0/0',
            format_stats: compactFormatStatsForStorage(r.format_stats),
          };
        });

        const hasExtraFormatsInInserts = normalizedRows.some((r) =>
          (['T20I', 'ODI', 'TEST', 'T10'] as const).some((fmt) => Boolean(r.format_stats?.[fmt]))
        );

        let includeRating = true;
        let includeBest = true;
        let includeFormatStats = true;
        let includeCardImage = true;

        const buildRows = (
          batch: typeof normalizedRows,
          withRating: boolean,
          withBest: boolean,
          withFormatStats: boolean,
          withCardImage: boolean
        ) =>
          batch.map((row) => {
            const copy: Record<string, unknown> = { ...row };
            if (!withRating) delete copy.overall_rating;
            if (!withBest) delete copy.t20_best_bowling;
            if (!withFormatStats) delete copy.format_stats;
            if (!withCardImage) delete copy.card_image_url;
            return copy;
          });

        const insertBatchSize = 100;
        for (let offset = 0; offset < normalizedRows.length; offset += insertBatchSize) {
          const batch = normalizedRows.slice(offset, offset + insertBatchSize);
          let res = await sb
            .from('players')
            .insert(buildRows(batch, includeRating, includeBest, includeFormatStats, includeCardImage))
            .select('id');
          for (let attempt = 0; attempt < 4 && res.error; attempt += 1) {
            if (includeRating && isMissingOverallRatingColumn(res.error.message)) {
              if (normalizedRows.some((r) => r.overall_rating !== null)) {
                throw new Error(
                  'Run supabase/migrations/004_player_overall_rating.sql in your Supabase SQL Editor to import overall ratings.'
                );
              }
              includeRating = false;
            } else if (includeBest && isMissingBestBowlingColumn(res.error.message)) {
              if (
                normalizedRows.some(
                  (r) => r.t20_best_bowling !== '0/0' && r.t20_best_bowling !== '-'
                )
              ) {
                throw new Error(
                  'Run supabase/migrations/006_player_best_bowling.sql in your Supabase SQL Editor to import best bowling figures.'
                );
              }
              includeBest = false;
            } else if (includeFormatStats && isMissingFormatStatsColumn(res.error.message)) {
              if (hasExtraFormatsInInserts) {
                throw new Error(
                  'Run supabase/migrations/010_player_format_stats.sql in your Supabase SQL Editor to import ODI, T20I, TEST, and T10 stats.'
                );
              }
              includeFormatStats = false;
            } else if (includeCardImage && isMissingCardImageColumn(res.error.message)) {
              if (normalizedRows.some((r) => r.card_image_url !== null)) {
                throw new Error(
                  'Run supabase/migrations/012_player_card_image.sql in your Supabase SQL Editor to import separate card images.'
                );
              }
              includeCardImage = false;
            } else {
              break;
            }
            res = await sb
              .from('players')
              .insert(buildRows(batch, includeRating, includeBest, includeFormatStats, includeCardImage))
              .select('id');
          }

          if (res.error) {
            const end = offset + batch.length;
            throw new Error(
              `Failed to import players ${offset + 1}-${end} of ${normalizedRows.length}: ${res.error.message}`
            );
          }

          const insertedRows = res.data ?? [];
          for (let i = 0; i < insertedRows.length; i += 1) {
            const teamsForRow = insertTeamLists[offset + i] ?? [];
            if (teamsForRow.length > 0 && insertedRows[i]?.id) {
              await syncPlayerTeams(sb, insertedRows[i].id, teamsForRow);
            }
          }
        }
      }

      let updatedCount = 0;
      const nonEmptyUpdates = input.updates.filter((u) => Object.keys(u.patch).length > 0);
      const CHUNK_SIZE = 10;

      for (let i = 0; i < nonEmptyUpdates.length; i += CHUNK_SIZE) {
        const chunk = nonEmptyUpdates.slice(i, i + CHUNK_SIZE);
        await Promise.all(
          chunk.map(async (item) => {
            const { team_ids: patchTeamIds, ...restPatch } = item.patch;
            const body: Record<string, unknown> = { ...restPatch };
            if (patchTeamIds !== undefined) {
              body.team_id = patchTeamIds[0] ?? null;
            }
            const hasExtraFormatsInUpdate = (['T20I', 'ODI', 'TEST', 'T10'] as const).some(
              (fmt) => Boolean(item.patch.format_stats?.[fmt])
            );
            if (Object.keys(body).length > 0) {
              let { error } = await sb.from('players').update(body).eq('id', item.id);
              if (error && isMissingFormatStatsColumn(error.message) && !hasExtraFormatsInUpdate) {
                const fallbackBody = { ...body };
                delete fallbackBody.format_stats;
                if (Object.keys(fallbackBody).length > 0) {
                  const retry = await sb.from('players').update(fallbackBody).eq('id', item.id);
                  error = retry.error;
                } else {
                  error = null;
                }
              }
              if (error) {
                if (isMissingOverallRatingColumn(error.message)) {
                  throw new Error(
                    'Run supabase/migrations/004_player_overall_rating.sql in your Supabase SQL Editor to update overall ratings.'
                  );
                }
                if (isMissingBestBowlingColumn(error.message)) {
                  throw new Error(
                    'Run supabase/migrations/006_player_best_bowling.sql in your Supabase SQL Editor to update best bowling figures.'
                  );
                }
                if (isMissingFormatStatsColumn(error.message)) {
                  throw new Error(
                    'Run supabase/migrations/010_player_format_stats.sql in your Supabase SQL Editor to update ODI, T20I, TEST, and T10 stats.'
                  );
                }
                if (isMissingCardImageColumn(error.message)) {
                  throw new Error(
                    'Run supabase/migrations/012_player_card_image.sql in your Supabase SQL Editor to update separate card images.'
                  );
                }
                throw new Error(error.message);
              }
            }
            if (patchTeamIds !== undefined) {
              await syncPlayerTeams(sb, item.id, patchTeamIds);
            }
          })
        );
        updatedCount += chunk.length;
      }

      return {
        inserted: input.inserts.length,
        updated: updatedCount,
      };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['players'] });
      qc.invalidateQueries({ queryKey: ['player'] });
      qc.invalidateQueries({ queryKey: ['leagues'] });
    },
  });
}

export function useTogglePlayerActiveMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; is_active: boolean }) => {
      const sb = getSupabase();
      const { error } = await sb
        .from('players')
        .update({ is_active: input.is_active })
        .eq('id', input.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['players'] });
      qc.invalidateQueries({ queryKey: ['player'] });
      qc.invalidateQueries({ queryKey: ['leagues'] });
    },
  });
}

export function useBulkUpdatePlayersFlagsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      ids: string[];
      patch: {
        is_active?: boolean;
        is_overseas?: boolean;
        nationality?: string;
        role?: PlayerRole;
        overall_rating?: number | null;
      };
    }) => {
      const uniqueIds = [...new Set(input.ids.filter(Boolean))];
      if (uniqueIds.length === 0) return { updated: 0 };
      const updatePayload: {
        is_active?: boolean;
        is_overseas?: boolean;
        nationality?: string;
        role?: PlayerRole;
        overall_rating?: number | null;
      } = {};
      if (typeof input.patch.is_active === 'boolean') {
        updatePayload.is_active = input.patch.is_active;
      }
      if (typeof input.patch.is_overseas === 'boolean') {
        updatePayload.is_overseas = input.patch.is_overseas;
      }
      if (typeof input.patch.nationality === 'string' && input.patch.nationality.trim()) {
        updatePayload.nationality = input.patch.nationality.trim();
      }
      if (input.patch.role) {
        updatePayload.role = input.patch.role;
      }
      if (input.patch.overall_rating !== undefined) {
        updatePayload.overall_rating = input.patch.overall_rating;
      }
      if (Object.keys(updatePayload).length === 0) return { updated: 0 };

      const sb = getSupabase();
      for (let i = 0; i < uniqueIds.length; i += 150) {
        const chunk = uniqueIds.slice(i, i + 150);
        const { error } = await sb
          .from('players')
          .update(updatePayload)
          .in('id', chunk);
        if (error) throw new Error(error.message);
      }
      return { updated: uniqueIds.length };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['players'] });
      qc.invalidateQueries({ queryKey: ['player'] });
      qc.invalidateQueries({ queryKey: ['leagues'] });
      qc.invalidateQueries({ queryKey: ['match-squad'] });
    },
  });
}

export function useDeletePlayerMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = getSupabase();
      const { error } = await sb.from('players').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['players'] });
      qc.invalidateQueries({ queryKey: ['player'] });
      qc.invalidateQueries({ queryKey: ['leagues'] });
    },
  });
}

function isMissingNationalityFlagsTable(message?: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('nationality_flags') &&
    (lower.includes('does not exist') ||
      lower.includes('could not find the table') ||
      lower.includes('schema cache'))
  );
}

export function useNationalityFlags() {
  return useQuery<NationalityFlag[]>({
    queryKey: queryKeys.nationalityFlags,
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      try {
        return await fetchAllPages<NationalityFlag>((from, to) =>
          sb
            .from('nationality_flags')
            .select('id, nationality, flag_url, created_at, updated_at')
            .order('nationality', { ascending: true })
            .order('id', { ascending: true })
            .range(from, to)
        );
      } catch (error) {
        if (isMissingNationalityFlagsTable(error instanceof Error ? error.message : '')) return [];
        throw error;
      }
    },
  });
}

export function useNationalityFlagMap(): Map<string, string> {
  const { data: flags = [] } = useNationalityFlags();
  return useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of flags) {
      const key = entry.nationality.trim().toLowerCase();
      if (key && entry.flag_url) {
        map.set(key, entry.flag_url);
      }
    }
    return map;
  }, [flags]);
}

export function useUpsertNationalityFlagMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id?: string; nationality: string; flag_url: string }) => {
      const sb = getSupabase();
      const normalizedName = input.nationality.trim();
      const payload = {
        nationality: normalizedName,
        flag_url: input.flag_url.trim(),
      };

      if (input.id) {
        const { error } = await sb
          .from('nationality_flags')
          .update(payload)
          .eq('id', input.id);
        if (error) {
          if (isMissingNationalityFlagsTable(error.message)) {
            throw new Error(
              'Run supabase/migrations/007_nationality_flags.sql in your Supabase SQL Editor to store nationality flags.'
            );
          }
          throw new Error(error.message);
        }
        return;
      }

      // Match existing record case-insensitively so re-uploading updates instead of conflicting
      let existing: Array<{ id: string; nationality: string }>;
      try {
        existing = await fetchAllPages((from, to) =>
          sb
            .from('nationality_flags')
            .select('id, nationality')
            .order('id', { ascending: true })
            .range(from, to)
        );
      } catch (error) {
        if (isMissingNationalityFlagsTable(error instanceof Error ? error.message : '')) {
          throw new Error(
            'Run supabase/migrations/007_nationality_flags.sql in your Supabase SQL Editor to store nationality flags.'
          );
        }
        throw error;
      }

      const matched = existing.find(
        (row) => row.nationality.trim().toLowerCase() === normalizedName.toLowerCase()
      );

      if (matched) {
        const { error } = await sb
          .from('nationality_flags')
          .update(payload)
          .eq('id', matched.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await sb.from('nationality_flags').insert(payload);
        if (error) throw new Error(error.message);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.nationalityFlags });
    },
  });
}

export function useDeleteNationalityFlagMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = getSupabase();
      const { error } = await sb.from('nationality_flags').delete().eq('id', id);
      if (error) {
        if (isMissingNationalityFlagsTable(error.message)) {
          throw new Error(
            'Run supabase/migrations/007_nationality_flags.sql in your Supabase SQL Editor first.'
          );
        }
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.nationalityFlags });
    },
  });
}

export function useTournaments(activeOnly = false) {
  return useQuery<Tournament[]>({
    queryKey: queryKeys.tournaments(activeOnly),
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      const sb = getSupabase();
      const buildQuery = () => {
        let query = sb
          .from('tournaments')
          .select(
            `
            id, name, short_code, format, season, is_active, created_at, updated_at,
            teams:tournament_teams(id, tournament_id, name, short_code, color_hex, logo_url, created_at, updated_at)
          `
          )
          .order('created_at', { ascending: false })
          .order('id', { ascending: true });
        if (activeOnly) query = query.eq('is_active', true);
        return query;
      };

      let data: Array<Record<string, unknown>>;
      try {
        data = await fetchAllPages<Record<string, unknown>>((from, to) =>
          buildQuery().range(from, to)
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (isMissingTournamentsTables(message)) {
          return [];
        }
        throw error;
      }

      return (data as Array<Record<string, unknown>>).map((row) => {
        const rawTeams = Array.isArray(row.teams)
          ? (row.teams as TournamentTeam[])
          : [];
        return {
          id: String(row.id),
          name: String(row.name ?? ''),
          short_code: String(row.short_code ?? ''),
          format: String(row.format ?? 'T20') as CricketFormat,
          season: String(row.season ?? ''),
          is_active: Boolean(row.is_active),
          created_at: row.created_at as string | undefined,
          updated_at: row.updated_at as string | undefined,
          teams: [...rawTeams].sort((a, b) => a.short_code.localeCompare(b.short_code)),
        };
      });
    },
  });
}

export function useUpsertTournamentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id?: string;
      name: string;
      short_code: string;
      format: CricketFormat;
      season: string;
      is_active: boolean;
    }) => {
      const sb = getSupabase();
      const payload = {
        name: input.name.trim(),
        short_code: input.short_code.trim().toUpperCase(),
        format: input.format,
        season: input.season.trim(),
        is_active: input.is_active,
      };
      const { error } = input.id
        ? await sb.from('tournaments').update(payload).eq('id', input.id)
        : await sb.from('tournaments').insert(payload);
      if (error) {
        if (isMissingTournamentsTables(error.message)) {
          throw new Error(
            'Run supabase/migrations/011_tournaments.sql in your Supabase SQL Editor first.'
          );
        }
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tournaments'] });
      qc.invalidateQueries({ queryKey: ['player-tournaments'] });
      qc.invalidateQueries({ queryKey: ['player'] });
    },
  });
}

export function useToggleTournamentActiveMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; is_active: boolean }) => {
      const sb = getSupabase();
      const { error } = await sb
        .from('tournaments')
        .update({ is_active: input.is_active })
        .eq('id', input.id);
      if (error) {
        if (isMissingTournamentsTables(error.message)) {
          throw new Error(
            'Run supabase/migrations/011_tournaments.sql in your Supabase SQL Editor first.'
          );
        }
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tournaments'] });
    },
  });
}

export function useDeleteTournamentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = getSupabase();
      const { error } = await sb.from('tournaments').delete().eq('id', id);
      if (error) {
        if (isMissingTournamentsTables(error.message)) {
          throw new Error(
            'Run supabase/migrations/011_tournaments.sql in your Supabase SQL Editor first.'
          );
        }
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tournaments'] });
      qc.invalidateQueries({ queryKey: ['player-tournaments'] });
      qc.invalidateQueries({ queryKey: ['player'] });
    },
  });
}

export function useUpsertTournamentTeamMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id?: string;
      tournament_id: string;
      name: string;
      short_code: string;
      color_hex: string;
      logo_url?: string | null;
    }) => {
      const sb = getSupabase();
      const payload = {
        tournament_id: input.tournament_id,
        name: input.name.trim(),
        short_code: input.short_code.trim().toUpperCase(),
        color_hex: input.color_hex.trim(),
        logo_url: input.logo_url?.trim() || null,
      };
      const { error } = input.id
        ? await sb.from('tournament_teams').update(payload).eq('id', input.id)
        : await sb.from('tournament_teams').insert(payload);
      if (error) {
        if (isMissingTournamentsTables(error.message)) {
          throw new Error(
            'Run supabase/migrations/011_tournaments.sql in your Supabase SQL Editor first.'
          );
        }
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tournaments'] });
      qc.invalidateQueries({ queryKey: ['player-tournaments'] });
      qc.invalidateQueries({ queryKey: ['player'] });
    },
  });
}

export function useBulkInsertTournamentTeamsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      rows: Array<{
        tournament_id: string;
        name: string;
        short_code: string;
        color_hex: string;
        logo_url?: string | null;
      }>
    ) => {
      if (rows.length === 0) return;
      const sb = getSupabase();
      const payload = rows.map((r) => ({
        tournament_id: r.tournament_id,
        name: r.name.trim(),
        short_code: r.short_code.trim().toUpperCase(),
        color_hex: r.color_hex.trim(),
        logo_url: r.logo_url?.trim() || null,
      }));
      const { error } = await sb
        .from('tournament_teams')
        .upsert(payload, { onConflict: 'tournament_id,short_code', ignoreDuplicates: true });
      if (error) {
        if (isMissingTournamentsTables(error.message)) {
          throw new Error(
            'Run supabase/migrations/011_tournaments.sql in your Supabase SQL Editor first.'
          );
        }
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tournaments'] });
      qc.invalidateQueries({ queryKey: ['player-tournaments'] });
    },
  });
}

export function useDeleteTournamentTeamMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const sb = getSupabase();
      const { error } = await sb.from('tournament_teams').delete().eq('id', id);
      if (error) {
        if (isMissingTournamentsTables(error.message)) {
          throw new Error(
            'Run supabase/migrations/011_tournaments.sql in your Supabase SQL Editor first.'
          );
        }
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tournaments'] });
      qc.invalidateQueries({ queryKey: ['player-tournaments'] });
      qc.invalidateQueries({ queryKey: ['player'] });
    },
  });
}

export async function uploadAssetImage(
  file: File,
  folder: 'players' | 'leagues' | 'teams' | 'flags' | 'tournament-teams'
): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only PNG, JPEG, WebP, or SVG images are allowed.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Image size must be 2 MB or smaller.');
  }

  const sb = getSupabase();
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const safeExt = ['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext) ? ext : 'png';
  const filePath = `${folder}/${Date.now()}-${crypto.randomUUID()}.${safeExt}`;

  const { error: uploadError } = await sb.storage
    .from('player-images')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data } = sb.storage.from('player-images').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function uploadPlayerImage(file: File): Promise<string> {
  return uploadAssetImage(file, 'players');
}
