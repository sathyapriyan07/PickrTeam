import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { getPlayerFormatStats } from './formatStats';
import { compareBestBowling, compareHighestScores } from './playerStatsEngine';
import { ballsToOvers, oversToBalls } from './scorecardParsers';
import type {
  CricketFormat,
  CricketMatch,
  MatchBatting,
  MatchBowling,
  MatchDelivery,
  MatchExtras,
  MatchFallOfWicket,
  MatchInnings,
  MatchPartnership,
  Player,
  PlayerTournamentStats,
} from '../types/database';

export type ExportDatasetKind =
  | 'tournament_scorecards'
  | 'series_scorecards'
  | 'season_scorecards'
  | 'match_scorecards'
  | 'team_stats'
  | 'player_tournament_stats'
  | 'player_career_stats'
  | 'batting_leaderboard'
  | 'bowling_leaderboard'
  | 'allrounder_leaderboard'
  | 'fielding_stats'
  | 'ball_by_ball';

export interface ExportBundleInput {
  matches: CricketMatch[];
  innings: MatchInnings[];
  batting: MatchBatting[];
  bowling: MatchBowling[];
  extras: MatchExtras[];
  fallOfWickets: MatchFallOfWicket[];
  partnerships: MatchPartnership[];
  deliveries: MatchDelivery[];
  players: Player[];
  playerTournaments: PlayerTournamentStats[];
  careerFormat?: CricketFormat;
}

export interface WorkbookSheets {
  'Match Summary': Array<Record<string, string | number>>;
  Batting: Array<Record<string, string | number>>;
  Bowling: Array<Record<string, string | number>>;
  Extras: Array<Record<string, string | number>>;
  'Fall of Wickets': Array<Record<string, string | number>>;
  Partnerships: Array<Record<string, string | number>>;
  'Player Statistics': Array<Record<string, string | number>>;
  'Team Statistics': Array<Record<string, string | number>>;
  'Ball By Ball'?: Array<Record<string, string | number>>;
}

