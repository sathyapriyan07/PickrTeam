import { Link } from 'react-router-dom';
import { sanitizeUrl } from '../lib/constants';
import type { CricketMatch, MatchInnings } from '../types/database';

export interface MatchCardTeamMeta {
  logoUrl?: string | null;
  shortCode?: string | null;
  colorHex?: string | null;
}

function normalizeTeamName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

const FALLBACK_TEAM_COLORS: Record<string, string> = {
  'adelaide strikers': '#0086C3',
  'brisbane heat': '#00A6B2',
  'hobart hurricanes': '#5B2C91',
  'melbourne renegades': '#D71920',
  'melbourne stars': '#00A651',
  'perth scorchers': '#F5A623',
  'sydney sixers': '#E5007D',
  'sydney thunder': '#A6CE39',
};

function findTeamInnings(
  match: CricketMatch,
  teamName: string,
  relatedTeamName?: string
): MatchInnings | undefined {
  const teamNames = new Set(
    [teamName, relatedTeamName]
      .filter((name): name is string => Boolean(name))
      .map((name) => normalizeTeamName(name))
  );
  return [...(match.innings ?? [])]
    .filter((innings) => !innings.super_over)
    .sort((a, b) => a.innings_number - b.innings_number)
    .find((innings) => teamNames.has(normalizeTeamName(innings.batting_team_name)));
}

function findRelatedTeamByName(match: CricketMatch, name: string) {
  const key = normalizeTeamName(name);
  if (!key) return null;
  return [
    match.home_team,
    match.away_team,
    match.home_tournament_team,
    match.away_tournament_team,
  ].find(
    (team) =>
      team &&
      [team.name, team.short_code].some(
        (candidate) => normalizeTeamName(candidate) === key
      )
  ) ?? null;
}

function matchWinnerIsSide(match: CricketMatch, side: 'home' | 'away'): boolean {
  const winner = normalizeTeamName(match.winning_team);
  if (!winner) return false;
  const name = side === 'home' ? match.home_team_name : match.away_team_name;
  const team = side === 'home' ? match.home_team : match.away_team;
  const meta = side === 'home' ? match.home_tournament_team : match.away_tournament_team;
  return [name, team?.name ?? '', team?.short_code ?? '', meta?.name ?? '', meta?.short_code ?? '']
    .some((candidate) => normalizeTeamName(candidate) === winner);
}

