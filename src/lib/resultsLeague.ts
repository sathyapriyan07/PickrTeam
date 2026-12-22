import type { CricketMatch } from '../types/database';

export interface MatchLeagueInfo {
  key: string;
  label: string;
  shortCode: string;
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

export function getMatchLeagueInfo(
  m: Pick<CricketMatch, 'league' | 'tournament' | 'series_name'>
): MatchLeagueInfo {
  const leagueCode = m.league?.code?.trim();
  const leagueName = m.league?.name?.trim();
  if (leagueCode || leagueName) {
    const label = leagueName ? stripSeasonYear(leagueName) || leagueName : leagueCode!;
    const shortCode = (leagueCode || label).toUpperCase();
    return {
      key: slugifyLeague(leagueCode || label),
      label,
      shortCode,
    };
  }

  const tCode = m.tournament?.short_code?.trim();
  const tName = m.tournament?.name?.trim();
  if (tCode || tName) {
    const label = tName ? stripSeasonYear(tName) || tName : tCode!;
    const shortCode = (tCode || label).toUpperCase();
    return {
      key: slugifyLeague(tCode || label),
      label,
      shortCode,
    };
  }

  const series = m.series_name?.trim();
  if (series) {
    const label = stripSeasonYear(series) || series;
    return {
      key: slugifyLeague(label),
      label,
      shortCode: label.toUpperCase().slice(0, 8),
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
