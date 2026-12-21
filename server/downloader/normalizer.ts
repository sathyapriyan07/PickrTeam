import crypto from 'node:crypto';
import type {
  BattingRecord,
  BowlingRecord,
  ExtractedScorecard,
  ExtractionValidation,
  ExtraRecord,
  FallOfWicketRecord,
  InningsRecord,
  MatchRecord,
  PartnershipRecord,
  PlayerRecord,
  RawAdapterResult,
  TeamRecord,
} from './types.ts';

export function cleanText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).replace(/\s+/g, ' ').trim();
  if (!s || s === '-' || s === '—' || s === 'N/A' || s === 'null') return null;
  return s;
}

export function parseNullableInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.trunc(value) : null;
  const cleaned = String(value).replace(/[^0-9-]/g, '');
  if (!cleaned) return null;
  const num = parseInt(cleaned, 10);
  return Number.isNaN(num) ? null : num;
}

export function parseNullableFloat(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? Number(value.toFixed(2)) : null;
  const cleaned = String(value).replace(/[^0-9.-]/g, '');
  if (!cleaned) return null;
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? null : Number(num.toFixed(2));
}

export function oversToDecimal(overs: string | null): number | null {
  if (!overs) return null;
  const match = overs.trim().match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) return null;
  const whole = parseInt(match[1], 10);
  const balls = match[2] ? parseInt(match[2], 10) : 0;
  if (Number.isNaN(whole) || Number.isNaN(balls) || balls > 5) return null;
  return whole + balls / 6;
}

export function generateStableMatchId(sourceName: string, sourceUrl: string, rawId?: string | null): string {
  if (rawId && cleanText(rawId)) {
    const safe = String(rawId)
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 64);
    return `${sourceName}_${safe}`;
  }
  const hash = crypto.createHash('sha256').update(sourceUrl).digest('hex').slice(0, 12);
  return `${sourceName}_${hash}`;
}

export function slugId(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'unknown'
  );
}

