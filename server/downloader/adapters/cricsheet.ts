import { cleanText } from '../normalizer.ts';
import { safeFetchText } from '../security.ts';
import type { RawAdapterResult, SourceAdapter } from '../types.ts';

interface CricsheetDelivery {
  batter?: string;
  bowler?: string;
  non_striker?: string;
  runs?: { batter?: number; extras?: number; total?: number };
  extras?: {
    byes?: number;
    legbyes?: number;
    wides?: number;
    noballs?: number;
    penalty?: number;
  };
  wickets?: Array<{
    kind?: string;
    player_out?: string;
    fielders?: Array<{ name?: string }>;
  }>;
}

interface CricsheetInnings {
  team?: string;
  super_over?: boolean;
  declared?: boolean;
  target?: { runs?: number; overs?: number };
  overs?: Array<{ over?: number; deliveries?: CricsheetDelivery[] }>;
}

interface CricsheetPayload {
  meta?: { data_version?: string; created?: string };
  info?: {
    match_type?: string;
    match_type_number?: number;
    season?: string | number;
    dates?: string[];
    city?: string;
    venue?: string;
    event?: { name?: string; match_number?: number | string };
    teams?: string[];
    toss?: { winner?: string; decision?: string };
    outcome?: {
      winner?: string;
      result?: string;
      by?: { runs?: number; wickets?: number; innings?: number };
      method?: string;
    };
    player_of_match?: string[];
    officials?: {
      umpires?: string[];
      match_referees?: string[];
    };
  };
  innings?: CricsheetInnings[];
}

function ballsToOvers(balls: number): string {
  const whole = Math.floor(balls / 6);
  const rem = balls % 6;
  return `${whole}.${rem}`;
}

function parseCricsheetMatchId(url: string): string | null {
  const m = url.match(/(\d{4,})\.json/i) || url.match(/matches\/(\d{4,})/i);
  return m ? m[1] : null;
}

function formatOutcome(info?: CricsheetPayload['info']): string | null {
  const out = info?.outcome;
  if (!out) return null;
  if (out.winner) {
    if (out.by?.runs) return `${out.winner} won by ${out.by.runs} runs${out.method ? ` (${out.method})` : ''}`;
    if (out.by?.wickets) return `${out.winner} won by ${out.by.wickets} wickets${out.method ? ` (${out.method})` : ''}`;
    if (out.by?.innings) return `${out.winner} won by an innings`;
    return `${out.winner} won`;
  }
  if (out.result) return out.result;
  return null;
}

