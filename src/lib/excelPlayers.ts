import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { csvPlayerRowSchema } from './validation';
import type { LeagueWithCounts, Player, PlayerRole, Team } from '../types/database';

export interface ParsedWorkbook {
  fileName: string;
  sheetNames: string[];
  sheets: Record<string, Record<string, string>[]>;
}

export interface PlayerInsertPayload {
  league_id: string | null;
  team_id: string | null;
  name: string;
  role: PlayerRole;
  nationality: string;
  is_overseas: boolean;
  overall_rating: number | null;
  image_url: string | null;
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
  no: 't20_not_outs',
  t20_highest: 't20_highest',
  highest: 't20_highest',
  highest_score: 't20_highest',
  hs: 't20_highest',
  t20_avg: 't20_avg',
  batting_avg: 't20_avg',
  bat_avg: 't20_avg',
  avg: 't20_avg',
  t20_50s: 't20_50s',
  '50s': 't20_50s',
  fifties: 't20_50s',
  t20_100s: 't20_100s',
  '100s': 't20_100s',
  hundreds: 't20_100s',
  t20_strike_rate: 't20_strike_rate',
  strike_rate: 't20_strike_rate',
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
  t20_best_bowling: 't20_best_bowling',
  best_bowling: 't20_best_bowling',
  best: 't20_best_bowling',
  bbi: 't20_best_bowling',
  is_active: 'is_active',
  active: 'is_active',
};

function normalizeHeader(rawHeader: string): string {
  const key = rawHeader
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
  return COLUMN_ALIASES[key] ?? key;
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

export async function parseSpreadsheetFile(file: File): Promise<ParsedWorkbook> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    const rows = parseCsvTextRows(text);
    return {
      fileName: file.name,
      sheetNames: ['CSV'],
      sheets: { CSV: rows },
    };
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetNames = workbook.SheetNames;
  const sheets: Record<string, Record<string, string>[]> = {};

  for (const sheetName of sheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
      raw: false,
    });
    sheets[sheetName] = jsonRows.map(normalizeRowKeys).filter((r) => !isRowEmpty(r));
  }

  return {
    fileName: file.name,
    sheetNames,
    sheets,
  };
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

