import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import {
  compactFormatStatsForStorage,
  createEmptyFormatStats,
  getAvailablePlayerFormats,
  getPlayerFormatStats,
  hasFormatStats,
  normalizeFormatKey,
} from './formatStats';
import { csvPlayerRowSchema } from './validation';
import type {
  CricketFormat,
  FormatCareerStats,
  LeagueWithCounts,
  Player,
  PlayerFormatStatsMap,
  PlayerRole,
  Team,
} from '../types/database';

export interface ParsedWorkbook {
  fileName: string;
  sheetNames: string[];
  sheets: Record<string, Record<string, string>[]>;
}

export interface PlayerInsertPayload {
  league_id: string | null;
  team_id: string | null;
  team_ids?: string[];
  name: string;
  date_of_birth?: string | null;
  role: PlayerRole;
  nationality: string;
  is_overseas: boolean;
  overall_rating: number | null;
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
  t20_best_bowling: string;
  format_stats?: PlayerFormatStatsMap;
  is_active: boolean;
}

export interface PlayerUpdatePayload {
  id: string;
  patch: Partial<PlayerInsertPayload>;
}

export interface SpreadsheetPreview {
  inserts: Array<PlayerInsertPayload & { label: string }>;
  updates: Array<PlayerUpdatePayload & { label: string }>;
  errors: string[];
}

const COLUMN_ALIASES: Record<string, string> = {
  id: 'id',
  player_id: 'id',
  league_code: 'league_code',
  league: 'league_code',
  team_short_code: 'team_short_code',
  team_code: 'team_short_code',
  team: 'team_short_code',
  club: 'team_short_code',
  format: 'format',
  match_format: 'format',
  cricket_format: 'format',
  name: 'name',
  player: 'name',
  player_name: 'name',
  role: 'role',
  nationality: 'nationality',
  country: 'nationality',
  is_overseas: 'is_overseas',
  overseas: 'is_overseas',
  os: 'is_overseas',
  overall_rating: 'overall_rating',
  ovr: 'overall_rating',
  rating: 'overall_rating',
  image_url: 'image_url',
  photo: 'image_url',
  photo_url: 'image_url',
  card_image_url: 'card_image_url',
  card_image: 'card_image_url',
  card_photo: 'card_image_url',
  card_photo_url: 'card_image_url',
  batting_style: 'batting_style',
  bat_style: 'batting_style',
  bowling_style: 'bowling_style',
  bowl_style: 'bowling_style',
  t20_matches: 't20_matches',
  matches: 't20_matches',
  mat: 't20_matches',
  t20_innings: 't20_innings',
  innings: 't20_innings',
  inns: 't20_innings',
  t20_runs: 't20_runs',
  runs: 't20_runs',
  t20_not_outs: 't20_not_outs',
  not_outs: 't20_not_outs',
  not_out: 't20_not_outs',
  no: 't20_not_outs',
  t20_highest: 't20_highest',
  highest: 't20_highest',
  highest_score: 't20_highest',
  hs: 't20_highest',
  t20_avg: 't20_avg',
  batting_avg: 't20_avg',
  bat_avg: 't20_avg',
  avg: 't20_avg',
  ave: 't20_avg',
  t20_50s: 't20_50s',
  '50s': 't20_50s',
  '50': 't20_50s',
  fifties: 't20_50s',
  t20_100s: 't20_100s',
  '100s': 't20_100s',
  '100': 't20_100s',
  hundreds: 't20_100s',
  t20_strike_rate: 't20_strike_rate',
  strike_rate: 't20_strike_rate',
  strike_rate_bat: 't20_strike_rate',
  sr: 't20_strike_rate',
  t20_4s: 't20_4s',
  '4s': 't20_4s',
  fours: 't20_4s',
  t20_6s: 't20_6s',
  '6s': 't20_6s',
  sixes: 't20_6s',
  t20_wickets: 't20_wickets',
  wickets: 't20_wickets',
  wkts: 't20_wickets',
  t20_economy: 't20_economy',
  economy: 't20_economy',
  econ: 't20_economy',
  t20_bowling_avg: 't20_bowling_avg',
  bowling_avg: 't20_bowling_avg',
  bowl_avg: 't20_bowling_avg',
  bowl_ave: 't20_bowling_avg',
  t20_best_bowling: 't20_best_bowling',
  best_bowling: 't20_best_bowling',
  best_bowling_figures: 't20_best_bowling',
  best: 't20_best_bowling',
  bbi: 't20_best_bowling',
  bbm: 't20_best_bowling',
  is_active: 'is_active',
  active: 'is_active',
};

function normalizeRawHeaderKey(rawHeader: string): string {
  return rawHeader
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

function normalizeHeader(rawHeader: string): string {
  const key = normalizeRawHeaderKey(rawHeader);
  if (COLUMN_ALIASES[key]) return COLUMN_ALIASES[key];
  const prefixMatch = key.match(/^(t20i|odi|test|t10)_(.+)$/);
  if (prefixMatch && COLUMN_ALIASES[prefixMatch[2]]) {
    return COLUMN_ALIASES[prefixMatch[2]];
  }
  return key;
}

function normalizeRowKeys(row: Record<string, unknown>): Record<string, string> {
  const normalized: Record<string, string> = {};
  for (const [rawKey, rawVal] of Object.entries(row)) {
    const canonical = normalizeHeader(rawKey);
    if (!canonical) continue;
    const strVal = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();
    if (!(canonical in normalized) || strVal !== '') {
      normalized[canonical] = strVal;
    }
  }
  return normalized;
}

function isRowEmpty(row: Record<string, string>): boolean {
  return Object.values(row).every((v) => v === '');
}

export function parseCsvTextRows(csvText: string): Record<string, string>[] {
  if (!csvText.trim()) return [];
  const parsed = Papa.parse<Record<string, unknown>>(csvText.trim(), {
    header: true,
    skipEmptyLines: true,
  });
  return parsed.data.map(normalizeRowKeys).filter((r) => !isRowEmpty(r));
}

function toRawKeyRows(rawRows: Record<string, unknown>[]): Record<string, string>[] {
  return rawRows
    .map((row) => {
      const normalized: Record<string, string> = {};
      for (const [rawKey, rawVal] of Object.entries(row)) {
        const key = normalizeRawHeaderKey(rawKey);
        if (!key) continue;
        const strVal = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();
        if (!(key in normalized) || strVal !== '') {
          normalized[key] = strVal;
        }
      }
      return normalized;
    })
    .filter((r) => !isRowEmpty(r));
}

interface ParsedRawWorkbook {
  fileName: string;
  sheetNames: string[];
  sheets: Record<string, Record<string, string>[]>;
  rawSheets: Record<string, Record<string, string>[]>;
}

async function parseSpreadsheetWithRaw(file: File): Promise<ParsedRawWorkbook> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    const trimmed = text.trim();
    const parsed = trimmed
      ? Papa.parse<Record<string, unknown>>(trimmed, {
          header: true,
          skipEmptyLines: true,
        }).data
      : [];
    const rows = parsed.map(normalizeRowKeys).filter((r) => !isRowEmpty(r));
    const rawRows = toRawKeyRows(parsed);
    return {
      fileName: file.name,
      sheetNames: ['CSV'],
      sheets: { CSV: rows },
      rawSheets: { CSV: rawRows },
    };
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetNames = workbook.SheetNames;
  const sheets: Record<string, Record<string, string>[]> = {};
  const rawSheets: Record<string, Record<string, string>[]> = {};

  for (const sheetName of sheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
      raw: false,
    });
    sheets[sheetName] = jsonRows.map(normalizeRowKeys).filter((r) => !isRowEmpty(r));
    rawSheets[sheetName] = toRawKeyRows(jsonRows);
  }

  return {
    fileName: file.name,
    sheetNames,
    sheets,
    rawSheets,
  };
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedWorkbook> {
  const { fileName, sheetNames, sheets } = await parseSpreadsheetWithRaw(file);
  return { fileName, sheetNames, sheets };
}