export function normalizeScorecard(raw: RawAdapterResult): ExtractedScorecard {
  const matchId = generateStableMatchId(
    raw.match.source_name,
    raw.match.source_url,
    raw.match.match_id ?? null
  );

  const match: MatchRecord = {
    match_id: matchId,
    source_url: raw.match.source_url,
    source_name: raw.match.source_name,
    match_title: cleanText(raw.match.match_title),
    competition: cleanText(raw.match.competition),
    match_format: cleanText(raw.match.match_format),
    season: cleanText(raw.match.season),
    match_date: cleanText(raw.match.match_date),
    venue: cleanText(raw.match.venue),
    city: cleanText(raw.match.city),
    country: cleanText(raw.match.country),
    toss_winner: cleanText(raw.match.toss_winner),
    toss_decision: cleanText(raw.match.toss_decision),
    team_1: cleanText(raw.match.team_1),
    team_2: cleanText(raw.match.team_2),
    match_winner: cleanText(raw.match.match_winner),
    result_description: cleanText(raw.match.result_description),
    player_of_match: cleanText(raw.match.player_of_match),
    umpires: cleanText(raw.match.umpires),
    match_referee: cleanText(raw.match.match_referee),
  };

  const teamsMap = new Map<string, TeamRecord>();
  const playersMap = new Map<string, PlayerRecord>();
  const registerTeam = (name: string | null) => {
    if (!name) return;
    const key = name.toLowerCase();
    if (!teamsMap.has(key)) {
      teamsMap.set(key, {
        team_id: `${matchId}_team_${slugId(name)}`,
        match_id: matchId,
        name,
        short_name: null,
      });
    }
  };
  const registerPlayer = (name: string | null, teamName: string | null) => {
    if (!name) return;
    const key = `${(teamName ?? '').toLowerCase()}::${name.toLowerCase()}`;
    if (!playersMap.has(key)) {
      playersMap.set(key, {
        player_id: `${matchId}_player_${slugId(name)}`,
        match_id: matchId,
        name,
        team_name: teamName,
      });
    }
  };

  registerTeam(match.team_1);
  registerTeam(match.team_2);

  const innings: InningsRecord[] = [];
  const batting: BattingRecord[] = [];
  const bowling: BowlingRecord[] = [];
  const extras: ExtraRecord[] = [];
  const fall_of_wickets: FallOfWicketRecord[] = [];
  const partnerships: PartnershipRecord[] = [];

  const sortedInnings = [...raw.innings].sort((a, b) => a.innings_number - b.innings_number);

  for (const inn of sortedInnings) {
    const inningsId = `${matchId}_inn_${inn.innings_number}`;
    const teamName = cleanText(inn.team_name);
    const bowlingTeam = cleanText(inn.bowling_team);
    registerTeam(teamName);
    registerTeam(bowlingTeam);

    const oversStr = cleanText(inn.overs);
    const decOvers = oversToDecimal(oversStr);
    const totalRuns = inn.total_runs !== null && inn.total_runs !== undefined ? Math.trunc(inn.total_runs) : null;
    const runRate =
      inn.run_rate !== null && inn.run_rate !== undefined
        ? Number(inn.run_rate.toFixed(2))
        : totalRuns !== null && decOvers && decOvers > 0
        ? Number((totalRuns / decOvers).toFixed(2))
        : null;

    innings.push({
      innings_id: inningsId,
      match_id: matchId,
      innings_number: inn.innings_number,
      team_name: teamName,
      bowling_team: bowlingTeam,
      total_runs: totalRuns,
      wickets: inn.wickets !== null && inn.wickets !== undefined ? Math.trunc(inn.wickets) : null,
      overs: oversStr,
      run_rate: runRate,
      target: inn.target !== null && inn.target !== undefined ? Math.trunc(inn.target) : null,
      required_run_rate:
        inn.required_run_rate !== null && inn.required_run_rate !== undefined
          ? Number(inn.required_run_rate.toFixed(2))
          : null,
      declared: Boolean(inn.declared),
      super_over: Boolean(inn.super_over),
    });

    const seenBatters = new Set<string>();
    for (const b of inn.batting) {
      const bName = cleanText(b.batter_name);
      if (!bName) continue;
      const dedupKey = `${b.batting_position}:${bName.toLowerCase()}`;
      if (seenBatters.has(dedupKey)) continue;
      seenBatters.add(dedupKey);
      registerPlayer(bName, teamName);

      const dismissal = cleanText(b.dismissal_description);
      const inferredNotOut =
        b.is_not_out !== null
          ? b.is_not_out
          : dismissal
          ? /not out|retired hurt/i.test(dismissal)
          : null;

      batting.push({
        match_id: matchId,
        innings_id: inningsId,
        innings_number: inn.innings_number,
        batting_position: b.batting_position,
        batter_name: bName,
        dismissal_description: dismissal,
        runs: b.runs,
        balls_faced: b.balls_faced,
        fours: b.fours,
        sixes: b.sixes,
        strike_rate:
          b.strike_rate !== null && b.strike_rate !== undefined
            ? Number(b.strike_rate.toFixed(2))
            : b.runs !== null && b.balls_faced !== null && b.balls_faced > 0
            ? Number(((b.runs / b.balls_faced) * 100).toFixed(2))
            : null,
        is_not_out: inferredNotOut,
      });
    }

    const seenBowlers = new Set<string>();
    for (const bw of inn.bowling) {
      const bwName = cleanText(bw.bowler_name);
      if (!bwName) continue;
      const dedupKey = `${bw.bowling_order}:${bwName.toLowerCase()}`;
      if (seenBowlers.has(dedupKey)) continue;
      seenBowlers.add(dedupKey);
      registerPlayer(bwName, bowlingTeam);

      const bwOvers = cleanText(bw.overs);
      const bwDecOvers = oversToDecimal(bwOvers);

      bowling.push({
        match_id: matchId,
        innings_id: inningsId,
        innings_number: inn.innings_number,
        bowling_order: bw.bowling_order,
        bowler_name: bwName,
        overs: bwOvers,
        maidens: bw.maidens,
        runs_conceded: bw.runs_conceded,
        wickets: bw.wickets,
        economy:
          bw.economy !== null && bw.economy !== undefined
            ? Number(bw.economy.toFixed(2))
            : bw.runs_conceded !== null && bwDecOvers && bwDecOvers > 0
            ? Number((bw.runs_conceded / bwDecOvers).toFixed(2))
            : null,
        wides: bw.wides,
        no_balls: bw.no_balls,
      });
    }

    if (inn.extras) {
      extras.push({
        match_id: matchId,
        innings_id: inningsId,
        innings_number: inn.innings_number,
        total_extras: inn.extras.total_extras,
        byes: inn.extras.byes,
        leg_byes: inn.extras.leg_byes,
        wides: inn.extras.wides,
        no_balls: inn.extras.no_balls,
        penalty_runs: inn.extras.penalty_runs,
        raw_text: cleanText(inn.extras.raw_text),
      });
    }

    for (const fow of inn.fall_of_wickets) {
      fall_of_wickets.push({
        match_id: matchId,
        innings_id: inningsId,
        innings_number: inn.innings_number,
        wicket_number: fow.wicket_number,
        batter_name: cleanText(fow.batter_name),
        score_at_dismissal: cleanText(fow.score_at_dismissal),
        over_of_dismissal: cleanText(fow.over_of_dismissal),
      });
    }

    for (const p of inn.partnerships) {
      partnerships.push({
        match_id: matchId,
        innings_id: inningsId,
        innings_number: inn.innings_number,
        wicket_number: p.wicket_number,
        batter_1: cleanText(p.batter_1),
        batter_2: cleanText(p.batter_2),
        runs: p.runs,
        balls: p.balls,
      });
    }
  }

  // Derive team_1 / team_2 if missing but innings have team names
  if (!match.team_1 && innings[0]?.team_name) match.team_1 = innings[0].team_name;
  if (!match.team_2 && innings[1]?.team_name) match.team_2 = innings[1].team_name;
  if (!match.team_2 && innings[0]?.bowling_team) match.team_2 = innings[0].bowling_team;
  if (!match.match_title && match.team_1 && match.team_2) {
    match.match_title = `${match.team_1} vs ${match.team_2}`;
  }

  // Build transparent field validation report
  const checkFields: Array<[string, boolean]> = [
    ['match_title', Boolean(match.match_title)],
    ['competition', Boolean(match.competition)],
    ['match_format', Boolean(match.match_format)],
    ['match_date', Boolean(match.match_date)],
    ['venue', Boolean(match.venue)],
    ['city', Boolean(match.city)],
    ['country', Boolean(match.country)],
    ['toss_winner', Boolean(match.toss_winner)],
    ['toss_decision', Boolean(match.toss_decision)],
    ['team_1', Boolean(match.team_1)],
    ['team_2', Boolean(match.team_2)],
    ['match_winner', Boolean(match.match_winner)],
    ['result_description', Boolean(match.result_description)],
    ['player_of_match', Boolean(match.player_of_match)],
    ['umpires', Boolean(match.umpires)],
    ['match_referee', Boolean(match.match_referee)],
    ['batting_scorecard', batting.length > 0],
    ['bowling_scorecard', bowling.length > 0],
    ['extras', extras.length > 0],
    ['fall_of_wickets', fall_of_wickets.length > 0],
    ['partnerships', partnerships.length > 0],
  ];

  const extracted_fields = checkFields.filter(([, ok]) => ok).map(([k]) => k);
  const missing_fields = checkFields.filter(([, ok]) => !ok).map(([k]) => k);
  const warnings = [...(raw.warnings ?? [])];

  let status: ExtractionValidation['status'] = 'complete';
  if (innings.length === 0 || (batting.length === 0 && bowling.length === 0)) {
    status = 'failed';
    warnings.push('No batting or bowling scorecard rows could be extracted from this source.');
  } else if (batting.length === 0 || bowling.length === 0 || !match.team_1 || !match.team_2) {
    status = 'partial';
    warnings.push('Some core scorecard sections were unavailable or incomplete on the source page.');
  } else if (missing_fields.length > 8) {
    status = 'partial';
  }

  return {
    match,
    teams: [...teamsMap.values()],
    players: [...playersMap.values()],
    innings,
    batting,
    bowling,
    extras,
    fall_of_wickets,
    partnerships,
    validation: {
      status,
      extracted_fields,
      missing_fields,
      warnings,
      innings_count: innings.length,
      batting_rows: batting.length,
      bowling_rows: bowling.length,
    },
    extracted_at: new Date().toISOString(),
  };
}
