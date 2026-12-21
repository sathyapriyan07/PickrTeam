import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { sanitizeCsvCell, sanitizeExcelSheetName, sanitizeFilename } from './security.ts';
import type { ExtractedScorecard } from './types.ts';

export type CsvDatasetKey =
  | 'matches'
  | 'batting'
  | 'bowling'
  | 'innings'
  | 'extras'
  | 'fall_of_wickets'
  | 'partnerships';

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF14281D' },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  bold: true,
  color: { argb: 'FFE7F8EE' },
  size: 10,
  name: 'Calibri',
};

const CELL_FONT: Partial<ExcelJS.Font> = {
  size: 10,
  name: 'Calibri',
  color: { argb: 'FF111827' },
};

function styleWorksheet(ws: ExcelJS.Worksheet, hasHeader = true): void {
  if (!hasHeader || ws.rowCount === 0) return;

  const headerRow = ws.getRow(1);
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: false };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FF16A34A' } },
    };
  });

  // Freeze header row
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  // Apply AutoFilter across header row
  if (ws.columnCount > 0) {
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: ws.rowCount, column: ws.columnCount },
    };
  }

  // Body row styling & auto-fit widths
  for (let c = 1; c <= ws.columnCount; c++) {
    const col = ws.getColumn(c);
    let maxLen = 10;
    col.eachCell({ includeEmpty: false }, (cell, rowNum) => {
      if (rowNum > 1) {
        cell.font = CELL_FONT;
        if (typeof cell.value === 'number') {
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
          if (!Number.isInteger(cell.value)) {
            cell.numFmt = '0.00';
          }
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        }
      }
      const len = cell.value !== null && cell.value !== undefined ? String(cell.value).length : 0;
      if (len > maxLen) maxLen = len;
    });
    col.width = Math.min(48, maxLen + 3);
  }
}

function addTableSheet(
  wb: ExcelJS.Workbook,
  rawName: string,
  usedNames: Set<string>,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): ExcelJS.Worksheet {
  const sheetName = sanitizeExcelSheetName(rawName, usedNames);
  const ws = wb.addWorksheet(sheetName);
  ws.addRow(headers);
  for (const r of rows) {
    ws.addRow(
      r.map((val) => {
        if (val === undefined || val === null) return null;
        if (typeof val === 'boolean') return val ? 'Yes' : 'No';
        return val;
      })
    );
  }
  styleWorksheet(ws);
  return ws;
}

function buildMatchInfoRows(sc: ExtractedScorecard): Array<[string, string | number | null]> {
  const m = sc.match;
  return [
    ['Match ID', m.match_id],
    ['Match Title', m.match_title],
    ['Source', m.source_name],
    ['Source URL', m.source_url],
    ['Competition / Tournament', m.competition],
    ['Format', m.match_format],
    ['Season', m.season],
    ['Match Date', m.match_date],
    ['Venue', m.venue],
    ['City', m.city],
    ['Country', m.country],
    ['Team 1', m.team_1],
    ['Team 2', m.team_2],
    ['Toss Winner', m.toss_winner],
    ['Toss Decision', m.toss_decision],
    ['Match Winner', m.match_winner],
    ['Result Description', m.result_description],
    ['Player of the Match', m.player_of_match],
    ['Umpires', m.umpires],
    ['Match Referee', m.match_referee],
    ['Validation Status', sc.validation.status],
    ['Extracted Fields', sc.validation.extracted_fields.join(', ')],
    ['Missing Fields', sc.validation.missing_fields.join(', ')],
    ['Warnings', sc.validation.warnings.join(' | ') || null],
    ['Extracted At', sc.extracted_at],
  ];
}

