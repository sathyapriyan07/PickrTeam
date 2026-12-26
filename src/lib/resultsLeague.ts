import type { CricketMatch } from '../types/database';

export interface MatchLeagueInfo {
  key: string;
  label: string;
  shortCode: string;
  code?: string;
}

function stripSeasonYear(s: string): string {
  return s.replace(/\b\d{4}(?:-\d{2,4})?\b/g, '').replace(/\s+/g, ' ').trim();
}

export function getDisplayCompetitionName(name?: string | null): string {
  const clean = (name ?? '').trim();
  if (clean.toUpperCase() === 'HUND') return 'The 100';
  return clean
    .replace(/\bThe Hundred\b/gi, 'The 100')
    .replace(/\bSyed Mushtaq Ali Trophy\b/gi, 'SMAT');
}

export function isHundredCompetition(
  competition: Pick<CricketMatch, 'league' | 'tournament' | 'series_name'> | string | null | undefined
): boolean {
  if (typeof competition === 'string' || competition == null) {
    return /the\s*(?:hundred|100b?)|\bhund\b/i.test(competition ?? '');
  }
  return [
    competition.league?.code,
    competition.league?.name,
    competition.tournament?.short_code,
    competition.tournament?.name,
    competition.series_name,
  ].some((value) => /the\s*(?:hundred|100b?)|\bhund\b/i.test(value ?? ''));
}

export function getCompetitionDisplayFormat(format: string, competitionName?: string | null): string {
  return isHundredCompetition(competitionName) ? '100B' : format;
}

export function getMatchDisplayFormat(
  match: Pick<CricketMatch, 'format' | 'league' | 'tournament' | 'series_name'>
): string {
  return isHundredCompetition(match) ? '100B' : match.format;
}

function slugifyLeague(s: string): string {
  return (
    stripSeasonYear(s)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'other'
  );
}

function getLeagueCode(code: string | null | undefined, label: string): string {
  const normalizedLabel = label.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (
    /^syed mushtaq ali trophy\b/.test(normalizedLabel) ||
    normalizedLabel === 'smat' ||
    code?.trim().toUpperCase() === 'SMAT'
  ) {
    return 'SMAT';
  }
  if (/^the (?:hundred|100)\b/.test(normalizedLabel) || code?.trim().toUpperCase() === 'HUND') {
    return 'The 100';
  }
  const knownCodes: Record<string, string> = {
    'indian premier league': 'IPL',
    'the hundred': 'The 100',
    'sa20 league': 'SA20',
    sa20: 'SA20',
    'major league cricket': 'MLC',
    'big bash league': 'BBL',
    'caribbean premier league': 'CPL',
    'pakistan super league': 'PSL',
    'bangladesh premier league': 'BPL',
    'women s premier league': 'WPL',
    'lanka premier league': 'LPL',
    'international league t20': 'ILT20',
  };

  if (knownCodes[normalizedLabel]) return knownCodes[normalizedLabel];

  const explicitCode = code?.trim();
  return explicitCode ? explicitCode.toUpperCase() : label.toUpperCase().slice(0, 8);
}

export function getMatchLeagueInfo(
  m: Pick<CricketMatch, 'league' | 'tournament' | 'series_name'>
): MatchLeagueInfo {
  const leagueCode = m.league?.code?.trim();
  const leagueName = m.league?.name?.trim();
  if (leagueCode || leagueName) {
    const rawLabel = leagueName ? stripSeasonYear(leagueName) || leagueName : leagueCode!;
    const label = getDisplayCompetitionName(rawLabel);
    const shortCode = getLeagueCode(leagueCode, label);
    return {
      key: slugifyLeague(leagueCode || label),
      label,
      shortCode,
      code: leagueCode || undefined,
    };
  }

  const tCode = m.tournament?.short_code?.trim();
  const tName = m.tournament?.name?.trim();
  if (tCode || tName) {
    const rawLabel = tName ? stripSeasonYear(tName) || tName : tCode!;
    const label = getDisplayCompetitionName(rawLabel);
    const shortCode = getLeagueCode(tCode, label);
    return {
      key: slugifyLeague(tCode || label),
      label,
      shortCode,
      code: tCode || undefined,
    };
  }

  const series = m.series_name?.trim();
  if (series) {
    const label = getDisplayCompetitionName(stripSeasonYear(series) || series);
    return {
      key: slugifyLeague(label),
      label,
      shortCode: getLeagueCode(null, label),
    };
  }

  return {
    key: 'other',
    label: 'Other Matches',
    shortCode: 'OTHER',
  };
}

export function buildResultsUrl(
  year: string | null | undefined,
  leagueKey?: string | null
): string {
  if (!year || year === 'Unknown') return '/results';
  const base = `/results/${encodeURIComponent(year)}`;
  if (!leagueKey) return base;
  return `${base}?league=${encodeURIComponent(leagueKey)}`;
}