function parseCricsheetJson(payload: CricsheetPayload, sourceUrl: string): RawAdapterResult {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.innings)) {
    throw new Error('The JSON payload is not a valid Cricsheet match file (missing "innings" array).');
  }

  const info = payload.info ?? {};
  const teams = Array.isArray(info.teams) ? info.teams : [];
  const team1 = teams[0] ?? null;
  const team2 = teams[1] ?? null;
  const competition = info.event?.name ?? null;
  const matchNum = info.event?.match_number ?? info.match_type_number ?? null;
  const matchDate = Array.isArray(info.dates) && info.dates.length > 0 ? info.dates[0] : null;

  const builtInnings: RawAdapterResult['innings'] = [];

  payload.innings.forEach((inn, idx) => {
    const batTeam = cleanText(inn.team);
    const bowlTeam =
      batTeam && team1 && team2
        ? batTeam === team1
          ? team2
          : team1
        : null;

    let totalRuns = 0;
    let totalWickets = 0;
    let legalBalls = 0;
    let byes = 0;
    let legByes = 0;
    let wides = 0;
    let noBalls = 0;
    let penalty = 0;

    interface BatAgg {
      position: number;
      name: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      dismissal: string | null;
      isNotOut: boolean;
    }
    interface BowlAgg {
      order: number;
      name: string;
      legalBalls: number;
      runs: number;
      wickets: number;
      maidens: number;
      wides: number;
      noBalls: number;
    }

    const batters = new Map<string, BatAgg>();
    const bowlers = new Map<string, BowlAgg>();
    const ensureBatter = (name: string) => {
      let b = batters.get(name);
      if (!b) {
        b = {
          position: batters.size + 1,
          name,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          dismissal: null,
          isNotOut: true,
        };
        batters.set(name, b);
      }
      return b;
    };
    const ensureBowler = (name: string) => {
      let bw = bowlers.get(name);
      if (!bw) {
        bw = {
          order: bowlers.size + 1,
          name,
          legalBalls: 0,
          runs: 0,
          wickets: 0,
          maidens: 0,
          wides: 0,
          noBalls: 0,
        };
        bowlers.set(name, bw);
      }
      return bw;
    };

    const fowList: RawAdapterResult['innings'][number]['fall_of_wickets'] = [];
    const partnershipsList: RawAdapterResult['innings'][number]['partnerships'] = [];

    let pRuns = 0;
    let pBalls = 0;
    let pBatter1: string | null = null;
    let pBatter2: string | null = null;
    let pWicketIdx = 1;

    const NON_BOWLER_WICKETS = new Set([
      'run out',
      'retired hurt',
      'retired out',
      'obstructing the field',
      'timed out',
      'handled the ball',
    ]);

    for (const overObj of inn.overs ?? []) {
      const overNum = typeof overObj.over === 'number' ? overObj.over : 0;
      const deliveries = Array.isArray(overObj.deliveries) ? overObj.deliveries : [];
      let overLegalBall = 0;
      const overRunsByBowler = new Map<string, { runs: number; legal: number }>();

      for (const del of deliveries) {
        const batterName = cleanText(del.batter);
        const nonStriker = cleanText(del.non_striker);
        const bowlerName = cleanText(del.bowler);
        const rBatter = Number(del.runs?.batter ?? 0);
        const rExtras = Number(del.runs?.extras ?? 0);
        const rTotal = Number(del.runs?.total ?? rBatter + rExtras);
        const ex = del.extras ?? {};
        const dWides = Number(ex.wides ?? 0);
        const dNoBalls = Number(ex.noballs ?? 0);
        const dByes = Number(ex.byes ?? 0);
        const dLegByes = Number(ex.legbyes ?? 0);
        const dPenalty = Number(ex.penalty ?? 0);

        const isWide = dWides > 0;
        const isNoBall = dNoBalls > 0;
        const isLegal = !isWide && !isNoBall;

        totalRuns += rTotal;
        byes += dByes;
        legByes += dLegByes;
        wides += dWides;
        noBalls += dNoBalls;
        penalty += dPenalty;

        if (isLegal) {
          legalBalls++;
          overLegalBall++;
        }

        if (batterName) {
          const b = ensureBatter(batterName);
          if (nonStriker) ensureBatter(nonStriker);
          b.runs += rBatter;
          if (!isWide) {
            b.balls += 1;
            pBalls += 1;
          }
          if (rBatter === 4) b.fours += 1;
          if (rBatter === 6) b.sixes += 1;

          if (!pBatter1) pBatter1 = batterName;
          else if (!pBatter2 && batterName !== pBatter1) pBatter2 = batterName;
          if (!pBatter2 && nonStriker && nonStriker !== pBatter1) pBatter2 = nonStriker;
        }
        pRuns += rTotal;

        if (bowlerName) {
          const bw = ensureBowler(bowlerName);
          const bowlerConceded = rBatter + dWides + dNoBalls;
          bw.runs += bowlerConceded;
          bw.wides += dWides;
          bw.noBalls += dNoBalls;
          if (isLegal) bw.legalBalls += 1;

          const ovStat = overRunsByBowler.get(bowlerName) ?? { runs: 0, legal: 0 };
          ovStat.runs += bowlerConceded;
          if (isLegal) ovStat.legal += 1;
          overRunsByBowler.set(bowlerName, ovStat);
        }

        if (Array.isArray(del.wickets) && del.wickets.length > 0) {
          for (const wk of del.wickets) {
            const outName = cleanText(wk.player_out) ?? batterName;
            const kind = cleanText(wk.kind)?.toLowerCase() ?? 'out';
            const fielder = cleanText(wk.fielders?.[0]?.name);

            if (kind !== 'retired hurt') {
              totalWickets += 1;
            }

            if (outName) {
              const outAgg = ensureBatter(outName);
              outAgg.isNotOut = kind === 'retired hurt';
              let desc = kind;
              if (kind === 'caught' && fielder && bowlerName) desc = `c ${fielder} b ${bowlerName}`;
              else if (kind === 'caught and bowled' && bowlerName) desc = `c & b ${bowlerName}`;
              else if (kind === 'bowled' && bowlerName) desc = `b ${bowlerName}`;
              else if (kind === 'lbw' && bowlerName) desc = `lbw b ${bowlerName}`;
              else if (kind === 'stumped' && fielder && bowlerName) desc = `st ${fielder} b ${bowlerName}`;
              else if (kind === 'run out') desc = fielder ? `run out (${fielder})` : 'run out';
              else if (kind === 'hit wicket' && bowlerName) desc = `hit wicket b ${bowlerName}`;
              outAgg.dismissal = desc;
            }

            if (bowlerName && !NON_BOWLER_WICKETS.has(kind)) {
              const bw = ensureBowler(bowlerName);
              bw.wickets += 1;
            }

            if (kind !== 'retired hurt') {
              fowList.push({
                wicket_number: totalWickets,
                batter_name: outName,
                score_at_dismissal: `${totalRuns}-${totalWickets}`,
                over_of_dismissal: `${overNum}.${overLegalBall}`,
              });
              partnershipsList.push({
                wicket_number: pWicketIdx,
                batter_1: pBatter1,
                batter_2: pBatter2,
                runs: pRuns,
                balls: pBalls,
              });
              pWicketIdx += 1;
              pRuns = 0;
              pBalls = 0;
              const remaining =
                outName === pBatter1 ? pBatter2 : outName === pBatter2 ? pBatter1 : pBatter1;
              pBatter1 = remaining;
              pBatter2 = null;
            }
          }
        }
      }

      for (const [bwName, st] of overRunsByBowler.entries()) {
        if (st.legal === 6 && st.runs === 0) {
          ensureBowler(bwName).maidens += 1;
        }
      }
    }

    // Flush unbroken partnership
    if (pBatter1 && (pRuns > 0 || pBalls > 0)) {
      partnershipsList.push({
        wicket_number: pWicketIdx,
        batter_1: pBatter1,
        batter_2: pBatter2,
        runs: pRuns,
        balls: pBalls,
      });
    }

    const totalExtras = byes + legByes + wides + noBalls + penalty;

    builtInnings.push({
      innings_number: idx + 1,
      team_name: batTeam,
      bowling_team: bowlTeam,
      total_runs: totalRuns,
      wickets: totalWickets,
      overs: ballsToOvers(legalBalls),
      run_rate: legalBalls > 0 ? Number(((totalRuns / legalBalls) * 6).toFixed(2)) : null,
      target: typeof inn.target?.runs === 'number' ? inn.target.runs : null,
      required_run_rate: null,
      declared: Boolean(inn.declared),
      super_over: Boolean(inn.super_over),
      batting: [...batters.values()].map((b) => ({
        batting_position: b.position,
        batter_name: b.name,
        dismissal_description: b.dismissal ?? (b.isNotOut ? 'not out' : null),
        runs: b.runs,
        balls_faced: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strike_rate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(2)) : null,
        is_not_out: b.isNotOut,
      })),
      bowling: [...bowlers.values()].map((bw) => ({
        bowling_order: bw.order,
        bowler_name: bw.name,
        overs: ballsToOvers(bw.legalBalls),
        maidens: bw.maidens,
        runs_conceded: bw.runs,
        wickets: bw.wickets,
        economy: bw.legalBalls > 0 ? Number(((bw.runs / bw.legalBalls) * 6).toFixed(2)) : null,
        wides: bw.wides,
        no_balls: bw.noBalls,
      })),
      extras: {
        total_extras: totalExtras,
        byes,
        leg_byes: legByes,
        wides,
        no_balls: noBalls,
        penalty_runs: penalty,
        raw_text: `b ${byes}, lb ${legByes}, w ${wides}, nb ${noBalls}, p ${penalty}`,
      },
      fall_of_wickets: fowList,
      partnerships: partnershipsList,
    });
  });

  const title =
    team1 && team2
      ? `${team1} vs ${team2}${matchNum ? `, Match ${matchNum}` : ''}`
      : competition;

  return {
    match: {
      match_id: parseCricsheetMatchId(sourceUrl) ?? undefined,
      source_url: sourceUrl,
      source_name: 'cricsheet',
      match_title: title,
      competition,
      match_format: cleanText(info.match_type),
      season: info.season !== undefined ? String(info.season) : null,
      match_date: matchDate,
      venue: cleanText(info.venue),
      city: cleanText(info.city),
      country: null,
      toss_winner: cleanText(info.toss?.winner),
      toss_decision: cleanText(info.toss?.decision),
      team_1: team1,
      team_2: team2,
      match_winner: cleanText(info.outcome?.winner),
      result_description: formatOutcome(info),
      player_of_match:
        Array.isArray(info.player_of_match) && info.player_of_match.length > 0
          ? info.player_of_match.join(', ')
          : null,
      umpires:
        Array.isArray(info.officials?.umpires) && info.officials.umpires.length > 0
          ? info.officials.umpires.join(', ')
          : null,
      match_referee:
        Array.isArray(info.officials?.match_referees) && info.officials.match_referees.length > 0
          ? info.officials.match_referees.join(', ')
          : null,
    },
    innings: builtInnings,
    warnings: [],
  };
}