export async function generateSingleMatchXlsxBuffer(sc: ExtractedScorecard): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Cricket Scorecard Downloader';
  wb.created = new Date();
  const used = new Set<string>();

  // 1. Match Info
  addTableSheet(wb, 'Match Info', used, ['Field', 'Value'], buildMatchInfoRows(sc));

  // Dynamic Innings Batting & Bowling sheets (handles 1, 2, 3, 4+ innings!)
  for (const inn of sc.innings) {
    const batRows = sc.batting.filter((b) => b.innings_id === inn.innings_id);
    addTableSheet(
      wb,
      `Innings ${inn.innings_number} Batting`,
      used,
      [
        'Match ID',
        'Innings',
        'Pos',
        'Batter',
        'Dismissal',
        'Runs',
        'Balls',
        '4s',
        '6s',
        'Strike Rate',
        'Not Out',
      ],
      batRows.map((b) => [
        b.match_id,
        b.innings_number,
        b.batting_position,
        b.batter_name,
        b.dismissal_description,
        b.runs,
        b.balls_faced,
        b.fours,
        b.sixes,
        b.strike_rate,
        b.is_not_out,
      ])
    );

    const bowlRows = sc.bowling.filter((bw) => bw.innings_id === inn.innings_id);
    addTableSheet(
      wb,
      `Innings ${inn.innings_number} Bowling`,
      used,
      [
        'Match ID',
        'Innings',
        'Order',
        'Bowler',
        'Overs',
        'Maidens',
        'Runs',
        'Wickets',
        'Economy',
        'Wides',
        'No-Balls',
      ],
      bowlRows.map((bw) => [
        bw.match_id,
        bw.innings_number,
        bw.bowling_order,
        bw.bowler_name,
        bw.overs,
        bw.maidens,
        bw.runs_conceded,
        bw.wickets,
        bw.economy,
        bw.wides,
        bw.no_balls,
      ])
    );
  }

  // Extras
  addTableSheet(
    wb,
    'Extras',
    used,
    ['Match ID', 'Innings', 'Total Extras', 'Byes', 'Leg Byes', 'Wides', 'No-Balls', 'Penalty', 'Details'],
    sc.extras.map((e) => [
      e.match_id,
      e.innings_number,
      e.total_extras,
      e.byes,
      e.leg_byes,
      e.wides,
      e.no_balls,
      e.penalty_runs,
      e.raw_text,
    ])
  );

  // Fall of Wickets
  addTableSheet(
    wb,
    'Fall of Wickets',
    used,
    ['Match ID', 'Innings', 'Wicket', 'Batter', 'Score', 'Over'],
    sc.fall_of_wickets.map((f) => [
      f.match_id,
      f.innings_number,
      f.wicket_number,
      f.batter_name,
      f.score_at_dismissal,
      f.over_of_dismissal,
    ])
  );

  // Partnerships
  addTableSheet(
    wb,
    'Partnerships',
    used,
    ['Match ID', 'Innings', 'Wicket', 'Batter 1', 'Batter 2', 'Runs', 'Balls'],
    sc.partnerships.map((p) => [
      p.match_id,
      p.innings_number,
      p.wicket_number,
      p.batter_1,
      p.batter_2,
      p.runs,
      p.balls,
    ])
  );

  // Match Summary
  addTableSheet(
    wb,
    'Match Summary',
    used,
    [
      'Match ID',
      'Innings',
      'Batting Team',
      'Bowling Team',
      'Total Runs',
      'Wickets',
      'Overs',
      'Run Rate',
      'Target',
      'Required RR',
      'Declared',
      'Super Over',
    ],
    sc.innings.map((inn) => [
      inn.match_id,
      inn.innings_number,
      inn.team_name,
      inn.bowling_team,
      inn.total_runs,
      inn.wickets,
      inn.overs,
      inn.run_rate,
      inn.target,
      inn.required_run_rate,
      inn.declared,
      inn.super_over,
    ])
  );

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}