function dateParts(matchDate: string) {
  if (!matchDate) return { weekday: 'TBD', day: '--', month: '' };
  const date = new Date(`${matchDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return { weekday: 'TBD', day: '--', month: '' };
  return {
    weekday: date.toLocaleDateString('en-US', { weekday: 'short' }),
    day: date.toLocaleDateString('en-US', { day: 'numeric' }),
    month: date.toLocaleDateString('en-US', { month: 'short' }),
  };
}

function TeamRow({
  name,
  innings,
  meta,
  isWinner,
}: {
  name: string;
  innings?: MatchInnings;
  meta: MatchCardTeamMeta;
  isWinner: boolean;
}) {
  const logoUrl = sanitizeUrl(meta.logoUrl);
  const teamColor = meta.colorHex || FALLBACK_TEAM_COLORS[normalizeTeamName(name)] || '#6B7280';
  const score = innings ? `${innings.total_runs}/${innings.total_wickets}` : '—';

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div className="flex h-8 w-9 shrink-0 items-center justify-center">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain"
          />
        ) : (
          <span
            className="grid h-7 w-7 place-items-center rounded-sm text-[9px] font-bold text-white"
            style={{ backgroundColor: teamColor }}
          >
            {(meta.shortCode || name.slice(0, 3)).slice(0, 3).toUpperCase()}
          </span>
        )}
      </div>
      <span
        title={name}
        className={`min-w-0 flex-1 truncate text-xs leading-tight ${isWinner ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'}`}
      >
        {name}
      </span>
      <span className={`shrink-0 text-sm leading-none tabular-nums ${isWinner ? 'font-semibold text-primary' : 'font-medium text-foreground'}`}>
        {score}
      </span>
    </div>
  );
}

export function MatchResultCard({
  match,
  homeTeamMeta,
  awayTeamMeta,
}: {
  match: CricketMatch;
  homeTeamMeta?: MatchCardTeamMeta;
  awayTeamMeta?: MatchCardTeamMeta;
}) {
  const homeName = match.home_team_name || match.home_team?.name || 'Home';
  const awayName = match.away_team_name || match.away_team?.name || 'Away';
  const homeLinkedTeam = findRelatedTeamByName(match, homeName);
  const awayLinkedTeam = findRelatedTeamByName(match, awayName);
  const homeMeta = {
    logoUrl: homeTeamMeta?.logoUrl ?? homeLinkedTeam?.logo_url,
    shortCode: homeTeamMeta?.shortCode ?? homeLinkedTeam?.short_code,
    colorHex: homeTeamMeta?.colorHex ?? homeLinkedTeam?.color_hex,
  };
  const awayMeta = {
    logoUrl: awayTeamMeta?.logoUrl ?? awayLinkedTeam?.logo_url,
    shortCode: awayTeamMeta?.shortCode ?? awayLinkedTeam?.short_code,
    colorHex: awayTeamMeta?.colorHex ?? awayLinkedTeam?.color_hex,
  };
  const homeInnings = findTeamInnings(match, homeName, match.home_team?.name);
  const awayInnings = findTeamInnings(match, awayName, match.away_team?.name);
  const completed = match.status === 'Completed';
  const stageSource = `${match.match_number} ${match.title}`;
  const stageMatch = stageSource.match(/\b(final|eliminator|qualifier\s*[12]?|[12](?:st|nd)\s+qualifier)\b/i)?.[0];
  const stage = stageMatch
    ? stageMatch.replace(/\s+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
    : completed ? 'Result' : match.status;
  const result = match.match_result?.trim() || (match.winning_team ? `${match.winning_team} won` : '');
  const resultWithoutWinner = match.winning_team && result.toLowerCase().startsWith(match.winning_team.toLowerCase())
    ? result.slice(match.winning_team.length).replace(/^[\s:,-]+/, '').trim()
    : result;
  const resultLabel = resultWithoutWinner
    ? `${resultWithoutWinner.charAt(0).toUpperCase()}${resultWithoutWinner.slice(1)}`
    : result;
  const date = dateParts(match.match_date);
  const matchHref = `/matches/${match.id}`;
  const homeIsWinner = matchWinnerIsSide(match, 'home');
  const awayIsWinner = matchWinnerIsSide(match, 'away');

  return (
    <article className="rounded-xl border border-border">
      <Link
        to={matchHref}
        aria-label={`Open scorecard: ${homeName} vs ${awayName}`}
        className="group block rounded-xl p-3 text-inherit no-underline transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-4"
      >
        <div className="flex min-w-0 items-start justify-between gap-3 border-b border-border pb-2">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5 text-[10px]">
              <span className="shrink-0 font-semibold text-foreground">{match.format.toUpperCase()}</span>
              <span className="shrink-0 text-muted-foreground">·</span>
              <span className="truncate text-muted-foreground">{stage}</span>
            </div>
            {match.venue && (
              <div title={match.venue} className="mt-0.5 truncate text-[10px] text-muted-foreground">
                {match.venue}
              </div>
            )}
          </div>
          <time className="shrink-0 text-[10px] font-medium text-muted-foreground">
            {date.weekday}, {date.month} {date.day}
          </time>
        </div>
        <div className="space-y-2 py-2">
          <TeamRow name={homeName} innings={homeInnings} meta={homeMeta} isWinner={homeIsWinner} />
          <TeamRow name={awayName} innings={awayInnings} meta={awayMeta} isWinner={awayIsWinner} />
        </div>
        <div className="flex min-w-0 items-center justify-between gap-3 border-t border-border pt-2">
          {result ? (
            <span title={result} className="min-w-0 flex-1 truncate text-[10px] font-medium text-muted-foreground">
              {resultLabel}
            </span>
          ) : <span aria-hidden="true" />}
          <span className="shrink-0 whitespace-nowrap text-[10px] font-semibold text-primary group-hover:underline">Scorecard →</span>
        </div>
      </Link>
    </article>
  );
}

