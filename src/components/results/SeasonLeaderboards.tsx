import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PlayerAvatar } from '../PlayerAvatar';
import { useYearMatchStats } from '../../hooks/useMatchQueries';
import { useTeams } from '../../hooks/useQueries';
import { sanitizeUrl } from '../../lib/constants';
import { normalizePlayerName } from '../../lib/playerMatcher';
import type { CricketMatch, Player } from '../../types/database';

interface SeasonLeaderboardsProps {
  year: string;
  matches: CricketMatch[];
  leagueLabel?: string;
  mode?: 'leaderboards' | 'keyStats';
  players?: Player[];
}

const TEAM_SHORT_CODES: Record<string, string> = {
  'chennai super kings': 'CSK',
  'mumbai indians': 'MI',
  'royal challengers bengaluru': 'RCB',
  'royal challengers bangalore': 'RCB',
  'kolkata knight riders': 'KKR',
  'sunrisers hyderabad': 'SRH',
  'rajasthan royals': 'RR',
  'delhi capitals': 'DC',
  'delhi daredevils': 'DD',
  'punjab kings': 'PBKS',
  'kings xi punjab': 'KXIP',
  'lucknow super giants': 'LSG',
  'gujarat titans': 'GT',
  'gujarat lions': 'GL',
  'rising pune supergiant': 'RPS',
  'rising pune supergiants': 'RPS',
  'deccan chargers': 'DEC',
  'kochi tuskers kerala': 'KTK',
  'pune warriors': 'PWI',
  'pretoria capitals': 'PRC',
  'sunrisers eastern cape': 'SEC',
  'paarl royals': 'PR',
  'durban super giants': 'DSG',
  "durban's super giants": 'DSG',
  'joburg super kings': 'JSK',
  'mi cape town': 'MICT',
};

function toShortTeamCode(name?: string | null): string {
  const clean = (name ?? '').trim();
  if (!clean) return '';
  if (clean.length <= 4 && clean === clean.toUpperCase()) return clean;
  const known = TEAM_SHORT_CODES[clean.toLowerCase()];
  if (known) return known;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join('')
      .slice(0, 4)
      .toUpperCase();
  }
  return clean.slice(0, 3).toUpperCase();
}

