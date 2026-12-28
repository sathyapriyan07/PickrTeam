import { CRICKET_FORMATS } from './constants';
import {
  getPlayerT20Stats,
  hasFormatStats,
  sanitizeFormatCareerStats,
} from './formatStats';
import { ballsToOvers, oversToBalls } from './scorecardParsers';
import { normalizePlayerName } from './playerMatcher';
import type {
  CricketFormat,
  CricketMatch,
  FormatCareerStats,
  MatchBatting,
  MatchBowling,
  MatchInnings,
  Player,
  PlayerFormatProvenance,
  PlayerFormatStatsMap,
  PlayerStatsProvenanceMap,
  PlayerTournamentPerformance,
  PlayerTournamentStats,
  Tournament,
} from '../types/database';

export type AggregationMode = 'preserve_manual' | 'derived_only';

export function parseHighestScore(val: string): { runs: number; notOut: boolean } {
  const cleaned = String(val ?? '0').trim();
  const match = cleaned.match(/^(\d+)(\*)?/);
  if (!match) return { runs: 0, notOut: false };
  return { runs: Number(match[1]) || 0, notOut: Boolean(match[2]) };
}

export function compareHighestScores(a: string, b: string): string {
  const pa = parseHighestScore(a);
  const pb = parseHighestScore(b);
  if (pb.runs > pa.runs) return `${pb.runs}${pb.notOut ? '*' : ''}`;
  if (pb.runs < pa.runs) return `${pa.runs}${pa.notOut ? '*' : ''}`;
  // Equal runs: not out ranks higher
  return pa.notOut || pb.notOut ? `${pa.runs}*` : `${pa.runs}`;
}

export function parseBestBowling(val: string): { wickets: number; runs: number } {
  const cleaned = String(val ?? '0/0').trim();
  const match = cleaned.match(/^(\d+)\/(\d+)$/);
  if (!match) return { wickets: 0, runs: 0 };
  return { wickets: Number(match[1]) || 0, runs: Number(match[2]) || 0 };
}

export function compareBestBowling(a: string, b: string): string {
  const pa = parseBestBowling(a);
  const pb = parseBestBowling(b);
  if (pb.wickets > pa.wickets) return `${pb.wickets}/${pb.runs}`;
  if (pb.wickets < pa.wickets) return `${pa.wickets}/${pa.runs}`;
  if (pb.wickets === 0 && pa.wickets === 0) return '0/0';
  return pb.runs < pa.runs ? `${pb.wickets}/${pb.runs}` : `${pa.wickets}/${pa.runs}`;
}

export interface ExtendedPlayerAggregate {
  matches: Set<string>;
  batInnings: number;
  runs: number;
  notOuts: number;
  ballsFaced: number;
  highest: string;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  bowlInnings: number;
  ballsBowled: number;
  maidens: number;
  runsConceded: number;
  wickets: number;
  bestBowling: string;
  threeWickets: number;
  fourWickets: number;
  fiveWickets: number;
  catches: number;
  runOuts: number;
  stumpings: number;
  potmAwards: number;
}

function createEmptyAcc(): ExtendedPlayerAggregate {
  return {
    matches: new Set<string>(),
    batInnings: 0,
    runs: 0,
    notOuts: 0,
    ballsFaced: 0,
    highest: '0',
    fours: 0,
    sixes: 0,
    fifties: 0,
    hundreds: 0,
    bowlInnings: 0,
    ballsBowled: 0,
    maidens: 0,
    runsConceded: 0,
    wickets: 0,
    bestBowling: '0/0',
    threeWickets: 0,
    fourWickets: 0,
    fiveWickets: 0,
    catches: 0,
    runOuts: 0,
    stumpings: 0,
    potmAwards: 0,
  };
}