export function buildAllWorkbookSheets(
  input: ExportBundleInput,
  onProgress?: (pct: number, label: string) => void
): WorkbookSheets {
  const {
    matches,
    innings,
    batting,
    bowling,
    extras,
    fallOfWickets,
    partnerships,
    deliveries,
    players,
  } = input;

  const matchMap = new Map(matches.map((m) => [m.id, m]));
  const innMap = new Map(innings.map((i) => [i.id, i]));

  onProgress?.(10, 'Preparing Match Summary sheet…');
  const summarySheet = matches.map((m) => ({
    external_match_id: m.external_match_id ?? m.id,
    data_source: m.data_source,
    match_date: m.match_date,
    format: m.format,
    season: m.season,
    series_name: m.series_name,
    tournament: m.tournament?.name ?? '',
    match_number: m.match_number,
    title: m.title,
    home_team: m.home_team_name,
    away_team: m.away_team_name,
    venue: m.venue,
    toss_winner: m.toss_winner,
    toss_decision: m.toss_decision,
    winning_team: m.winning_team,
    match_result: m.match_result,
    player_of_match: m.player_of_match_name,
    status: m.status,
  }));

  onProgress?.(25, 'Preparing Batting & Bowling sheets…');
  const battingSheet = batting.map((b) => {
    const m = matchMap.get(b.match_id);
    const inn = innMap.get(b.innings_id);
    return {
      external_match_id: m?.external_match_id ?? b.match_id,
      match_title: m?.title ?? '',
      match_date: m?.match_date ?? '',
      format: m?.format ?? '',
      innings_number: inn?.innings_number ?? 1,
      batting_team: inn?.batting_team_name ?? '',
      bowling_team: inn?.bowling_team_name ?? '',
      batting_position: b.batting_position,
      batter: b.player_name,
      player_id: b.player_id ?? '',
      dismissal: b.dismissal_text,
      dismissal_kind: b.dismissal_kind,
      bowler_name: b.bowler_name,
      fielder_name: b.fielder_name,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strike_rate: b.strike_rate,
      is_not_out: b.is_not_out ? 'YES' : 'NO',
      did_not_bat: b.did_not_bat ? 'YES' : 'NO',
    };
  });

  const bowlingSheet = bowling.map((bw) => {
    const m = matchMap.get(bw.match_id);
    const inn = innMap.get(bw.innings_id);
    return {
      external_match_id: m?.external_match_id ?? bw.match_id,
      match_title: m?.title ?? '',
      match_date: m?.match_date ?? '',
      format: m?.format ?? '',
      innings_number: inn?.innings_number ?? 1,
      bowling_team: inn?.bowling_team_name ?? '',
      batting_team: inn?.batting_team_name ?? '',
      bowling_order: bw.bowling_order,
      bowler: bw.player_name,
      player_id: bw.player_id ?? '',
      overs: bw.overs,
      balls_bowled: bw.balls_bowled,
      maidens: bw.maidens,
      runs_conceded: bw.runs_conceded,
      wickets: bw.wickets,
      economy: bw.economy,
      wides: bw.wides,
      no_balls: bw.no_balls,
      dots: bw.dots,
    };
  });

  onProgress?.(45, 'Preparing Extras, FoW & Partnerships sheets…');
  const extrasSheet = extras.map((ex) => {
    const m = matchMap.get(ex.match_id);
    const inn = innMap.get(ex.innings_id);
    return {
      external_match_id: m?.external_match_id ?? ex.match_id,
      match_title: m?.title ?? '',
      innings_number: inn?.innings_number ?? 1,
      batting_team: inn?.batting_team_name ?? '',
      innings_total: inn?.total_runs ?? 0,
      wickets: inn?.total_wickets ?? 0,
      overs: inn?.overs ?? '0.0',
      byes: ex.byes,
      leg_byes: ex.leg_byes,
      wides: ex.wides,
      no_balls: ex.no_balls,
      penalty: ex.penalty,
      total_extras: ex.total_extras,
    };
  });

  const fowSheet = fallOfWickets.map((f) => {
    const m = matchMap.get(f.match_id);
    const inn = innMap.get(f.innings_id);
    return {
      external_match_id: m?.external_match_id ?? f.match_id,
      match_title: m?.title ?? '',
      innings_number: inn?.innings_number ?? 1,
      batting_team: inn?.batting_team_name ?? '',
      wicket_number: f.wicket_number,
      score: f.score,
      overs: f.overs,
      out_player_name: f.out_player_name,
    };
  });

  const partnershipsSheet = partnerships.map((p) => {
    const m = matchMap.get(p.match_id);
    const inn = innMap.get(p.innings_id);
    return {
      external_match_id: m?.external_match_id ?? p.match_id,
      match_title: m?.title ?? '',
      innings_number: inn?.innings_number ?? 1,
      batting_team: inn?.batting_team_name ?? '',
      wicket_number: p.wicket_number,
      batter1_name: p.batter1_name,
      batter2_name: p.batter2_name,
      runs: p.runs,
      balls: p.balls,
      batter1_runs: p.batter1_runs,
      batter2_runs: p.batter2_runs,
    };
  });

  onProgress?.(65, 'Aggregating Player & Team Statistics sheets…');
  const playerStatsSheet = buildMatchScopedPlayerRows(
    matches,
    batting,
    bowling,
    players
  );
  const teamStatsSheet = buildTeamStatsRows(matches, innings);

  const sheets: WorkbookSheets = {
    'Match Summary': summarySheet,
    Batting: battingSheet,
    Bowling: bowlingSheet,
    Extras: extrasSheet,
    'Fall of Wickets': fowSheet,
    Partnerships: partnershipsSheet,
    'Player Statistics': playerStatsSheet,
    'Team Statistics': teamStatsSheet,
  };

  if (deliveries.length > 0) {
    onProgress?.(85, 'Preparing Ball By Ball sheet…');
    sheets['Ball By Ball'] = deliveries.map((d) => {
      const m = matchMap.get(d.match_id);
      const inn = innMap.get(d.innings_id);
      return {
        external_match_id: m?.external_match_id ?? d.match_id,
        match_title: m?.title ?? '',
        innings_number: inn?.innings_number ?? 1,
        batting_team: inn?.batting_team_name ?? '',
        over_number: d.over_number,
        ball_number: d.ball_number,
        batter_name: d.batter_name,
        non_striker_name: d.non_striker_name,
        bowler_name: d.bowler_name,
        runs_batter: d.runs_batter,
        runs_extras: d.runs_extras,
        runs_total: d.runs_total,
        extras_type: d.extras_type,
        is_wicket: d.is_wicket ? 'YES' : 'NO',
        wicket_kind: d.wicket_kind,
        player_out_name: d.player_out_name,
      };
    });
  }

  onProgress?.(100, 'Workbook data ready');
  return sheets;
}