const STAT_KEYS_SET = new Set([
  'overall_rating',
  'batting_style',
  'bowling_style',
  't20_matches',
  't20_innings',
  't20_runs',
  't20_not_outs',
  't20_highest',
  't20_avg',
  't20_50s',
  't20_100s',
  't20_strike_rate',
  't20_4s',
  't20_6s',
  't20_wickets',
  't20_economy',
  't20_bowling_avg',
  't20_best_bowling',
]);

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

  const inserts: SpreadsheetPreview['inserts'] = [];
  const updates: SpreadsheetPreview['updates'] = [];
  const errors: string[] = [];

  rows.forEach((rawRow, idx) => {
    const rowNum = idx + 2;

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

    let resolvedTeamId: string | null | undefined = undefined;
    const rawTeamCode = (rawRow.team_short_code ?? '').trim().toUpperCase();
    if (rawTeamCode) {
      if (rawLeagueCode) {
        const matchedId = teamByLeagueAndCode.get(`${rawLeagueCode}::${rawTeamCode}`);
        if (!matchedId) {
          errors.push(`Row ${rowNum}: Team "${rawTeamCode}" not found in ${rawLeagueCode}`);
          return;
        }
        resolvedTeamId = matchedId;
      } else {
        const matches = teamsByShortCode.get(rawTeamCode) ?? [];
        if (matches.length === 0) {
          errors.push(`Row ${rowNum}: Team "${rawTeamCode}" not found`);
          return;
        }
        if (matches.length > 1) {
          errors.push(
            `Row ${rowNum}: Team "${rawTeamCode}" exists in multiple leagues; specify league_code`
          );
          return;
        }
        resolvedTeamId = matches[0].id;
      }
    }

    // Attempt to match an existing player for stats update
    let matchedPlayer: Player | undefined;
    const rawId = (rawRow.id ?? '').trim();
    if (rawId) {
      matchedPlayer = playerById.get(rawId);
      if (!matchedPlayer) {
        errors.push(`Row ${rowNum}: No existing player found with id "${rawId}"`);
        return;
      }
    } else if (rawRow.name) {
      const nameMatches = playersByName.get(rawRow.name.trim().toLowerCase()) ?? [];
      if (nameMatches.length === 1) {
        // If league/team was specified and differs, treat as new league entry unless it matches
        const candidate = nameMatches[0];
        const leagueMatches =
          resolvedLeagueId === undefined || candidate.league_id === resolvedLeagueId;
        const teamMatches =
          resolvedTeamId === undefined || candidate.team_id === resolvedTeamId;
        if (leagueMatches && teamMatches) {
          matchedPlayer = candidate;
        }
      } else if (nameMatches.length > 1) {
        const narrowed = nameMatches.filter((p) => {
          if (resolvedLeagueId !== undefined && p.league_id !== resolvedLeagueId) return false;
          if (resolvedTeamId !== undefined && p.team_id !== resolvedTeamId) return false;
          return true;
        });
        if (narrowed.length === 1) {
          matchedPlayer = narrowed[0];
        } else if (narrowed.length > 1 && !rawRow.role && !rawRow.nationality) {
          errors.push(
            `Row ${rowNum}: Multiple players named "${rawRow.name}". Add league_code, team_short_code, or id to match.`
          );
          return;
        }
      }
    }

    if (matchedPlayer) {
      try {
        const patch: Partial<PlayerInsertPayload> = {};
        if (resolvedLeagueId !== undefined) patch.league_id = resolvedLeagueId;
        if (resolvedTeamId !== undefined) patch.team_id = resolvedTeamId;
        if (rawRow.name) patch.name = rawRow.name.trim();
        if (rawRow.role) {
          const upperRole = rawRow.role.trim().toUpperCase();
          if (!['WK', 'BAT', 'AR', 'BOWL'].includes(upperRole)) {
            throw new Error(`Invalid role "${rawRow.role}"`);
          }
          patch.role = upperRole as PlayerRole;
        }
        if (rawRow.nationality) patch.nationality = rawRow.nationality.trim();
        if (rawRow.is_overseas !== undefined && rawRow.is_overseas !== '') {
          patch.is_overseas = parseBool(rawRow.is_overseas);
        }
        if (rawRow.overall_rating !== undefined && rawRow.overall_rating !== '') {
          const rating = parseNonNegInt(rawRow.overall_rating, 'overall_rating');
          if (rating > 100) throw new Error('overall_rating must be between 0 and 100');
          patch.overall_rating = rating;
        }
        if (rawRow.image_url !== undefined && rawRow.image_url !== '') {
          patch.image_url = rawRow.image_url.trim();
        }
        if (rawRow.batting_style !== undefined && rawRow.batting_style !== '') {
          patch.batting_style = rawRow.batting_style.trim();
        }
        if (rawRow.bowling_style !== undefined && rawRow.bowling_style !== '') {
          patch.bowling_style = rawRow.bowling_style.trim();
        }
        if (rawRow.t20_matches !== undefined && rawRow.t20_matches !== '') {
          patch.t20_matches = parseNonNegInt(rawRow.t20_matches, 't20_matches');
        }
        if (rawRow.t20_innings !== undefined && rawRow.t20_innings !== '') {
          patch.t20_innings = parseNonNegInt(rawRow.t20_innings, 't20_innings');
        }
        if (rawRow.t20_runs !== undefined && rawRow.t20_runs !== '') {
          patch.t20_runs = parseNonNegInt(rawRow.t20_runs, 't20_runs');
        }
        if (rawRow.t20_not_outs !== undefined && rawRow.t20_not_outs !== '') {
          patch.t20_not_outs = parseNonNegInt(rawRow.t20_not_outs, 't20_not_outs');
        }
        if (rawRow.t20_highest !== undefined && rawRow.t20_highest !== '') {
          const hs = rawRow.t20_highest.trim();
          if (!/^\d+\*?$/.test(hs)) throw new Error('t20_highest must be like 98 or 113*');
          patch.t20_highest = hs;
        }
        if (rawRow.t20_avg !== undefined && rawRow.t20_avg !== '') {
          patch.t20_avg = parseNonNegFloat(rawRow.t20_avg, 't20_avg');
        }
        if (rawRow.t20_50s !== undefined && rawRow.t20_50s !== '') {
          patch.t20_50s = parseNonNegInt(rawRow.t20_50s, 't20_50s');
        }
        if (rawRow.t20_100s !== undefined && rawRow.t20_100s !== '') {
          patch.t20_100s = parseNonNegInt(rawRow.t20_100s, 't20_100s');
        }
        if (rawRow.t20_strike_rate !== undefined && rawRow.t20_strike_rate !== '') {
          patch.t20_strike_rate = parseNonNegFloat(rawRow.t20_strike_rate, 't20_strike_rate');
        }
        if (rawRow.t20_4s !== undefined && rawRow.t20_4s !== '') {
          patch.t20_4s = parseNonNegInt(rawRow.t20_4s, 't20_4s');
        }
        if (rawRow.t20_6s !== undefined && rawRow.t20_6s !== '') {
          patch.t20_6s = parseNonNegInt(rawRow.t20_6s, 't20_6s');
        }
        if (rawRow.t20_wickets !== undefined && rawRow.t20_wickets !== '') {
          patch.t20_wickets = parseNonNegInt(rawRow.t20_wickets, 't20_wickets');
        }
        if (rawRow.t20_economy !== undefined && rawRow.t20_economy !== '') {
          patch.t20_economy = parseNonNegFloat(rawRow.t20_economy, 't20_economy');
        }
        if (rawRow.t20_bowling_avg !== undefined && rawRow.t20_bowling_avg !== '') {
          patch.t20_bowling_avg = parseNonNegFloat(rawRow.t20_bowling_avg, 't20_bowling_avg');
        }
        if (rawRow.t20_best_bowling !== undefined && rawRow.t20_best_bowling !== '') {
          const bb = rawRow.t20_best_bowling.trim();
          if (!/^(-|\d{1,2}\/\d{1,3})$/.test(bb)) {
            throw new Error('t20_best_bowling must be like 5/14, 0/0, or -');
          }
          patch.t20_best_bowling = bb;
        }
        if (rawRow.is_active !== undefined && rawRow.is_active !== '') {
          const norm = rawRow.is_active.trim().toLowerCase();
          patch.is_active = norm !== 'false' && norm !== '0' && norm !== 'no';
        }

        const updatedStatCount = Object.keys(patch).filter((k) => STAT_KEYS_SET.has(k)).length;
        const leagueTag = matchedPlayer.league?.code ?? (rawLeagueCode || 'ALL');
        const teamTag = matchedPlayer.team?.short_code ?? (rawTeamCode || 'FREE');

        updates.push({
          id: matchedPlayer.id,
          patch,
          label: `${matchedPlayer.name} (${leagueTag}/${teamTag} · ${
            updatedStatCount > 0 ? `${updatedStatCount} stat fields` : 'profile update'
          })`,
        });
      } catch (err) {
        errors.push(`Row ${rowNum}: ${err instanceof Error ? err.message : 'Invalid update fields'}`);
      }
      return;
    }

    // Otherwise validate as a new player insert
    const normalizedForInsert = {
      ...rawRow,
      is_overseas: rawRow.is_overseas ?? 'false',
    };
    const res = csvPlayerRowSchema.safeParse(normalizedForInsert);
    if (!res.success) {
      errors.push(`Row ${rowNum}: ${res.error.issues[0]?.message ?? 'Invalid fields'}`);
      return;
    }

    const tag = `${res.data.league_code || 'ALL'}/${res.data.team_short_code || 'FREE'}`;

    inserts.push({
      league_id: resolvedLeagueId ?? null,
      team_id: resolvedTeamId ?? null,
      name: res.data.name,
      role: res.data.role,
      nationality: res.data.nationality,
      is_overseas: res.data.is_overseas,
      overall_rating: res.data.overall_rating,
      image_url: res.data.image_url ?? null,
      batting_style: res.data.batting_style || null,
      bowling_style: res.data.bowling_style || null,
      t20_matches: res.data.t20_matches,
      t20_innings: res.data.t20_innings,
      t20_runs: res.data.t20_runs,
      t20_not_outs: res.data.t20_not_outs,
      t20_highest: res.data.t20_highest,
      t20_avg: res.data.t20_avg,
      t20_50s: res.data.t20_50s,
      t20_100s: res.data.t20_100s,
      t20_strike_rate: res.data.t20_strike_rate,
      t20_4s: res.data.t20_4s,
      t20_6s: res.data.t20_6s,
      t20_wickets: res.data.t20_wickets,
      t20_economy: res.data.t20_economy,
      t20_bowling_avg: res.data.t20_bowling_avg,
      t20_best_bowling: res.data.t20_best_bowling,
      is_active: res.data.is_active,
      label: `${res.data.name} (${tag} · ${res.data.role}${
        res.data.overall_rating !== null ? ` · OVR ${res.data.overall_rating}` : ''
      })`,
    });
  });

  return { inserts, updates, errors };
}

