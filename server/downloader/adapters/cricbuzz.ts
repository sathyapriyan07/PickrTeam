import * as cheerio from 'cheerio';
import { cleanText, parseNullableFloat, parseNullableInt } from '../normalizer.ts';
import { safeFetchText } from '../security.ts';
import type { RawAdapterResult, SourceAdapter } from '../types.ts';

function extractMatchId(url: string): string | null {
  const m = url.match(/cricket-scores\/(\d+)/i) || url.match(/live-cricket-scorecard\/(\d+)/i);
  return m ? m[1] : null;
}

function parseCricbuzzHtml(html: string, sourceUrl: string): RawAdapterResult {
  const $ = cheerio.load(html);
  const title =
    cleanText($('h1.cb-nav-hdr').text()) ??
    cleanText($('h1').first().text()) ??
    cleanText($('title').text());
  const resultDesc = cleanText($('.cb-scrcrd-status').first().text()) ?? cleanText($('.cb-text-complete').first().text());

  const innings: RawAdapterResult['innings'] = [];

  $('[id^="innings_"]').each((idx, block) => {
    const headerText = cleanText($(block).find('.cb-scrd-hdr-rw').first().text()) ?? '';
    const teamMatch = headerText.match(/^(.*?)\s+Innings\s*(\d+)?(?:\s*-\s*(\d+)\s*(?:\((\d+(?:\.\d+)?)\s*Ov\))?)?/i);
    const teamName = teamMatch ? cleanText(teamMatch[1]) : cleanText(headerText) ?? `Innings ${idx + 1}`;
    const scorePair = headerText.match(/(\d+)\s*-\s*(\d+)\s*\((\d+(?:\.\d+)?)\s*Ov\)/i);

    const batting: RawAdapterResult['innings'][number]['batting'] = [];
    const bowling: RawAdapterResult['innings'][number]['bowling'] = [];
    let extras: RawAdapterResult['innings'][number]['extras'] = null;
    const fowList: RawAdapterResult['innings'][number]['fall_of_wickets'] = [];

    $(block)
      .find('.cb-scrd-itms')
      .each((_, row) => {
        const cols = $(row)
          .children('div')
          .map((__, el) => $(el).text().replace(/\s+/g, ' ').trim())
          .get();

        if (cols.length === 0) return;
        const first = cols[0].toLowerCase();

        if (first === 'extras' && cols.length >= 2) {
          const raw = cols[2] ?? cols[1] ?? '';
          const find = (re: RegExp) => {
            const m = raw.match(re);
            return m ? parseNullableInt(m[1]) : null;
          };
          extras = {
            total_extras: parseNullableInt(cols[1]),
            byes: find(/\bb\s*(\d+)/i),
            leg_byes: find(/\blb\s*(\d+)/i),
            wides: find(/\bw\s*(\d+)/i),
            no_balls: find(/\bnb\s*(\d+)/i),
            penalty_runs: find(/\bp\s*(\d+)/i),
            raw_text: cleanText(raw),
          };
          return;
        }

        if (first === 'total') return;

        // Batting row typically has 7 cells: Batter, Dismissal, R, B, 4s, 6s, SR
        if (cols.length >= 7 && !/^\d+(?:\.\d+)?$/.test(cols[1])) {
          batting.push({
            batting_position: batting.length + 1,
            batter_name: cols[0].replace(/†|\(c\)|\(wk\)/gi, '').trim(),
            dismissal_description: cleanText(cols[1]),
            runs: parseNullableInt(cols[2]),
            balls_faced: parseNullableInt(cols[3]),
            fours: parseNullableInt(cols[4]),
            sixes: parseNullableInt(cols[5]),
            strike_rate: parseNullableFloat(cols[6]),
            is_not_out: cols[1] ? /not out/i.test(cols[1]) : null,
          });
        } else if (cols.length >= 8 && /^\d+(?:\.\d+)?$/.test(cols[1])) {
          // Bowling row typically has 8 cells: Bowler, O, M, R, W, NB, WD, ECO
          bowling.push({
            bowling_order: bowling.length + 1,
            bowler_name: cols[0],
            overs: cleanText(cols[1]),
            maidens: parseNullableInt(cols[2]),
            runs_conceded: parseNullableInt(cols[3]),
            wickets: parseNullableInt(cols[4]),
            no_balls: parseNullableInt(cols[5]),
            wides: parseNullableInt(cols[6]),
            economy: parseNullableFloat(cols[7]),
          });
        }
      });

    // Fall of wickets text block
    const fowText = cleanText($(block).find('.cb-col-rt, .cb-scrd-sub-hdr:contains("Fall of Wickets")').next().text());
    if (fowText) {
      const pattern = /(\d+)-(\d+)\s*\(([^,)]+),\s*([^)]+)\)/g;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(fowText)) !== null) {
        fowList.push({
          wicket_number: parseNullableInt(match[2]),
          batter_name: cleanText(match[3]),
          score_at_dismissal: `${match[1]}-${match[2]}`,
          over_of_dismissal: cleanText(match[4]),
        });
      }
    }

    if (batting.length > 0 || bowling.length > 0) {
      innings.push({
        innings_number: idx + 1,
        team_name: teamName,
        bowling_team: null,
        total_runs: scorePair ? parseNullableInt(scorePair[1]) : null,
        wickets: scorePair ? parseNullableInt(scorePair[2]) : null,
        overs: scorePair ? cleanText(scorePair[3]) : null,
        run_rate: null,
        target: null,
        required_run_rate: null,
        batting,
        bowling,
        extras,
        fall_of_wickets: fowList,
        partnerships: [],
      });
    }
  });

  if (innings.length === 0) {
    throw new Error(
      'No readable Cricbuzz scorecard sections were found. Ensure the URL points to the /live-cricket-scorecard/ page or upload a saved HTML file.'
    );
  }

  let tossWinner: string | null = null;
  let tossDecision: string | null = null;
  let venue: string | null = null;
  let matchDate: string | null = null;
  let umpires: string | null = null;
  let referee: string | null = null;

  $('.cb-mtch-info-itm').each((_, el) => {
    const k = $(el).find('div').first().text().trim().toLowerCase();
    const v = cleanText($(el).find('div').eq(1).text());
    if (!v) return;
    if (k.includes('toss')) {
      const m = v.match(/^(.*?)\s+won the toss and opt(?:ed)? to\s+(bat|bowl|field)/i);
      if (m) {
        tossWinner = cleanText(m[1]);
        tossDecision = m[2].toLowerCase();
      }
    } else if (k.includes('venue')) venue = v;
    else if (k.includes('date')) matchDate = v;
    else if (k.includes('umpires')) umpires = v;
    else if (k.includes('referee')) referee = v;
  });

  return {
    match: {
      match_id: extractMatchId(sourceUrl) ?? undefined,
      source_url: sourceUrl,
      source_name: 'cricbuzz',
      match_title: title,
      match_date: matchDate,
      venue,
      toss_winner: tossWinner,
      toss_decision: tossDecision,
      result_description: resultDesc,
      umpires,
      match_referee: referee,
    },
    innings,
    warnings: [],
  };
}

export const cricbuzzAdapter: SourceAdapter = {
  id: 'cricbuzz',
  info: {
    id: 'cricbuzz',
    label: 'Cricbuzz',
    domains: ['cricbuzz.com', 'www.cricbuzz.com'],
    description: 'Parses public Cricbuzz scorecard HTML pages including innings, batting, bowling, extras, and FOW.',
    notes: 'Use full /live-cricket-scorecard/ URLs. Respects robots.txt and rate limits.',
  },
  canHandle(url: URL): boolean {
    const host = url.hostname.toLowerCase();
    return host === 'cricbuzz.com' || host.endsWith('.cricbuzz.com');
  },
  async extractFromUrl(url: URL): Promise<RawAdapterResult> {
    const { text, finalUrl } = await safeFetchText(url, { respectRobots: true });
    return parseCricbuzzHtml(text, finalUrl.toString());
  },
  async extractFromContent(content: string, sourceUrl: string): Promise<RawAdapterResult> {
    return parseCricbuzzHtml(content, sourceUrl);
  },
};