function finalizeCareerStats(acc: ExtendedPlayerAggregate): {
  career: FormatCareerStats;
  provenance: Omit<PlayerFormatProvenance, 'source' | 'last_aggregated_at'>;
} {
  const dismissals = Math.max(0, acc.batInnings - acc.notOuts);
  const batAvg =
    dismissals > 0 ? Number((acc.runs / dismissals).toFixed(2)) : acc.runs;
  const strikeRate =
    acc.ballsFaced > 0 ? Number(((acc.runs / acc.ballsFaced) * 100).toFixed(2)) : 0;

  const bowlAvg =
    acc.wickets > 0 ? Number((acc.runsConceded / acc.wickets).toFixed(2)) : 0;
  const economy =
    acc.ballsBowled > 0
      ? Number((acc.runsConceded / (acc.ballsBowled / 6)).toFixed(2))
      : 0;
  const bowlSr =
    acc.wickets > 0 ? Number((acc.ballsBowled / acc.wickets).toFixed(2)) : 0;

  return {
    career: {
      matches: acc.matches.size,
      innings: acc.batInnings,
      runs: acc.runs,
      not_outs: acc.notOuts,
      highest: acc.highest,
      avg: batAvg,
      fifties: acc.fifties,
      hundreds: acc.hundreds,
      strike_rate: strikeRate,
      fours: acc.fours,
      sixes: acc.sixes,
      wickets: acc.wickets,
      economy,
      bowling_avg: bowlAvg,
      best_bowling: acc.bestBowling,
    },
    provenance: {
      overs: ballsToOvers(acc.ballsBowled),
      maidens: acc.maidens,
      runs_conceded: acc.runsConceded,
      bowling_strike_rate: bowlSr,
      three_wickets: acc.threeWickets,
      four_wickets: acc.fourWickets,
      five_wickets: acc.fiveWickets,
      catches: acc.catches,
      run_outs: acc.runOuts,
      stumpings: acc.stumpings,
      potm_awards: acc.potmAwards,
      imported_match_count: acc.matches.size,
    },
  };
}

function mergeManualBaselineWithImported(
  manual: FormatCareerStats,
  importedAcc: ExtendedPlayerAggregate
): FormatCareerStats {
  const imp = finalizeCareerStats(importedAcc).career;

  const matches = manual.matches + imp.matches;
  const innings = manual.innings + imp.innings;
  const runs = manual.runs + imp.runs;
  const notOuts = manual.not_outs + imp.not_outs;
  const dismissals = Math.max(0, innings - notOuts);
  const avg = dismissals > 0 ? Number((runs / dismissals).toFixed(2)) : runs;

  const manualBalls =
    manual.strike_rate > 0 ? Math.round((manual.runs / manual.strike_rate) * 100) : 0;
  const totalBalls = manualBalls + importedAcc.ballsFaced;
  const strikeRate =
    totalBalls > 0 ? Number(((runs / totalBalls) * 100).toFixed(2)) : imp.strike_rate || manual.strike_rate;

  const manualRunsConceded =
    manual.wickets > 0 && manual.bowling_avg > 0
      ? Math.round(manual.wickets * manual.bowling_avg)
      : 0;
  const manualBallsBowled =
    manualRunsConceded > 0 && manual.economy > 0
      ? Math.round((manualRunsConceded / manual.economy) * 6)
      : 0;

  const totalWickets = manual.wickets + importedAcc.wickets;
  const totalRunsConceded = manualRunsConceded + importedAcc.runsConceded;
  const totalBallsBowled = manualBallsBowled + importedAcc.ballsBowled;

  const bowlingAvg =
    totalWickets > 0
      ? Number((totalRunsConceded / totalWickets).toFixed(2))
      : 0;
  const economy =
    totalBallsBowled > 0
      ? Number((totalRunsConceded / (totalBallsBowled / 6)).toFixed(2))
      : imp.economy || manual.economy;

  return {
    matches,
    innings,
    runs,
    not_outs: notOuts,
    highest: compareHighestScores(manual.highest, imp.highest),
    avg,
    fifties: manual.fifties + imp.fifties,
    hundreds: manual.hundreds + imp.hundreds,
    strike_rate: strikeRate,
    fours: manual.fours + imp.fours,
    sixes: manual.sixes + imp.sixes,
    wickets: totalWickets,
    economy,
    bowling_avg: bowlingAvg,
    best_bowling: compareBestBowling(manual.best_bowling, imp.best_bowling),
  };
}

export interface PlayerAggregateUpdate {
  playerId: string;
  playerName: string;
  formatStats: PlayerFormatStatsMap;
  statsProvenance: PlayerStatsProvenanceMap;
  manualStatsBaseline: PlayerFormatStatsMap;
  t20Patch: Partial<Player>;
  tournamentRows: Array<{
    tournamentId: string;
    format: CricketFormat;
    stats: Omit<PlayerTournamentStats, 'id' | 'player_id'>;
  }>;
}