function parseNonNegInt(val: string, fieldLabel: string): number {
  const n = Number(val);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) {
    throw new Error(`${fieldLabel} must be a non-negative integer`);
  }
  return n;
}

function parseNonNegFloat(val: string, fieldLabel: string): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`${fieldLabel} must be 0 or greater`);
  }
  return n;
}

function parseBool(val: string): boolean {
  const norm = val.trim().toLowerCase();
  return norm === 'true' || norm === '1' || norm === 'yes' || norm === 'y';
}

function extractRowFormatStatsPatch(rawRow: Record<string, string>): Partial<FormatCareerStats> {
  const formatPatch: Partial<FormatCareerStats> = {};
  if (rawRow.t20_matches !== undefined && rawRow.t20_matches !== '') {
    formatPatch.matches = parseNonNegInt(rawRow.t20_matches, 'matches');
  }
  if (rawRow.t20_innings !== undefined && rawRow.t20_innings !== '') {
    formatPatch.innings = parseNonNegInt(rawRow.t20_innings, 'innings');
  }
  if (rawRow.t20_runs !== undefined && rawRow.t20_runs !== '') {
    formatPatch.runs = parseNonNegInt(rawRow.t20_runs, 'runs');
  }
  if (rawRow.t20_not_outs !== undefined && rawRow.t20_not_outs !== '') {
    formatPatch.not_outs = parseNonNegInt(rawRow.t20_not_outs, 'not_outs');
  }
  if (rawRow.t20_highest !== undefined && rawRow.t20_highest !== '') {
    const hs = rawRow.t20_highest.trim();
    if (!/^\d+\*?$/.test(hs)) throw new Error('highest must be like 98 or 113*');
    formatPatch.highest = hs;
  }
  if (rawRow.t20_avg !== undefined && rawRow.t20_avg !== '') {
    formatPatch.avg = parseNonNegFloat(rawRow.t20_avg, 'avg');
  }
  if (rawRow.t20_50s !== undefined && rawRow.t20_50s !== '') {
    formatPatch.fifties = parseNonNegInt(rawRow.t20_50s, '50s');
  }
  if (rawRow.t20_100s !== undefined && rawRow.t20_100s !== '') {
    formatPatch.hundreds = parseNonNegInt(rawRow.t20_100s, '100s');
  }
  if (rawRow.t20_strike_rate !== undefined && rawRow.t20_strike_rate !== '') {
    formatPatch.strike_rate = parseNonNegFloat(rawRow.t20_strike_rate, 'strike_rate');
  }
  if (rawRow.t20_4s !== undefined && rawRow.t20_4s !== '') {
    formatPatch.fours = parseNonNegInt(rawRow.t20_4s, '4s');
  }
  if (rawRow.t20_6s !== undefined && rawRow.t20_6s !== '') {
    formatPatch.sixes = parseNonNegInt(rawRow.t20_6s, '6s');
  }
  if (rawRow.t20_wickets !== undefined && rawRow.t20_wickets !== '') {
    formatPatch.wickets = parseNonNegInt(rawRow.t20_wickets, 'wickets');
  }
  if (rawRow.t20_economy !== undefined && rawRow.t20_economy !== '') {
    formatPatch.economy = parseNonNegFloat(rawRow.t20_economy, 'economy');
  }
  if (rawRow.t20_bowling_avg !== undefined && rawRow.t20_bowling_avg !== '') {
    formatPatch.bowling_avg = parseNonNegFloat(rawRow.t20_bowling_avg, 'bowling_avg');
  }
  if (rawRow.t20_best_bowling !== undefined && rawRow.t20_best_bowling !== '') {
    const bb = rawRow.t20_best_bowling.trim();
    if (!/^(-|\d{1,2}\/\d{1,3})$/.test(bb)) {
      throw new Error('best_bowling must be like 5/14, 0/0, or -');
    }
    formatPatch.best_bowling = bb;
  }
  return formatPatch;
}

function applyFormatPatchToT20Fields(
  target: Partial<PlayerInsertPayload>,
  formatPatch: Partial<FormatCareerStats>
): void {
  if (formatPatch.matches !== undefined) target.t20_matches = formatPatch.matches;
  if (formatPatch.innings !== undefined) target.t20_innings = formatPatch.innings;
  if (formatPatch.runs !== undefined) target.t20_runs = formatPatch.runs;
  if (formatPatch.not_outs !== undefined) target.t20_not_outs = formatPatch.not_outs;
  if (formatPatch.highest !== undefined) target.t20_highest = formatPatch.highest;
  if (formatPatch.avg !== undefined) target.t20_avg = formatPatch.avg;
  if (formatPatch.fifties !== undefined) target.t20_50s = formatPatch.fifties;
  if (formatPatch.hundreds !== undefined) target.t20_100s = formatPatch.hundreds;
  if (formatPatch.strike_rate !== undefined) target.t20_strike_rate = formatPatch.strike_rate;
  if (formatPatch.fours !== undefined) target.t20_4s = formatPatch.fours;
  if (formatPatch.sixes !== undefined) target.t20_6s = formatPatch.sixes;
  if (formatPatch.wickets !== undefined) target.t20_wickets = formatPatch.wickets;
  if (formatPatch.economy !== undefined) target.t20_economy = formatPatch.economy;
  if (formatPatch.bowling_avg !== undefined) target.t20_bowling_avg = formatPatch.bowling_avg;
  if (formatPatch.best_bowling !== undefined) target.t20_best_bowling = formatPatch.best_bowling;
}

