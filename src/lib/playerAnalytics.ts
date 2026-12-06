import type { Player, PlayerRole } from '../types/database';

const ROLE_PLURAL: Record<PlayerRole, string> = {
  WK: 'Wicketkeepers',
  BAT: 'Batters',
  AR: 'All-Rounders',
  BOWL: 'Bowlers',
};

export interface DerivedEfficiencyMetrics {
  boundaryRuns: number;
  boundaryPct: number | null;
  ballsPerBoundary: number | null;
  impactIndex: number | null;
  wicketsPerMatch: number | null;
  controlScore: number | null;
  controlLabel: string;
}

export function computeDerivedEfficiency(player: Player): DerivedEfficiencyMetrics {
  const boundaryRuns = player.t20_4s * 4 + player.t20_6s * 6;
  const boundaryPct =
    player.t20_runs > 0
      ? Math.min(100, (boundaryRuns / player.t20_runs) * 100)
      : null;

  const totalBoundaries = player.t20_4s + player.t20_6s;
  const ballsFaced =
    player.t20_runs > 0 && player.t20_strike_rate > 0
      ? (player.t20_runs * 100) / player.t20_strike_rate
      : 0;
  const ballsPerBoundary =
    ballsFaced > 0 && totalBoundaries > 0 ? ballsFaced / totalBoundaries : null;

  const impactIndex =
    player.t20_innings > 0 || player.t20_runs > 0
      ? player.t20_avg + player.t20_strike_rate
      : null;

  const hasBowlingData =
    player.t20_wickets > 0 || player.t20_economy > 0 || player.t20_bowling_avg > 0;

  const wicketsPerMatch =
    player.t20_matches > 0 && hasBowlingData
      ? player.t20_wickets / player.t20_matches
      : null;

  let controlScore: number | null = null;
  let controlLabel = 'No bowling data';

  if (player.t20_economy > 0) {
    const econScore = Math.max(0, Math.min(60, (12 - player.t20_economy) * 10));
    const avgScore =
      player.t20_wickets > 0 && player.t20_bowling_avg > 0
        ? Math.max(0, Math.min(40, (42 - player.t20_bowling_avg) * 1.5))
        : 10;
    controlScore = Math.round(Math.max(1, Math.min(99, econScore + avgScore)));
    if (controlScore >= 80) controlLabel = 'Elite Control';
    else if (controlScore >= 65) controlLabel = 'High Control';
    else if (controlScore >= 50) controlLabel = 'Steady';
    else controlLabel = 'Expensive';
  }

  return {
    boundaryRuns,
    boundaryPct,
    ballsPerBoundary,
    impactIndex,
    wicketsPerMatch,
    controlScore,
    controlLabel,
  };
}

export interface StatBenchmark {
  hasData: boolean;
  roleAverage: number;
  barPct: number;
  summaryText: string;
  rolePlural: string;
  aboveAverage: boolean;
}

function buildBenchmark(
  player: Player,
  peers: Player[],
  getValue: (p: Player) => number,
  label: string,
  decimals: number,
  higherIsBetter: boolean,
  ignoreZero: boolean
): StatBenchmark {
  const rolePlural = ROLE_PLURAL[player.role];
  const poolWithSelf = peers.some((p) => p.id === player.id) ? peers : [player, ...peers];
  const eligible = ignoreZero ? poolWithSelf.filter((p) => getValue(p) > 0) : poolWithSelf;
  const playerVal = getValue(player);

  if ((ignoreZero && playerVal <= 0) || eligible.length === 0) {
    const avg =
      eligible.length > 0
        ? eligible.reduce((sum, p) => sum + getValue(p), 0) / eligible.length
        : 0;
    return {
      hasData: false,
      roleAverage: avg,
      barPct: 0,
      summaryText:
        avg > 0
          ? `${rolePlural} avg: ${avg.toFixed(decimals)}`
          : `No ${label.toLowerCase()} recorded`,
      rolePlural,
      aboveAverage: false,
    };
  }

  const roleAverage =
    eligible.reduce((sum, p) => sum + getValue(p), 0) / eligible.length;
  const betterCount = eligible.filter((p) =>
    higherIsBetter ? getValue(p) > playerVal : getValue(p) < playerVal
  ).length;

  const worseOrEqualCount = eligible.length - betterCount;
  const barPct =
    eligible.length === 1
      ? 100
      : Math.max(8, Math.round((worseOrEqualCount / eligible.length) * 100));

  const topPct = Math.max(1, Math.round(((betterCount + 1) / eligible.length) * 100));
  const aboveAverage = higherIsBetter
    ? playerVal >= roleAverage
    : playerVal <= roleAverage;

  let summaryText: string;
  if (eligible.length === 1) {
    summaryText = `Sole active player in ${rolePlural}`;
  } else if (topPct <= 50) {
    summaryText = `Top ${topPct}% ${label} among ${rolePlural}`;
  } else {
    summaryText = `${barPct}th pct · ${rolePlural} avg ${roleAverage.toFixed(decimals)}`;
  }

  return {
    hasData: true,
    roleAverage,
    barPct,
    summaryText,
    rolePlural,
    aboveAverage,
  };
}

export interface PlayerRoleBenchmarks {
  runs: StatBenchmark;
  strikeRate: StatBenchmark;
  wickets: StatBenchmark;
  economy: StatBenchmark;
  peerCount: number;
  rolePlural: string;
}

export function computeRoleBenchmarks(
  player: Player,
  activePool: Player[]
): PlayerRoleBenchmarks {
  const peers = activePool.filter((p) => p.role === player.role);
  const peerCount = peers.some((p) => p.id === player.id) ? peers.length : peers.length + 1;

  return {
    runs: buildBenchmark(player, peers, (p) => p.t20_runs, 'Runs', 0, true, false),
    strikeRate: buildBenchmark(
      player,
      peers,
      (p) => p.t20_strike_rate,
      'Strike Rate',
      2,
      true,
      true
    ),
    wickets: buildBenchmark(player, peers, (p) => p.t20_wickets, 'Wickets', 0, true, false),
    economy: buildBenchmark(player, peers, (p) => p.t20_economy, 'Economy', 2, false, true),
    peerCount,
    rolePlural: ROLE_PLURAL[player.role],
  };
}