const EXCEL_HEADERS = [
  'id',
  'league_code',
  'team_short_code',
  'name',
  'role',
  'nationality',
  'is_overseas',
  'overall_rating',
  'batting_style',
  'bowling_style',
  't20_matches',
  't20_innings',
  't20_runs',
  't20_not_outs',
  't20_highest',
  't20_avg',
  't20_50s',
  't20_100s',
  't20_strike_rate',
  't20_4s',
  't20_6s',
  't20_wickets',
  't20_economy',
  't20_bowling_avg',
  't20_best_bowling',
  'is_active',
];

export function downloadSamplePlayersExcel(): void {
  const sampleRows = [
    {
      id: '',
      league_code: 'IPL',
      team_short_code: 'MI',
      name: 'Jasprit Bumrah',
      role: 'BOWL',
      nationality: 'India',
      is_overseas: 'false',
      overall_rating: 98,
      batting_style: 'Right-Handed Bat',
      bowling_style: 'Right-Arm Fast',
      t20_matches: 235,
      t20_innings: 55,
      t20_runs: 70,
      t20_not_outs: 22,
      t20_highest: '16*',
      t20_avg: 4.5,
      t20_50s: 0,
      t20_100s: 0,
      t20_strike_rate: 75.0,
      t20_4s: 6,
      t20_6s: 2,
      t20_wickets: 295,
      t20_economy: 6.92,
      t20_bowling_avg: 20.8,
      t20_best_bowling: '5/10',
      is_active: 'true',
    },
    {
      id: '',
      league_code: '',
      team_short_code: '',
      name: 'Jos Buttler',
      role: 'WK',
      nationality: 'England',
      is_overseas: 'true',
      overall_rating: 94,
      batting_style: 'Right-Handed Bat',
      bowling_style: 'Does Not Bowl',
      t20_matches: 410,
      t20_innings: 390,
      t20_runs: 11850,
      t20_not_outs: 48,
      t20_highest: '124',
      t20_avg: 34.65,
      t20_50s: 82,
      t20_100s: 8,
      t20_strike_rate: 145.2,
      t20_4s: 1080,
      t20_6s: 515,
      t20_wickets: 0,
      t20_economy: 0,
      t20_bowling_avg: 0,
      t20_best_bowling: '0/0',
      is_active: 'true',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows, { header: EXCEL_HEADERS });
  ws['!cols'] = EXCEL_HEADERS.map((h) => ({ wch: Math.max(h.length + 2, 14) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Players');
  XLSX.writeFile(wb, 't20-players-template.xlsx');
}

export function exportPlayersToExcel(players: Player[]): void {
  const rows = players.map((p) => ({
    id: p.id,
    league_code: p.league?.code ?? '',
    team_short_code: p.team?.short_code ?? '',
    name: p.name,
    role: p.role,
    nationality: p.nationality,
    is_overseas: p.is_overseas ? 'true' : 'false',
    overall_rating: p.overall_rating ?? '',
    batting_style: p.batting_style ?? '',
    bowling_style: p.bowling_style ?? '',
    t20_matches: p.t20_matches,
    t20_innings: p.t20_innings,
    t20_runs: p.t20_runs,
    t20_not_outs: p.t20_not_outs,
    t20_highest: p.t20_highest || '0',
    t20_avg: p.t20_avg,
    t20_50s: p.t20_50s,
    t20_100s: p.t20_100s,
    t20_strike_rate: p.t20_strike_rate,
    t20_4s: p.t20_4s,
    t20_6s: p.t20_6s,
    t20_wickets: p.t20_wickets,
    t20_economy: p.t20_economy,
    t20_bowling_avg: p.t20_bowling_avg,
    t20_best_bowling: p.t20_best_bowling || '0/0',
    is_active: p.is_active ? 'true' : 'false',
  }));

  const ws = XLSX.utils.json_to_sheet(rows, { header: EXCEL_HEADERS });
  ws['!cols'] = EXCEL_HEADERS.map((h) => ({ wch: h === 'id' ? 38 : Math.max(h.length + 2, 14) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Player Stats');
  XLSX.writeFile(wb, 't20-players-stats.xlsx');
}