export function payloadToFormatCareerStats(
  stats: Partial<PlayerInsertPayload>
): Partial<FormatCareerStats> {
  const out: Partial<FormatCareerStats> = {};
  if (stats.t20_matches !== undefined) out.matches = stats.t20_matches;
  if (stats.t20_innings !== undefined) out.innings = stats.t20_innings;
  if (stats.t20_runs !== undefined) out.runs = stats.t20_runs;
  if (stats.t20_not_outs !== undefined) out.not_outs = stats.t20_not_outs;
  if (stats.t20_highest !== undefined) out.highest = stats.t20_highest;
  if (stats.t20_avg !== undefined) out.avg = stats.t20_avg;
  if (stats.t20_50s !== undefined) out.fifties = stats.t20_50s;
  if (stats.t20_100s !== undefined) out.hundreds = stats.t20_100s;
  if (stats.t20_strike_rate !== undefined) out.strike_rate = stats.t20_strike_rate;
  if (stats.t20_4s !== undefined) out.fours = stats.t20_4s;
  if (stats.t20_6s !== undefined) out.sixes = stats.t20_6s;
  if (stats.t20_wickets !== undefined) out.wickets = stats.t20_wickets;
  if (stats.t20_economy !== undefined) out.economy = stats.t20_economy;
  if (stats.t20_bowling_avg !== undefined) out.bowling_avg = stats.t20_bowling_avg;
  if (stats.t20_best_bowling !== undefined) out.best_bowling = stats.t20_best_bowling;
  return out;
}