function buildMatchScopedPlayerRows(
  matches: CricketMatch[],
  batting: MatchBatting[],
  bowling: MatchBowling[],
  players: Player[]
): Array<Record<string, string | number>> {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const matchSet = new Set(matches.map((m) => m.id));

  interface Acc {
    key: string;
    playerId: string;
    name: string;
    role: string;
    matches: Set<string>;
    batInn: number;
    runs: number;
    notOuts: number;
    balls: number;
    fours: number;
    sixes: number;
    highest: string;
    fifties: number;
    hundreds: number;
    bowlInn: number;
    ballsBowled: number;
    maidens: number;
    runsConceded: number;
    wickets: number;
    bestBowling: string;
    threeW: number;
    fourW: number;
    fiveW: number;
    catches: number;
    runOuts: number;
    stumpings: number;
    potm: number;
  }

  const map = new Map<string, Acc>();
  const ensure = (pid: string | null, fallbackName: string): Acc => {
    const key = pid || `name:${fallbackName.toLowerCase()}`;
    let acc = map.get(key);
    if (!acc) {
      const pObj = pid ? playerMap.get(pid) : undefined;
      acc = {
        key,
        playerId: pid ?? '',
        name: pObj?.name ?? fallbackName,
        role: pObj?.role ?? '-',
        matches: new Set(),
        batInn: 0,
        runs: 0,
        notOuts: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        highest: '0',
        fifties: 0,
        hundreds: 0,
        bowlInn: 0,
        ballsBowled: 0,
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        bestBowling: '0/0',
        threeW: 0,
        fourW: 0,
        fiveW: 0,
        catches: 0,
        runOuts: 0,
        stumpings: 0,
        potm: 0,
      };
      map.set(key, acc);
    }
    return acc;
  };

  for (const m of matches) {
    if (m.player_of_match_player_id || m.player_of_match_name) {
      const acc = ensure(m.player_of_match_player_id, m.player_of_match_name);
      acc.matches.add(m.id);
      acc.potm += 1;
    }
  }

  for (const b of batting) {
    if (!matchSet.has(b.match_id)) continue;
    const acc = ensure(b.player_id, b.player_name);
    acc.matches.add(b.match_id);
    if (!b.did_not_bat) {
      acc.batInn += 1;
      acc.runs += b.runs;
      acc.balls += b.balls;
      acc.fours += b.fours;
      acc.sixes += b.sixes;
      if (b.is_not_out) acc.notOuts += 1;
      if (b.runs >= 100) acc.hundreds += 1;
      else if (b.runs >= 50) acc.fifties += 1;
      acc.highest = compareHighestScores(
        acc.highest,
        `${b.runs}${b.is_not_out ? '*' : ''}`
      );
    }

    const dk = b.dismissal_kind.trim().toLowerCase();
    if (dk === 'caught' && (b.fielder_player_id || b.fielder_name)) {
      const fAcc = ensure(b.fielder_player_id, b.fielder_name);
      fAcc.matches.add(b.match_id);
      fAcc.catches += 1;
    } else if (dk === 'caught and bowled' && (b.bowler_player_id || b.bowler_name)) {
      const fAcc = ensure(b.bowler_player_id, b.bowler_name);
      fAcc.matches.add(b.match_id);
      fAcc.catches += 1;
    } else if (dk === 'run out' && (b.fielder_player_id || b.fielder_name)) {
      const fAcc = ensure(b.fielder_player_id, b.fielder_name);
      fAcc.matches.add(b.match_id);
      fAcc.runOuts += 1;
    } else if (dk === 'stumped' && (b.fielder_player_id || b.fielder_name)) {
      const fAcc = ensure(b.fielder_player_id, b.fielder_name);
      fAcc.matches.add(b.match_id);
      fAcc.stumpings += 1;
    }
  }

  for (const bw of bowling) {
    if (!matchSet.has(bw.match_id)) continue;
    const acc = ensure(bw.player_id, bw.player_name);
    acc.matches.add(bw.match_id);
    const balls = bw.balls_bowled || oversToBalls(bw.overs);
    if (balls > 0) {
      acc.bowlInn += 1;
      acc.ballsBowled += balls;
      acc.maidens += bw.maidens;
      acc.runsConceded += bw.runs_conceded;
      acc.wickets += bw.wickets;
      acc.bestBowling = compareBestBowling(
        acc.bestBowling,
        `${bw.wickets}/${bw.runs_conceded}`
      );
      if (bw.wickets >= 5) acc.fiveW += 1;
      else if (bw.wickets === 4) acc.fourW += 1;
      else if (bw.wickets === 3) acc.threeW += 1;
    }
  }

  return [...map.values()]
    .sort((a, b) => b.runs - a.runs || b.wickets - a.wickets)
    .map((a) => {
      const dism = Math.max(0, a.batInn - a.notOuts);
      const batAvg = dism > 0 ? Number((a.runs / dism).toFixed(2)) : a.runs;
      const sr = a.balls > 0 ? Number(((a.runs / a.balls) * 100).toFixed(2)) : 0;
      const bowlAvg = a.wickets > 0 ? Number((a.runsConceded / a.wickets).toFixed(2)) : 0;
      const eco = a.ballsBowled > 0 ? Number((a.runsConceded / (a.ballsBowled / 6)).toFixed(2)) : 0;
      const bowlSr = a.wickets > 0 ? Number((a.ballsBowled / a.wickets).toFixed(2)) : 0;
      return {
        player_id: a.playerId,
        player_name: a.name,
        role: a.role,
        matches: a.matches.size,
        batting_innings: a.batInn,
        runs: a.runs,
        not_outs: a.notOuts,
        highest: a.highest,
        batting_avg: batAvg,
        strike_rate: sr,
        hundreds: a.hundreds,
        fifties: a.fifties,
        fours: a.fours,
        sixes: a.sixes,
        bowling_innings: a.bowlInn,
        overs: ballsToOvers(a.ballsBowled),
        maidens: a.maidens,
        runs_conceded: a.runsConceded,
        wickets: a.wickets,
        bowling_avg: bowlAvg,
        economy: eco,
        bowling_strike_rate: bowlSr,
        best_bowling: a.bestBowling,
        three_wickets: a.threeW,
        four_wickets: a.fourW,
        five_wickets: a.fiveW,
        catches: a.catches,
        run_outs: a.runOuts,
        stumpings: a.stumpings,
        potm_awards: a.potm,
      };
    });
}

