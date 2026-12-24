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
  const knownCodes: Record<string, string> = {
    'indian premier league': 'IPL',
    'the hundred': 'HUND',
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
    const label = leagueName ? stripSeasonYear(leagueName) || leagueName : leagueCode!;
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
    const label = tName ? stripSeasonYear(tName) || tName : tCode!;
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
    const label = stripSeasonYear(series) || series;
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