export function buildSpreadsheetPreview(
  rows: Record<string, string>[],
  leagues: LeagueWithCounts[],
  teams: Team[],
  existingPlayers: Player[]
): SpreadsheetPreview {
  const leagueByCode = new Map(leagues.map((l) => [l.code.toUpperCase(), l]));
  const teamByLeagueAndCode = new Map<string, string>();
  const teamsByShortCode = new Map<string, Team[]>();

  for (const t of teams) {
    const code = t.short_code.toUpperCase();
    const list = teamsByShortCode.get(code) ?? [];
    list.push(t);
    teamsByShortCode.set(code, list);

    const league = leagues.find((l) => l.id === t.league_id);
    if (league) {
      teamByLeagueAndCode.set(`${league.code.toUpperCase()}::${code}`, t.id);
    }
  }

  const playerById = new Map(existingPlayers.map((p) => [p.id, p]));
  const playersByName = new Map<string, Player[]>();
  for (const p of existingPlayers) {
    const key = p.name.trim().toLowerCase();
    const list = playersByName.get(key) ?? [];
    list.push(p);
    playersByName.set(key, list);
  }

  const pendingUpdates = new Map<
    string,
    {
      player: Player;
      patch: Partial<PlayerInsertPayload>;
      formatStats: PlayerFormatStatsMap;
      updatedStatCount: number;
      formatsUpdated: Set<CricketFormat>;
      teamTagFallback: string;
      leagueTagFallback: string;
    }
  >();

  const pendingInserts = new Map<
    string,
    PlayerInsertPayload & {
      formatsAdded: Set<CricketFormat>;
      tag: string;
    }
  >();

  const errors: string[] = [];

  rows.forEach((rawRow, idx) => {
    const rowNum = idx + 2;

    // Validate optional format column (defaults to T20)
    const rawFormatStr = (rawRow.format ?? '').trim();
    let rowFormat: CricketFormat = 'T20';
    if (rawFormatStr) {
      const normalizedFmt = normalizeFormatKey(rawFormatStr);
      if (!normalizedFmt) {
        errors.push(
          `Row ${rowNum}: Unknown format "${rawFormatStr}" (use T20, T20I, ODI, TEST, or T10)`
        );
        return;
      }
      rowFormat = normalizedFmt;
    }

    // Resolve optional league_id and team_id if provided
    let resolvedLeagueId: string | null | undefined = undefined;
    const rawLeagueCode = (rawRow.league_code ?? '').trim().toUpperCase();
    if (rawLeagueCode) {
      const league = leagueByCode.get(rawLeagueCode);
      if (!league) {
        errors.push(`Row ${rowNum}: Unknown league_code "${rawLeagueCode}"`);
        return;
      }
      resolvedLeagueId = league.id;
    }

    let resolvedTeamIds: string[] | undefined = undefined;
    const rawTeamCodesStr = (rawRow.team_short_code ?? '').trim().toUpperCase();
    if (rawTeamCodesStr) {
      const codeTokens = rawTeamCodesStr
        .split(/[,;|]+/)
        .map((c) => c.trim())
        .filter(Boolean);
      const collected: string[] = [];
      for (const codeToken of codeTokens) {
        if (rawLeagueCode) {
          const matchedId = teamByLeagueAndCode.get(`${rawLeagueCode}::${codeToken}`);
          if (!matchedId) {
            errors.push(`Row ${rowNum}: Team "${codeToken}" not found in ${rawLeagueCode}`);
            return;
          }
          collected.push(matchedId);
        } else {
          const matches = teamsByShortCode.get(codeToken) ?? [];
          if (matches.length === 0) {
            errors.push(`Row ${rowNum}: Team "${codeToken}" not found`);
            return;
          }
          if (matches.length > 1) {
            errors.push(
              `Row ${rowNum}: Team "${codeToken}" exists in multiple leagues; specify league_code`
            );
            return;
          }
          collected.push(matches[0].id);
        }
      }
      resolvedTeamIds = Array.from(new Set(collected));
    }
    const resolvedTeamId =
      resolvedTeamIds !== undefined ? resolvedTeamIds[0] ?? null : undefined;

    // Attempt to match existing player(s) for stats update
    let matchedPlayers: Player[] = [];
    const rawId = (rawRow.id ?? '').trim();
    if (rawId) {
      const byId = playerById.get(rawId);
      if (!byId) {
        errors.push(`Row ${rowNum}: No existing player found with id "${rawId}"`);
        return;
      }
      matchedPlayers = [byId];
    } else if (rawRow.name) {
      const nameMatches = playersByName.get(rawRow.name.trim().toLowerCase()) ?? [];
      if (nameMatches.length === 1) {
        const candidate = nameMatches[0];
        const leagueMatches =
          resolvedLeagueId === undefined || candidate.league_id === resolvedLeagueId;
        const teamMatches =
          resolvedTeamId === undefined ||
          candidate.team_id === resolvedTeamId ||
          (candidate.team_ids ?? []).includes(resolvedTeamId as string);
        if (leagueMatches && teamMatches) {
          matchedPlayers = [candidate];
        }
      } else if (nameMatches.length > 1) {
        const narrowed = nameMatches.filter((p) => {
          if (resolvedLeagueId !== undefined && p.league_id !== resolvedLeagueId) return false;
          if (
            resolvedTeamId !== undefined &&
            p.team_id !== resolvedTeamId &&
            !(p.team_ids ?? []).includes(resolvedTeamId as string)
          ) {
            return false;
          }
          return true;
        });
        if (narrowed.length > 0) {
          matchedPlayers = narrowed;
        }
      }
    }

    if (matchedPlayers.length > 0) {
      try {
        const profilePatch: Partial<PlayerInsertPayload> = {};
        if (resolvedLeagueId !== undefined) profilePatch.league_id = resolvedLeagueId;
        if (resolvedTeamIds !== undefined) {
          profilePatch.team_id = resolvedTeamId ?? null;
          profilePatch.team_ids = resolvedTeamIds;
        }
        if (rawRow.name) profilePatch.name = rawRow.name.trim();
        if (rawRow.role) {
          const upperRole = rawRow.role.trim().toUpperCase();
          if (!['WK', 'BAT', 'AR', 'BOWL'].includes(upperRole)) {
            throw new Error(`Invalid role "${rawRow.role}"`);
          }
          profilePatch.role = upperRole as PlayerRole;
        }
        if (rawRow.nationality) profilePatch.nationality = rawRow.nationality.trim();
        if (rawRow.is_overseas !== undefined && rawRow.is_overseas !== '') {
          profilePatch.is_overseas = parseBool(rawRow.is_overseas);
        }
        if (rawRow.overall_rating !== undefined && rawRow.overall_rating !== '') {
          const rating = parseNonNegInt(rawRow.overall_rating, 'overall_rating');
          if (rating > 100) throw new Error('overall_rating must be between 0 and 100');
          profilePatch.overall_rating = rating;
        }
        if (rawRow.image_url !== undefined && rawRow.image_url !== '') {
          profilePatch.image_url = rawRow.image_url.trim();
        }
        if (rawRow.card_image_url !== undefined && rawRow.card_image_url !== '') {
          profilePatch.card_image_url = rawRow.card_image_url.trim();
        }
        if (rawRow.batting_style !== undefined && rawRow.batting_style !== '') {
          profilePatch.batting_style = rawRow.batting_style.trim();
        }
        if (rawRow.bowling_style !== undefined && rawRow.bowling_style !== '') {
          profilePatch.bowling_style = rawRow.bowling_style.trim();
        }
        if (rawRow.is_active !== undefined && rawRow.is_active !== '') {
          const norm = rawRow.is_active.trim().toLowerCase();
          profilePatch.is_active = norm !== 'false' && norm !== '0' && norm !== 'no';
        }

        const formatPatch = extractRowFormatStatsPatch(rawRow);
        const formatFieldCount = Object.keys(formatPatch).length;
        const metaStatCount = ['overall_rating', 'batting_style', 'bowling_style'].filter(
          (k) => k in profilePatch
        ).length;

        for (const matchedPlayer of matchedPlayers) {
          let acc = pendingUpdates.get(matchedPlayer.id);
          if (!acc) {
            acc = {
              player: matchedPlayer,
              patch: {},
              formatStats: { ...(matchedPlayer.format_stats ?? {}) },
              updatedStatCount: 0,
              formatsUpdated: new Set<CricketFormat>(),
              leagueTagFallback: matchedPlayer.league?.code ?? (rawLeagueCode || 'ALL'),
              teamTagFallback:
                matchedPlayer.teams && matchedPlayer.teams.length > 0
                  ? matchedPlayer.teams.map((t) => t.short_code).join(', ')
                  : matchedPlayer.team?.short_code ?? (rawTeamCodesStr || 'FREE'),
            };
            pendingUpdates.set(matchedPlayer.id, acc);
          }

          Object.assign(acc.patch, profilePatch);
          acc.updatedStatCount += metaStatCount;

          if (formatFieldCount > 0) {
            const baseFormatStats =
              acc.formatStats[rowFormat] ?? getPlayerFormatStats(matchedPlayer, rowFormat);
            acc.formatStats[rowFormat] = {
              ...baseFormatStats,
              ...formatPatch,
            };
            acc.formatsUpdated.add(rowFormat);
            acc.updatedStatCount += formatFieldCount;

            if (rowFormat === 'T20') {
              applyFormatPatchToT20Fields(acc.patch, formatPatch);
            }
            acc.patch.format_stats = compactFormatStatsForStorage(acc.formatStats);
          }
        }
      } catch (err) {
        errors.push(`Row ${rowNum}: ${err instanceof Error ? err.message : 'Invalid update fields'}`);
      }
      return;
    }

    // Otherwise validate as a new player insert
    const normalizedForInsert = {
      ...rawRow,
      format: rowFormat,
      is_overseas: rawRow.is_overseas ?? 'false',
    };
    const res = csvPlayerRowSchema.safeParse(normalizedForInsert);
    if (!res.success) {
      errors.push(`Row ${rowNum}: ${res.error.issues[0]?.message ?? 'Invalid fields'}`);
      return;
    }

    const rowStats: FormatCareerStats = {
      matches: res.data.t20_matches,
      innings: res.data.t20_innings,
      runs: res.data.t20_runs,
      not_outs: res.data.t20_not_outs,
      highest: res.data.t20_highest,
      avg: res.data.t20_avg,
      fifties: res.data.t20_50s,
      hundreds: res.data.t20_100s,
      strike_rate: res.data.t20_strike_rate,
      fours: res.data.t20_4s,
      sixes: res.data.t20_6s,
      wickets: res.data.t20_wickets,
      economy: res.data.t20_economy,
      bowling_avg: res.data.t20_bowling_avg,
      best_bowling: res.data.t20_best_bowling,
    };

    const tag = `${res.data.league_code || 'ALL'}/${res.data.team_short_code || 'FREE'}`;
    const insertKey = `${resolvedLeagueId ?? 'NONE'}::${(resolvedTeamIds ?? []).join(',')}::${res.data.name
      .trim()
      .toLowerCase()}`;

    const existingInsert = pendingInserts.get(insertKey);
    if (existingInsert) {
      const nextMap: PlayerFormatStatsMap = {
        ...(existingInsert.format_stats ?? {}),
        [rowFormat]: rowStats,
      };
      existingInsert.format_stats = compactFormatStatsForStorage(nextMap);
      existingInsert.formatsAdded.add(rowFormat);
      if (rowFormat === 'T20') {
        applyFormatPatchToT20Fields(existingInsert, rowStats);
      }
      return;
    }

    const emptyT20 = createEmptyFormatStats();
    const t20Source = rowFormat === 'T20' ? rowStats : emptyT20;
    const initialFormatMap: PlayerFormatStatsMap = hasFormatStats(rowStats)
      ? { [rowFormat]: rowStats }
      : {};

    pendingInserts.set(insertKey, {
      league_id: resolvedLeagueId ?? null,
      team_id: resolvedTeamId ?? null,
      team_ids: resolvedTeamIds ?? [],
      name: res.data.name,
      role: res.data.role,
      nationality: res.data.nationality,
      is_overseas: res.data.is_overseas,
      overall_rating: res.data.overall_rating,
      image_url: res.data.image_url ?? null,
      card_image_url: res.data.card_image_url ?? null,
      batting_style: res.data.batting_style || null,
      bowling_style: res.data.bowling_style || null,
      t20_matches: t20Source.matches,
      t20_innings: t20Source.innings,
      t20_runs: t20Source.runs,
      t20_not_outs: t20Source.not_outs,
      t20_highest: t20Source.highest,
      t20_avg: t20Source.avg,
      t20_50s: t20Source.fifties,
      t20_100s: t20Source.hundreds,
      t20_strike_rate: t20Source.strike_rate,
      t20_4s: t20Source.fours,
      t20_6s: t20Source.sixes,
      t20_wickets: t20Source.wickets,
      t20_economy: t20Source.economy,
      t20_bowling_avg: t20Source.bowling_avg,
      t20_best_bowling: t20Source.best_bowling,
      format_stats: compactFormatStatsForStorage(initialFormatMap),
      is_active: res.data.is_active,
      formatsAdded: new Set([rowFormat]),
      tag,
    });
  });

  const updates: SpreadsheetPreview['updates'] = Array.from(pendingUpdates.values()).map((acc) => {
    const fmtList = Array.from(acc.formatsUpdated);
    const fmtLabel = fmtList.length > 0 ? `${fmtList.join('/')} · ` : '';
    return {
      id: acc.player.id,
      patch: acc.patch,
      label: `${acc.player.name} (${acc.leagueTagFallback}/${acc.teamTagFallback} · ${
        acc.updatedStatCount > 0
          ? `${fmtLabel}${acc.updatedStatCount} stat fields`
          : 'profile update'
      })`,
    };
  });

  const inserts: SpreadsheetPreview['inserts'] = Array.from(pendingInserts.values()).map(
    ({ formatsAdded, tag, ...payload }) => {
      const fmtList = Array.from(formatsAdded);
      return {
        ...payload,
        label: `${payload.name} (${tag} · ${payload.role} · ${fmtList.join('/')}${
          payload.overall_rating !== null ? ` · OVR ${payload.overall_rating}` : ''
        })`,
      };
    }
  );

  return { inserts, updates, errors };
}