function buildTeamStatsRows(
  matches: CricketMatch[],
  innings: MatchInnings[]
): Array<Record<string, string | number>> {
  interface TeamAcc {
    team: string;
    matches: number;
    wins: number;
    losses: number;
    noResult: number;
    runsFor: number;
    ballsFaced: number;
    runsAgainst: number;
    ballsBowled: number;
    highestTotal: number;
  }

  const map = new Map<string, TeamAcc>();
  const ensure = (name: string): TeamAcc => {
    let a = map.get(name);
    if (!a) {
      a = {
        team: name,
        matches: 0,
        wins: 0,
        losses: 0,
        noResult: 0,
        runsFor: 0,
        ballsFaced: 0,
        runsAgainst: 0,
        ballsBowled: 0,
        highestTotal: 0,
      };
      map.set(name, a);
    }
    return a;
  };

  for (const m of matches) {
    const h = ensure(m.home_team_name);
    const aw = ensure(m.away_team_name);
    h.matches += 1;
    aw.matches += 1;

    if (m.status === 'Abandoned' || !m.winning_team) {
      h.noResult += 1;
      aw.noResult += 1;
    } else if (m.winning_team.toLowerCase() === m.home_team_name.toLowerCase()) {
      h.wins += 1;
      aw.losses += 1;
    } else if (m.winning_team.toLowerCase() === m.away_team_name.toLowerCase()) {
      aw.wins += 1;
      h.losses += 1;
    }
  }

  const matchIds = new Set(matches.map((m) => m.id));
  for (const inn of innings) {
    if (!matchIds.has(inn.match_id)) continue;
    const bat = ensure(inn.batting_team_name);
    const bowl = ensure(inn.bowling_team_name);
    const balls = oversToBalls(inn.overs);
    bat.runsFor += inn.total_runs;
    bat.ballsFaced += balls;
    if (inn.total_runs > bat.highestTotal) bat.highestTotal = inn.total_runs;
    bowl.runsAgainst += inn.total_runs;
    bowl.ballsBowled += balls;
  }

  return [...map.values()]
    .sort((a, b) => b.wins - a.wins || b.matches - a.matches)
    .map((t) => {
      const forRate = t.ballsFaced > 0 ? t.runsFor / (t.ballsFaced / 6) : 0;
      const againstRate = t.ballsBowled > 0 ? t.runsAgainst / (t.ballsBowled / 6) : 0;
      return {
        team: t.team,
        matches: t.matches,
        wins: t.wins,
        losses: t.losses,
        no_result: t.noResult,
        win_pct: t.matches > 0 ? Number(((t.wins / t.matches) * 100).toFixed(1)) : 0,
        runs_scored: t.runsFor,
        overs_faced: ballsToOvers(t.ballsFaced),
        runs_conceded: t.runsAgainst,
        overs_bowled: ballsToOvers(t.ballsBowled),
        net_run_rate: Number((forRate - againstRate).toFixed(3)),
        highest_innings: t.highestTotal,
      };
    });
}

