import * as cheerio from 'cheerio';
import { cleanText, parseNullableFloat, parseNullableInt } from '../normalizer.ts';
import { safeFetchText } from '../security.ts';
import type { RawAdapterResult, SourceAdapter } from '../types.ts';

function extractMatchId(url: string): string | null {
  const m = url.match(/(\d{6,})\/(?:full-scorecard|live-cricket-score|match-scorecard)?/i);
  return m ? m[1] : null;
}

function parseExtrasString(raw: string | null): {
  byes: number | null;
  leg_byes: number | null;
  wides: number | null;
  no_balls: number | null;
  penalty_runs: number | null;
} {
  if (!raw) return { byes: null, leg_byes: null, wides: null, no_balls: null, penalty_runs: null };
  const find = (re: RegExp) => {
    const m = raw.match(re);
    return m ? parseNullableInt(m[1]) : null;
  };
  return {
    byes: find(/\bb\s*(\d+)/i),
    leg_byes: find(/\blb\s*(\d+)/i),
    wides: find(/\bw(?:d)?\s*(\d+)/i),
    no_balls: find(/\bnb\s*(\d+)/i),
    penalty_runs: find(/\bp(?:en)?\s*(\d+)/i),
  };
}

function parseNextDataScorecard(nextData: unknown, sourceUrl: string): RawAdapterResult | null {
  const root = nextData as Record<string, unknown>;
  const props = root?.props as Record<string, unknown> | undefined;
  const appData =
    (props?.appPageProps as Record<string, unknown> | undefined)?.data as
      | Record<string, unknown>
      | undefined;
  const pageData = (props?.pageProps as Record<string, unknown> | undefined)?.data as
    | Record<string, unknown>
    | undefined;
  const dataNode = appData ?? pageData;
  if (!dataNode) return null;

  const matchObj = (dataNode.match ?? (dataNode.data as Record<string, unknown> | undefined)?.match) as
    | Record<string, unknown>
    | undefined;
  const contentObj = (dataNode.content ??
    (dataNode.data as Record<string, unknown> | undefined)?.content) as
    | Record<string, unknown>
    | undefined;
  const scorecardObj = contentObj?.scorecard as Record<string, unknown> | undefined;
  const inningsArr = scorecardObj?.innings as Array<Record<string, unknown>> | undefined;

  if (!Array.isArray(inningsArr) || inningsArr.length === 0) return null;

  const teamsArr = (matchObj?.teams as Array<Record<string, unknown>> | undefined) ?? [];
  const t1 = cleanText((teamsArr[0]?.team as Record<string, unknown> | undefined)?.longName ?? (teamsArr[0]?.team as Record<string, unknown> | undefined)?.name);
  const t2 = cleanText((teamsArr[1]?.team as Record<string, unknown> | undefined)?.longName ?? (teamsArr[1]?.team as Record<string, unknown> | undefined)?.name);
  const series = matchObj?.series as Record<string, unknown> | undefined;
  const ground = matchObj?.ground as Record<string, unknown> | undefined;
  const town = ground?.town as Record<string, unknown> | undefined;
  const country = ground?.country as Record<string, unknown> | undefined;

  const builtInnings: RawAdapterResult['innings'] = inningsArr.map((inn, idx) => {
    const team = inn.team as Record<string, unknown> | undefined;
    const teamName = cleanText(team?.longName ?? team?.name);
    const otherTeam = teamName === t1 ? t2 : teamName === t2 ? t1 : null;

    const batRows = (inn.inningBatsmen as Array<Record<string, unknown>> | undefined) ?? [];
    const bowlRows = (inn.inningBowlers as Array<Record<string, unknown>> | undefined) ?? [];
    const fowRows = (inn.inningWickets as Array<Record<string, unknown>> | undefined) ?? [];
    const partRows = (inn.inningPartnerships as Array<Record<string, unknown>> | undefined) ?? [];

    return {
      innings_number: typeof inn.inningNumber === 'number' ? inn.inningNumber : idx + 1,
      team_name: teamName,
      bowling_team: otherTeam,
      total_runs: parseNullableInt(inn.runs),
      wickets: parseNullableInt(inn.wickets),
      overs: cleanText(inn.overs),
      run_rate: parseNullableFloat(inn.runRate),
      target: parseNullableInt(inn.target),
      required_run_rate: parseNullableFloat(inn.requiredRunRate),
      declared: Boolean(inn.isDeclared),
      super_over: Boolean(inn.isSuperOver),
      batting: batRows
        .filter((b) => (b.battedType === 'yes' || typeof b.runs === 'number'))
        .map((b, bIdx) => {
          const player = b.player as Record<string, unknown> | undefined;
          const dText = cleanText((b.dismissalText as Record<string, unknown> | undefined)?.long ?? (b.dismissalText as Record<string, unknown> | undefined)?.commentary ?? b.dismissal);
          return {
            batting_position: bIdx + 1,
            batter_name: cleanText(player?.longName ?? player?.name) ?? 'Unknown',
            dismissal_description: dText,
            runs: parseNullableInt(b.runs),
            balls_faced: parseNullableInt(b.balls),
            fours: parseNullableInt(b.fours),
            sixes: parseNullableInt(b.sixes),
            strike_rate: parseNullableFloat(b.strikerate),
            is_not_out: typeof b.isOut === 'boolean' ? !b.isOut : null,
          };
        }),
      bowling: bowlRows.map((bw, bwIdx) => {
        const player = bw.player as Record<string, unknown> | undefined;
        return {
          bowling_order: bwIdx + 1,
          bowler_name: cleanText(player?.longName ?? player?.name) ?? 'Unknown',
          overs: cleanText(bw.overs),
          maidens: parseNullableInt(bw.maidens),
          runs_conceded: parseNullableInt(bw.conceded),
          wickets: parseNullableInt(bw.wickets),
          economy: parseNullableFloat(bw.economy),
          wides: parseNullableInt(bw.wides),
          no_balls: parseNullableInt(bw.noballs),
        };
      }),
      extras: {
        total_extras: parseNullableInt(inn.extras),
        byes: parseNullableInt(inn.byes),
        leg_byes: parseNullableInt(inn.legbyes),
        wides: parseNullableInt(inn.wides),
        no_balls: parseNullableInt(inn.noballs),
        penalty_runs: parseNullableInt(inn.penalties),
        raw_text: null,
      },
      fall_of_wickets: fowRows.map((f, fIdx) => {
        const player = f.player as Record<string, unknown> | undefined;
        return {
          wicket_number: parseNullableInt(f.fowWicketNum) ?? fIdx + 1,
          batter_name: cleanText(player?.longName ?? player?.name),
          score_at_dismissal:
            f.fowRuns !== undefined && f.fowWicketNum !== undefined
              ? `${f.fowRuns}-${f.fowWicketNum}`
              : null,
          over_of_dismissal: cleanText(f.fowOvers),
        };
      }),
      partnerships: partRows.map((p, pIdx) => {
        const p1 = p.player1 as Record<string, unknown> | undefined;
        const p2 = p.player2 as Record<string, unknown> | undefined;
        return {
          wicket_number: parseNullableInt(p.forWicket) ?? pIdx + 1,
          batter_1: cleanText(p1?.longName ?? p1?.name),
          batter_2: cleanText(p2?.longName ?? p2?.name),
          runs: parseNullableInt(p.runs),
          balls: parseNullableInt(p.balls),
        };
      }),
    };
  });

  return {
    match: {
      match_id: extractMatchId(sourceUrl) ?? (matchObj?.objectId ? String(matchObj.objectId) : undefined),
      source_url: sourceUrl,
      source_name: 'espncricinfo',
      match_title: cleanText(matchObj?.title),
      competition: cleanText(series?.longName ?? series?.name),
      match_format: cleanText(matchObj?.format),
      season: cleanText(series?.season),
      match_date: cleanText(matchObj?.startDate)?.slice(0, 10) ?? null,
      venue: cleanText(ground?.longName ?? ground?.name),
      city: cleanText(town?.name),
      country: cleanText(country?.name),
      toss_winner: null,
      toss_decision: null,
      team_1: t1,
      team_2: t2,
      match_winner: null,
      result_description: cleanText(matchObj?.statusText),
      player_of_match: null,
      umpires: null,
      match_referee: null,
    },
    innings: builtInnings,
    warnings: [],
  };
}