const EXCEL_HEADERS = [
  'id',
  'league_code',
  'team_short_code',
  'format',
  'name',
  'role',
  'nationality',
  'is_overseas',
  'overall_rating',
  'batting_style',
  'bowling_style',
  'matches',
  'innings',
  'runs',
  'not_outs',
  'highest',
  'avg',
  '50s',
  '100s',
  'strike_rate',
  '4s',
  '6s',
  'wickets',
  'economy',
  'bowling_avg',
  'best_bowling',
  'is_active',
];

export function downloadSamplePlayersExcel(): void {
  const sampleRows = [
    {
      id: '',
      league_code: 'IPL',
      team_short_code: 'MI',
      format: 'T20',
      name: 'Jasprit Bumrah',
      role: 'BOWL',
      nationality: 'India',
      is_overseas: 'false',
      overall_rating: 98,
      batting_style: 'Right-Handed Bat',
      bowling_style: 'Right-Arm Fast',
      matches: 235,
      innings: 55,
      runs: 70,
      not_outs: 22,
      highest: '16*',
      avg: 4.5,
      '50s': 0,
      '100s': 0,
      strike_rate: 75.0,
      '4s': 6,
      '6s': 2,
      wickets: 295,
      economy: 6.92,
      bowling_avg: 20.8,
      best_bowling: '5/10',
      is_active: 'true',
    },
    {
      id: '',
      league_code: 'IPL',
      team_short_code: 'MI',
      format: 'ODI',
      name: 'Jasprit Bumrah',
      role: 'BOWL',
      nationality: 'India',
      is_overseas: 'false',
      overall_rating: 98,
      batting_style: 'Right-Handed Bat',
      bowling_style: 'Right-Arm Fast',
      matches: 89,
      innings: 27,
      runs: 91,
      not_outs: 13,
      highest: '16',
      avg: 6.5,
      '50s': 0,
      '100s': 0,
      strike_rate: 68.4,
      '4s': 11,
      '6s': 1,
      wickets: 149,
      economy: 4.59,
      bowling_avg: 23.55,
      best_bowling: '6/19',
      is_active: 'true',
    },
    {
      id: '',
      league_code: '',
      team_short_code: '',
      format: 'T20I',
      name: 'Jos Buttler',
      role: 'WK',
      nationality: 'England',
      is_overseas: 'true',
      overall_rating: 94,
      batting_style: 'Right-Handed Bat',
      bowling_style: 'Does Not Bowl',
      matches: 129,
      innings: 118,
      runs: 3440,
      not_outs: 22,
      highest: '101*',
      avg: 35.83,
      '50s': 26,
      '100s': 1,
      strike_rate: 146.9,
      '4s': 310,
      '6s': 146,
      wickets: 0,
      economy: 0,
      bowling_avg: 0,
      best_bowling: '0/0',
      is_active: 'true',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows, { header: EXCEL_HEADERS });
  ws['!cols'] = EXCEL_HEADERS.map((h) => ({ wch: Math.max(h.length + 2, 14) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Players');
  XLSX.writeFile(wb, 'cricket-players-multi-format-template.xlsx');
}

export function exportPlayersToExcel(players: Player[]): void {
  const rows: Array<Record<string, string | number>> = [];

  for (const p of players) {
    const formats = getAvailablePlayerFormats(p);
    const teamCodes =
      p.teams && p.teams.length > 0
        ? p.teams.map((t) => t.short_code).join(', ')
        : p.team?.short_code ?? '';

    for (const fmt of formats) {
      const s = getPlayerFormatStats(p, fmt);
      rows.push({
        id: p.id,
        league_code: p.league?.code ?? '',
        team_short_code: teamCodes,
        format: fmt,
        name: p.name,
        role: p.role,
        nationality: p.nationality,
        is_overseas: p.is_overseas ? 'true' : 'false',
        overall_rating: p.overall_rating ?? '',
        batting_style: p.batting_style ?? '',
        bowling_style: p.bowling_style ?? '',
        matches: s.matches,
        innings: s.innings,
        runs: s.runs,
        not_outs: s.not_outs,
        highest: s.highest || '0',
        avg: s.avg,
        '50s': s.fifties,
        '100s': s.hundreds,
        strike_rate: s.strike_rate,
        '4s': s.fours,
        '6s': s.sixes,
        wickets: s.wickets,
        economy: s.economy,
        bowling_avg: s.bowling_avg,
        best_bowling: s.best_bowling || '0/0',
        is_active: p.is_active ? 'true' : 'false',
      });
    }
  }

  const ws = XLSX.utils.json_to_sheet(rows, { header: EXCEL_HEADERS });
  ws['!cols'] = EXCEL_HEADERS.map((h) => ({ wch: h === 'id' ? 38 : Math.max(h.length + 2, 14) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Player Stats');
  XLSX.writeFile(wb, 'players-multi-format-stats.xlsx');
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function toNumberOrZero(val: string | undefined): number {
  if (!val) return 0;
  const n = Number(val.replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
}

function filterYearlyDataRows(rawRows: Record<string, string>[]): Record<string, string>[] {
  const nonSummary = rawRows.filter((r) => {
    const yearVal = (r.year ?? r.season ?? '').trim();
    return !/^(total|career|overall|summary)$/i.test(yearVal);
  });
  return nonSummary.length > 0 ? nonSummary : rawRows;
}

function pickBestHighestScore(values: string[]): string | undefined {
  let best: { num: number; notOut: boolean; raw: string } | null = null;
  for (const v of values) {
    const trimmed = v.trim();
    const m = trimmed.match(/^(\d+)(\*?)$/);
    if (!m) continue;
    const num = Number(m[1]);
    const notOut = m[2] === '*';
    if (
      !best ||
      num > best.num ||
      (num === best.num && notOut && !best.notOut)
    ) {
      best = { num, notOut, raw: trimmed };
    }
  }
  return best?.raw;
}

function pickBestBowlingFigure(values: string[]): string | undefined {
  let best: { w: number; r: number; raw: string } | null = null;
  for (const v of values) {
    const trimmed = v.trim();
    const m = trimmed.match(/^(\d{1,2})\/(\d{1,3})$/);
    if (!m) continue;
    const w = Number(m[1]);
    const r = Number(m[2]);
    if (w === 0 && r === 0) continue;
    if (!best || w > best.w || (w === best.w && r < best.r)) {
      best = { w, r, raw: `${w}/${r}` };
    }
  }
  return best?.raw;
}

function collectRawKeys(rawRows: Record<string, string>[]): Set<string> {
  const keys = new Set<string>();
  for (const r of rawRows) {
    for (const k of Object.keys(r)) {
      keys.add(k);
    }
  }
  return keys;
}

function isBowlingBreakdownSheet(rawRows: Record<string, string>[]): boolean {
  if (rawRows.length === 0) return false;
  const keys = collectRawKeys(rawRows);
  const hasBowlingCols =
    keys.has('wickets') ||
    keys.has('wkts') ||
    keys.has('t20_wickets') ||
    keys.has('bbi') ||
    keys.has('econ') ||
    keys.has('economy') ||
    keys.has('t20_economy') ||
    keys.has('5w');

  if (!hasBowlingCols) return false;

  const hasBattingExclusiveCols =
    keys.has('hs') ||
    keys.has('highest') ||
    keys.has('highest_score') ||
    keys.has('t20_highest') ||
    keys.has('outs') ||
    keys.has('not_outs') ||
    keys.has('t20_not_outs') ||
    keys.has('50') ||
    keys.has('50s') ||
    keys.has('t20_50s') ||
    keys.has('100') ||
    keys.has('100s') ||
    keys.has('t20_100s') ||
    keys.has('batting_avg') ||
    keys.has('t20_runs');

  if (hasBattingExclusiveCols) return false;

  const isBreakdownFormat =
    keys.has('year') ||
    keys.has('season') ||
    keys.has('balls') ||
    keys.has('bbi') ||
    keys.has('5w') ||
    (rawRows.length > 1 && !keys.has('name') && !keys.has('player') && !keys.has('player_name'));

  return isBreakdownFormat;
}

function isBattingBreakdownSheet(rawRows: Record<string, string>[]): boolean {
  if (rawRows.length === 0) return false;
  const keys = collectRawKeys(rawRows);
  const hasBowlingCols =
    keys.has('wickets') ||
    keys.has('wkts') ||
    keys.has('t20_wickets') ||
    keys.has('bbi') ||
    keys.has('econ') ||
    keys.has('economy') ||
    keys.has('t20_economy') ||
    keys.has('5w');
  if (hasBowlingCols) return false;

  const hasBattingCols =
    (keys.has('runs') || keys.has('t20_runs')) &&
    (keys.has('innings') ||
      keys.has('inns') ||
      keys.has('t20_innings') ||
      keys.has('hs') ||
      keys.has('outs') ||
      keys.has('50') ||
      keys.has('100'));

  if (!hasBattingCols) return false;

  return (
    keys.has('year') ||
    keys.has('season') ||
    keys.has('outs') ||
    keys.has('balls') ||
    (rawRows.length > 1 && !keys.has('name') && !keys.has('player') && !keys.has('player_name'))
  );
}

function aggregateBowlingBreakdown(rawRows: Record<string, string>[]): {
  stats: Partial<PlayerInsertPayload>;
  seasonsCount: number;
} {
  const rows = filterYearlyDataRows(rawRows);
  const keys = collectRawKeys(rows);

  let totalRunsConceded = 0;
  let totalBalls = 0;
  let totalWickets = 0;
  const bbiValues: string[] = [];

  for (const r of rows) {
    totalRunsConceded += toNumberOrZero(r.runs ?? r.t20_runs);
    totalBalls += toNumberOrZero(r.balls);
    totalWickets += Math.round(toNumberOrZero(r.wickets ?? r.wkts ?? r.t20_wickets));
    const bbi = r.bbi ?? r.bbm ?? r.best_bowling ?? r.t20_best_bowling;
    if (bbi) bbiValues.push(bbi);
  }

  const stats: Partial<PlayerInsertPayload> = {};
  if (keys.has('wickets') || keys.has('wkts') || keys.has('t20_wickets')) {
    stats.t20_wickets = Math.max(0, totalWickets);
  }
  if (totalBalls > 0) {
    stats.t20_economy = round2((totalRunsConceded / totalBalls) * 6);
  } else if (keys.has('econ') || keys.has('economy') || keys.has('t20_economy')) {
    const econRows = rows.filter((r) => (r.econ ?? r.economy ?? r.t20_economy ?? '') !== '');
    if (econRows.length > 0) {
      const avgEcon =
        econRows.reduce(
          (acc, r) => acc + toNumberOrZero(r.econ ?? r.economy ?? r.t20_economy),
          0
        ) / econRows.length;
      stats.t20_economy = round2(avgEcon);
    }
  }

  if (totalWickets > 0 && (keys.has('runs') || keys.has('t20_runs'))) {
    stats.t20_bowling_avg = round2(totalRunsConceded / totalWickets);
  } else if (keys.has('avg') || keys.has('bowling_avg') || keys.has('t20_bowling_avg')) {
    stats.t20_bowling_avg = 0;
  }

  const bestBbi = pickBestBowlingFigure(bbiValues);
  if (bestBbi) {
    stats.t20_best_bowling = bestBbi;
  } else if (bbiValues.length > 0) {
    stats.t20_best_bowling = '0/0';
  }

  return { stats, seasonsCount: rows.length };
}

function aggregateBattingBreakdown(rawRows: Record<string, string>[]): {
  stats: Partial<PlayerInsertPayload>;
  seasonsCount: number;
} {
  const rows = filterYearlyDataRows(rawRows);
  const keys = collectRawKeys(rows);

  let totalMatches = 0;
  let totalInnings = 0;
  let totalRuns = 0;
  let totalBalls = 0;
  let totalOuts = 0;
  let totalNotOuts = 0;
  let total50s = 0;
  let total100s = 0;
  let total4s = 0;
  let total6s = 0;
  const hsValues: string[] = [];

  for (const r of rows) {
    totalMatches += Math.round(toNumberOrZero(r.matches ?? r.mat ?? r.t20_matches));
    totalInnings += Math.round(toNumberOrZero(r.innings ?? r.inns ?? r.t20_innings));
    totalRuns += Math.round(toNumberOrZero(r.runs ?? r.t20_runs));
    totalBalls += Math.round(toNumberOrZero(r.balls));
    totalOuts += Math.round(toNumberOrZero(r.outs ?? r.dismissals));
    totalNotOuts += Math.round(toNumberOrZero(r.not_outs ?? r.not_out ?? r.no ?? r.t20_not_outs));
    total50s += Math.round(toNumberOrZero(r['50'] ?? r['50s'] ?? r.fifties ?? r.t20_50s));
    total100s += Math.round(toNumberOrZero(r['100'] ?? r['100s'] ?? r.hundreds ?? r.t20_100s));
    total4s += Math.round(toNumberOrZero(r['4s'] ?? r.fours ?? r.t20_4s));
    total6s += Math.round(toNumberOrZero(r['6s'] ?? r.sixes ?? r.t20_6s));
    const hs = r.hs ?? r.highest ?? r.highest_score ?? r.t20_highest;
    if (hs) hsValues.push(hs);
  }

  const stats: Partial<PlayerInsertPayload> = {};
  if (keys.has('matches') || keys.has('mat') || keys.has('t20_matches')) {
    stats.t20_matches = Math.max(0, totalMatches);
  }
  if (keys.has('innings') || keys.has('inns') || keys.has('t20_innings')) {
    stats.t20_innings = Math.max(0, totalInnings);
  }
  if (keys.has('runs') || keys.has('t20_runs')) {
    stats.t20_runs = Math.max(0, totalRuns);
  }
  if (keys.has('outs') || keys.has('dismissals')) {
    stats.t20_not_outs = Math.max(0, totalInnings - totalOuts);
  } else if (keys.has('not_outs') || keys.has('not_out') || keys.has('no') || keys.has('t20_not_outs')) {
    stats.t20_not_outs = Math.max(0, totalNotOuts);
  }

  const bestHs = pickBestHighestScore(hsValues);
  if (bestHs) {
    stats.t20_highest = bestHs;
  }

  if (keys.has('outs') || keys.has('dismissals')) {
    stats.t20_avg = totalOuts > 0 ? round2(totalRuns / totalOuts) : 0;
  } else if (keys.has('not_outs') || keys.has('not_out') || keys.has('no') || keys.has('t20_not_outs')) {
    const dismissals = Math.max(0, totalInnings - totalNotOuts);
    stats.t20_avg = dismissals > 0 ? round2(totalRuns / dismissals) : 0;
  } else if (keys.has('avg') || keys.has('batting_avg') || keys.has('t20_avg')) {
    stats.t20_avg = totalInnings > 0 ? round2(totalRuns / totalInnings) : 0;
  }

  if (totalBalls > 0) {
    stats.t20_strike_rate = round2((totalRuns / totalBalls) * 100);
  } else if (keys.has('sr') || keys.has('strike_rate') || keys.has('t20_strike_rate')) {
    const srRows = rows.filter((r) => (r.sr ?? r.strike_rate ?? r.t20_strike_rate ?? '') !== '');
    if (srRows.length > 0) {
      const avgSr =
        srRows.reduce(
          (acc, r) => acc + toNumberOrZero(r.sr ?? r.strike_rate ?? r.t20_strike_rate),
          0
        ) / srRows.length;
      stats.t20_strike_rate = round2(avgSr);
    }
  }

  if (keys.has('50') || keys.has('50s') || keys.has('fifties') || keys.has('t20_50s')) {
    stats.t20_50s = Math.max(0, total50s);
  }
  if (keys.has('100') || keys.has('100s') || keys.has('hundreds') || keys.has('t20_100s')) {
    stats.t20_100s = Math.max(0, total100s);
  }
  if (keys.has('4s') || keys.has('fours') || keys.has('t20_4s')) {
    stats.t20_4s = Math.max(0, total4s);
  }
  if (keys.has('6s') || keys.has('sixes') || keys.has('t20_6s')) {
    stats.t20_6s = Math.max(0, total6s);
  }

  return { stats, seasonsCount: rows.length };
}

export interface SinglePlayerStatsExtract {
  stats: Partial<PlayerInsertPayload>;
  formatStatsPatch: Partial<FormatCareerStats>;
  fieldCount: number;
  matchedName?: string;
  summaryNote?: string;
}

export async function extractSinglePlayerStatsFromFile(
  file: File,
  targetPlayerName?: string,
  targetFormat?: CricketFormat
): Promise<SinglePlayerStatsExtract> {
  const wb = await parseSpreadsheetWithRaw(file);

  // Check if any worksheet is a year-by-year batting or bowling breakdown CSV/Excel
  const breakdownStats: Partial<PlayerInsertPayload> = {};
  const breakdownNotes: string[] = [];

  for (const sheetName of wb.sheetNames) {
    const rawRows = wb.rawSheets[sheetName] ?? [];
    if (rawRows.length === 0) continue;

    if (isBowlingBreakdownSheet(rawRows)) {
      const { stats, seasonsCount } = aggregateBowlingBreakdown(rawRows);
      Object.assign(breakdownStats, stats);
      breakdownNotes.push(`bowling (${seasonsCount} row${seasonsCount === 1 ? '' : 's'})`);
    } else if (isBattingBreakdownSheet(rawRows)) {
      const { stats, seasonsCount } = aggregateBattingBreakdown(rawRows);
      Object.assign(breakdownStats, stats);
      breakdownNotes.push(`batting (${seasonsCount} row${seasonsCount === 1 ? '' : 's'})`);
    }
  }

  if (Object.keys(breakdownStats).length > 0) {
    return {
      stats: breakdownStats,
      formatStatsPatch: payloadToFormatCareerStats(breakdownStats),
      fieldCount: Object.keys(breakdownStats).length,
      summaryNote: breakdownNotes.join(' + '),
    };
  }

  const firstSheetRows = wb.sheetNames.length > 0 ? wb.sheets[wb.sheetNames[0]] ?? [] : [];
  const allRows = wb.sheetNames.flatMap((name) => wb.sheets[name] ?? []);

  if (allRows.length === 0) {
    throw new Error('No data rows found in this Excel or CSV file.');
  }

  let candidateRows = allRows;
  if (targetFormat) {
    const formatMatched = allRows.filter(
      (r) => normalizeFormatKey(r.format) === targetFormat
    );
    if (formatMatched.length > 0) {
      candidateRows = formatMatched;
    }
  }

  let row: Record<string, string> | undefined;
  let matchedName: string | undefined;
  const trimmedTarget = targetPlayerName?.trim().toLowerCase();

  if (trimmedTarget) {
    row = candidateRows.find((r) => (r.name ?? '').trim().toLowerCase() === trimmedTarget);
    if (row) {
      matchedName = row.name;
    }
  }

  if (!row) {
    if (candidateRows.length === 1) {
      row = candidateRows[0];
    } else if (firstSheetRows.length === 1) {
      row = firstSheetRows[0];
    } else if (allRows.length === 1) {
      row = allRows[0];
    } else {
      throw new Error(
        targetPlayerName
          ? `Multiple rows found, but none matched "${targetPlayerName}"${
              targetFormat ? ` (${targetFormat})` : ''
            }. Upload a 1-row stats file, a year-by-year batting/bowling CSV, or include a "name" column matching "${targetPlayerName}".`
          : 'Multiple rows found. Upload a 1-row stats file, a year-by-year batting/bowling CSV, or use "Upload Excel / CSV" for bulk updates.'
      );
    }
  }

  const stats: Partial<PlayerInsertPayload> = {};

  if (row.overall_rating !== undefined && row.overall_rating !== '') {
    const rating = parseNonNegInt(row.overall_rating, 'overall_rating');
    if (rating > 100) throw new Error('overall_rating must be between 0 and 100');
    stats.overall_rating = rating;
  }
  if (row.batting_style !== undefined && row.batting_style !== '') {
    stats.batting_style = row.batting_style.trim();
  }
  if (row.bowling_style !== undefined && row.bowling_style !== '') {
    stats.bowling_style = row.bowling_style.trim();
  }
  if (row.t20_matches !== undefined && row.t20_matches !== '') {
    stats.t20_matches = parseNonNegInt(row.t20_matches, 'matches');
  }
  if (row.t20_innings !== undefined && row.t20_innings !== '') {
    stats.t20_innings = parseNonNegInt(row.t20_innings, 'innings');
  }
  if (row.t20_runs !== undefined && row.t20_runs !== '') {
    stats.t20_runs = parseNonNegInt(row.t20_runs, 'runs');
  }
  if (row.t20_not_outs !== undefined && row.t20_not_outs !== '') {
    stats.t20_not_outs = parseNonNegInt(row.t20_not_outs, 'not_outs');
  }
  if (row.t20_highest !== undefined && row.t20_highest !== '') {
    const hs = row.t20_highest.trim();
    if (!/^\d+\*?$/.test(hs)) throw new Error('Highest must be a number like 98 or 113*');
    stats.t20_highest = hs;
  }
  if (row.t20_avg !== undefined && row.t20_avg !== '') {
    stats.t20_avg = parseNonNegFloat(row.t20_avg, 'avg');
  }
  if (row.t20_50s !== undefined && row.t20_50s !== '') {
    stats.t20_50s = parseNonNegInt(row.t20_50s, '50s');
  }
  if (row.t20_100s !== undefined && row.t20_100s !== '') {
    stats.t20_100s = parseNonNegInt(row.t20_100s, '100s');
  }
  if (row.t20_strike_rate !== undefined && row.t20_strike_rate !== '') {
    stats.t20_strike_rate = parseNonNegFloat(row.t20_strike_rate, 'strike_rate');
  }
  if (row.t20_4s !== undefined && row.t20_4s !== '') {
    stats.t20_4s = parseNonNegInt(row.t20_4s, '4s');
  }
  if (row.t20_6s !== undefined && row.t20_6s !== '') {
    stats.t20_6s = parseNonNegInt(row.t20_6s, '6s');
  }
  if (row.t20_wickets !== undefined && row.t20_wickets !== '') {
    stats.t20_wickets = parseNonNegInt(row.t20_wickets, 'wickets');
  }
  if (row.t20_economy !== undefined && row.t20_economy !== '') {
    stats.t20_economy = parseNonNegFloat(row.t20_economy, 'economy');
  }
  if (row.t20_bowling_avg !== undefined && row.t20_bowling_avg !== '') {
    stats.t20_bowling_avg = parseNonNegFloat(row.t20_bowling_avg, 'bowling_avg');
  }
  if (row.t20_best_bowling !== undefined && row.t20_best_bowling !== '') {
    const bb = row.t20_best_bowling.trim();
    if (!/^(-|\d{1,2}\/\d{1,3})$/.test(bb)) {
      throw new Error('Best bowling must be like 5/14, 0/0, or -');
    }
    stats.t20_best_bowling = bb;
  }

  const fieldCount = Object.keys(stats).length;
  if (fieldCount === 0) {
    throw new Error(
      'No recognized stat columns found (e.g. Matches, Runs, Strike Rate, Wickets, Economy, Best Bowling).'
    );
  }

  return {
    stats,
    formatStatsPatch: payloadToFormatCareerStats(stats),
    fieldCount,
    matchedName,
  };
}