export function buildDatasetRowsForKind(
  kind: ExportDatasetKind,
  input: ExportBundleInput
): Array<Record<string, string | number>> {
  const sheets = buildAllWorkbookSheets(input);

  switch (kind) {
    case 'tournament_scorecards':
    case 'series_scorecards':
    case 'season_scorecards':
    case 'match_scorecards':
      return sheets['Match Summary'];
    case 'team_stats':
      return sheets['Team Statistics'];
    case 'ball_by_ball':
      return sheets['Ball By Ball'] ?? [];
    case 'player_tournament_stats':
      return input.playerTournaments.map((pt) => ({
        player_id: pt.player_id ?? '',
        tournament: pt.tournament?.name ?? pt.tournament_id,
        season: pt.tournament?.season ?? '',
        format: pt.format,
        stats_source: pt.stats_source ?? 'manual',
        matches: pt.matches ?? 0,
        innings: pt.innings,
        runs: pt.runs,
        not_outs: pt.not_outs,
        highest: pt.highest,
        avg: pt.avg,
        strike_rate: pt.strike_rate,
        hundreds: pt.hundreds,
        fifties: pt.fifties,
        fours: pt.fours,
        sixes: pt.sixes,
        wickets: pt.wickets,
        overs: pt.overs ?? '0.0',
        maidens: pt.maidens ?? 0,
        runs_conceded: pt.runs_conceded ?? 0,
        bowling_avg: pt.bowling_avg,
        economy: pt.economy,
        bowling_strike_rate: pt.bowling_strike_rate,
        best_bowling: pt.best_bowling,
        three_wickets: pt.three_wickets ?? 0,
        four_wickets: pt.four_wickets ?? 0,
        five_wickets: pt.five_wickets ?? 0,
        catches: pt.catches ?? 0,
        run_outs: pt.run_outs ?? 0,
        stumpings: pt.stumpings ?? 0,
        potm_awards: pt.potm_awards ?? 0,
      }));
    case 'player_career_stats': {
      const fmt = input.careerFormat ?? 'T20';
      return input.players.map((p) => {
        const fs = getPlayerFormatStats(p, fmt);
        const prov = p.stats_provenance?.[fmt];
        return {
          player_id: p.id,
          player_name: p.name,
          role: p.role,
          nationality: p.nationality,
          format: fmt,
          source: prov?.source ?? 'manual',
          matches: fs.matches,
          innings: fs.innings,
          runs: fs.runs,
          not_outs: fs.not_outs,
          highest: fs.highest,
          avg: fs.avg,
          strike_rate: fs.strike_rate,
          hundreds: fs.hundreds,
          fifties: fs.fifties,
          fours: fs.fours,
          sixes: fs.sixes,
          wickets: fs.wickets,
          overs: prov?.overs ?? '0.0',
          maidens: prov?.maidens ?? 0,
          runs_conceded: prov?.runs_conceded ?? 0,
          bowling_avg: fs.bowling_avg,
          economy: fs.economy,
          bowling_strike_rate: prov?.bowling_strike_rate ?? 0,
          best_bowling: fs.best_bowling,
          three_wickets: prov?.three_wickets ?? 0,
          four_wickets: prov?.four_wickets ?? 0,
          five_wickets: prov?.five_wickets ?? 0,
          catches: prov?.catches ?? 0,
          run_outs: prov?.run_outs ?? 0,
          stumpings: prov?.stumpings ?? 0,
          potm_awards: prov?.potm_awards ?? 0,
        };
      });
    }
    case 'batting_leaderboard':
      return [...sheets['Player Statistics']]
        .filter((r) => Number(r.runs) > 0 || Number(r.batting_innings) > 0)
        .sort((a, b) => Number(b.runs) - Number(a.runs) || Number(b.strike_rate) - Number(a.strike_rate));
    case 'bowling_leaderboard':
      return [...sheets['Player Statistics']]
        .filter((r) => Number(r.wickets) > 0 || Number(r.bowling_innings) > 0)
        .sort((a, b) => Number(b.wickets) - Number(a.wickets) || Number(a.economy) - Number(b.economy));
    case 'allrounder_leaderboard':
      return [...sheets['Player Statistics']]
        .map(
          (r): Record<string, string | number> => ({
            ...r,
            allrounder_index: Number(
              (Number(r.runs) * 0.5 + Number(r.wickets) * 20 + Number(r.catches) * 5).toFixed(1)
            ),
          })
        )
        .filter((r) => Number(r.runs) > 0 && Number(r.wickets) > 0)
        .sort((a, b) => Number(b.allrounder_index) - Number(a.allrounder_index));
    case 'fielding_stats':
      return [...sheets['Player Statistics']]
        .map((r) => ({
          player_id: r.player_id,
          player_name: r.player_name,
          role: r.role,
          matches: r.matches,
          catches: r.catches,
          run_outs: r.run_outs,
          stumpings: r.stumpings,
          total_dismissals: Number(r.catches) + Number(r.run_outs) + Number(r.stumpings),
          potm_awards: r.potm_awards,
        }))
        .sort((a, b) => Number(b.total_dismissals) - Number(a.total_dismissals));
  }
}