export async function generateBulkXlsxBuffer(
  scorecards: ExtractedScorecard[],
  mode: 'combined' | 'separate_sheets' = 'combined'
): Promise<Buffer> {
  if (scorecards.length === 1 && mode === 'combined') {
    return generateSingleMatchXlsxBuffer(scorecards[0]);
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Cricket Scorecard Downloader';
  wb.created = new Date();
  const used = new Set<string>();

  // Master Match Index sheet
  addTableSheet(
    wb,
    'Match Index',
    used,
    [
      'Match ID',
      'Title',
      'Source',
      'Format',
      'Competition',
      'Season',
      'Date',
      'Team 1',
      'Team 2',
      'Winner',
      'Result',
      'Venue',
      'City',
      'Country',
      'Toss Winner',
      'Toss Decision',
      'Player of Match',
      'Umpires',
      'Referee',
      'Innings',
      'Status',
      'Source URL',
    ],
    scorecards.map((sc) => [
      sc.match.match_id,
      sc.match.match_title,
      sc.match.source_name,
      sc.match.match_format,
      sc.match.competition,
      sc.match.season,
      sc.match.match_date,
      sc.match.team_1,
      sc.match.team_2,
      sc.match.match_winner,
      sc.match.result_description,
      sc.match.venue,
      sc.match.city,
      sc.match.country,
      sc.match.toss_winner,
      sc.match.toss_decision,
      sc.match.player_of_match,
      sc.match.umpires,
      sc.match.match_referee,
      sc.innings.length,
      sc.validation.status,
      sc.match.source_url,
    ])
  );

  if (mode === 'separate_sheets') {
    scorecards.forEach((sc, idx) => {
      const label = `M${idx + 1} ${sc.match.team_1 ?? 'T1'} v ${sc.match.team_2 ?? 'T2'}`;
      const rows: Array<Array<string | number | boolean | null>> = [];
      for (const inn of sc.innings) {
        rows.push([
          `INNINGS ${inn.innings_number}: ${inn.team_name ?? 'Unknown'}`,
          `${inn.total_runs ?? ''}/${inn.wickets ?? ''}`,
          `${inn.overs ?? ''} ov`,
          '',
          '',
          '',
          '',
          '',
        ]);
        rows.push(['Batter', 'Dismissal', 'R', 'B', '4s', '6s', 'SR', 'Not Out']);
        for (const b of sc.batting.filter((x) => x.innings_id === inn.innings_id)) {
          rows.push([
            b.batter_name,
            b.dismissal_description,
            b.runs,
            b.balls_faced,
            b.fours,
            b.sixes,
            b.strike_rate,
            b.is_not_out,
          ]);
        }
        rows.push(['Bowler', 'O', 'M', 'R', 'W', 'Econ', 'WD', 'NB']);
        for (const bw of sc.bowling.filter((x) => x.innings_id === inn.innings_id)) {
          rows.push([
            bw.bowler_name,
            bw.overs,
            bw.maidens,
            bw.runs_conceded,
            bw.wickets,
            bw.economy,
            bw.wides,
            bw.no_balls,
          ]);
        }
        rows.push(['', '', '', '', '', '', '', '']);
      }
      addTableSheet(wb, label, used, ['Col 1', 'Col 2', 'Col 3', 'Col 4', 'Col 5', 'Col 6', 'Col 7', 'Col 8'], rows);
    });
  } else {
    addTableSheet(
      wb,
      'Innings',
      used,
      ['Match ID', 'Innings ID', 'Innings #', 'Batting Team', 'Bowling Team', 'Runs', 'Wickets', 'Overs', 'Run Rate', 'Target', 'Req RR', 'Declared', 'Super Over'],
      scorecards.flatMap((sc) =>
        sc.innings.map((i) => [
          i.match_id,
          i.innings_id,
          i.innings_number,
          i.team_name,
          i.bowling_team,
          i.total_runs,
          i.wickets,
          i.overs,
          i.run_rate,
          i.target,
          i.required_run_rate,
          i.declared,
          i.super_over,
        ])
      )
    );

    addTableSheet(
      wb,
      'Batting',
      used,
      ['Match ID', 'Innings ID', 'Innings #', 'Pos', 'Batter', 'Dismissal', 'Runs', 'Balls', '4s', '6s', 'Strike Rate', 'Not Out'],
      scorecards.flatMap((sc) =>
        sc.batting.map((b) => [
          b.match_id,
          b.innings_id,
          b.innings_number,
          b.batting_position,
          b.batter_name,
          b.dismissal_description,
          b.runs,
          b.balls_faced,
          b.fours,
          b.sixes,
          b.strike_rate,
          b.is_not_out,
        ])
      )
    );

    addTableSheet(
      wb,
      'Bowling',
      used,
      ['Match ID', 'Innings ID', 'Innings #', 'Order', 'Bowler', 'Overs', 'Maidens', 'Runs', 'Wickets', 'Economy', 'Wides', 'No-Balls'],
      scorecards.flatMap((sc) =>
        sc.bowling.map((bw) => [
          bw.match_id,
          bw.innings_id,
          bw.innings_number,
          bw.bowling_order,
          bw.bowler_name,
          bw.overs,
          bw.maidens,
          bw.runs_conceded,
          bw.wickets,
          bw.economy,
          bw.wides,
          bw.no_balls,
        ])
      )
    );

    addTableSheet(
      wb,
      'Extras',
      used,
      ['Match ID', 'Innings ID', 'Innings #', 'Total Extras', 'Byes', 'Leg Byes', 'Wides', 'No-Balls', 'Penalty', 'Details'],
      scorecards.flatMap((sc) =>
        sc.extras.map((e) => [
          e.match_id,
          e.innings_id,
          e.innings_number,
          e.total_extras,
          e.byes,
          e.leg_byes,
          e.wides,
          e.no_balls,
          e.penalty_runs,
          e.raw_text,
        ])
      )
    );

    addTableSheet(
      wb,
      'Fall of Wickets',
      used,
      ['Match ID', 'Innings ID', 'Innings #', 'Wicket', 'Batter', 'Score', 'Over'],
      scorecards.flatMap((sc) =>
        sc.fall_of_wickets.map((f) => [
          f.match_id,
          f.innings_id,
          f.innings_number,
          f.wicket_number,
          f.batter_name,
          f.score_at_dismissal,
          f.over_of_dismissal,
        ])
      )
    );

    addTableSheet(
      wb,
      'Partnerships',
      used,
      ['Match ID', 'Innings ID', 'Innings #', 'Wicket', 'Batter 1', 'Batter 2', 'Runs', 'Balls'],
      scorecards.flatMap((sc) =>
        sc.partnerships.map((p) => [
          p.match_id,
          p.innings_id,
          p.innings_number,
          p.wicket_number,
          p.batter_1,
          p.batter_2,
          p.runs,
          p.balls,
        ])
      )
    );
  }

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}

export async function generatePerMatchXlsxZipBuffer(
  scorecards: ExtractedScorecard[]
): Promise<Buffer> {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const sc of scorecards) {
    const buf = await generateSingleMatchXlsxBuffer(sc);
    const base = sanitizeFilename(
      `${sc.match.match_date ?? 'match'}_${sc.match.match_title ?? sc.match.match_id}`
    );
    let fileName = `${base}.xlsx`;
    let n = 2;
    while (usedNames.has(fileName.toLowerCase())) {
      fileName = `${base}_${n}.xlsx`;
      n++;
    }
    usedNames.add(fileName.toLowerCase());
    zip.file(fileName, buf);
  }

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const escape = (val: unknown) => {
    const safe = sanitizeCsvCell(val);
    if (safe.includes(',') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };
  const lines = [headers.map(escape).join(',')];
  for (const row of rows) {
    lines.push(row.map(escape).join(','));
  }
  return lines.join('\r\n');
}

export function generateCsvDataset(scorecards: ExtractedScorecard[], dataset: CsvDatasetKey): string {
  switch (dataset) {
    case 'matches':
      return toCsv(
        [
          'match_id', 'source_name', 'source_url', 'match_title', 'competition',
          'match_format', 'season', 'match_date', 'venue', 'city', 'country',
          'toss_winner', 'toss_decision', 'team_1', 'team_2', 'match_winner',
          'result_description', 'player_of_match', 'umpires', 'match_referee',
          'validation_status',
        ],
        scorecards.map(({ match: m, validation }) => [
          m.match_id, m.source_name, m.source_url, m.match_title, m.competition,
          m.match_format, m.season, m.match_date, m.venue, m.city, m.country,
          m.toss_winner, m.toss_decision, m.team_1, m.team_2, m.match_winner,
          m.result_description, m.player_of_match, m.umpires, m.match_referee,
          validation.status,
        ])
      );
    case 'innings':
      return toCsv(
        [
          'match_id', 'innings_id', 'innings_number', 'team_name', 'bowling_team',
          'total_runs', 'wickets', 'overs', 'run_rate', 'target', 'required_run_rate',
          'declared', 'super_over',
        ],
        scorecards.flatMap((sc) =>
          sc.innings.map((i) => [
            i.match_id, i.innings_id, i.innings_number, i.team_name, i.bowling_team,
            i.total_runs, i.wickets, i.overs, i.run_rate, i.target, i.required_run_rate,
            i.declared, i.super_over,
          ])
        )
      );
    case 'batting':
      return toCsv(
        [
          'match_id', 'innings_id', 'innings_number', 'batting_position',
          'batter_name', 'dismissal_description', 'runs', 'balls_faced',
          'fours', 'sixes', 'strike_rate', 'is_not_out',
        ],
        scorecards.flatMap((sc) =>
          sc.batting.map((b) => [
            b.match_id, b.innings_id, b.innings_number, b.batting_position,
            b.batter_name, b.dismissal_description, b.runs, b.balls_faced,
            b.fours, b.sixes, b.strike_rate, b.is_not_out,
          ])
        )
      );
    case 'bowling':
      return toCsv(
        [
          'match_id', 'innings_id', 'innings_number', 'bowling_order',
          'bowler_name', 'overs', 'maidens', 'runs_conceded', 'wickets',
          'economy', 'wides', 'no_balls',
        ],
        scorecards.flatMap((sc) =>
          sc.bowling.map((bw) => [
            bw.match_id, bw.innings_id, bw.innings_number, bw.bowling_order,
            bw.bowler_name, bw.overs, bw.maidens, bw.runs_conceded, bw.wickets,
            bw.economy, bw.wides, bw.no_balls,
          ])
        )
      );
    case 'extras':
      return toCsv(
        [
          'match_id', 'innings_id', 'innings_number', 'total_extras',
          'byes', 'leg_byes', 'wides', 'no_balls', 'penalty_runs', 'raw_text',
        ],
        scorecards.flatMap((sc) =>
          sc.extras.map((e) => [
            e.match_id, e.innings_id, e.innings_number, e.total_extras,
            e.byes, e.leg_byes, e.wides, e.no_balls, e.penalty_runs, e.raw_text,
          ])
        )
      );
    case 'fall_of_wickets':
      return toCsv(
        [
          'match_id', 'innings_id', 'innings_number', 'wicket_number',
          'batter_name', 'score_at_dismissal', 'over_of_dismissal',
        ],
        scorecards.flatMap((sc) =>
          sc.fall_of_wickets.map((f) => [
            f.match_id, f.innings_id, f.innings_number, f.wicket_number,
            f.batter_name, f.score_at_dismissal, f.over_of_dismissal,
          ])
        )
      );
    case 'partnerships':
      return toCsv(
        [
          'match_id', 'innings_id', 'innings_number', 'wicket_number',
          'batter_1', 'batter_2', 'runs', 'balls',
        ],
        scorecards.flatMap((sc) =>
          sc.partnerships.map((p) => [
            p.match_id, p.innings_id, p.innings_number, p.wicket_number,
            p.batter_1, p.batter_2, p.runs, p.balls,
          ])
        )
      );
  }
}

export const ALL_CSV_DATASETS: CsvDatasetKey[] = [
  'matches',
  'batting',
  'bowling',
  'innings',
  'extras',
  'fall_of_wickets',
  'partnerships',
];

export async function generateCsvZipBuffer(
  scorecards: ExtractedScorecard[],
  datasets: CsvDatasetKey[] = ALL_CSV_DATASETS
): Promise<Buffer> {
  const zip = new JSZip();
  for (const key of datasets) {
    zip.file(`${key}.csv`, generateCsvDataset(scorecards, key));
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
