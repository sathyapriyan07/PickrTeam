import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { normalizeFormatKey } from './formatStats';
import { normalizedScorecardSchema } from './validation';
import type {
  CricketFormat,
  MatchDataSource,
  MatchStatus,
  NormalizedBattingInput,
  NormalizedBowlingInput,
  NormalizedDeliveryInput,
  NormalizedInningsInput,
  NormalizedScorecardPayload,
} from '../types/database';

export interface ParseContext {
  dataSource?: MatchDataSource | string;
  tournamentId?: string | null;
  leagueId?: string | null;
  tournamentName?: string;
  defaultSeason?: string;
  defaultFormat?: CricketFormat;
  defaultSeries?: string;
  externalMatchIdHint?: string;
}

export function oversToBalls(overs: string | number | null | undefined): number {
  if (overs === null || overs === undefined) return 0;
  const raw = String(overs).trim();
  if (!raw) return 0;
  const [wholeStr, ballsStr] = raw.split('.');
  const whole = Math.max(0, Math.floor(Number(wholeStr) || 0));
  const rem = Math.max(0, Math.min(5, Math.floor(Number(ballsStr ?? 0) || 0)));
  return whole * 6 + rem;
}

export function ballsToOvers(balls: number): string {
  const safeBalls = Math.max(0, Math.round(balls));
  const whole = Math.floor(safeBalls / 6);
  const rem = safeBalls % 6;
  return `${whole}.${rem}`;
}

export function normalizeDateString(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const str = String(raw ?? '').trim();
  if (!str) return new Date().toISOString().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function mapMatchTypeToFormat(rawType: unknown, fallback: CricketFormat = 'T20'): CricketFormat {
  const raw = String(rawType ?? '').trim().toUpperCase();
  if (!raw) return fallback;
  if (raw === 'IT20' || raw === 'T20I') return 'T20I';
  if (raw === 'T20' || raw === 'TWENTY20') return 'T20';
  if (raw === 'ODI' || raw === 'ODM') return 'ODI';
  if (raw === 'TEST' || raw === 'MDM' || raw === 'FIRST CLASS') return 'TEST';
  if (raw === 'T10') return 'T10';
  return normalizeFormatKey(raw) ?? fallback;
}

function normalizeStatus(raw: unknown): MatchStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'scheduled' || s === 'upcoming' || s === 'fixture') return 'Scheduled';
  if (s === 'live' || s === 'in progress' || s === 'inprogress') return 'Live';
  if (s === 'abandoned' || s === 'no result' || s === 'cancelled') return 'Abandoned';
  return 'Completed';
}

function formatDismissalText(
  kind: string,
  bowler: string,
  fielder: string
): string {
  const k = kind.trim().toLowerCase();
  if (!k || k === 'not out') return 'not out';
  if (k === 'bowled') return bowler ? `b ${bowler}` : 'b';
  if (k === 'lbw') return bowler ? `lbw b ${bowler}` : 'lbw';
  if (k === 'caught and bowled') return bowler ? `c & b ${bowler}` : 'c & b';
  if (k === 'caught') {
    if (fielder && bowler) return `c ${fielder} b ${bowler}`;
    if (bowler) return `c & b ${bowler}`;
    return fielder ? `c ${fielder}` : 'caught';
  }
  if (k === 'stumped') {
    if (fielder && bowler) return `st ${fielder} b ${bowler}`;
    return fielder ? `st ${fielder}` : 'stumped';
  }
  if (k === 'run out') return fielder ? `run out (${fielder})` : 'run out';
  if (k === 'hit wicket') return bowler ? `hit wicket b ${bowler}` : 'hit wicket';
  if (k === 'retired hurt') return 'retired hurt';
  if (k === 'retired out') return 'retired out';
  return kind;
}

// ============================================================================
// 1. CRICSHEET JSON PARSER (v1.0.0 / v1.1.0 single match or array)
// ============================================================================

interface CricsheetDelivery {
  batter?: string;
  bowler?: string;
  non_striker?: string;
  runs?: {
    batter?: number;
    extras?: number;
    total?: number;
    non_boundary?: boolean;
  };
  extras?: {
    byes?: number;
    legbyes?: number;
    wides?: number;
    noballs?: number;
    penalty?: number;
  };
  wickets?: Array<{
    player_out?: string;
    kind?: string;
    fielders?: Array<{ name?: string; substitute?: boolean } | string>;
  }>;
}

interface CricsheetOver {
  over?: number;
  deliveries?: CricsheetDelivery[];
}

interface CricsheetInnings {
  team?: string;
  overs?: CricsheetOver[];
  declared?: boolean;
  super_over?: boolean;
  target?: { runs?: number; overs?: number };
}

interface CricsheetJson {
  meta?: { data_version?: string; created?: string; revision?: number };
  info?: {
    city?: string;
    dates?: string[];
    event?: { name?: string; match_number?: number | string; stage?: string; group?: string };
    match_type?: string;
    match_type_number?: number | string;
    outcome?: {
      winner?: string;
      by?: { runs?: number; wickets?: number; innings?: number };
      result?: string;
      method?: string;
      eliminator?: string;
    };
    overs?: number;
    player_of_match?: string[];
    players?: Record<string, string[]>;
    registry?: { people?: Record<string, string> };
    season?: string | number;
    teams?: string[];
    toss?: { winner?: string; decision?: string };
    venue?: string;
  };
  innings?: CricsheetInnings[];
}

const BOWLER_WICKET_KINDS = new Set([
  'bowled',
  'caught',
  'caught and bowled',
  'lbw',
  'stumped',
  'hit wicket',
]);

