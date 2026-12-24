import { oversToBalls } from './scorecardParsers';
import type { PlayerMatchScoreEntry } from '../hooks/useMatchQueries';

export interface PlayerMatchAnalyticsSplit {
  label: string;
  matches: number;
  runs: number;
  battingAverage: number | null;
  strikeRate: number | null;
  highestScore: string | null;
  wickets: number;
  bowlingAverage: number | null;
  economy: number | null;
  bestBowling: string | null;
}

interface FormSummary {
  matches: number;
  runs: number;
  average: number | null;
  strikeRate: number | null;
  wickets: number;
  economy: number | null;
}

export interface PlayerMatchAnalytics {
  matches: number;
  batting: {
    innings: number;
    runs: number;
    average: number | null;
    strikeRate: number | null;
    boundaryPercentage: number | null;
    ballsPerBoundary: number | null;
    nonBoundaryStrikeRate: number | null;
    runsPerMatch: number | null;
    thirtyPlusRate: number | null;
    fiftyPlusRate: number | null;
    thirtyToFiftyConversion: number | null;
    fiftyToHundredConversion: number | null;
    ballsPerInnings: number | null;
    medianScore: number | null;
    scoreStandardDeviation: number | null;
    longestTwentyRunStreak: number;
    longestThirtyRunStreak: number;
    lastFive: FormSummary;
    lastTen: FormSummary;
  };
  bowling: {
    innings: number;
    wickets: number;
    average: number | null;
    economy: number | null;
    wicketsPerMatch: number | null;
    wicketsPerInnings: number | null;
    oversPerMatch: number | null;
    runsConcededPerInnings: number | null;
    twoPlusWicketRate: number | null;
    wicketlessRate: number | null;
    longestWicketStreak: number;
    lastFive: FormSummary;
    lastTen: FormSummary;
  };
  archetypes: string[];
  splits: {
    opponents: PlayerMatchAnalyticsSplit[];
    seasons: PlayerMatchAnalyticsSplit[];
    competitions: PlayerMatchAnalyticsSplit[];
    outcomes: PlayerMatchAnalyticsSplit[];
    innings: PlayerMatchAnalyticsSplit[];
  };
}

interface SplitAccumulator {
  label: string;
  matchIds: Set<string>;
  runs: number;
  battingInnings: number;
  dismissals: number;
  ballsFaced: number;
  highestRuns: number;
  highestNotOut: boolean;
  wickets: number;
  bowlingInnings: number;
  runsConceded: number;
  ballsBowled: number;
  bestWickets: number;
  bestRuns: number;
}

function createSplit(label: string): SplitAccumulator {
  return {
    label,
    matchIds: new Set(),
    runs: 0,
    battingInnings: 0,
    dismissals: 0,
    ballsFaced: 0,
    highestRuns: -1,
    highestNotOut: false,
    wickets: 0,
    bowlingInnings: 0,
    runsConceded: 0,
    ballsBowled: 0,
    bestWickets: -1,
    bestRuns: Number.POSITIVE_INFINITY,
  };
}

function addEntryToSplit(split: SplitAccumulator, entry: PlayerMatchScoreEntry): void {
  split.matchIds.add(entry.match.id);
  for (const batting of entry.battingEntries) {
    if (batting.did_not_bat || batting.innings?.super_over) continue;
    const runs = Number(batting.runs) || 0;
    split.battingInnings += 1;
    split.runs += runs;
    split.ballsFaced += Number(batting.balls) || 0;
    if (!batting.is_not_out) split.dismissals += 1;
    if (
      runs > split.highestRuns ||
      (runs === split.highestRuns && batting.is_not_out && !split.highestNotOut)
    ) {
      split.highestRuns = runs;
      split.highestNotOut = Boolean(batting.is_not_out);
    }
  }

  for (const bowling of entry.bowlingEntries) {
    if (bowling.innings?.super_over) continue;
    const wickets = Number(bowling.wickets) || 0;
    const runsConceded = Number(bowling.runs_conceded) || 0;
    split.bowlingInnings += 1;
    split.wickets += wickets;
    split.runsConceded += runsConceded;
    split.ballsBowled +=
      Number(bowling.balls_bowled) > 0
        ? Number(bowling.balls_bowled)
        : oversToBalls(bowling.overs);
    if (wickets > split.bestWickets || (wickets === split.bestWickets && runsConceded < split.bestRuns)) {
      split.bestWickets = wickets;
      split.bestRuns = runsConceded;
    }
  }
}