function parseEspnHtmlScorecard(html: string, sourceUrl: string): RawAdapterResult {
  const $ = cheerio.load(html);

  const nextDataRaw = $('script#__NEXT_DATA__').text();
  if (nextDataRaw) {
    try {
      const parsed = parseNextDataScorecard(JSON.parse(nextDataRaw), sourceUrl);
      if (parsed) return parsed;
    } catch {
      // Fall through to HTML table extraction
    }
  }

  const pageTitle = cleanText($('h1').first().text()) ?? cleanText($('title').text());
  const builtInnings: RawAdapterResult['innings'] = [];
  let currentInnings: RawAdapterResult['innings'][number] | null = null;

  $('table').each((_idx, table) => {
    const headers = $(table)
      .find('thead th, tr:first-child th')
      .map((_, th) => $(th).text().trim().toLowerCase())
      .get();
    const headerLine = headers.join(' ');

    const isBatting =
      (headerLine.includes('batting') || headerLine.includes('batter') || headerLine.includes('batsman')) &&
      headerLine.includes('r') &&
      headerLine.includes('b');
    const isBowling =
      headerLine.includes('bowling') ||
      headerLine.includes('bowler') ||
      (headerLine.includes('o') && headerLine.includes('m') && headerLine.includes('w'));

    if (isBatting) {
      const heading = cleanText(
        $(table).closest('div').prevAll('div, h2, h3, h4').first().text()
      );
      currentInnings = {
        innings_number: builtInnings.length + 1,
        team_name: heading ? heading.replace(/\bInnings\b.*$/i, '').trim() : `Innings ${builtInnings.length + 1}`,
        bowling_team: null,
        total_runs: null,
        wickets: null,
        overs: null,
        run_rate: null,
        target: null,
        required_run_rate: null,
        batting: [],
        bowling: [],
        extras: null,
        fall_of_wickets: [],
        partnerships: [],
      };
      builtInnings.push(currentInnings);

      $(table)
        .find('tbody tr')
        .each((_, tr) => {
          const cells = $(tr)
            .find('td')
            .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
            .get();
          if (cells.length < 2) return;
          const label = cells[0].toLowerCase();
          if (label.startsWith('extras')) {
            const extraDetail = cells[1] ?? null;
            const parsedEx = parseExtrasString(extraDetail);
            currentInnings!.extras = {
              total_extras: parseNullableInt(cells[2] ?? cells[1]),
              ...parsedEx,
              raw_text: extraDetail,
            };
            return;
          }
          if (label.startsWith('total')) {
            const totalText = cells[2] ?? cells[1] ?? '';
            const scoreMatch = totalText.match(/(\d+)\s*\/\s*(\d+)/);
            if (scoreMatch) {
              currentInnings!.total_runs = parseNullableInt(scoreMatch[1]);
              currentInnings!.wickets = parseNullableInt(scoreMatch[2]);
            }
            const ovMatch = (cells[1] ?? '').match(/(\d+(?:\.\d+)?)\s*ov/i);
            if (ovMatch) currentInnings!.overs = ovMatch[1];
            return;
          }
          if (cells.length >= 6 && !label.includes('did not bat')) {
            currentInnings!.batting.push({
              batting_position: currentInnings!.batting.length + 1,
              batter_name: cells[0].replace(/†|\(c\)/g, '').trim(),
              dismissal_description: cleanText(cells[1]),
              runs: parseNullableInt(cells[2]),
              balls_faced: parseNullableInt(cells[3]),
              fours: parseNullableInt(cells[5] ?? cells[4]),
              sixes: parseNullableInt(cells[6] ?? cells[5]),
              strike_rate: parseNullableFloat(cells[7] ?? cells[6]),
              is_not_out: cells[1] ? /not out/i.test(cells[1]) : null,
            });
          }
        });
    } else if (isBowling && currentInnings) {
      $(table)
        .find('tbody tr')
        .each((_, tr) => {
          const cells = $(tr)
            .find('td')
            .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
            .get();
          if (cells.length < 5) return;
          currentInnings!.bowling.push({
            bowling_order: currentInnings!.bowling.length + 1,
            bowler_name: cells[0],
            overs: cleanText(cells[1]),
            maidens: parseNullableInt(cells[2]),
            runs_conceded: parseNullableInt(cells[3]),
            wickets: parseNullableInt(cells[4]),
            economy: parseNullableFloat(cells[5]),
            wides: parseNullableInt(cells[9] ?? null),
            no_balls: parseNullableInt(cells[10] ?? null),
          });
        });
    }
  });

  if (builtInnings.length === 0) {
    throw new Error(
      'ESPNcricinfo did not expose readable scorecard tables on this page (it may require JS rendering, an authorized API, or restrict automated fetching). Try Cricsheet JSON for reliable bulk downloads.'
    );
  }

  return {
    match: {
      match_id: extractMatchId(sourceUrl) ?? undefined,
      source_url: sourceUrl,
      source_name: 'espncricinfo',
      match_title: pageTitle,
    },
    innings: builtInnings,
    warnings: [],
  };
}

