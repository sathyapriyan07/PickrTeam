import * as cheerio from 'cheerio';
import { cleanText, parseNullableFloat, parseNullableInt } from '../normalizer.ts';
import { safeFetchText } from '../security.ts';
import type { RawAdapterResult, SourceAdapter } from '../types.ts';

function parseGenericHtmlScorecard(html: string, sourceUrl: string): RawAdapterResult {
  const $ = cheerio.load(html);

  let jsonLdTitle: string | null = null;
  let jsonLdDate: string | null = null;
  let jsonLdVenue: string | null = null;
  let jsonLdCity: string | null = null;
  let jsonLdCountry: string | null = null;

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).text()) as Record<string, unknown>;
      const type = String(parsed['@type'] ?? '').toLowerCase();
      if (type.includes('sportsevent') || type.includes('event')) {
        jsonLdTitle = jsonLdTitle ?? cleanText(parsed.name);
        jsonLdDate = jsonLdDate ?? cleanText(parsed.startDate)?.slice(0, 10) ?? null;
        const loc = parsed.location as Record<string, unknown> | undefined;
        if (loc) {
          jsonLdVenue = jsonLdVenue ?? cleanText(loc.name);
          const addr = loc.address as Record<string, unknown> | undefined;
          if (addr) {
            jsonLdCity = jsonLdCity ?? cleanText(addr.addressLocality);
            jsonLdCountry = jsonLdCountry ?? cleanText(addr.addressCountry);
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  const pageTitle =
    jsonLdTitle ??
    cleanText($('meta[property="og:title"]').attr('content')) ??
    cleanText($('h1').first().text()) ??
    cleanText($('title').text());

  const innings: RawAdapterResult['innings'] = [];
  let activeInnings: RawAdapterResult['innings'][number] | null = null;

  $('table').each((_, table) => {
    const headerCells = $(table)
      .find('thead tr th, tr:first-child th')
      .map((__, th) => $(th).text().replace(/\s+/g, ' ').trim().toLowerCase())
      .get();
    if (headerCells.length < 4) return;

    const findCol = (patterns: RegExp[]) =>
      headerCells.findIndex((h) => patterns.some((re) => re.test(h)));

    const batNameIdx = findCol([/^batter$/, /^batsman$/, /^batting$/, /^player$/, /^name$/]);
    const runsIdx = findCol([/^r$/, /^runs$/]);
    const ballsIdx = findCol([/^b$/, /^bf$/, /^balls$/]);
    const foursIdx = findCol([/^4s$/, /^fours$/]);
    const sixesIdx = findCol([/^6s$/, /^sixes$/]);
    const srIdx = findCol([/^sr$/, /strike\s*rate/]);
    const dismissalIdx = findCol([/dismissal/, /^how out$/, /^out$/, /^status$/]);

    const bowlNameIdx = findCol([/^bowler$/, /^bowling$/]);
    const oversIdx = findCol([/^o$/, /^ov$/, /^overs$/]);
    const maidensIdx = findCol([/^m$/, /^mdns$/, /^maidens$/]);
    const wktsIdx = findCol([/^w$/, /^wkts$/, /^wickets$/]);
    const econIdx = findCol([/^econ$/, /^eco$/, /economy/]);
    const widesIdx = findCol([/^wd$/, /^wides$/]);
    const nbIdx = findCol([/^nb$/, /no\s*balls?/]);

    const isBattingTable = batNameIdx !== -1 && runsIdx !== -1 && ballsIdx !== -1;
    const isBowlingTable = bowlNameIdx !== -1 && oversIdx !== -1 && wktsIdx !== -1;

    if (isBattingTable) {
      const heading = cleanText($(table).prevAll('h1, h2, h3, h4, caption').first().text());
      activeInnings = {
        innings_number: innings.length + 1,
        team_name: heading ?? `Innings ${innings.length + 1}`,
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
      innings.push(activeInnings);

      $(table)
        .find('tbody tr')
        .each((__, tr) => {
          const cells = $(tr)
            .find('td')
            .map((___, td) => $(td).text().replace(/\s+/g, ' ').trim())
            .get();
          if (cells.length < 3) return;
          const name = cleanText(cells[batNameIdx]);
          if (!name) return;
          const lower = name.toLowerCase();
          if (lower.startsWith('extras')) {
            activeInnings!.extras = {
              total_extras: parseNullableInt(cells[runsIdx] ?? cells[1]),
              byes: null,
              leg_byes: null,
              wides: null,
              no_balls: null,
              penalty_runs: null,
              raw_text: cleanText(cells[1]),
            };
            return;
          }
          if (lower.startsWith('total') || lower.includes('did not bat')) return;

          const dismissalText = dismissalIdx !== -1 ? cleanText(cells[dismissalIdx]) : null;
          activeInnings!.batting.push({
            batting_position: activeInnings!.batting.length + 1,
            batter_name: name,
            dismissal_description: dismissalText,
            runs: parseNullableInt(cells[runsIdx]),
            balls_faced: parseNullableInt(cells[ballsIdx]),
            fours: foursIdx !== -1 ? parseNullableInt(cells[foursIdx]) : null,
            sixes: sixesIdx !== -1 ? parseNullableInt(cells[sixesIdx]) : null,
            strike_rate: srIdx !== -1 ? parseNullableFloat(cells[srIdx]) : null,
            is_not_out: dismissalText ? /not out/i.test(dismissalText) : null,
          });
        });
    } else if (isBowlingTable) {
      if (!activeInnings) {
        activeInnings = {
          innings_number: innings.length + 1,
          team_name: `Innings ${innings.length + 1}`,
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
        innings.push(activeInnings);
      }

      $(table)
        .find('tbody tr')
        .each((__, tr) => {
          const cells = $(tr)
            .find('td')
            .map((___, td) => $(td).text().replace(/\s+/g, ' ').trim())
            .get();
          if (cells.length < 4) return;
          const name = cleanText(cells[bowlNameIdx]);
          if (!name) return;

          activeInnings!.bowling.push({
            bowling_order: activeInnings!.bowling.length + 1,
            bowler_name: name,
            overs: cleanText(cells[oversIdx]),
            maidens: maidensIdx !== -1 ? parseNullableInt(cells[maidensIdx]) : null,
            runs_conceded: runsIdx !== -1 ? parseNullableInt(cells[runsIdx]) : null,
            wickets: parseNullableInt(cells[wktsIdx]),
            economy: econIdx !== -1 ? parseNullableFloat(cells[econIdx]) : null,
            wides: widesIdx !== -1 ? parseNullableInt(cells[widesIdx]) : null,
            no_balls: nbIdx !== -1 ? parseNullableInt(cells[nbIdx]) : null,
          });
        });
    }
  });

  if (innings.length === 0) {
    throw new Error(
      'No compatible cricket batting or bowling HTML tables were detected on this page.'
    );
  }

  return {
    match: {
      source_url: sourceUrl,
      source_name: 'generic_html',
      match_title: pageTitle,
      match_date: jsonLdDate,
      venue: jsonLdVenue,
      city: jsonLdCity,
      country: jsonLdCountry,
    },
    innings,
    warnings: ['Extracted using Generic HTML adapter; verify optional metadata fields.'],
  };
}

export const genericHtmlAdapter: SourceAdapter = {
  id: 'generic_html',
  info: {
    id: 'generic_html',
    label: 'Generic HTML',
    domains: ['*'],
    description: 'Heuristic HTML scorecard table extractor for compatible public cricket pages.',
    notes: 'Matches standard Batting (R/B/4s/6s/SR) and Bowling (O/M/R/W/Econ) table headers and JSON-LD SportsEvent metadata.',
  },
  canHandle(): boolean {
    return true;
  },
  async extractFromUrl(url: URL): Promise<RawAdapterResult> {
    const { text, finalUrl } = await safeFetchText(url, { respectRobots: true });
    return parseGenericHtmlScorecard(text, finalUrl.toString());
  },
  async extractFromContent(content: string, sourceUrl: string): Promise<RawAdapterResult> {
    return parseGenericHtmlScorecard(content, sourceUrl);
  },
};