function parseSingleCricsheetMatch(
  doc: CricsheetJson,
  index: number,
  context?: ParseContext
): NormalizedScorecardPayload {
  const info = doc.info;
  if (!info || !Array.isArray(info.teams) || info.teams.length < 2) {
    throw new Error(`Cricsheet record #${index + 1} is missing info.teams`);
  }

  const homeTeam = String(info.teams[0] ?? 'Team A').trim();
  const awayTeam = String(info.teams[1] ?? 'Team B').trim();
  const matchDate = normalizeDateString(info.dates?.[0]);
  const format = mapMatchTypeToFormat(info.match_type, context?.defaultFormat ?? 'T20');
  const season = String(info.season ?? context?.defaultSeason ?? matchDate.slice(0, 4)).trim();
  const seriesName = String(
    info.event?.name || context?.defaultSeries || context?.tournamentName || ''
  ).trim();
  const matchNumber = info.event?.match_number
    ? String(info.event.match_number)
    : info.event?.stage
    ? String(info.event.stage)
    : info.match_type_number
    ? String(info.match_type_number)
    : '';

  const registry = info.registry?.people ?? {};
  const externalId =
    context?.externalMatchIdHint ||
    `cricsheet_${matchDate}_${homeTeam}_${awayTeam}_${matchNumber || index + 1}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');

  const outcome = info.outcome;
  let winningTeam = outcome?.winner ? String(outcome.winner).trim() : '';
  let matchResult = '';
  let status: MatchStatus = 'Completed';

  if (outcome?.result === 'no result') {
    status = 'Abandoned';
    matchResult = 'No result';
  } else if (outcome?.result === 'tie') {
    matchResult = outcome.eliminator
      ? `Match tied (${outcome.eliminator} won Super Over)`
      : 'Match tied';
    if (outcome.eliminator) winningTeam = outcome.eliminator;
  } else if (outcome?.result === 'draw') {
    matchResult = 'Match drawn';
  } else if (winningTeam) {
    if (outcome?.by?.runs) {
      matchResult = `${winningTeam} won by ${outcome.by.runs} run${outcome.by.runs === 1 ? '' : 's'}`;
    } else if (outcome?.by?.wickets) {
      matchResult = `${winningTeam} won by ${outcome.by.wickets} wicket${outcome.by.wickets === 1 ? '' : 's'}`;
    } else {
      matchResult = `${winningTeam} won`;
    }
    if (outcome?.method) {
      matchResult += ` (${outcome.method})`;
    }
  }

  const venue = [info.venue, info.city].filter(Boolean).join(', ');
  const potm = String(info.player_of_match?.[0] ?? '').trim();

  const normalizedInnings: NormalizedInningsInput[] = (doc.innings ?? []).map((inn, innIdx) => {
    const battingTeam = String(inn.team ?? (innIdx % 2 === 0 ? homeTeam : awayTeam)).trim();
    const bowlingTeam = battingTeam === homeTeam ? awayTeam : homeTeam;

    interface BatterAcc {
      name: string;
      order: number;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      batted: boolean;
      out: boolean;
      dismissalKind: string;
      bowlerName: string;
      fielderName: string;
    }

    interface BowlerAcc {
      name: string;
      order: number;
      legalBalls: number;
      runsConceded: number;
      wickets: number;
      maidens: number;
      wides: number;
      noBalls: number;
      dots: number;
    }

    const batters = new Map<string, BatterAcc>();
    const bowlers = new Map<string, BowlerAcc>();
    const battingOrderSeq: string[] = [];
    const bowlingOrderSeq: string[] = [];

    const ensureBatter = (name: string): BatterAcc => {
      let acc = batters.get(name);
      if (!acc) {
        battingOrderSeq.push(name);
        acc = {
          name,
          order: battingOrderSeq.length,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          batted: false,
          out: false,
          dismissalKind: 'not out',
          bowlerName: '',
          fielderName: '',
        };
        batters.set(name, acc);
      }
      return acc;
    };

    const ensureBowler = (name: string): BowlerAcc => {
      let acc = bowlers.get(name);
      if (!acc) {
        bowlingOrderSeq.push(name);
        acc = {
          name,
          order: bowlingOrderSeq.length,
          legalBalls: 0,
          runsConceded: 0,
          wickets: 0,
          maidens: 0,
          wides: 0,
          noBalls: 0,
          dots: 0,
        };
        bowlers.set(name, acc);
      }
      return acc;
    };

    let totalRuns = 0;
    let totalWickets = 0;
    let totalLegalBalls = 0;
    let byes = 0;
    let legByes = 0;
    let wides = 0;
    let noBalls = 0;
    let penalty = 0;

    const fow: NormalizedInningsInput['fall_of_wickets'] = [];
    const partnerships: NormalizedInningsInput['partnerships'] = [];
    const deliveries: NormalizedDeliveryInput[] = [];

    // Partnership tracking
    let pWicketNum = 1;
    let pBatter1 = '';
    let pBatter2 = '';
    let pRuns = 0;
    let pBalls = 0;
    let pB1Runs = 0;
    let pB2Runs = 0;

    for (const overObj of inn.overs ?? []) {
      const overNum = Number(overObj.over ?? 0);
      let overLegalCount = 0;
      let overBowlerRuns = 0;
      let lastOverBowler = '';

      for (const del of overObj.deliveries ?? []) {
        const batterName = String(del.batter ?? '').trim();
        const nonStriker = String(del.non_striker ?? '').trim();
        const bowlerName = String(del.bowler ?? '').trim();
        if (!batterName || !bowlerName) continue;

        const batterAcc = ensureBatter(batterName);
        batterAcc.batted = true;
        if (nonStriker) {
          const nsAcc = ensureBatter(nonStriker);
          nsAcc.batted = true;
        }
        const bowlerAcc = ensureBowler(bowlerName);
        lastOverBowler = bowlerName;

        if (!pBatter1) {
          pBatter1 = batterName;
          pBatter2 = nonStriker;
        } else if (!pBatter2 && nonStriker && nonStriker !== pBatter1) {
          pBatter2 = nonStriker;
        }

        const rBatter = Number(del.runs?.batter ?? 0);
        const rExtras = Number(del.runs?.extras ?? 0);
        const rTotal = Number(del.runs?.total ?? rBatter + rExtras);
        const nonBoundary = Boolean(del.runs?.non_boundary);

        const exByes = Number(del.extras?.byes ?? 0);
        const exLegByes = Number(del.extras?.legbyes ?? 0);
        const exWides = Number(del.extras?.wides ?? 0);
        const exNoBalls = Number(del.extras?.noballs ?? 0);
        const exPenalty = Number(del.extras?.penalty ?? 0);

        const isWide = exWides > 0;
        const isNoBall = exNoBalls > 0;
        const isLegalBall = !isWide && !isNoBall;

        totalRuns += rTotal;
        byes += exByes;
        legByes += exLegByes;
        wides += exWides;
        noBalls += exNoBalls;
        penalty += exPenalty;

        if (isLegalBall) {
          totalLegalBalls += 1;
          overLegalCount += 1;
          bowlerAcc.legalBalls += 1;
        }

        if (!isWide) {
          batterAcc.balls += 1;
        }
        batterAcc.runs += rBatter;
        if (rBatter === 4 && !nonBoundary) batterAcc.fours += 1;
        if (rBatter === 6 && !nonBoundary) batterAcc.sixes += 1;

        const bowlerCharge = Math.max(0, rTotal - exByes - exLegByes - exPenalty);
        bowlerAcc.runsConceded += bowlerCharge;
        overBowlerRuns += bowlerCharge;
        bowlerAcc.wides += exWides;
        bowlerAcc.noBalls += exNoBalls;
        if (isLegalBall && rTotal === 0) {
          bowlerAcc.dots += 1;
        }

        // Partnership increment
        pRuns += rTotal;
        if (!isWide) pBalls += 1;
        if (batterName === pBatter1) pB1Runs += rBatter;
        else if (batterName === pBatter2) pB2Runs += rBatter;

        const extrasParts: string[] = [];
        if (exWides) extrasParts.push(`wd:${exWides}`);
        if (exNoBalls) extrasParts.push(`nb:${exNoBalls}`);
        if (exByes) extrasParts.push(`b:${exByes}`);
        if (exLegByes) extrasParts.push(`lb:${exLegByes}`);
        if (exPenalty) extrasParts.push(`pen:${exPenalty}`);

        const firstWicket = del.wickets?.[0];
        let isWicket = false;
        let wicketKind = '';
        let playerOut = '';

        if (del.wickets && del.wickets.length > 0) {
          for (const w of del.wickets) {
            const outName = String(w.player_out ?? batterName).trim();
            const kind = String(w.kind ?? 'out').trim();
            const firstFielderRaw = w.fielders?.[0];
            const fielderName =
              typeof firstFielderRaw === 'string'
                ? firstFielderRaw
                : String(firstFielderRaw?.name ?? '').trim();

            isWicket = true;
            wicketKind = kind;
            playerOut = outName;

            const outAcc = ensureBatter(outName);
            outAcc.batted = true;
            outAcc.out = kind.toLowerCase() !== 'retired hurt';
            outAcc.dismissalKind = kind;
            outAcc.bowlerName = BOWLER_WICKET_KINDS.has(kind.toLowerCase()) ? bowlerName : '';
            outAcc.fielderName = fielderName;

            if (outAcc.out) {
              totalWickets += 1;
              if (BOWLER_WICKET_KINDS.has(kind.toLowerCase())) {
                bowlerAcc.wickets += 1;
              }
              const currentOvers = `${overNum}.${overLegalCount || (isLegalBall ? 1 : 0)}`;
              fow.push({
                wicket_number: totalWickets,
                score: totalRuns,
                overs: overLegalCount === 6 ? `${overNum + 1}.0` : currentOvers,
                out_player_name: outName,
              });

              partnerships.push({
                wicket_number: pWicketNum,
                batter1_name: pBatter1 || batterName,
                batter2_name: pBatter2 || nonStriker || '-',
                runs: pRuns,
                balls: pBalls,
                batter1_runs: pB1Runs,
                batter2_runs: pB2Runs,
              });

              // Reset partnership for next batter
              const survivor = outName === pBatter1 ? pBatter2 : pBatter1;
              pWicketNum += 1;
              pBatter1 = survivor;
              pBatter2 = '';
              pRuns = 0;
              pBalls = 0;
              pB1Runs = 0;
              pB2Runs = 0;
            }
          }
        }

        deliveries.push({
          over_number: overNum,
          ball_number: Math.max(1, overLegalCount || 1),
          batter_name: batterName,
          batter_external_id: registry[batterName],
          non_striker_name: nonStriker,
          bowler_name: bowlerName,
          bowler_external_id: registry[bowlerName],
          runs_batter: rBatter,
          runs_extras: rExtras,
          runs_total: rTotal,
          extras_type: extrasParts.join(','),
          is_wicket: isWicket,
          wicket_kind: wicketKind,
          player_out_name: playerOut,
        });
      }

      if (overLegalCount === 6 && overBowlerRuns === 0 && lastOverBowler) {
        const bAcc = bowlers.get(lastOverBowler);
        if (bAcc) bAcc.maidens += 1;
      }
    }

    // Record unbroken final partnership if runs or balls occurred
    if (pBatter1 && (pRuns > 0 || pBalls > 0)) {
      partnerships.push({
        wicket_number: pWicketNum,
        batter1_name: pBatter1,
        batter2_name: pBatter2 || '-',
        runs: pRuns,
        balls: pBalls,
        batter1_runs: pB1Runs,
        batter2_runs: pB2Runs,
      });
    }

    // Include Did Not Bat players from info.players[battingTeam]
    for (const squadPlayer of info.players?.[battingTeam] ?? []) {
      ensureBatter(String(squadPlayer).trim());
    }

    const battingList: NormalizedBattingInput[] = battingOrderSeq.map((name, idx) => {
      const b = batters.get(name)!;
      const didNotBat = !b.batted;
      const isNotOut = !didNotBat && !b.out;
      const dismissalText = didNotBat
        ? 'did not bat'
        : isNotOut
        ? b.dismissalKind === 'retired hurt'
          ? 'retired hurt'
          : 'not out'
        : formatDismissalText(b.dismissalKind, b.bowlerName, b.fielderName);

      return {
        player_name: b.name,
        external_player_id: registry[b.name],
        batting_position: idx + 1,
        dismissal_text: dismissalText,
        dismissal_kind: didNotBat ? 'did not bat' : isNotOut ? 'not out' : b.dismissalKind,
        bowler_name: b.bowlerName,
        fielder_name: b.fielderName,
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strike_rate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(2)) : 0,
        is_not_out: isNotOut,
        did_not_bat: didNotBat,
      };
    });

    const bowlingList: NormalizedBowlingInput[] = bowlingOrderSeq.map((name, idx) => {
      const bw = bowlers.get(name)!;
      const overs = ballsToOvers(bw.legalBalls);
      const economy =
        bw.legalBalls > 0 ? Number((bw.runsConceded / (bw.legalBalls / 6)).toFixed(2)) : 0;
      return {
        player_name: bw.name,
        external_player_id: registry[bw.name],
        bowling_order: idx + 1,
        overs,
        balls_bowled: bw.legalBalls,
        maidens: bw.maidens,
        runs_conceded: bw.runsConceded,
        wickets: bw.wickets,
        economy,
        wides: bw.wides,
        no_balls: bw.noBalls,
        dots: bw.dots,
      };
    });

    const totalExtras = byes + legByes + wides + noBalls + penalty;
    const oversStr = ballsToOvers(totalLegalBalls);
    const runRate =
      totalLegalBalls > 0 ? Number((totalRuns / (totalLegalBalls / 6)).toFixed(2)) : 0;

    return {
      innings_number: innIdx + 1,
      batting_team_name: battingTeam,
      bowling_team_name: bowlingTeam,
      total_runs: totalRuns,
      total_wickets: totalWickets,
      overs: oversStr,
      run_rate: runRate,
      target_runs: inn.target?.runs ?? null,
      declared: Boolean(inn.declared),
      super_over: Boolean(inn.super_over),
      batting: battingList,
      bowling: bowlingList,
      extras: {
        byes,
        leg_byes: legByes,
        wides,
        no_balls: noBalls,
        penalty,
        total_extras: totalExtras,
      },
      fall_of_wickets: fow,
      partnerships,
      deliveries,
    };
  });

  const payload: NormalizedScorecardPayload = {
    external_match_id: externalId,
    data_source: context?.dataSource ?? 'cricsheet',
    league_id: context?.leagueId ?? null,
    tournament_id: context?.tournamentId ?? null,
    tournament_name: context?.tournamentName || seriesName,
    season,
    series_name: seriesName,
    format,
    match_number: matchNumber,
    title: `${homeTeam} vs ${awayTeam}`,
    home_team_name: homeTeam,
    away_team_name: awayTeam,
    venue,
    match_date: matchDate,
    toss_winner: String(info.toss?.winner ?? '').trim(),
    toss_decision: String(info.toss?.decision ?? '').trim(),
    match_result: matchResult,
    winning_team: winningTeam,
    player_of_match_name: potm,
    status,
    innings: normalizedInnings,
    player_registry: registry,
    raw_metadata: {
      data_version: doc.meta?.data_version,
      match_type: info.match_type,
      stage: info.event?.stage,
    },
  };

  const validated = normalizedScorecardSchema.parse(payload);
  return validated as NormalizedScorecardPayload;
}

export function parseCricsheetJson(
  raw: unknown,
  context?: ParseContext
): NormalizedScorecardPayload[] {
  const docs = Array.isArray(raw) ? raw : [raw];
  return docs.map((doc, idx) =>
    parseSingleCricsheetMatch(doc as CricsheetJson, idx, context)
  );
}

// ============================================================================
// 2. SPREADSHEET (CSV / EXCEL) SCORECARD PARSER
// ============================================================================

type RowRecord = Record<string, unknown>;

function strField(row: RowRecord, ...keys: string[]): string {
  for (const k of keys) {
    const val = row[k] ?? row[k.toLowerCase()] ?? row[k.toUpperCase()];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function numField(row: RowRecord, ...keys: string[]): number {
  for (const k of keys) {
    const val = row[k] ?? row[k.toLowerCase()] ?? row[k.toUpperCase()];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      const n = Number(val);
      if (Number.isFinite(n) && n >= 0) return n;
    }
  }
  return 0;
}

function boolField(row: RowRecord, ...keys: string[]): boolean {
  const s = strField(row, ...keys).toLowerCase();
  return s === 'true' || s === '1' || s === 'yes' || s === 'y';
}

function normalizeRowKeys(row: RowRecord): RowRecord {
  const out: RowRecord = {};
  for (const [k, v] of Object.entries(row)) {
    const cleanKey = k.trim().toLowerCase().replace(/[\s-]+/g, '_');
    out[cleanKey] = v;
  }
  return out;
}

function parseWorkbookSheetsToPayloads(
  sheets: Record<string, RowRecord[]>,
  defaultSource: MatchDataSource,
  context?: ParseContext
): NormalizedScorecardPayload[] {
  const normalizedSheets: Record<string, RowRecord[]> = {};
  for (const [name, rows] of Object.entries(sheets)) {
    normalizedSheets[name.trim().toLowerCase()] = rows.map(normalizeRowKeys);
  }

  const summaryRows =
    normalizedSheets['match summary'] ??
    normalizedSheets['matches'] ??
    normalizedSheets['summary'] ??
    [];
  const battingRows = normalizedSheets['batting'] ?? [];
  const bowlingRows = normalizedSheets['bowling'] ?? [];
  const extrasRows = normalizedSheets['extras'] ?? [];
  const fowRows =
    normalizedSheets['fall of wickets'] ?? normalizedSheets['fow'] ?? [];
  const partnershipRows = normalizedSheets['partnerships'] ?? [];
  const deliveryRows = normalizedSheets['ball by ball'] ?? [];

  // Fallback for single flat CSV / single sheet where all scorecard rows live in one table
  const sheetNames = Object.keys(normalizedSheets);
  if (summaryRows.length === 0 && battingRows.length === 0 && sheetNames.length === 1) {
    const flatRows = normalizedSheets[sheetNames[0]];
    return parseFlatRowsToPayloads(flatRows, defaultSource, context);
  }

  const byMatchKey = new Map<string, RowRecord>();
  for (let i = 0; i < summaryRows.length; i += 1) {
    const r = summaryRows[i];
    const key =
      strField(r, 'external_match_id', 'match_id', 'id', 'title') || `match_${i + 1}`;
    byMatchKey.set(key, r);
  }

  // Also ensure any match keys only present in battingRows are registered
  for (const r of battingRows) {
    const key = strField(r, 'external_match_id', 'match_id', 'match_title', 'title');
    if (key && !byMatchKey.has(key)) {
      byMatchKey.set(key, r);
    }
  }

  const payloads: NormalizedScorecardPayload[] = [];
  let idx = 0;

  for (const [matchKey, meta] of byMatchKey.entries()) {
    idx += 1;
    const matchFilter = (r: RowRecord) => {
      const k = strField(r, 'external_match_id', 'match_id', 'match_title', 'title');
      return k ? k === matchKey : byMatchKey.size === 1;
    };

    const mBat = battingRows.filter(matchFilter);
    const mBowl = bowlingRows.filter(matchFilter);
    const mExt = extrasRows.filter(matchFilter);
    const mFow = fowRows.filter(matchFilter);
    const mPart = partnershipRows.filter(matchFilter);
    const mDel = deliveryRows.filter(matchFilter);

    const inningsNums = new Set<number>();
    for (const r of [...mBat, ...mBowl, ...mExt, ...mFow, ...mPart, ...mDel]) {
      const n = Math.max(1, Math.round(numField(r, 'innings_number', 'innings', 'inn') || 1));
      inningsNums.add(n);
    }
    if (inningsNums.size === 0) inningsNums.add(1);

    const homeTeam = strField(meta, 'home_team', 'home_team_name', 'team_1', 'team1') || 'Team A';
    const awayTeam = strField(meta, 'away_team', 'away_team_name', 'team_2', 'team2') || 'Team B';

    const inningsList: NormalizedInningsInput[] = [...inningsNums]
      .sort((a, b) => a - b)
      .map((innNum) => {
        const inInn = (r: RowRecord) =>
          Math.max(1, Math.round(numField(r, 'innings_number', 'innings', 'inn') || 1)) === innNum;

        const iBat = mBat.filter(inInn);
        const iBowl = mBowl.filter(inInn);
        const iExt = mExt.find(inInn);
        const iFow = mFow.filter(inInn);
        const iPart = mPart.filter(inInn);
        const iDel = mDel.filter(inInn);

        const battingTeam =
          strField(iBat[0] ?? iExt ?? {}, 'batting_team', 'batting_team_name', 'team') ||
          (innNum % 2 === 1 ? homeTeam : awayTeam);
        const bowlingTeam =
          strField(iBowl[0] ?? {}, 'bowling_team', 'bowling_team_name', 'opponent') ||
          (battingTeam === homeTeam ? awayTeam : homeTeam);

        const batting: NormalizedBattingInput[] = iBat.map((r, bi) => {
          const runs = Math.round(numField(r, 'runs', 'r'));
          const balls = Math.round(numField(r, 'balls', 'b', 'balls_faced'));
          const dismissalText = strField(r, 'dismissal', 'dismissal_text', 'out_desc') || 'not out';
          const isNotOut =
            r.is_not_out !== undefined
              ? boolField(r, 'is_not_out')
              : dismissalText.toLowerCase().includes('not out') ||
                dismissalText.toLowerCase().includes('retired hurt');
          const didNotBat =
            r.did_not_bat !== undefined
              ? boolField(r, 'did_not_bat')
              : dismissalText.toLowerCase().includes('did not bat') ||
                dismissalText.toLowerCase() === 'dnb';
          return {
            player_name: strField(r, 'batter', 'player_name', 'player', 'batsman'),
            external_player_id: strField(r, 'external_player_id', 'player_ext_id') || undefined,
            batting_position: Math.max(
              1,
              Math.round(numField(r, 'batting_position', 'position', 'order') || bi + 1)
            ),
            dismissal_text: dismissalText,
            dismissal_kind:
              strField(r, 'dismissal_kind') ||
              (didNotBat ? 'did not bat' : isNotOut ? 'not out' : dismissalText.split(' ')[0]),
            bowler_name: strField(r, 'bowler_name', 'dismissed_by_bowler'),
            fielder_name: strField(r, 'fielder_name', 'fielder'),
            runs,
            balls,
            fours: Math.round(numField(r, 'fours', '4s')),
            sixes: Math.round(numField(r, 'sixes', '6s')),
            strike_rate:
              numField(r, 'strike_rate', 'sr') ||
              (balls > 0 ? Number(((runs / balls) * 100).toFixed(2)) : 0),
            is_not_out: isNotOut,
            did_not_bat: didNotBat,
          };
        });

        const bowling: NormalizedBowlingInput[] = iBowl.map((r, bwi) => {
          const overs = strField(r, 'overs', 'o') || '0.0';
          const ballsBowled =
            Math.round(numField(r, 'balls_bowled')) || oversToBalls(overs);
          const runsConceded = Math.round(numField(r, 'runs', 'runs_conceded', 'r'));
          const eco =
            numField(r, 'economy', 'econ', 'eco') ||
            (ballsBowled > 0 ? Number((runsConceded / (ballsBowled / 6)).toFixed(2)) : 0);
          return {
            player_name: strField(r, 'bowler', 'player_name', 'player'),
            external_player_id: strField(r, 'external_player_id', 'player_ext_id') || undefined,
            bowling_order: Math.max(
              1,
              Math.round(numField(r, 'bowling_order', 'order') || bwi + 1)
            ),
            overs: overs === '0.0' && ballsBowled > 0 ? ballsToOvers(ballsBowled) : overs,
            balls_bowled: ballsBowled,
            maidens: Math.round(numField(r, 'maidens', 'm')),
            runs_conceded: runsConceded,
            wickets: Math.round(numField(r, 'wickets', 'w')),
            economy: eco,
            wides: Math.round(numField(r, 'wides', 'wd')),
            no_balls: Math.round(numField(r, 'no_balls', 'nb')),
            dots: Math.round(numField(r, 'dots', 'dot_balls')),
          };
        });

        const byes = iExt ? Math.round(numField(iExt, 'byes', 'b')) : 0;
        const legByes = iExt ? Math.round(numField(iExt, 'leg_byes', 'lb')) : 0;
        const wides = iExt ? Math.round(numField(iExt, 'wides', 'wd')) : 0;
        const noBalls = iExt ? Math.round(numField(iExt, 'no_balls', 'nb')) : 0;
        const penalty = iExt ? Math.round(numField(iExt, 'penalty', 'pen')) : 0;
        const totalExtras = iExt
          ? Math.round(numField(iExt, 'total_extras', 'total', 'extras')) ||
            byes + legByes + wides + noBalls + penalty
          : 0;

        const batRunsSum = batting.reduce((s, b) => s + b.runs, 0);
        const totalRuns =
          (iExt ? Math.round(numField(iExt, 'innings_total', 'total_runs')) : 0) ||
          batRunsSum + totalExtras;
        const totalWickets =
          iFow.length || batting.filter((b) => !b.did_not_bat && !b.is_not_out).length;
        const totalBalls = bowling.reduce((s, bw) => s + bw.balls_bowled, 0);
        const innOvers =
          (iExt ? strField(iExt, 'overs') : '') || ballsToOvers(totalBalls);
        const runRate =
          totalBalls > 0 ? Number((totalRuns / (totalBalls / 6)).toFixed(2)) : 0;

        return {
          innings_number: innNum,
          batting_team_name: battingTeam,
          bowling_team_name: bowlingTeam,
          total_runs: totalRuns,
          total_wickets: totalWickets,
          overs: innOvers,
          run_rate: runRate,
          target_runs: iExt && numField(iExt, 'target_runs') > 0 ? Math.round(numField(iExt, 'target_runs')) : null,
          declared: iExt ? boolField(iExt, 'declared') : false,
          super_over: iExt ? boolField(iExt, 'super_over') : false,
          batting,
          bowling,
          extras: {
            byes,
            leg_byes: legByes,
            wides,
            no_balls: noBalls,
            penalty,
            total_extras: totalExtras,
          },
          fall_of_wickets: iFow.map((r, fi) => ({
            wicket_number: Math.max(1, Math.round(numField(r, 'wicket_number', 'wicket') || fi + 1)),
            score: Math.round(numField(r, 'score', 'runs')),
            overs: strField(r, 'overs', 'over') || '0.0',
            out_player_name: strField(r, 'out_player_name', 'player_name', 'batter'),
          })),
          partnerships: iPart.map((r, pi) => ({
            wicket_number: Math.max(1, Math.round(numField(r, 'wicket_number', 'wicket') || pi + 1)),
            batter1_name: strField(r, 'batter1_name', 'batter_1', 'batter1'),
            batter2_name: strField(r, 'batter2_name', 'batter_2', 'batter2'),
            runs: Math.round(numField(r, 'runs')),
            balls: Math.round(numField(r, 'balls')),
            batter1_runs: Math.round(numField(r, 'batter1_runs')),
            batter2_runs: Math.round(numField(r, 'batter2_runs')),
          })),
          deliveries: iDel.map((r) => ({
            over_number: Math.round(numField(r, 'over_number', 'over')),
            ball_number: Math.max(1, Math.round(numField(r, 'ball_number', 'ball') || 1)),
            batter_name: strField(r, 'batter_name', 'batter'),
            non_striker_name: strField(r, 'non_striker_name', 'non_striker'),
            bowler_name: strField(r, 'bowler_name', 'bowler'),
            runs_batter: Math.round(numField(r, 'runs_batter')),
            runs_extras: Math.round(numField(r, 'runs_extras')),
            runs_total: Math.round(numField(r, 'runs_total')),
            extras_type: strField(r, 'extras_type'),
            is_wicket: boolField(r, 'is_wicket'),
            wicket_kind: strField(r, 'wicket_kind'),
            player_out_name: strField(r, 'player_out_name'),
          })),
        };
      });

    const matchDate = normalizeDateString(strField(meta, 'match_date', 'date'));
    const format = mapMatchTypeToFormat(strField(meta, 'format', 'match_type'), context?.defaultFormat ?? 'T20');
    const season = strField(meta, 'season') || context?.defaultSeason || matchDate.slice(0, 4);
    const title = strField(meta, 'title', 'match_title') || `${homeTeam} vs ${awayTeam}`;

    const candidate: NormalizedScorecardPayload = {
      external_match_id: strField(meta, 'external_match_id', 'match_id') || `${defaultSource}_${matchDate}_${idx}`,
      data_source: context?.dataSource ?? defaultSource,
      league_id: context?.leagueId ?? null,
      tournament_id: context?.tournamentId ?? null,
      tournament_name: context?.tournamentName || strField(meta, 'tournament', 'tournament_name'),
      season,
      series_name: strField(meta, 'series_name', 'series') || context?.defaultSeries || context?.tournamentName || '',
      format,
      match_number: strField(meta, 'match_number'),
      title,
      home_team_name: homeTeam,
      away_team_name: awayTeam,
      venue: strField(meta, 'venue'),
      match_date: matchDate,
      toss_winner: strField(meta, 'toss_winner'),
      toss_decision: strField(meta, 'toss_decision'),
      match_result: strField(meta, 'match_result', 'result'),
      winning_team: strField(meta, 'winning_team', 'winner'),
      player_of_match_name: strField(meta, 'player_of_match', 'player_of_match_name', 'potm'),
      status: normalizeStatus(strField(meta, 'status')),
      innings: inningsList,
    };

    payloads.push(normalizedScorecardSchema.parse(candidate) as NormalizedScorecardPayload);
  }

  return payloads;
}

function parseFlatRowsToPayloads(
  rows: RowRecord[],
  defaultSource: MatchDataSource,
  context?: ParseContext
): NormalizedScorecardPayload[] {
  const byMatch = new Map<string, RowRecord[]>();
  for (const r of rows) {
    const key =
      strField(r, 'external_match_id', 'match_id', 'match_title', 'title') || 'match_1';
    const list = byMatch.get(key) ?? [];
    list.push(r);
    byMatch.set(key, list);
  }

  const payloads: NormalizedScorecardPayload[] = [];
  let idx = 0;

  for (const [matchKey, mRows] of byMatch.entries()) {
    idx += 1;
    const first = mRows[0] ?? {};
    const homeTeam = strField(first, 'home_team', 'home_team_name', 'team_1', 'team') || 'Team A';
    const awayTeam = strField(first, 'away_team', 'away_team_name', 'team_2', 'opponent') || 'Team B';
    const matchDate = normalizeDateString(strField(first, 'match_date', 'date'));
    const format = mapMatchTypeToFormat(strField(first, 'format', 'match_type'), context?.defaultFormat ?? 'T20');

    const innGroups = new Map<number, RowRecord[]>();
    for (const r of mRows) {
      const innNum = Math.max(1, Math.round(numField(r, 'innings_number', 'innings', 'inn') || 1));
      const list = innGroups.get(innNum) ?? [];
      list.push(r);
      innGroups.set(innNum, list);
    }

    const inningsList: NormalizedInningsInput[] = [...innGroups.entries()]
      .sort(([a], [b]) => a - b)
      .map(([innNum, iRows]) => {
        const battingTeam =
          strField(iRows[0], 'batting_team', 'batting_team_name', 'team') ||
          (innNum % 2 === 1 ? homeTeam : awayTeam);
        const bowlingTeam =
          strField(iRows[0], 'bowling_team', 'bowling_team_name', 'opponent') ||
          (battingTeam === homeTeam ? awayTeam : homeTeam);

        const batting: NormalizedBattingInput[] = [];
        const bowling: NormalizedBowlingInput[] = [];

        for (const r of iRows) {
          const rowType = strField(r, 'row_type', 'record_type', 'type').toLowerCase();
          const playerName = strField(r, 'player_name', 'player', 'batter', 'bowler');
          if (!playerName) continue;

          const hasBatData =
            r.runs !== undefined ||
            r.balls !== undefined ||
            r.dismissal !== undefined ||
            r.fours !== undefined;
          const hasBowlData =
            r.overs !== undefined ||
            r.wickets !== undefined ||
            r.runs_conceded !== undefined;

          const isBattingRow =
            rowType === 'batting' || (rowType !== 'bowling' && hasBatData);
          const isBowlingRow =
            rowType === 'bowling' || (rowType !== 'batting' && hasBowlData);

          if (isBattingRow) {
            const runs = Math.round(numField(r, 'runs', 'bat_runs'));
            const balls = Math.round(numField(r, 'balls', 'balls_faced'));
            const dismissalText = strField(r, 'dismissal', 'dismissal_text') || 'not out';
            const isNotOut =
              r.is_not_out !== undefined
                ? boolField(r, 'is_not_out')
                : dismissalText.toLowerCase().includes('not out');
            batting.push({
              player_name: playerName,
              external_player_id: strField(r, 'external_player_id') || undefined,
              batting_position: Math.round(numField(r, 'batting_position', 'position')) || batting.length + 1,
              dismissal_text: dismissalText,
              dismissal_kind: strField(r, 'dismissal_kind') || (isNotOut ? 'not out' : dismissalText.split(' ')[0]),
              bowler_name: strField(r, 'bowler_name'),
              fielder_name: strField(r, 'fielder_name'),
              runs,
              balls,
              fours: Math.round(numField(r, 'fours', '4s')),
              sixes: Math.round(numField(r, 'sixes', '6s')),
              strike_rate:
                numField(r, 'strike_rate', 'sr') ||
                (balls > 0 ? Number(((runs / balls) * 100).toFixed(2)) : 0),
              is_not_out: isNotOut,
              did_not_bat: boolField(r, 'did_not_bat'),
            });
          }

          if (isBowlingRow) {
            const overs = strField(r, 'overs') || '0.0';
            const ballsBowled = Math.round(numField(r, 'balls_bowled')) || oversToBalls(overs);
            const runsConceded = Math.round(numField(r, 'runs_conceded', 'bowl_runs'));
            if (ballsBowled > 0 || runsConceded > 0 || rowType === 'bowling') {
              bowling.push({
                player_name: playerName,
                external_player_id: strField(r, 'external_player_id') || undefined,
                bowling_order: Math.round(numField(r, 'bowling_order')) || bowling.length + 1,
                overs: overs === '0.0' && ballsBowled > 0 ? ballsToOvers(ballsBowled) : overs,
                balls_bowled: ballsBowled,
                maidens: Math.round(numField(r, 'maidens')),
                runs_conceded: runsConceded,
                wickets: Math.round(numField(r, 'wickets')),
                economy:
                  numField(r, 'economy') ||
                  (ballsBowled > 0 ? Number((runsConceded / (ballsBowled / 6)).toFixed(2)) : 0),
                wides: Math.round(numField(r, 'wides')),
                no_balls: Math.round(numField(r, 'no_balls')),
                dots: Math.round(numField(r, 'dots')),
              });
            }
          }
        }

        const totalRuns = batting.reduce((s, b) => s + b.runs, 0);
        const totalWickets = batting.filter((b) => !b.did_not_bat && !b.is_not_out).length;
        const totalBalls = bowling.reduce((s, bw) => s + bw.balls_bowled, 0);

        return {
          innings_number: innNum,
          batting_team_name: battingTeam,
          bowling_team_name: bowlingTeam,
          total_runs: totalRuns,
          total_wickets: totalWickets,
          overs: ballsToOvers(totalBalls),
          run_rate: totalBalls > 0 ? Number((totalRuns / (totalBalls / 6)).toFixed(2)) : 0,
          target_runs: null,
          declared: false,
          super_over: false,
          batting,
          bowling,
          extras: { byes: 0, leg_byes: 0, wides: 0, no_balls: 0, penalty: 0, total_extras: 0 },
          fall_of_wickets: [],
          partnerships: [],
          deliveries: [],
        };
      });

    const candidate: NormalizedScorecardPayload = {
      external_match_id: strField(first, 'external_match_id', 'match_id') || `${defaultSource}_${matchKey}_${idx}`,
      data_source: context?.dataSource ?? defaultSource,
      league_id: context?.leagueId ?? null,
      tournament_id: context?.tournamentId ?? null,
      tournament_name: context?.tournamentName || strField(first, 'tournament'),
      season: strField(first, 'season') || context?.defaultSeason || matchDate.slice(0, 4),
      series_name: strField(first, 'series_name', 'series') || context?.defaultSeries || '',
      format,
      match_number: strField(first, 'match_number'),
      title: strField(first, 'match_title', 'title') || `${homeTeam} vs ${awayTeam}`,
      home_team_name: homeTeam,
      away_team_name: awayTeam,
      venue: strField(first, 'venue'),
      match_date: matchDate,
      toss_winner: strField(first, 'toss_winner'),
      toss_decision: strField(first, 'toss_decision'),
      match_result: strField(first, 'match_result', 'result'),
      winning_team: strField(first, 'winning_team', 'winner'),
      player_of_match_name: strField(first, 'player_of_match', 'player_of_match_name'),
      status: normalizeStatus(strField(first, 'status')),
      innings: inningsList,
    };

    payloads.push(normalizedScorecardSchema.parse(candidate) as NormalizedScorecardPayload);
  }

  return payloads;
}

export async function parseSpreadsheetScorecards(
  file: File,
  context?: ParseContext
): Promise<NormalizedScorecardPayload[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv')) {
    const text = await file.text();
    const parsed = Papa.parse<RowRecord>(text, {
      header: true,
      skipEmptyLines: true,
    });
    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new Error(parsed.errors[0]?.message || 'Unable to parse CSV scorecard file');
    }
    return parseWorkbookSheetsToPayloads({ batting: parsed.data }, 'csv', context);
  }

  const buf = await file.arrayBuffer();
  const workbook = XLSX.read(buf, { type: 'array', cellDates: true });
  const sheets: Record<string, RowRecord[]> = {};
  for (const name of workbook.SheetNames) {
    const ws = workbook.Sheets[name];
    sheets[name] = XLSX.utils.sheet_to_json<RowRecord>(ws, { defval: '' });
  }
  return parseWorkbookSheetsToPayloads(sheets, 'excel', context);
}

// ============================================================================
// 3. EXTERNAL PROVIDER ADAPTER (CricAPI / Custom JSON / Authorized ESPN Feed)
// ============================================================================

export function parseProviderScorecardPayload(
  dataSource: MatchDataSource,
  rawPayload: unknown,
  context?: ParseContext
): NormalizedScorecardPayload[] {
  if (!rawPayload || typeof rawPayload !== 'object') {
    throw new Error('Provider returned an empty or invalid JSON payload');
  }

  // If Cricsheet JSON structure directly
  const maybeDoc = rawPayload as Record<string, unknown>;
  if (maybeDoc.info && Array.isArray(maybeDoc.innings)) {
    return parseCricsheetJson(rawPayload, { ...context, dataSource });
  }
  if (Array.isArray(rawPayload)) {
    if (rawPayload.length > 0 && (rawPayload[0] as Record<string, unknown>)?.info) {
      return parseCricsheetJson(rawPayload, { ...context, dataSource });
    }
    return rawPayload.map((item, i) =>
      parseSingleProviderMatch(dataSource, item as Record<string, unknown>, i, context)
    );
  }

  if (Array.isArray(maybeDoc.matches)) {
    return maybeDoc.matches.map((m, i) =>
      parseSingleProviderMatch(dataSource, m as Record<string, unknown>, i, context)
    );
  }

  // CricAPI-like { data: { ... } } or { data: [...] }
  if (maybeDoc.data && typeof maybeDoc.data === 'object') {
    if (Array.isArray(maybeDoc.data)) {
      return maybeDoc.data.map((m, i) =>
        parseSingleProviderMatch(dataSource, m as Record<string, unknown>, i, context)
      );
    }
    return [
      parseSingleProviderMatch(
        dataSource,
        maybeDoc.data as Record<string, unknown>,
        0,
        context
      ),
    ];
  }

  return [parseSingleProviderMatch(dataSource, maybeDoc, 0, context)];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function pickValue(record: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null && record[key] !== '') return record[key];
  }
  return undefined;
}

function pickName(value: unknown): string {
  if (typeof value === 'string') return value;
  const record = asRecord(value);
  return String(pickValue(record, 'name', 'teamName', 'team_name', 'shortName', 'short_name') ?? '');
}

/** Convert the Cricbuzz Scraper's match/scorecard response to the shared provider shape. */
export function parseCricbuzzScraperPayload(
  rawPayload: unknown,
  context?: ParseContext
): NormalizedScorecardPayload[] {
  let root = asRecord(rawPayload);
  if (root.data && typeof root.data === 'object' && !Array.isArray(root.data)) root = asRecord(root.data);
  const header = asRecord(pickValue(root, 'matchHeader', 'match_header', 'header', 'match'));
  const scorecardValue = pickValue(root, 'scoreCard', 'scorecard', 'score_card') ??
    pickValue(header, 'scoreCard', 'scorecard', 'score_card') ??
    pickValue(root, 'innings');
  const scorecardRecord = asRecord(scorecardValue);
  const rawInnings = Array.isArray(scorecardValue)
    ? scorecardValue
    : [scorecardRecord.scoreCard, scorecardRecord.scorecard, scorecardRecord.innings]
        .find(Array.isArray) as unknown[] | undefined;
  if (!rawInnings?.length) {
    throw new Error('Cricbuzz Scraper returned no scorecard innings for this match.');
  }

  const team1 = pickValue(header, 'team1', 'team_1') ?? pickValue(root, 'team1', 'team_1');
  const team2 = pickValue(header, 'team2', 'team_2') ?? pickValue(root, 'team2', 'team_2');
  const toss = asRecord(pickValue(header, 'toss', 'tossResults'));
  const result = asRecord(pickValue(header, 'result'));
  const playersOfMatch = pickValue(header, 'players_of_the_match', 'playersOfTheMatch', 'playerOfTheMatch', 'player_of_match');
  const playerOfMatch = Array.isArray(playersOfMatch) ? playersOfMatch[0] : playersOfMatch;
  const homeTeam = pickName(team1) || String(pickValue(root, 'homeTeam', 'home_team') ?? 'Team A');
  const awayTeam = pickName(team2) || String(pickValue(root, 'awayTeam', 'away_team') ?? 'Team B');
  const normalized = {
    id: pickValue(root, 'id', 'matchId', 'match_id') ?? pickValue(header, 'matchId', 'match_id'),
    name: pickValue(root, 'description', 'name', 'title') ?? pickValue(header, 'description', 'matchDescription', 'match_description'),
    format: pickValue(root, 'format', 'matchType') ?? pickValue(header, 'matchFormat', 'match_format'),
    dateTimeGMT: pickValue(root, 'start_time', 'startTime', 'dateTimeGMT', 'matchDate') ?? pickValue(header, 'start_time', 'startTime', 'matchDate'),
    series: pickName(pickValue(root, 'series', 'seriesName', 'series_name')) ||
      String(pickValue(header, 'seriesName', 'series_name') ?? ''),
    season: pickValue(root, 'season') ?? pickValue(header, 'year', 'season'),
    homeTeam,
    awayTeam,
    venue: pickName(pickValue(root, 'venue', 'ground')) || String(pickValue(header, 'venue', 'venueName') ?? ''),
    status: pickValue(root, 'status', 'result') ?? pickValue(header, 'status', 'result'),
    matchWinner: pickName(pickValue(header, 'winningTeam', 'winning_team', 'matchWinner', 'winner')) ||
      pickName(pickValue(result, 'winning_team', 'winningTeam', 'winner')) ||
      pickName(pickValue(root, 'winningTeam', 'matchWinner', 'winner')),
    playerOfTheMatch: pickName(playerOfMatch) ||
      String(pickValue(root, 'playerOfTheMatch', 'player_of_match') ?? ''),
    tossWinner: pickName(pickValue(toss, 'winner_team', 'winnerTeam', 'winner')) ||
      pickName(pickValue(header, 'tossWinner', 'toss_winner')),
    tossChoice: String(pickValue(toss, 'decision', 'tossChoice', 'toss_decision') ?? ''),
    matchEnded: pickValue(root, 'is_complete', 'matchEnded') ?? pickValue(header, 'is_complete', 'matchEnded') ?? true,
    scorecard: rawInnings.map((value, index) => {
      const inn = asRecord(value);
      const score = asRecord(pickValue(inn, 'score', 'scoreDetails', 'score_details'));
      const battingTeam = pickName(pickValue(inn, 'batTeamName', 'battingTeam', 'batting_team', 'batting_team_name', 'teamName')) ||
        (index % 2 === 0 ? homeTeam : awayTeam);
      const battingRows = (pickValue(inn, 'batting', 'batsman', 'batsmen') as unknown[] | undefined) ?? [];
      const bowlingRows = (pickValue(inn, 'bowling', 'bowler', 'bowlers') as unknown[] | undefined) ?? [];
      const extras = asRecord(pickValue(inn, 'extras'));
      return {
        battingTeam,
        runs: pickValue(inn, 'runs', 'totalRuns') ?? pickValue(score, 'runs', 'run'),
        wickets: pickValue(inn, 'wickets', 'totalWickets') ?? pickValue(score, 'wickets', 'wicket'),
        overs: pickValue(inn, 'overs') ?? pickValue(score, 'overs'),
        batting: battingRows.map((row) => {
          const batter = asRecord(row);
          const batterPlayer = asRecord(pickValue(batter, 'batsman', 'player'));
          const dismissal = pickValue(batter, 'dismissal', 'outDesc', 'out_desc', 'dismissalText');
          const dismissalRecord = asRecord(dismissal);
          const dismissalText = typeof dismissal === 'string'
            ? dismissal
            : String(pickValue(dismissalRecord, 'text', 'description') ?? 'not out');
          return {
            batsman: { id: pickValue(batter, 'id', 'playerId', 'player_id') ?? pickValue(batterPlayer, 'id'), name: pickName(pickValue(batter, 'batsman', 'player')) || String(pickValue(batter, 'name', 'batterName', 'batter_name') ?? '') },
            r: pickValue(batter, 'runs', 'r'), b: pickValue(batter, 'balls', 'ballsFaced', 'b'),
            '4s': pickValue(batter, 'fours', '4s'), '6s': pickValue(batter, 'sixes', '6s'),
            sr: pickValue(batter, 'strikeRate', 'strike_rate', 'sr'),
            dismissal: pickValue(dismissalRecord, 'type', 'kind') ?? dismissalText,
            'dismissal-text': dismissalText,
          };
        }),
        bowling: bowlingRows.map((row) => {
          const bowler = asRecord(row);
          const bowlerPlayer = asRecord(pickValue(bowler, 'bowler', 'player'));
          return {
            bowler: { id: pickValue(bowler, 'id', 'playerId', 'player_id') ?? pickValue(bowlerPlayer, 'id'), name: pickName(pickValue(bowler, 'bowler', 'player')) || String(pickValue(bowler, 'name', 'bowlerName', 'bowler_name') ?? '') },
            o: pickValue(bowler, 'overs', 'o'), m: pickValue(bowler, 'maidens', 'm'),
            r: pickValue(bowler, 'runs', 'runsConceded', 'r'), w: pickValue(bowler, 'wickets', 'w'),
            eco: pickValue(bowler, 'economy', 'eco'), wd: pickValue(bowler, 'wides', 'wd'),
            nb: pickValue(bowler, 'noBalls', 'no_balls', 'noballs', 'nb'),
          };
        }),
        extras: {
          r: pickValue(extras, 'total_extras', 'total', 'r'),
          b: pickValue(extras, 'byes', 'b'),
          lb: pickValue(extras, 'leg_byes', 'legByes', 'lb'),
          wd: pickValue(extras, 'wides', 'wd'),
          nb: pickValue(extras, 'no_balls', 'noBalls', 'nb'),
          p: pickValue(extras, 'penalty', 'penalty_runs', 'p'),
        },
      };
    }),
  };
  const parsed = parseProviderScorecardPayload('cricbuzz_scraper', normalized, context);
  const venueMetadata = pickValue(root, 'venue', 'ground', 'venueInfo', 'venue_info') ??
    pickValue(header, 'venue', 'venueInfo', 'venue_info');
  const seriesMetadata = pickValue(root, 'series', 'seriesName', 'series_name') ??
    pickValue(header, 'series', 'seriesName', 'series_name');
  const tossMetadata = pickValue(root, 'toss', 'tossResults', 'toss_result') ??
    pickValue(header, 'toss', 'tossResults', 'toss_result');
  return parsed.map((scorecard) => ({
    ...scorecard,
    raw_metadata: {
      ...(scorecard.raw_metadata ?? {}),
      cricbuzz_venue: venueMetadata ?? null,
      cricbuzz_series: seriesMetadata ?? null,
      cricbuzz_toss: tossMetadata ?? null,
    },
  }));
}

function parseSingleProviderMatch(
  dataSource: MatchDataSource,
  doc: Record<string, unknown>,
  idx: number,
  context?: ParseContext
): NormalizedScorecardPayload {
  // Already normalized?
  if (
    typeof doc.external_match_id === 'string' &&
    typeof doc.home_team_name === 'string' &&
    Array.isArray(doc.innings)
  ) {
    return normalizedScorecardSchema.parse({
      ...doc,
      data_source: context?.dataSource ?? dataSource,
      league_id: context?.leagueId ?? doc.league_id ?? null,
      tournament_id: context?.tournamentId ?? doc.tournament_id ?? null,
    }) as NormalizedScorecardPayload;
  }

  const teamsArr = Array.isArray(doc.teams)
    ? doc.teams.map((t) =>
        typeof t === 'string'
          ? t
          : String((t as Record<string, unknown>)?.name ?? (t as Record<string, unknown>)?.shortName ?? '')
      )
    : [];

  const homeTeam =
    String(doc.homeTeam ?? doc.home_team ?? teamsArr[0] ?? 'Team A').trim();
  const awayTeam =
    String(doc.awayTeam ?? doc.away_team ?? teamsArr[1] ?? 'Team B').trim();

  const rawInnings = Array.isArray(doc.scorecard)
    ? doc.scorecard
    : Array.isArray(doc.innings)
    ? doc.innings
    : [];

  const innings: NormalizedInningsInput[] = rawInnings.map((innRaw, innIdx) => {
    const inn = innRaw as Record<string, unknown>;
    const battingTeam = String(
      inn.battingTeam ?? inn.inning ?? (innIdx % 2 === 0 ? homeTeam : awayTeam)
    ).replace(/\s+Inning.*$/i, '').trim();
    const bowlingTeam = battingTeam === homeTeam ? awayTeam : homeTeam;

    const rawBat = Array.isArray(inn.batting) ? inn.batting : [];
    const rawBowl = Array.isArray(inn.bowling) ? inn.bowling : [];

    const batting: NormalizedBattingInput[] = rawBat.map((bRaw, bi) => {
      const b = bRaw as Record<string, unknown>;
      const batterObj = (b.batsman as Record<string, unknown>) ?? b;
      const runs = Math.max(0, Math.round(Number(b.r ?? b.runs ?? 0) || 0));
      const balls = Math.max(0, Math.round(Number(b.b ?? b.balls ?? 0) || 0));
      const dismissalText = String(
        b['dismissal-text'] ?? b.dismissal_text ?? b.dismissal ?? 'not out'
      ).trim();
      const isNotOut = dismissalText.toLowerCase().includes('not out');
      return {
        player_name: String(batterObj.name ?? b.player_name ?? `Batter ${bi + 1}`).trim(),
        external_player_id: batterObj.id ? String(batterObj.id) : undefined,
        batting_position: bi + 1,
        dismissal_text: dismissalText,
        dismissal_kind: String(b.dismissal ?? (isNotOut ? 'not out' : 'out')),
        bowler_name: String((b.bowler as Record<string, unknown>)?.name ?? ''),
        fielder_name: String((b.catcher as Record<string, unknown>)?.name ?? ''),
        runs,
        balls,
        fours: Math.max(0, Math.round(Number(b['4s'] ?? b.fours ?? 0) || 0)),
        sixes: Math.max(0, Math.round(Number(b['6s'] ?? b.sixes ?? 0) || 0)),
        strike_rate:
          Number(b.sr ?? b.strike_rate ?? 0) ||
          (balls > 0 ? Number(((runs / balls) * 100).toFixed(2)) : 0),
        is_not_out: isNotOut,
        did_not_bat: false,
      };
    });

    const bowling: NormalizedBowlingInput[] = rawBowl.map((bwRaw, bwi) => {
      const bw = bwRaw as Record<string, unknown>;
      const bowlerObj = (bw.bowler as Record<string, unknown>) ?? bw;
      const overs = String(bw.o ?? bw.overs ?? '0.0').trim();
      const ballsBowled = oversToBalls(overs);
      const runsConceded = Math.max(0, Math.round(Number(bw.r ?? bw.runs ?? 0) || 0));
      return {
        player_name: String(bowlerObj.name ?? bw.player_name ?? `Bowler ${bwi + 1}`).trim(),
        external_player_id: bowlerObj.id ? String(bowlerObj.id) : undefined,
        bowling_order: bwi + 1,
        overs,
        balls_bowled: ballsBowled,
        maidens: Math.max(0, Math.round(Number(bw.m ?? bw.maidens ?? 0) || 0)),
        runs_conceded: runsConceded,
        wickets: Math.max(0, Math.round(Number(bw.w ?? bw.wickets ?? 0) || 0)),
        economy:
          Number(bw.eco ?? bw.economy ?? 0) ||
          (ballsBowled > 0 ? Number((runsConceded / (ballsBowled / 6)).toFixed(2)) : 0),
        wides: Math.max(0, Math.round(Number(bw.wd ?? bw.wides ?? 0) || 0)),
        no_balls: Math.max(0, Math.round(Number(bw.nb ?? bw.no_balls ?? 0) || 0)),
        dots: Math.max(0, Math.round(Number(bw.dots ?? 0) || 0)),
      };
    });

    const extrasObj = (inn.extras as Record<string, unknown>) ?? {};
    const byes = Math.max(0, Math.round(Number(extrasObj.b ?? extrasObj.byes ?? 0) || 0));
    const legByes = Math.max(0, Math.round(Number(extrasObj.lb ?? extrasObj.leg_byes ?? 0) || 0));
    const wides = Math.max(0, Math.round(Number(extrasObj.wd ?? extrasObj.wides ?? 0) || 0));
    const noBalls = Math.max(0, Math.round(Number(extrasObj.nb ?? extrasObj.no_balls ?? 0) || 0));
    const penalty = Math.max(0, Math.round(Number(extrasObj.p ?? extrasObj.penalty ?? 0) || 0));
    const totalExtras =
      Math.max(0, Math.round(Number(extrasObj.r ?? extrasObj.total_extras ?? 0) || 0)) ||
      byes + legByes + wides + noBalls + penalty;

    const totalRuns =
      Math.max(0, Math.round(Number(inn.runs ?? inn.total_runs ?? 0) || 0)) ||
      batting.reduce((s, b) => s + b.runs, 0) + totalExtras;
    const totalWickets =
      Math.max(0, Math.round(Number(inn.wickets ?? inn.total_wickets ?? 0) || 0)) ||
      batting.filter((b) => !b.is_not_out).length;
    const totalBalls = bowling.reduce((s, bw) => s + bw.balls_bowled, 0);

    return {
      innings_number: innIdx + 1,
      batting_team_name: battingTeam,
      bowling_team_name: bowlingTeam,
      total_runs: totalRuns,
      total_wickets: totalWickets,
      overs: String(inn.overs ?? ballsToOvers(totalBalls)),
      run_rate: totalBalls > 0 ? Number((totalRuns / (totalBalls / 6)).toFixed(2)) : 0,
      target_runs: null,
      declared: Boolean(inn.declared),
      super_over: Boolean(inn.super_over),
      batting,
      bowling,
      extras: { byes, leg_byes: legByes, wides, no_balls: noBalls, penalty, total_extras: totalExtras },
      fall_of_wickets: [],
      partnerships: [],
      deliveries: [],
    };
  });

  const matchDate = normalizeDateString(doc.dateTimeGMT ?? doc.date ?? doc.match_date);
  const format = mapMatchTypeToFormat(doc.matchType ?? doc.format, context?.defaultFormat ?? 'T20');

  return normalizedScorecardSchema.parse({
    external_match_id: String(doc.id ?? doc.matchId ?? context?.externalMatchIdHint ?? `${dataSource}_${idx + 1}`),
    data_source: context?.dataSource ?? dataSource,
    league_id: context?.leagueId ?? null,
    tournament_id: context?.tournamentId ?? null,
    tournament_name: context?.tournamentName || String(doc.series ?? doc.tournament ?? ''),
    season: String(doc.season ?? context?.defaultSeason ?? matchDate.slice(0, 4)),
    series_name: String(doc.series ?? context?.defaultSeries ?? ''),
    format,
    match_number: String(doc.matchNumber ?? ''),
    title: String(doc.name ?? doc.title ?? `${homeTeam} vs ${awayTeam}`),
    home_team_name: homeTeam,
    away_team_name: awayTeam,
    venue: String(doc.venue ?? ''),
    match_date: matchDate,
    toss_winner: String(doc.tossWinner ?? ''),
    toss_decision: String(doc.tossChoice ?? ''),
    match_result: String(doc.status ?? doc.result ?? ''),
    winning_team: String(doc.matchWinner ?? doc.winner ?? ''),
    player_of_match_name: String(doc.playerOfTheMatch ?? ''),
    status: normalizeStatus(doc.matchEnded === false ? 'Live' : doc.status),
    innings,
  }) as NormalizedScorecardPayload;
}