export interface DerivedStatsEngineResult {
  playerUpdates: PlayerAggregateUpdate[];
  completedMatchesCount: number;
  playersAffected: number;
  tournamentsAffected: number;
}

export function computeDerivedPlayerAggregates(params: {
  players: Player[];
  matches: CricketMatch[];
  innings: MatchInnings[];
  batting: MatchBatting[];
  bowling: MatchBowling[];
  tournaments: Tournament[];
  mode?: AggregationMode;
  playerIdsToRecalculate?: Set<string>;
}): DerivedStatsEngineResult {
  const {
    players,
    matches,
    innings,
    batting,
    bowling,
    tournaments,
    mode = 'preserve_manual',
    playerIdsToRecalculate,
  } = params;

  const completedMatches = matches.filter((m) => m.status === 'Completed');
  const matchById = new Map(completedMatches.map((m) => [m.id, m]));
  const inningsById = new Map(innings.map((inn) => [inn.id, inn]));
  const tournamentById = new Map(tournaments.map((t) => [t.id, t]));

  // Career accumulators: playerId -> format -> ExtendedPlayerAggregate
  const careerMap = new Map<string, Partial<Record<CricketFormat, ExtendedPlayerAggregate>>>();
  // Tournament accumulators: playerId -> tournamentId -> { acc, matchPerformances }
  const tournamentMap = new Map<
    string,
    Map<
      string,
      {
        acc: ExtendedPlayerAggregate;
        oppPerf: Map<string, { bat: string; bowl: string }>;
      }
    >
  >();

  const ensureCareerAcc = (playerId: string, fmt: CricketFormat): ExtendedPlayerAggregate => {
    let byFmt = careerMap.get(playerId);
    if (!byFmt) {
      byFmt = {};
      careerMap.set(playerId, byFmt);
    }
    let acc = byFmt[fmt];
    if (!acc) {
      acc = createEmptyAcc();
      byFmt[fmt] = acc;
    }
    return acc;
  };

  const ensureTournamentAcc = (playerId: string, tournamentId: string) => {
    let byTourn = tournamentMap.get(playerId);
    if (!byTourn) {
      byTourn = new Map();
      tournamentMap.set(playerId, byTourn);
    }
    let entry = byTourn.get(tournamentId);
    if (!entry) {
      entry = { acc: createEmptyAcc(), oppPerf: new Map() };
      byTourn.set(tournamentId, entry);
    }
    return entry;
  };

  const matchOpponentTeamId = (
    tournamentId: string,
    teamName: string
  ): string | null => {
    const t = tournamentById.get(tournamentId);
    if (!t?.teams?.length) return null;
    const norm = teamName.trim().toLowerCase();
    const matched = t.teams.find(
      (tm) =>
        tm.name.trim().toLowerCase() === norm ||
        tm.short_code.trim().toLowerCase() === norm
    );
    return matched?.id ?? null;
  };

  const playersByNormName = new Map<string, string | null>();
  for (const p of players) {
    const norm = normalizePlayerName(p.name);
    if (!norm) continue;
    if (playersByNormName.has(norm)) {
      // Mark ambiguous exact duplicates as null so we never mis-attribute stats
      playersByNormName.set(norm, null);
    } else {
      playersByNormName.set(norm, p.id);
    }
  }
  const resolvePlayerId = (
    explicitId: string | null | undefined,
    fallbackName?: string | null
  ): string | null => {
    if (explicitId) return explicitId;
    if (!fallbackName) return null;
    const norm = normalizePlayerName(fallbackName);
    if (!norm) return null;
    return playersByNormName.get(norm) ?? null;
  };

  // 1. POTM Awards
  for (const m of completedMatches) {
    const potmId = resolvePlayerId(m.player_of_match_player_id, m.player_of_match_name);
    if (potmId) {
      const cAcc = ensureCareerAcc(potmId, m.format);
      cAcc.matches.add(m.id);
      cAcc.potmAwards += 1;
      if (m.tournament_id) {
        const tEntry = ensureTournamentAcc(potmId, m.tournament_id);
        tEntry.acc.matches.add(m.id);
        tEntry.acc.potmAwards += 1;
      }
    }
  }

  // 2. Batting & Fielding
  for (const b of batting) {
    const m = matchById.get(b.match_id);
    if (!m) continue;

    const batterId = resolvePlayerId(b.player_id, b.player_name);
    if (batterId) {
      const cAcc = ensureCareerAcc(batterId, m.format);
      cAcc.matches.add(m.id);
      if (!b.did_not_bat) {
        cAcc.batInnings += 1;
        cAcc.runs += b.runs;
        cAcc.ballsFaced += b.balls;
        cAcc.fours += b.fours;
        cAcc.sixes += b.sixes;
        if (b.is_not_out) cAcc.notOuts += 1;
        if (b.runs >= 100) cAcc.hundreds += 1;
        else if (b.runs >= 50) cAcc.fifties += 1;
        cAcc.highest = compareHighestScores(
          cAcc.highest,
          `${b.runs}${b.is_not_out ? '*' : ''}`
        );
      }

      if (m.tournament_id) {
        const tEntry = ensureTournamentAcc(batterId, m.tournament_id);
        tEntry.acc.matches.add(m.id);
        if (!b.did_not_bat) {
          tEntry.acc.batInnings += 1;
          tEntry.acc.runs += b.runs;
          tEntry.acc.ballsFaced += b.balls;
          tEntry.acc.fours += b.fours;
          tEntry.acc.sixes += b.sixes;
          if (b.is_not_out) tEntry.acc.notOuts += 1;
          if (b.runs >= 100) tEntry.acc.hundreds += 1;
          else if (b.runs >= 50) tEntry.acc.fifties += 1;
          tEntry.acc.highest = compareHighestScores(
            tEntry.acc.highest,
            `${b.runs}${b.is_not_out ? '*' : ''}`
          );

          const inn = inningsById.get(b.innings_id);
          const oppId = inn
            ? matchOpponentTeamId(m.tournament_id, inn.bowling_team_name)
            : null;
          if (oppId) {
            const prev = tEntry.oppPerf.get(oppId) ?? { bat: '', bowl: '' };
            prev.bat = `${b.runs}${b.is_not_out ? '*' : ''}(${b.balls})`;
            tEntry.oppPerf.set(oppId, prev);
          }
        }
      }
    }

    // Fielding dismissals
    const dKind = b.dismissal_kind.trim().toLowerCase();
    const fielderId = resolvePlayerId(b.fielder_player_id, b.fielder_name);
    const bowlerDismissalId = resolvePlayerId(b.bowler_player_id, b.bowler_name);
    if (dKind === 'caught' && fielderId) {
      const fAcc = ensureCareerAcc(fielderId, m.format);
      fAcc.matches.add(m.id);
      fAcc.catches += 1;
      if (m.tournament_id) {
        const tEntry = ensureTournamentAcc(fielderId, m.tournament_id);
        tEntry.acc.matches.add(m.id);
        tEntry.acc.catches += 1;
      }
    } else if (dKind === 'caught and bowled' && bowlerDismissalId) {
      const fAcc = ensureCareerAcc(bowlerDismissalId, m.format);
      fAcc.matches.add(m.id);
      fAcc.catches += 1;
      if (m.tournament_id) {
        const tEntry = ensureTournamentAcc(bowlerDismissalId, m.tournament_id);
        tEntry.acc.matches.add(m.id);
        tEntry.acc.catches += 1;
      }
    } else if (dKind === 'run out' && fielderId) {
      const fAcc = ensureCareerAcc(fielderId, m.format);
      fAcc.matches.add(m.id);
      fAcc.runOuts += 1;
      if (m.tournament_id) {
        const tEntry = ensureTournamentAcc(fielderId, m.tournament_id);
        tEntry.acc.matches.add(m.id);
        tEntry.acc.runOuts += 1;
      }
    } else if (dKind === 'stumped' && fielderId) {
      const fAcc = ensureCareerAcc(fielderId, m.format);
      fAcc.matches.add(m.id);
      fAcc.stumpings += 1;
      if (m.tournament_id) {
        const tEntry = ensureTournamentAcc(fielderId, m.tournament_id);
        tEntry.acc.matches.add(m.id);
        tEntry.acc.stumpings += 1;
      }
    }
  }

  // 3. Bowling
  for (const bw of bowling) {
    const m = matchById.get(bw.match_id);
    const bowlerId = resolvePlayerId(bw.player_id, bw.player_name);
    if (!m || !bowlerId) continue;

    const balls = bw.balls_bowled || oversToBalls(bw.overs);
    const cAcc = ensureCareerAcc(bowlerId, m.format);
    cAcc.matches.add(m.id);
    if (balls > 0) {
      cAcc.bowlInnings += 1;
      cAcc.ballsBowled += balls;
      cAcc.maidens += bw.maidens;
      cAcc.runsConceded += bw.runs_conceded;
      cAcc.wickets += bw.wickets;
      cAcc.bestBowling = compareBestBowling(
        cAcc.bestBowling,
        `${bw.wickets}/${bw.runs_conceded}`
      );
      if (bw.wickets >= 5) cAcc.fiveWickets += 1;
      else if (bw.wickets === 4) cAcc.fourWickets += 1;
      else if (bw.wickets === 3) cAcc.threeWickets += 1;
    }

    if (m.tournament_id) {
      const tEntry = ensureTournamentAcc(bowlerId, m.tournament_id);
      tEntry.acc.matches.add(m.id);
      if (balls > 0) {
        tEntry.acc.bowlInnings += 1;
        tEntry.acc.ballsBowled += balls;
        tEntry.acc.maidens += bw.maidens;
        tEntry.acc.runsConceded += bw.runs_conceded;
        tEntry.acc.wickets += bw.wickets;
        tEntry.acc.bestBowling = compareBestBowling(
          tEntry.acc.bestBowling,
          `${bw.wickets}/${bw.runs_conceded}`
        );
        if (bw.wickets >= 5) tEntry.acc.fiveWickets += 1;
        else if (bw.wickets === 4) tEntry.acc.fourWickets += 1;
        else if (bw.wickets === 3) tEntry.acc.threeWickets += 1;

        const inn = inningsById.get(bw.innings_id);
        const oppId = inn
          ? matchOpponentTeamId(m.tournament_id, inn.batting_team_name)
          : null;
        if (oppId) {
          const prev = tEntry.oppPerf.get(oppId) ?? { bat: '', bowl: '' };
          prev.bowl = `${bw.wickets}/${bw.runs_conceded}`;
          tEntry.oppPerf.set(oppId, prev);
        }
      }
    }
  }

  // 4. Reconcile against each Player's manual baseline & build update payloads
  const nowIso = new Date().toISOString();
  const updates: PlayerAggregateUpdate[] = [];
  const touchedTournaments = new Set<string>();

  for (const player of players) {
    const byFmt = careerMap.get(player.id);
    const byTourn = tournamentMap.get(player.id);
    const forceRecalculate = playerIdsToRecalculate?.has(player.id) ?? false;
    if (!byFmt && !byTourn && !forceRecalculate) continue;

    const existingMap: PlayerFormatStatsMap = { ...(player.format_stats ?? {}) };
    if (!existingMap.T20) {
      const flatT20 = getPlayerT20Stats(player);
      if (hasFormatStats(flatT20)) {
        existingMap.T20 = flatT20;
      }
    }

    const nextFormatStats: PlayerFormatStatsMap = { ...existingMap };
    const nextProvenance: PlayerStatsProvenanceMap = {
      ...(player.stats_provenance ?? {}),
    };
    const nextBaseline: PlayerFormatStatsMap = {
      ...(player.manual_stats_baseline ?? {}),
    };

    for (const fmt of CRICKET_FORMATS) {
      const acc = byFmt?.[fmt] ?? (forceRecalculate ? createEmptyAcc() : undefined);
      if (!acc) continue;

      const currentFmtStats = existingMap[fmt]
        ? sanitizeFormatCareerStats(existingMap[fmt])
        : null;
      const currentProv = nextProvenance[fmt];

      // Capture untouched manual baseline before first import aggregation
      if (
        !nextBaseline[fmt] &&
        currentFmtStats &&
        hasFormatStats(currentFmtStats) &&
        currentProv?.source !== 'imported' &&
        currentProv?.source !== 'merged'
      ) {
        nextBaseline[fmt] = currentFmtStats;
      }

      const baselineForFmt = nextBaseline[fmt]
        ? sanitizeFormatCareerStats(nextBaseline[fmt])
        : null;

      const finalized = finalizeCareerStats(acc);
      const hasBaseline = Boolean(baselineForFmt && hasFormatStats(baselineForFmt));

      if (mode === 'preserve_manual' && hasBaseline && baselineForFmt) {
        nextFormatStats[fmt] = mergeManualBaselineWithImported(baselineForFmt, acc);
        nextProvenance[fmt] = {
          ...finalized.provenance,
          source: 'merged',
          last_aggregated_at: nowIso,
        };
      } else {
        nextFormatStats[fmt] = finalized.career;
        nextProvenance[fmt] = {
          ...finalized.provenance,
          source: 'imported',
          last_aggregated_at: nowIso,
        };
      }
    }

    const effectiveT20 = nextFormatStats.T20 ?? getPlayerT20Stats(player);
    const t20Patch: Partial<Player> = {
      t20_matches: effectiveT20.matches,
      t20_innings: effectiveT20.innings,
      t20_runs: effectiveT20.runs,
      t20_not_outs: effectiveT20.not_outs,
      t20_highest: effectiveT20.highest,
      t20_avg: effectiveT20.avg,
      t20_50s: effectiveT20.fifties,
      t20_100s: effectiveT20.hundreds,
      t20_strike_rate: effectiveT20.strike_rate,
      t20_4s: effectiveT20.fours,
      t20_6s: effectiveT20.sixes,
      t20_wickets: effectiveT20.wickets,
      t20_economy: effectiveT20.economy,
      t20_bowling_avg: effectiveT20.bowling_avg,
      t20_best_bowling: effectiveT20.best_bowling,
    };

    const tournamentRows: PlayerAggregateUpdate['tournamentRows'] = [];
    if (byTourn) {
      for (const [tournamentId, entry] of byTourn.entries()) {
        const tourn = tournamentById.get(tournamentId);
        if (!tourn) continue;
        touchedTournaments.add(tournamentId);
        const fin = finalizeCareerStats(entry.acc);
        const performances: PlayerTournamentPerformance[] = [...entry.oppPerf.entries()].map(
          ([teamId, fig], idx) => ({
            tournament_team_id: teamId,
            batting_figure: fig.bat,
            bowling_figure: fig.bowl,
            display_order: idx,
          })
        );
        tournamentRows.push({
          tournamentId,
          format: tourn.format,
          stats: {
            tournament_id: tournamentId,
            format: tourn.format,
            stats_source: 'imported',
            matches: fin.career.matches,
            innings: fin.career.innings,
            runs: fin.career.runs,
            strike_rate: fin.career.strike_rate,
            avg: fin.career.avg,
            fours: fin.career.fours,
            sixes: fin.career.sixes,
            fifties: fin.career.fifties,
            hundreds: fin.career.hundreds,
            not_outs: fin.career.not_outs,
            highest: fin.career.highest,
            wickets: fin.career.wickets,
            overs: fin.provenance.overs,
            maidens: fin.provenance.maidens,
            runs_conceded: fin.provenance.runs_conceded,
            bowling_avg: fin.career.bowling_avg,
            best_bowling: fin.career.best_bowling,
            economy: fin.career.economy,
            bowling_strike_rate: fin.provenance.bowling_strike_rate ?? 0,
            three_wickets: fin.provenance.three_wickets,
            four_wickets: fin.provenance.four_wickets,
            five_wickets: fin.provenance.five_wickets,
            catches: fin.provenance.catches,
            run_outs: fin.provenance.run_outs,
            stumpings: fin.provenance.stumpings,
            potm_awards: fin.provenance.potm_awards,
            performances,
          },
        });
      }
    }

    updates.push({
      playerId: player.id,
      playerName: player.name,
      formatStats: nextFormatStats,
      statsProvenance: nextProvenance,
      manualStatsBaseline: nextBaseline,
      t20Patch,
      tournamentRows,
    });
  }

  return {
    playerUpdates: updates,
    completedMatchesCount: completedMatches.length,
    playersAffected: updates.length,
    tournamentsAffected: touchedTournaments.size,
  };
}