function finishSplit(split: SplitAccumulator): PlayerMatchAnalyticsSplit {
  return {
    label: split.label,
    matches: split.matchIds.size,
    runs: split.runs,
    battingAverage:
      split.dismissals > 0
        ? split.runs / split.dismissals
        : split.battingInnings > 0
        ? split.runs
        : null,
    strikeRate: split.ballsFaced > 0 ? (split.runs / split.ballsFaced) * 100 : null,
    highestScore:
      split.highestRuns >= 0
        ? `${split.highestRuns}${split.highestNotOut ? '*' : ''}`
        : null,
    wickets: split.wickets,
    bowlingAverage: split.wickets > 0 ? split.runsConceded / split.wickets : null,
    economy:
      split.ballsBowled > 0
        ? split.runsConceded / (split.ballsBowled / 6)
        : null,
    bestBowling:
      split.bestWickets > 0 && Number.isFinite(split.bestRuns)
        ? `${split.bestWickets}/${split.bestRuns}`
        : null,
  };
}

function buildSplits(
  entries: PlayerMatchScoreEntry[],
  getLabel: (entry: PlayerMatchScoreEntry) => string
): PlayerMatchAnalyticsSplit[] {
  const map = new Map<string, SplitAccumulator>();
  for (const entry of entries) {
    const label = getLabel(entry).trim() || 'Unknown';
    const key = label.toLowerCase();
    let split = map.get(key);
    if (!split) {
      split = createSplit(label);
      map.set(key, split);
    }
    addEntryToSplit(split, entry);
  }
  return [...map.values()]
    .map(finishSplit)
    .sort((a, b) => b.matches - a.matches || a.label.localeCompare(b.label));
}

function buildInningsSplits(entries: PlayerMatchScoreEntry[]): PlayerMatchAnalyticsSplit[] {
  const map = new Map<string, SplitAccumulator>();
  const getSplit = (label: string, matchId: string) => {
    let split = map.get(label);
    if (!split) {
      split = createSplit(label);
      map.set(label, split);
    }
    split.matchIds.add(matchId);
    return split;
  };

  for (const entry of entries) {
    for (const batting of entry.battingEntries) {
      if (batting.did_not_bat || batting.innings?.super_over) continue;
      const inningsNumber = batting.innings?.innings_number ?? 0;
      if (!inningsNumber) continue;
      const split = getSplit(`Batting innings ${inningsNumber}`, entry.match.id);
      const runs = Number(batting.runs) || 0;
      split.battingInnings += 1;
      split.runs += runs;
      split.ballsFaced += Number(batting.balls) || 0;
      if (!batting.is_not_out) split.dismissals += 1;
      if (
        runs > split.highestRuns ||
        (runs === split.highestRuns && batting.is_not_out && !split.highestNotOut)
      ) {
        split.highestRuns = runs;
        split.highestNotOut = Boolean(batting.is_not_out);
      }
    }
    for (const bowling of entry.bowlingEntries) {
      if (bowling.innings?.super_over) continue;
      const inningsNumber = bowling.innings?.innings_number ?? 0;
      if (!inningsNumber) continue;
      const split = getSplit(`Bowling innings ${inningsNumber}`, entry.match.id);
      const wickets = Number(bowling.wickets) || 0;
      const runsConceded = Number(bowling.runs_conceded) || 0;
      split.bowlingInnings += 1;
      split.wickets += wickets;
      split.runsConceded += runsConceded;
      split.ballsBowled +=
        Number(bowling.balls_bowled) > 0
          ? Number(bowling.balls_bowled)
          : oversToBalls(bowling.overs);
      if (wickets > split.bestWickets || (wickets === split.bestWickets && runsConceded < split.bestRuns)) {
        split.bestWickets = wickets;
        split.bestRuns = runsConceded;
      }
    }
  }
  return [...map.values()]
    .map(finishSplit)
    .sort((a, b) => a.label.localeCompare(b.label));
}