export const espncricinfoAdapter: SourceAdapter = {
  id: 'espncricinfo',
  info: {
    id: 'espncricinfo',
    label: 'ESPNcricinfo',
    domains: ['espncricinfo.com', 'www.espncricinfo.com', 'cricinfo.com', 'www.cricinfo.com'],
    description: 'Extracts structured JSON or scorecard tables from publicly accessible ESPNcricinfo match pages.',
    notes: 'Subject to site access restrictions; if blocked (HTTP 403) or restricted by robots.txt, save the HTML in your browser and upload it, or use Cricsheet JSON.',
  },
  canHandle(url: URL): boolean {
    const host = url.hostname.toLowerCase();
    return (
      host === 'espncricinfo.com' ||
      host.endsWith('.espncricinfo.com') ||
      host === 'cricinfo.com' ||
      host.endsWith('.cricinfo.com')
    );
  },
  async extractFromUrl(url: URL): Promise<RawAdapterResult> {
    const { text, finalUrl } = await safeFetchText(url, { respectRobots: true });
    return parseEspnHtmlScorecard(text, finalUrl.toString());
  },
  async extractFromContent(content: string, sourceUrl: string): Promise<RawAdapterResult> {
    return parseEspnHtmlScorecard(content, sourceUrl);
  },
};