export const cricsheetAdapter: SourceAdapter = {
  id: 'cricsheet',
  info: {
    id: 'cricsheet',
    label: 'Cricsheet',
    domains: ['cricsheet.org'],
    description: 'Open ball-by-ball JSON match files with full batting, bowling, extras, FOW, and partnerships.',
    notes: 'Direct JSON match URLs (.json) or uploaded Cricsheet JSON files work reliably without API keys.',
  },
  canHandle(url: URL): boolean {
    const host = url.hostname.toLowerCase();
    return host.includes('cricsheet.org') || url.pathname.toLowerCase().endsWith('.json');
  },
  async extractFromUrl(url: URL): Promise<RawAdapterResult> {
    if (url.pathname.toLowerCase().endsWith('.zip')) {
      throw new Error(
        'Bulk ZIP archives cannot be parsed as a single match URL. Download the ZIP from Cricsheet and upload individual .json files instead.'
      );
    }
    const { text, finalUrl } = await safeFetchText(url, {
      accept: 'application/json,text/plain;q=0.9',
      respectRobots: true,
    });
    let json: CricsheetPayload;
    try {
      json = JSON.parse(text) as CricsheetPayload;
    } catch {
      throw new Error(
        'The Cricsheet URL did not return valid JSON. Provide a direct match .json file URL or upload a Cricsheet JSON file.'
      );
    }
    return parseCricsheetJson(json, finalUrl.toString());
  },
  async extractFromContent(content: string, sourceUrl: string): Promise<RawAdapterResult> {
    let json: CricsheetPayload;
    try {
      json = JSON.parse(content) as CricsheetPayload;
    } catch {
      throw new Error('Uploaded file is not valid JSON.');
    }
    return parseCricsheetJson(json, sourceUrl);
  },
};