function average(runs: number, dismissals: number, innings: number): number | null {
  if (innings === 0) return null;
  return dismissals > 0 ? runs / dismissals : runs;
}

function summarizeForm(entries: PlayerMatchScoreEntry[]): FormSummary {
  let runs = 0;
  let dismissals = 0;
  let ballsFaced = 0;
  let wickets = 0;
  let runsConceded = 0;
  let ballsBowled = 0;
  let battingInnings = 0;
  let bowlingInnings = 0;

  for (const entry of entries) {
    for (const batting of entry.battingEntries) {
      if (batting.did_not_bat || batting.innings?.super_over) continue;
      battingInnings += 1;
      runs += Number(batting.runs) || 0;
      ballsFaced += Number(batting.balls) || 0;
      if (!batting.is_not_out) dismissals += 1;
    }
    for (const bowling of entry.bowlingEntries) {
      if (bowling.innings?.super_over) continue;
      bowlingInnings += 1;
      wickets += Number(bowling.wickets) || 0;
      runsConceded += Number(bowling.runs_conceded) || 0;
      ballsBowled +=
        Number(bowling.balls_bowled) > 0
          ? Number(bowling.balls_bowled)
          : oversToBalls(bowling.overs);
    }
  }
  return {
    matches: entries.length,
    runs,
    average: average(runs, dismissals, battingInnings),
    strikeRate: ballsFaced > 0 ? (runs / ballsFaced) * 100 : null,
    wickets,
    economy: ballsBowled > 0 && bowlingInnings > 0 ? runsConceded / (ballsBowled / 6) : null,
  };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function longestStreak(values: number[], threshold: number): number {
  let current = 0;
  let longest = 0;
  for (const value of values) {
    current = value >= threshold ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return longest;
}

function getMatchResult(entry: PlayerMatchScoreEntry): 'Win' | 'Loss' | 'No result' {
  const winner = entry.match.winning_team.trim().toLowerCase().replace(/\s+/g, ' ');
  const playerTeam = entry.playerTeamName.trim().toLowerCase().replace(/\s+/g, ' ');
  const opponent = entry.opponentName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (winner && winner === playerTeam) return 'Win';
  if (winner && winner === opponent) return 'Loss';
  return 'No result';
}

function getCompetitionLabel(entry: PlayerMatchScoreEntry): string {
  return (
    entry.match.tournament?.short_code?.trim() ||
    entry.match.tournament?.name?.trim() ||
    entry.match.league?.code?.trim() ||
    entry.match.league?.name?.trim() ||
    entry.match.series_name?.trim() ||
    'Other'
  );
}

function getSeasonLabel(entry: PlayerMatchScoreEntry): string {
  return (
    entry.match.tournament?.season?.trim() ||
    entry.match.season?.trim() ||
    entry.match.match_date?.slice(0, 4) ||
    'Unknown'
  );
}

function buildArchetypes(params: {
  boundaryPercentage: number | null;
  average: number | null;
  strikeRate: number | null;
  wicketsPerMatch: number | null;
  economy: number | null;
  bowlingInnings: number;
  lastFiveAverage: number | null;
}): string[] {
  const archetypes: string[] = [];
  if (params.boundaryPercentage !== null && params.boundaryPercentage > 65) {
    archetypes.push('Boundary Hitter');
  }
  if (
    params.average !== null &&
    params.average > 35 &&
    params.strikeRate !== null &&
    params.strikeRate >= 120 &&
    params.strikeRate <= 135
  ) {
    archetypes.push('Accumulator');
  }
  if (params.wicketsPerMatch !== null && params.wicketsPerMatch > 1.4) {
    archetypes.push('Powerplay/Death Threat');
  }
  if (
    params.economy !== null &&
    params.economy < 7.2 &&
    params.bowlingInnings >= 10
  ) {
    archetypes.push('Economical');
  }
  if (
    params.average !== null &&
    params.average > 0 &&
    params.lastFiveAverage !== null &&
    params.lastFiveAverage >= params.average * 1.25
  ) {
    archetypes.push('In Red-Hot Form');
  }
  return archetypes;
}

export function calculatePlayerMatchAnalytics(
  entries: PlayerMatchScoreEntry[]
): PlayerMatchAnalytics {
  const battingInnings = entries.flatMap((entry) =>
    entry.battingEntries.filter(
      (batting) => !batting.did_not_bat && !batting.innings?.super_over
    )
  );
  const bowlingInnings = entries.flatMap((entry) =>
    entry.bowlingEntries.filter((bowling) => !bowling.innings?.super_over)
  );
  const runs = battingInnings.reduce((total, batting) => total + (Number(batting.runs) || 0), 0);
  const dismissals = battingInnings.filter((batting) => !batting.is_not_out).length;
  const ballsFaced = battingInnings.reduce(
    (total, batting) => total + (Number(batting.balls) || 0),
    0
  );
  const fours = battingInnings.reduce((total, batting) => total + (Number(batting.fours) || 0), 0);
  const sixes = battingInnings.reduce((total, batting) => total + (Number(batting.sixes) || 0), 0);
  const boundaryCount = fours + sixes;
  const boundaryRuns = fours * 4 + sixes * 6;
  const wickets = bowlingInnings.reduce(
    (total, bowling) => total + (Number(bowling.wickets) || 0),
    0
  );
  const runsConceded = bowlingInnings.reduce(
    (total, bowling) => total + (Number(bowling.runs_conceded) || 0),
    0
  );
  const ballsBowled = bowlingInnings.reduce(
    (total, bowling) =>
      total +
      (Number(bowling.balls_bowled) > 0
        ? Number(bowling.balls_bowled)
        : oversToBalls(bowling.overs)),
    0
  );
  const scores = battingInnings.map((batting) => Number(batting.runs) || 0);
  const scoreMean = scores.length > 0 ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0;
  const scoreStandardDeviation =
    scores.length > 0
      ? Math.sqrt(
          scores.reduce((sum, score) => sum + (score - scoreMean) ** 2, 0) / scores.length
        )
      : null;
  const matchesAscending = [...entries].sort((a, b) =>
    (a.match.match_date || '').localeCompare(b.match.match_date || '')
  );
  const runsByMatch = matchesAscending.map((entry) =>
    entry.battingEntries
      .filter((batting) => !batting.did_not_bat && !batting.innings?.super_over)
      .reduce((sum, batting) => sum + (Number(batting.runs) || 0), 0)
  );
  const wicketsByMatch = matchesAscending.map((entry) =>
    entry.bowlingEntries
      .filter((bowling) => !bowling.innings?.super_over)
      .reduce((sum, bowling) => sum + (Number(bowling.wickets) || 0), 0)
  );
  const recent = [...entries].sort((a, b) =>
    (b.match.match_date || '').localeCompare(a.match.match_date || '')
  );
  const lastFive = summarizeForm(recent.slice(0, 5));
  const lastTen = summarizeForm(recent.slice(0, 10));
  const battingAverage = average(runs, dismissals, battingInnings.length);
  const strikeRate = ballsFaced > 0 ? (runs / ballsFaced) * 100 : null;
  const bowlingAverage = wickets > 0 ? runsConceded / wickets : null;
  const economy = ballsBowled > 0 ? runsConceded / (ballsBowled / 6) : null;
  const wicketsPerMatch = entries.length > 0 ? wickets / entries.length : null;
  const boundaryPercentage = runs > 0 ? (boundaryRuns / runs) * 100 : null;
  const thirtyPlus = scores.filter((score) => score >= 30).length;
  const fiftyPlus = scores.filter((score) => score >= 50).length;
  const fifties = scores.filter((score) => score >= 50 && score < 100).length;
  const hundredPlus = scores.filter((score) => score >= 100).length;
  const twoPlusHauls = bowlingInnings.filter((bowling) => Number(bowling.wickets) >= 2).length;
  const wicketlessInnings = bowlingInnings.filter((bowling) => Number(bowling.wickets) === 0).length;

  const inningsSplits = buildInningsSplits(entries);
  const splits = {
    opponents: buildSplits(entries, (entry) => entry.opponentName),
    seasons: buildSplits(entries, getSeasonLabel).sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { numeric: true })
    ),
    competitions: buildSplits(entries, getCompetitionLabel),
    outcomes: buildSplits(entries, getMatchResult),
    innings: inningsSplits,
  };

  return {
    matches: entries.length,
    batting: {
      innings: battingInnings.length,
      runs,
      average: battingAverage,
      strikeRate,
      boundaryPercentage,
      ballsPerBoundary: boundaryCount > 0 ? ballsFaced / boundaryCount : null,
      nonBoundaryStrikeRate:
        ballsFaced > boundaryCount
          ? ((runs - boundaryRuns) / (ballsFaced - boundaryCount)) * 100
          : null,
      runsPerMatch: entries.length > 0 ? runs / entries.length : null,
      thirtyPlusRate:
        battingInnings.length > 0 ? (thirtyPlus / battingInnings.length) * 100 : null,
      fiftyPlusRate:
        battingInnings.length > 0 ? (fiftyPlus / battingInnings.length) * 100 : null,
      thirtyToFiftyConversion: thirtyPlus > 0 ? (fifties / thirtyPlus) * 100 : null,
      fiftyToHundredConversion: fiftyPlus > 0 ? (hundredPlus / fiftyPlus) * 100 : null,
      ballsPerInnings: battingInnings.length > 0 ? ballsFaced / battingInnings.length : null,
      medianScore: median(scores),
      scoreStandardDeviation,
      longestTwentyRunStreak: longestStreak(runsByMatch, 20),
      longestThirtyRunStreak: longestStreak(runsByMatch, 30),
      lastFive,
      lastTen,
    },
    bowling: {
      innings: bowlingInnings.length,
      wickets,
      average: bowlingAverage,
      economy,
      wicketsPerMatch,
      wicketsPerInnings:
        bowlingInnings.length > 0 ? wickets / bowlingInnings.length : null,
      oversPerMatch: entries.length > 0 ? ballsBowled / 6 / entries.length : null,
      runsConcededPerInnings:
        bowlingInnings.length > 0 ? runsConceded / bowlingInnings.length : null,
      twoPlusWicketRate:
        bowlingInnings.length > 0 ? (twoPlusHauls / bowlingInnings.length) * 100 : null,
      wicketlessRate:
        bowlingInnings.length > 0 ? (wicketlessInnings / bowlingInnings.length) * 100 : null,
      longestWicketStreak: longestStreak(wicketsByMatch, 1),
      lastFive,
      lastTen,
    },
    archetypes: buildArchetypes({
      boundaryPercentage,
      average: battingAverage,
      strikeRate,
      wicketsPerMatch,
      economy,
      bowlingInnings: bowlingInnings.length,
      lastFiveAverage: lastFive.average,
    }),
    splits,
  };
}
