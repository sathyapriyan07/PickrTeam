import { CRICKET_FORMATS } from './constants';
import type {
  CricketFormat,
  FormatCareerStats,
  Player,
  PlayerFormatStatsMap,
} from '../types/database';

export const EMPTY_FORMAT_STATS: FormatCareerStats = {
  matches: 0,
  innings: 0,
  runs: 0,
  not_outs: 0,
  highest: '0',
  avg: 0,
  fifties: 0,
  hundreds: 0,
  strike_rate: 0,
  fours: 0,
  sixes: 0,
  wickets: 0,
  economy: 0,
  bowling_avg: 0,
  best_bowling: '0/0',
};

export function createEmptyFormatStats(): FormatCareerStats {
  return { ...EMPTY_FORMAT_STATS };
}

export function normalizeFormatKey(raw?: string | null): CricketFormat | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/[\s_-]+/g, '');
  if (cleaned === 'T20' || cleaned === 'TWENTY20') return 'T20';
  if (cleaned === 'T20I' || cleaned === 'T20INTERNATIONAL') return 'T20I';
  if (cleaned === 'ODI' || cleaned === 'ONEDAY') return 'ODI';
  if (cleaned === 'TEST' || cleaned === 'TESTS') return 'TEST';
  if (cleaned === 'T10' || cleaned === 'TEN10') return 'T10';
  return null;
}

export function sanitizeFormatCareerStats(
  raw: Partial<FormatCareerStats> | Record<string, unknown> | null | undefined
): FormatCareerStats {
  if (!raw || typeof raw !== 'object') {
    return createEmptyFormatStats();
  }
  const obj = raw as Record<string, unknown>;
  const num = (key: string, fallbackKey?: string) => {
    const val = obj[key] ?? (fallbackKey ? obj[fallbackKey] : undefined);
    const parsed = Number(val ?? 0);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  };
  const rawHighest = String(obj.highest ?? obj.t20_highest ?? '0').trim();
  const highest = /^\d+\*?$/.test(rawHighest) ? rawHighest : '0';
  const rawBest = String(obj.best_bowling ?? obj.t20_best_bowling ?? '0/0').trim();
  const best_bowling = /^(-|\d{1,2}\/\d{1,3})$/.test(rawBest) ? rawBest : '0/0';

  return {
    matches: Math.round(num('matches', 't20_matches')),
    innings: Math.round(num('innings', 't20_innings')),
    runs: Math.round(num('runs', 't20_runs')),
    not_outs: Math.round(num('not_outs', 't20_not_outs')),
    highest,
    avg: num('avg', 't20_avg'),
    fifties: Math.round(num('fifties', 't20_50s')),
    hundreds: Math.round(num('hundreds', 't20_100s')),
    strike_rate: num('strike_rate', 't20_strike_rate'),
    fours: Math.round(num('fours', 't20_4s')),
    sixes: Math.round(num('sixes', 't20_6s')),
    wickets: Math.round(num('wickets', 't20_wickets')),
    economy: num('economy', 't20_economy'),
    bowling_avg: num('bowling_avg', 't20_bowling_avg'),
    best_bowling,
  };
}

export function hasFormatStats(stats?: Partial<FormatCareerStats> | null): boolean {
  if (!stats) return false;
  if (
    (stats.matches ?? 0) > 0 ||
    (stats.innings ?? 0) > 0 ||
    (stats.runs ?? 0) > 0 ||
    (stats.not_outs ?? 0) > 0 ||
    (stats.avg ?? 0) > 0 ||
    (stats.fifties ?? 0) > 0 ||
    (stats.hundreds ?? 0) > 0 ||
    (stats.strike_rate ?? 0) > 0 ||
    (stats.fours ?? 0) > 0 ||
    (stats.sixes ?? 0) > 0 ||
    (stats.wickets ?? 0) > 0 ||
    (stats.economy ?? 0) > 0 ||
    (stats.bowling_avg ?? 0) > 0
  ) {
    return true;
  }
  const highest = (stats.highest ?? '0').trim();
  if (highest !== '' && highest !== '0') return true;
  const best = (stats.best_bowling ?? '0/0').trim();
  if (best !== '' && best !== '0/0' && best !== '-') return true;
  return false;
}

export function getPlayerT20Stats(player: Pick<
  Player,
  | 't20_matches'
  | 't20_innings'
  | 't20_runs'
  | 't20_not_outs'
  | 't20_highest'
  | 't20_avg'
  | 't20_50s'
  | 't20_100s'
  | 't20_strike_rate'
  | 't20_4s'
  | 't20_6s'
  | 't20_wickets'
  | 't20_economy'
  | 't20_bowling_avg'
  | 't20_best_bowling'
>): FormatCareerStats {
  return {
    matches: Number(player.t20_matches ?? 0),
    innings: Number(player.t20_innings ?? 0),
    runs: Number(player.t20_runs ?? 0),
    not_outs: Number(player.t20_not_outs ?? 0),
    highest: String(player.t20_highest || '0'),
    avg: Number(player.t20_avg ?? 0),
    fifties: Number(player.t20_50s ?? 0),
    hundreds: Number(player.t20_100s ?? 0),
    strike_rate: Number(player.t20_strike_rate ?? 0),
    fours: Number(player.t20_4s ?? 0),
    sixes: Number(player.t20_6s ?? 0),
    wickets: Number(player.t20_wickets ?? 0),
    economy: Number(player.t20_economy ?? 0),
    bowling_avg: Number(player.t20_bowling_avg ?? 0),
    best_bowling: String(player.t20_best_bowling || '0/0'),
  };
}

export function getPlayerFormatStats(
  player: Player,
  format: CricketFormat
): FormatCareerStats {
  const fromMap = player.format_stats?.[format];
  if (fromMap) {
    return sanitizeFormatCareerStats(fromMap);
  }
  if (format === 'T20') {
    return getPlayerT20Stats(player);
  }
  return createEmptyFormatStats();
}

export function getAvailablePlayerFormats(player: Player): CricketFormat[] {
  const available: CricketFormat[] = [];
  const tournamentFormats = new Set(
    (player.recent_tournaments ?? []).map((t) => t.format)
  );
  for (const fmt of CRICKET_FORMATS) {
    const stats = getPlayerFormatStats(player, fmt);
    if (hasFormatStats(stats) || tournamentFormats.has(fmt)) {
      available.push(fmt);
    }
  }
  if (available.length === 0) {
    return ['T20'];
  }
  return available;
}

export function compactFormatStatsForStorage(
  map?: PlayerFormatStatsMap | null
): PlayerFormatStatsMap {
  if (!map) return {};
  const result: PlayerFormatStatsMap = {};
  for (const fmt of CRICKET_FORMATS) {
    const entry = map[fmt];
    if (!entry) continue;
    const clean = sanitizeFormatCareerStats(entry);
    if (hasFormatStats(clean)) {
      result[fmt] = clean;
    }
  }
  return result;
}