function parseOversToBalls(
  overs: number | string | null | undefined,
  ballsBowled?: number | null
): number {
  if (typeof ballsBowled === 'number' && ballsBowled > 0) return ballsBowled;
  const num = Number(overs ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const whole = Math.floor(num);
  const rem = Math.round((num - whole) * 10);
  return whole * 6 + Math.min(rem, 5);
}

function formatBallsAsOvers(balls: number): string {
  const whole = Math.floor(balls / 6);
  const rem = balls % 6;
  return `${whole}.${rem}`;
}

interface BatterAgg {
  key: string;
  playerId: string | null;
  playerName: string;
  teamCode: string;
  teamColor: string;
  teamCounts: Map<string, number>;
  innings: number;
  notOuts: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  hundreds: number;
  fifties: number;
  highestRuns: number;
  highestBalls: number;
  highestNotOut: boolean;
  highestFours: number;
  highestSixes: number;
  highestMatchId: string;
  avg: number | null;
  strikeRate: number | null;
}

interface BowlerAgg {
  key: string;
  playerId: string | null;
  playerName: string;
  teamCode: string;
  teamColor: string;
  teamCounts: Map<string, number>;
  innings: number;
  wickets: number;
  runsConceded: number;
  ballsBowled: number;
  overs: string;
  economy: number | null;
  strikeRate: number | null;
  bestWickets: number;
  bestRuns: number;
  bestOvers: string;
  bestBalls: number;
  bestMatchId: string;
}

function pickTopTeamCode(counts: Map<string, number>): string {
  let best = '';
  let max = 0;
  for (const [code, count] of counts.entries()) {
    if (count > max) {
      max = count;
      best = code;
    }
  }
  return best;
}

function qualifyWithFallback<T>(
  items: T[],
  thresholds: { min: number; label: string; test: (item: T) => boolean }[],
  minPool = 5
): { list: T[]; qualificationLabel: string | null } {
  for (const t of thresholds) {
    const filtered = items.filter(t.test);
    if (filtered.length >= minPool) {
      return { list: filtered, qualificationLabel: t.label };
    }
  }
  return { list: items, qualificationLabel: null };
}

interface TableColumn<T> {
  header: string;
  align?: 'left' | 'right';
  highlight?: boolean;
  className?: string;
  render: (row: T, index: number) => ReactNode;
}

function LeaderboardCard<T extends { key: string }>({
  title,
  subtitle,
  rows,
  columns,
  emptyText = 'No qualifying records for this year.',
}: {
  title: string;
  subtitle?: string | null;
  rows: T[];
  columns: TableColumn<T>[];
  emptyText?: string;
}) {
  return (
    <div className="flex flex-col">
      <div className="px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
        <h3 className="font-display text-xs font-semibold text-[#1D1D1F] dark:text-white truncate">
          {title}
        </h3>
        {subtitle && (
          <span className="text-[10px] font-medium text-[#6E6E73] dark:text-[#A1A1AA] shrink-0">
            {subtitle}
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="px-3 py-4 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA] text-center">
          {emptyText}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[320px] text-left text-[10px]">
            <thead className="bg-[#F3F5F7] dark:bg-white/[0.04]">
              <tr className="border-b border-[#D8DEE5] dark:border-white/[0.1] text-[#586474] dark:text-[#A1A1AA]">
                <th scope="col" className="w-7 py-1.5 px-2 font-semibold">#</th>
                {columns.map((column) => (
                  <th
                    key={column.header}
                    scope="col"
                    className={`py-1.5 px-2 font-semibold ${
                      column.align === 'right' ? 'text-right' : 'text-left'
                    } ${column.className ?? ''}`}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-[#1D1D1F] dark:text-[#F5F5F7]">
              {rows.map((row, idx) => (
                <tr
                  key={row.key}
                  className="border-b border-[#E6E9ED] last:border-0 dark:border-white/[0.08] hover:bg-[#F7F9FA] dark:hover:bg-white/[0.03]"
                >
                  <td className="py-1.5 px-2 text-[#6E6E73] dark:text-[#A1A1AA] proportional-nums">
                    {idx + 1}
                  </td>
                  {columns.map((column) => (
                    <td
                      key={column.header}
                      className={`py-1.5 px-2 ${
                        column.align === 'right' ? 'text-right proportional-nums' : 'text-left'
                      } ${
                        column.highlight
                          ? 'font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]'
                          : 'text-[#586474] dark:text-[#C4C4CC]'
                      } ${column.className ?? ''}`}
                    >
                      {column.render(row, idx)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function PlayerCell({
  playerId,
  name,
  teamCode,
  logoUrl,
  colorHex,
}: {
  playerId: string | null;
  name: string;
  teamCode: string;
  logoUrl?: string | null;
  colorHex?: string | null;
}) {
  const nameParts = name.trim().split(/\s+/).filter(Boolean);
  const firstName = nameParts.slice(0, -1).join(' ');
  const lastName = nameParts[nameParts.length - 1] ?? name;
  const playerNameClass =
    'min-w-0 truncate text-[10px] text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline leading-tight';

  return (
    <div className="flex items-center gap-1 min-w-0 flex-1">
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={teamCode || name}
          title={teamCode || undefined}
          referrerPolicy="no-referrer"
          className="w-4 h-4 object-contain shrink-0 select-none"
        />
      ) : teamCode ? (
        <span
          title={teamCode}
          className="w-4 h-4 rounded flex items-center justify-center text-[7px] font-bold text-white shrink-0 select-none"
          style={{ backgroundColor: colorHex || '#475569' }}
        >
          {teamCode.slice(0, 2)}
        </span>
      ) : null}
      {playerId ? (
        <Link
          to={`/players/${playerId}`}
          className={playerNameClass}
        >
          <span className="font-normal opacity-80">{firstName ? `${firstName} ` : ''}</span>
          <span className="font-bold">{lastName}</span>
        </Link>
      ) : (
        <span className={playerNameClass}>
          <span className="font-normal opacity-80">{firstName ? `${firstName} ` : ''}</span>
          <span className="font-bold">{lastName}</span>
        </span>
      )}
    </div>
  );
}

export function SeasonLeaderboards({
  year,
  matches,
  leagueLabel,
  mode = 'leaderboards',
  players = [],
}: SeasonLeaderboardsProps) {
  const [category, setCategory] = useState<'batting' | 'bowling'>('batting');
  const [activeBatTab, setActiveBatTab] = useState<
    'runs' | 'avg' | 'sr' | 'hs' | '100s' | '50s' | '4s' | '6s'
  >('runs');
  const [activeBowlTab, setActiveBowlTab] = useState<'wickets' | 'econ' | 'sr' | 'bbi'>('wickets');
  const { data: dbTeams = [] } = useTeams(undefined, false);
  const scopeTitle = leagueLabel ? `${leagueLabel} ${year}` : year;

  const teamMetaByCode = useMemo(() => {
    const map = new Map<
      string,
      { logoUrl: string | null; colorHex: string; teamName: string }
    >();
    const register = (
      name?: string | null,
      shortCode?: string | null,
      logo?: string | null,
      color?: string | null
    ) => {
      const cleanLogo = sanitizeUrl(logo);
      const cleanColor = color?.trim() || '#475569';
      const entry = {
        logoUrl: cleanLogo,
        colorHex: cleanColor,
        teamName: name?.trim() || shortCode?.trim() || '',
      };
      const keys = [
        (shortCode ?? '').trim().toUpperCase(),
        toShortTeamCode(name),
        toShortTeamCode(shortCode),
      ].filter(Boolean);
      for (const k of keys) {
        const existing = map.get(k);
        if (!existing || (!existing.logoUrl && cleanLogo)) {
          map.set(k, entry);
        }
      }
    };

    for (const t of dbTeams) {
      register(t.name, t.short_code, t.logo_url, t.color_hex);
    }
    for (const m of matches) {
      if (m.home_team) {
        register(
          m.home_team.name,
          m.home_team.short_code,
          m.home_team.logo_url,
          m.home_team.color_hex
        );
      }
      if (m.away_team) {
        register(
          m.away_team.name,
          m.away_team.short_code,
          m.away_team.logo_url,
          m.away_team.color_hex
        );
      }
    }
    return map;
  }, [dbTeams, matches]);

  const matchIds = useMemo(() => matches.map((m) => m.id).sort(), [matches]);

  const inningsMeta = useMemo(() => {
    const superOverIds = new Set<string>();
    const teamByInnings = new Map<string, { bat: string; bowl: string }>();
    for (const m of matches) {
      for (const inn of m.innings ?? []) {
        if (inn.super_over) superOverIds.add(inn.id);
        teamByInnings.set(inn.id, {
          bat: toShortTeamCode(inn.batting_team_name),
          bowl: toShortTeamCode(inn.bowling_team_name),
        });
      }
    }
    return { superOverIds, teamByInnings };
  }, [matches]);

  const { data, isLoading, isError, error } = useYearMatchStats(year, matchIds);

  const boards = useMemo(() => {
    const batRows = data?.batting ?? [];
    const bowlRows = data?.bowling ?? [];

    const battersMap = new Map<string, BatterAgg>();
    for (const row of batRows) {
      if (row.did_not_bat) continue;
      if (inningsMeta.superOverIds.has(row.innings_id)) continue;
      const cleanName = (row.player_name ?? '').trim();
      if (!cleanName && !row.player_id) continue;
      const key = row.player_id ? `id:${row.player_id}` : `name:${normalizePlayerName(cleanName)}`;
      let agg = battersMap.get(key);
      if (!agg) {
        agg = {
          key,
          playerId: row.player_id,
          playerName: cleanName || 'Unknown',
          teamCode: '',
          teamColor: '#475569',
          teamCounts: new Map(),
          innings: 0,
          notOuts: 0,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          hundreds: 0,
          fifties: 0,
          highestRuns: -1,
          highestBalls: 0,
          highestNotOut: false,
          highestFours: 0,
          highestSixes: 0,
          highestMatchId: row.match_id,
          avg: null,
          strikeRate: null,
        };
        battersMap.set(key, agg);
      } else if (!agg.playerId && row.player_id) {
        agg.playerId = row.player_id;
      }

      const runs = Number(row.runs) || 0;
      const balls = Number(row.balls) || 0;
      const fours = Number(row.fours) || 0;
      const sixes = Number(row.sixes) || 0;
      const isNotOut = Boolean(row.is_not_out);

      agg.innings += 1;
      if (isNotOut) agg.notOuts += 1;
      agg.runs += runs;
      agg.balls += balls;
      agg.fours += fours;
      agg.sixes += sixes;
      if (runs >= 100) agg.hundreds += 1;
      else if (runs >= 50) agg.fifties += 1;

      const isBetterHigh =
        runs > agg.highestRuns ||
        (runs === agg.highestRuns && isNotOut && !agg.highestNotOut) ||
        (runs === agg.highestRuns && isNotOut === agg.highestNotOut && balls < agg.highestBalls);
      if (isBetterHigh) {
        agg.highestRuns = runs;
        agg.highestBalls = balls;
        agg.highestNotOut = isNotOut;
        agg.highestFours = fours;
        agg.highestSixes = sixes;
        agg.highestMatchId = row.match_id;
      }

      const teamCode = inningsMeta.teamByInnings.get(row.innings_id)?.bat ?? '';
      if (teamCode) {
        agg.teamCounts.set(teamCode, (agg.teamCounts.get(teamCode) ?? 0) + 1);
      }
    }

    const batters = [...battersMap.values()].map((agg) => {
      const dismissals = agg.innings - agg.notOuts;
      agg.avg = dismissals > 0 ? agg.runs / dismissals : null;
      agg.strikeRate = agg.balls > 0 ? (agg.runs / agg.balls) * 100 : null;
      agg.teamCode = pickTopTeamCode(agg.teamCounts);
      agg.teamColor = teamMetaByCode.get(agg.teamCode)?.colorHex ?? '#475569';
      return agg;
    });

    const bowlersMap = new Map<string, BowlerAgg>();
    for (const row of bowlRows) {
      if (inningsMeta.superOverIds.has(row.innings_id)) continue;
      const balls = parseOversToBalls(row.overs, row.balls_bowled);
      if (balls <= 0) continue;
      const cleanName = (row.player_name ?? '').trim();
      if (!cleanName && !row.player_id) continue;
      const key = row.player_id ? `id:${row.player_id}` : `name:${normalizePlayerName(cleanName)}`;
      let agg = bowlersMap.get(key);
      if (!agg) {
        agg = {
          key,
          playerId: row.player_id,
          playerName: cleanName || 'Unknown',
          teamCode: '',
          teamColor: '#475569',
          teamCounts: new Map(),
          innings: 0,
          wickets: 0,
          runsConceded: 0,
          ballsBowled: 0,
          overs: '0.0',
          economy: null,
          strikeRate: null,
          bestWickets: -1,
          bestRuns: Number.POSITIVE_INFINITY,
          bestOvers: '0.0',
          bestBalls: 0,
          bestMatchId: row.match_id,
        };
        bowlersMap.set(key, agg);
      } else if (!agg.playerId && row.player_id) {
        agg.playerId = row.player_id;
      }

      const wickets = Number(row.wickets) || 0;
      const runsConceded = Number(row.runs_conceded) || 0;

      agg.innings += 1;
      agg.wickets += wickets;
      agg.runsConceded += runsConceded;
      agg.ballsBowled += balls;

      const isBetterFigure =
        wickets > agg.bestWickets ||
        (wickets === agg.bestWickets && runsConceded < agg.bestRuns) ||
        (wickets === agg.bestWickets && runsConceded === agg.bestRuns && balls < agg.bestBalls);
      if (isBetterFigure) {
        agg.bestWickets = wickets;
        agg.bestRuns = runsConceded;
        agg.bestOvers = row.overs || formatBallsAsOvers(balls);
        agg.bestBalls = balls;
        agg.bestMatchId = row.match_id;
      }

      const teamCode = inningsMeta.teamByInnings.get(row.innings_id)?.bowl ?? '';
      if (teamCode) {
        agg.teamCounts.set(teamCode, (agg.teamCounts.get(teamCode) ?? 0) + 1);
      }
    }

    const bowlers = [...bowlersMap.values()].map((agg) => {
      agg.overs = formatBallsAsOvers(agg.ballsBowled);
      agg.economy = agg.ballsBowled > 0 ? agg.runsConceded / (agg.ballsBowled / 6) : null;
      agg.strikeRate = agg.wickets > 0 ? agg.ballsBowled / agg.wickets : null;
      agg.teamCode = pickTopTeamCode(agg.teamCounts);
      agg.teamColor = teamMetaByCode.get(agg.teamCode)?.colorHex ?? '#475569';
      return agg;
    });

    // Batting leaderboards
    const mostRuns = [...batters]
      .filter((b) => b.runs > 0)
      .sort((a, b) => b.runs - a.runs || a.innings - b.innings || b.highestRuns - a.highestRuns)
      .slice(0, 10);

    const avgCandidates = batters.filter((b) => b.avg !== null && b.runs > 0);
    const qualifiedAvg = qualifyWithFallback(avgCandidates, [
      { min: 5, label: 'Min 5 inns', test: (b) => b.innings >= 5 },
      { min: 3, label: 'Min 3 inns', test: (b) => b.innings >= 3 },
      { min: 2, label: 'Min 2 inns', test: (b) => b.innings >= 2 },
    ]);
    const bestAvg = [...qualifiedAvg.list]
      .sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0) || b.runs - a.runs)
      .slice(0, 10);

    const srCandidates = batters.filter((b) => b.strikeRate !== null && b.runs > 0);
    const qualifiedSr = qualifyWithFallback(srCandidates, [
      { min: 100, label: 'Min 100 balls', test: (b) => b.balls >= 100 },
      { min: 60, label: 'Min 60 balls', test: (b) => b.balls >= 60 },
      { min: 30, label: 'Min 30 balls', test: (b) => b.balls >= 30 },
      { min: 12, label: 'Min 12 balls', test: (b) => b.balls >= 12 },
    ]);
    const bestBatSr = [...qualifiedSr.list]
      .sort((a, b) => (b.strikeRate ?? 0) - (a.strikeRate ?? 0) || b.runs - a.runs)
      .slice(0, 10);

    const highestScore = [...batters]
      .filter((b) => b.highestRuns > 0)
      .sort(
        (a, b) =>
          b.highestRuns - a.highestRuns ||
          Number(b.highestNotOut) - Number(a.highestNotOut) ||
          a.highestBalls - b.highestBalls
      )
      .slice(0, 10);

    const mostHundreds = [...batters]
      .filter((b) => b.hundreds > 0)
      .sort((a, b) => b.hundreds - a.hundreds || b.runs - a.runs || b.highestRuns - a.highestRuns)
      .slice(0, 10);

    const mostFifties = [...batters]
      .filter((b) => b.fifties > 0)
      .sort((a, b) => b.fifties - a.fifties || b.runs - a.runs || b.highestRuns - a.highestRuns)
      .slice(0, 10);

    const mostFours = [...batters]
      .filter((b) => b.fours > 0)
      .sort((a, b) => b.fours - a.fours || b.runs - a.runs)
      .slice(0, 10);

    const mostSixes = [...batters]
      .filter((b) => b.sixes > 0)
      .sort((a, b) => b.sixes - a.sixes || b.runs - a.runs)
      .slice(0, 10);

    // Bowling leaderboards
    const mostWickets = [...bowlers]
      .filter((b) => b.wickets > 0)
      .sort(
        (a, b) =>
          b.wickets - a.wickets ||
          (a.economy ?? 999) - (b.economy ?? 999) ||
          a.ballsBowled - b.ballsBowled
      )
      .slice(0, 10);

    const econCandidates = bowlers.filter((b) => b.economy !== null);
    const qualifiedEcon = qualifyWithFallback(econCandidates, [
      { min: 120, label: 'Min 20 ov', test: (b) => b.ballsBowled >= 120 },
      { min: 72, label: 'Min 12 ov', test: (b) => b.ballsBowled >= 72 },
      { min: 36, label: 'Min 6 ov', test: (b) => b.ballsBowled >= 36 },
      { min: 12, label: 'Min 2 ov', test: (b) => b.ballsBowled >= 12 },
    ]);
    const bestEconomy = [...qualifiedEcon.list]
      .sort((a, b) => (a.economy ?? 999) - (b.economy ?? 999) || b.ballsBowled - a.ballsBowled)
      .slice(0, 10);

    const bowlSrCandidates = bowlers.filter((b) => b.strikeRate !== null && b.wickets > 0);
    const qualifiedBowlSr = qualifyWithFallback(bowlSrCandidates, [
      { min: 8, label: 'Min 8 wkts', test: (b) => b.wickets >= 8 },
      { min: 5, label: 'Min 5 wkts', test: (b) => b.wickets >= 5 },
      { min: 3, label: 'Min 3 wkts', test: (b) => b.wickets >= 3 },
    ]);
    const bestBowlSr = [...qualifiedBowlSr.list]
      .sort((a, b) => (a.strikeRate ?? 999) - (b.strikeRate ?? 999) || b.wickets - a.wickets)
      .slice(0, 10);

    const bestFigures = [...bowlers]
      .filter((b) => b.bestWickets > 0)
      .sort(
        (a, b) =>
          b.bestWickets - a.bestWickets ||
          a.bestRuns - b.bestRuns ||
          a.bestBalls - b.bestBalls
      )
      .slice(0, 10);

    return {
      hasAnyData: batRows.length > 0 || bowlRows.length > 0,
      mostRuns,
      bestAvg,
      avgQual: qualifiedAvg.qualificationLabel,
      bestBatSr,
      batSrQual: qualifiedSr.qualificationLabel,
      highestScore,
      mostHundreds,
      mostFifties,
      mostFours,
      mostSixes,
      mostWickets,
      bestEconomy,
      econQual: qualifiedEcon.qualificationLabel,
      bestBowlSr,
      bowlSrQual: qualifiedBowlSr.qualificationLabel,
      bestFigures,
    };
  }, [data, inningsMeta, teamMetaByCode]);

  if (matches.length === 0) return null;

  if (mode === 'keyStats') {
    if (isLoading) {
      return (
        <section className="space-y-2">
          <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-white">
            Key Stats
          </h2>
          <div className="py-3 text-center text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
            Loading season stats…
          </div>
        </section>
      );
    }

    if (isError) {
      return (
        <section className="space-y-2">
          <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-white">
            Key Stats
          </h2>
          <div className="py-2 text-[10px] text-[#B42318] dark:text-[#E98A8E]">
            Unable to load key stats: {error instanceof Error ? error.message : 'Unknown error'}
          </div>
        </section>
      );
    }

    const keyStats = [
      { title: 'Most Runs', leader: boards.mostRuns[0], value: boards.mostRuns[0]?.runs, unit: 'Runs' },
      {
        title: 'Most Wickets',
        leader: boards.mostWickets[0],
        value: boards.mostWickets[0]?.wickets,
      },
      { title: 'Most Sixes', leader: boards.mostSixes[0], value: boards.mostSixes[0]?.sixes },
      {
        title: 'Best Strike Rate',
        leader: boards.bestBatSr[0],
        value: boards.bestBatSr[0]?.strikeRate,
        decimals: 2,
      },
    ];

    return (
      <section className="space-y-2">
        <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-white">
          Key Stats
        </h2>
        <div className="space-y-2">
          {keyStats.map((stat) => {
            const leader = stat.leader;
            const player = leader?.playerId
              ? players.find((candidate) => candidate.id === leader.playerId)
              : undefined;
            const displayName = player?.full_name?.trim() || leader?.playerName || '';
            const teamMeta = leader ? teamMetaByCode.get(leader.teamCode) : undefined;
            const value =
              stat.value == null
                ? '—'
                : stat.decimals
                  ? stat.value.toFixed(stat.decimals)
                  : stat.value;
            const playerDetails = (
              <>
                <PlayerAvatar
                  name={displayName || 'Player'}
                  imageUrl={player?.card_image_url || player?.image_url}
                  accentHex={leader?.teamColor}
                  size="md"
                  fallbackToPlayerPlaceholder
                />
                <div className="min-w-0 flex-1">
                  {leader?.playerId ? (
                    <Link
                      to={`/players/${leader.playerId}`}
                      className="block truncate text-sm font-semibold leading-tight text-[#1D1D1F] hover:underline dark:text-white"
                    >
                      {displayName}
                    </Link>
                  ) : (
                    <div className="truncate text-sm font-semibold leading-tight text-[#1D1D1F] dark:text-white">
                      {displayName || 'No leader yet'}
                    </div>
                  )}
                  {leader && (
                    <div className="mt-0.5 truncate text-[10px] text-[#86868B] dark:text-[#A1A1AA]">
                      {teamMeta?.teamName || leader.teamCode || '—'}
                    </div>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-display text-2xl font-normal leading-none text-[#111111] dark:text-white">
                    {value}
                  </div>
                  {stat.unit && (
                    <div className="mt-0.5 text-xs text-[#3A3A3C] dark:text-[#D1D1D6]">
                      {stat.unit}
                    </div>
                  )}
                </div>
              </>
            );

            return (
              <article
                key={stat.title}
                className="overflow-hidden border border-[#E5E5E5] bg-white dark:border-white/[0.12] dark:bg-[#0A0A0A]"
              >
                <h3 className="border-b border-[#E5E5E5] px-3 py-1.5 text-xs font-normal text-[#86868B] dark:border-white/[0.1] dark:text-[#A1A1AA]">
                  {stat.title}
                </h3>
                {leader ? (
                  <div className="flex min-h-[56px] items-center gap-2 px-2.5 py-1.5 sm:px-3">
                    {playerDetails}
                  </div>
                ) : (
                  <div className="px-3 py-3 text-[10px] text-[#86868B] dark:text-[#A1A1AA]">
                    No recorded stats yet.
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  const battingTabs = [
    { id: 'runs' as const, label: 'Most Runs' },
    { id: 'avg' as const, label: 'Average' },
    { id: 'sr' as const, label: 'Strike Rate' },
    { id: 'hs' as const, label: 'Highest Score' },
    { id: '100s' as const, label: '100s' },
    { id: '50s' as const, label: '50s' },
    { id: '4s' as const, label: '4s' },
    { id: '6s' as const, label: '6s' },
  ];

  const bowlingTabs = [
    { id: 'wickets' as const, label: 'Most Wickets' },
    { id: 'econ' as const, label: 'Economy' },
    { id: 'sr' as const, label: 'Strike Rate' },
    { id: 'bbi' as const, label: 'Best Figures' },
  ];

  const renderActiveTable = () => {
    if (category === 'batting') {
      switch (activeBatTab) {
        case 'runs':
          return (
            <LeaderboardCard
              title="Most Runs"
              subtitle="Top 10"
              rows={boards.mostRuns}
              columns={[
                {
                  header: 'Player',
                  render: (r) => (
                    <PlayerCell
                      playerId={r.playerId}
                      name={r.playerName}
                      teamCode={r.teamCode}
                      logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                      colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                    />
                  ),
                },
                { header: 'Inns', align: 'right', render: (r) => r.innings },
                { header: 'Runs', align: 'right', highlight: true, render: (r) => r.runs },
              ]}
            />
          );
        case 'avg':
          return (
            <LeaderboardCard
              title="Best Batting Average"
              subtitle={boards.avgQual ?? 'Top 10'}
              rows={boards.bestAvg}
              columns={[
                {
                  header: 'Player',
                  render: (r) => (
                    <PlayerCell
                      playerId={r.playerId}
                      name={r.playerName}
                      teamCode={r.teamCode}
                      logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                      colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                    />
                  ),
                },
                { header: 'Runs', align: 'right', render: (r) => r.runs },
                {
                  header: 'Avg',
                  align: 'right',
                  highlight: true,
                  render: (r) => (r.avg !== null ? r.avg.toFixed(2) : '—'),
                },
              ]}
            />
          );
        case 'sr':
          return (
            <LeaderboardCard
              title="Best Batting Strike Rate"
              subtitle={boards.batSrQual ?? 'Top 10'}
              rows={boards.bestBatSr}
              columns={[
                {
                  header: 'Player',
                  render: (r) => (
                    <PlayerCell
                      playerId={r.playerId}
                      name={r.playerName}
                      teamCode={r.teamCode}
                      logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                      colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                    />
                  ),
                },
                { header: 'Inns', align: 'right', render: (r) => r.innings },
                {
                  header: 'SR',
                  align: 'right',
                  highlight: true,
                  render: (r) => (r.strikeRate !== null ? r.strikeRate.toFixed(2) : '—'),
                },
              ]}
            />
          );
        case 'hs':
          return (
            <LeaderboardCard
              title="Highest Score"
              subtitle="Top 10"
              rows={boards.highestScore}
              columns={[
                {
                  header: 'Player',
                  render: (r) => (
                    <PlayerCell
                      playerId={r.playerId}
                      name={r.playerName}
                      teamCode={r.teamCode}
                      logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                      colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                    />
                  ),
                },
                {
                  header: 'HS',
                  align: 'right',
                  highlight: true,
                  render: (r) => (
                    <Link
                      to={`/matches/${r.highestMatchId}`}
                      className="hover:underline"
                      title="View match scorecard"
                    >
                      {r.highestRuns}
                      {r.highestNotOut ? '*' : ''}
                    </Link>
                  ),
                },
                { header: 'BF', align: 'right', render: (r) => r.highestBalls },
              ]}
            />
          );
        case '100s':
          return (
            <LeaderboardCard
              title="Most 100s"
              subtitle="Top 10"
              rows={boards.mostHundreds}
              emptyText={`No centuries scored in ${scopeTitle}.`}
              columns={[
                {
                  header: 'Player',
                  render: (r) => (
                    <PlayerCell
                      playerId={r.playerId}
                      name={r.playerName}
                      teamCode={r.teamCode}
                      logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                      colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                    />
                  ),
                },
                { header: '100s', align: 'right', highlight: true, render: (r) => r.hundreds },
              ]}
            />
          );
        case '50s':
          return (
            <LeaderboardCard
              title="Most 50s"
              subtitle="Top 10"
              rows={boards.mostFifties}
              emptyText={`No half-centuries scored in ${scopeTitle}.`}
              columns={[
                {
                  header: 'Player',
                  render: (r) => (
                    <PlayerCell
                      playerId={r.playerId}
                      name={r.playerName}
                      teamCode={r.teamCode}
                      logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                      colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                    />
                  ),
                },
                { header: '50s', align: 'right', highlight: true, render: (r) => r.fifties },
              ]}
            />
          );
        case '4s':
          return (
            <LeaderboardCard
              title="Most 4s"
              subtitle="Top 10"
              rows={boards.mostFours}
              columns={[
                {
                  header: 'Player',
                  render: (r) => (
                    <PlayerCell
                      playerId={r.playerId}
                      name={r.playerName}
                      teamCode={r.teamCode}
                      logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                      colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                    />
                  ),
                },
                { header: 'Inns', align: 'right', render: (r) => r.innings },
                { header: '4s', align: 'right', highlight: true, render: (r) => r.fours },
              ]}
            />
          );
        case '6s':
          return (
            <LeaderboardCard
              title="Most 6s"
              subtitle="Top 10"
              rows={boards.mostSixes}
              columns={[
                {
                  header: 'Player',
                  render: (r) => (
                    <PlayerCell
                      playerId={r.playerId}
                      name={r.playerName}
                      teamCode={r.teamCode}
                      logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                      colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                    />
                  ),
                },
                { header: 'Inns', align: 'right', render: (r) => r.innings },
                { header: '6s', align: 'right', highlight: true, render: (r) => r.sixes },
              ]}
            />
          );
      }
    }

    switch (activeBowlTab) {
      case 'wickets':
        return (
          <LeaderboardCard
            title="Most Wickets"
            subtitle="Top 10"
            rows={boards.mostWickets}
            columns={[
              {
                header: 'Player',
                render: (r) => (
                  <PlayerCell
                    playerId={r.playerId}
                    name={r.playerName}
                    teamCode={r.teamCode}
                    logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                    colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                  />
                ),
              },
              { header: 'Inns', align: 'right', render: (r) => r.innings },
              { header: 'Wkts', align: 'right', highlight: true, render: (r) => r.wickets },
            ]}
          />
        );
      case 'econ':
        return (
          <LeaderboardCard
            title="Best Economy"
            subtitle={boards.econQual ?? 'Top 10'}
            rows={boards.bestEconomy}
            columns={[
              {
                header: 'Player',
                render: (r) => (
                  <PlayerCell
                    playerId={r.playerId}
                    name={r.playerName}
                    teamCode={r.teamCode}
                    logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                    colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                  />
                ),
              },
              { header: 'Inns', align: 'right', render: (r) => r.innings },
              {
                header: 'Econ',
                align: 'right',
                highlight: true,
                render: (r) => (r.economy !== null ? r.economy.toFixed(2) : '—'),
              },
            ]}
          />
        );
      case 'sr':
        return (
          <LeaderboardCard
            title="Best Bowling Strike Rate"
            subtitle={boards.bowlSrQual ?? 'Top 10'}
            rows={boards.bestBowlSr}
            columns={[
              {
                header: 'Player',
                render: (r) => (
                  <PlayerCell
                    playerId={r.playerId}
                    name={r.playerName}
                    teamCode={r.teamCode}
                    logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                    colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                  />
                ),
              },
              { header: 'Inns', align: 'right', render: (r) => r.innings },
              { header: 'Wkts', align: 'right', render: (r) => r.wickets },
              {
                header: 'SR',
                align: 'right',
                highlight: true,
                render: (r) => (r.strikeRate !== null ? r.strikeRate.toFixed(2) : '—'),
              },
            ]}
          />
        );
      case 'bbi':
        return (
          <LeaderboardCard
            title="Best Bowling Figures"
            subtitle="Top 10"
            rows={boards.bestFigures}
            columns={[
              {
                header: 'Player',
                render: (r) => (
                  <PlayerCell
                    playerId={r.playerId}
                    name={r.playerName}
                    teamCode={r.teamCode}
                    logoUrl={teamMetaByCode.get(r.teamCode)?.logoUrl}
                    colorHex={teamMetaByCode.get(r.teamCode)?.colorHex}
                  />
                ),
              },
              {
                header: 'BBI',
                align: 'right',
                highlight: true,
                render: (r) => (
                  <Link
                    to={`/matches/${r.bestMatchId}`}
                    className="hover:underline"
                    title="View match scorecard"
                  >
                    {r.bestWickets}/{r.bestRuns}
                  </Link>
                ),
              },
              { header: 'Ov', align: 'right', render: (r) => r.bestOvers },
              {
                header: 'Econ',
                align: 'right',
                render: (r) =>
                  r.bestBalls > 0 ? (r.bestRuns / (r.bestBalls / 6)).toFixed(2) : '—',
              },
            ]}
          />
        );
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-white leading-tight">
              Season Leaderboards ({scopeTitle})
            </h2>
            <p className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
              Top 10 batting and bowling performers across recorded {scopeTitle} matches.
            </p>
          </div>
        </div>

        {/* Group Switcher: Batting / Bowling */}
        <div
          role="tablist"
          aria-label="Leaderboard group"
          className="apple-segmented inline-flex items-center gap-0.5 text-[10px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={category === 'batting'}
            onClick={() => setCategory('batting')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 font-medium transition-colors cursor-pointer ${
              category === 'batting'
                ? 'apple-segment-active'
                : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
            }`}
          >
            <span>Batting</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === 'bowling'}
            onClick={() => setCategory('bowling')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 font-medium transition-colors cursor-pointer ${
              category === 'bowling'
                ? 'apple-segment-active'
                : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
            }`}
          >
            <span>Bowling</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="h-24 flex items-center justify-center text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
          Loading season leaderboards…
        </div>
      ) : isError ? (
        <div className="py-6 text-xs text-[#1D1D1F] dark:text-[#F5F5F7]">
          Unable to load season leaderboards:{' '}
          {error instanceof Error ? error.message : 'Unknown error'}
        </div>
      ) : !boards.hasAnyData ? (
        <div className="py-6 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
          No detailed batting or bowling scorecards recorded for {scopeTitle} yet.
        </div>
      ) : (
        <div className="space-y-2">
          {/* Stat Tab Controller */}
          <div
            role="tablist"
            aria-label={category === 'batting' ? 'Batting stats' : 'Bowling stats'}
            className="flex items-center gap-1 overflow-x-auto border-b border-black/[0.08] dark:border-white/[0.1] -mx-1 px-1"
          >
            {(category === 'batting' ? battingTabs : bowlingTabs).map((tab) => {
              const selected =
                category === 'batting' ? activeBatTab === tab.id : activeBowlTab === tab.id;
              return (
                <button
                  key={`${category}-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    if (category === 'batting') {
                      setActiveBatTab(tab.id as typeof activeBatTab);
                    } else {
                      setActiveBowlTab(tab.id as typeof activeBowlTab);
                    }
                  }}
                  className={`whitespace-nowrap shrink-0 px-2.5 py-1.5 text-[10px] font-medium border-b-2 -mb-px transition-colors cursor-pointer ${
                    selected
                      ? category === 'bowling'
                        ? 'border-[#157347] dark:border-[#30D158] text-[#1D1D1F] dark:text-[#F5F5F7]'
                        : 'border-[#007AFF] dark:border-[#409CFF] text-[#1D1D1F] dark:text-[#F5F5F7]'
                      : 'border-transparent text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {renderActiveTable()}
        </div>
      )}
    </section>
  );
}