export function filterColumns(
  rows: Array<Record<string, string | number>>,
  selectedColumns: string[]
): Array<Record<string, string | number>> {
  if (selectedColumns.length === 0) return rows;
  const colSet = new Set(selectedColumns);
  return rows.map((row) => {
    const out: Record<string, string | number> = {};
    for (const col of selectedColumns) {
      if (colSet.has(col) && col in row) {
        out[col] = row[col];
      }
    }
    return out;
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportWorkbookXlsx(
  input: ExportBundleInput,
  filename: string,
  onProgress?: (pct: number, label: string) => void
) {
  const sheets = buildAllWorkbookSheets(input, onProgress);
  const wb = XLSX.utils.book_new();

  const sheetOrder: Array<keyof WorkbookSheets> = [
    'Match Summary',
    'Batting',
    'Bowling',
    'Extras',
    'Fall of Wickets',
    'Partnerships',
    'Player Statistics',
    'Team Statistics',
    'Ball By Ball',
  ];

  for (const name of sheetOrder) {
    const rows = sheets[name];
    if (!rows) continue;
    const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ notice: 'No rows matched filter' }]);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }

  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportDatasetCsv(
  rows: Array<Record<string, string | number>>,
  filename: string
) {
  const csv = Papa.unparse(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportDatasetJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  triggerDownload(blob, filename.endsWith('.json') ? filename : `${filename}.json`);
}
