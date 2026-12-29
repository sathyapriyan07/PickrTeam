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
    weekday: date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
    day: date.toLocaleDateString('en-US', { day: 'numeric' }),
    month: date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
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
    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
      <div className="flex h-8 w-9 shrink-0 items-center justify-center sm:h-10 sm:w-12">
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
            className="grid h-7 w-7 place-items-center rounded-sm text-[9px] font-bold text-white sm:h-8 sm:w-8"
            style={{ backgroundColor: teamColor }}
          >
            {(meta.shortCode || name.slice(0, 3)).slice(0, 3).toUpperCase()}
          </span>
        )}
      </div>
      <span className={`min-w-0 flex-1 truncate text-xs uppercase leading-tight sm:text-sm ${isWinner ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'}`}>
        {name}
      </span>
      <span className={`score-number shrink-0 text-sm leading-none sm:text-base ${isWinner ? 'font-bold text-primary' : 'font-semibold text-foreground'}`} data-tabular>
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
  const date = dateParts(match.match_date);
  const matchHref = `/matches/${match.id}`;
  const homeIsWinner = matchWinnerIsSide(match, 'home');
  const awayIsWinner = matchWinnerIsSide(match, 'away');

  return (
    <article className="overflow-hidden rounded-sm border border-border bg-card shadow-none">
      <Link to={matchHref} aria-label={`Open scorecard: ${homeName} vs ${awayName}`} className="group flex min-h-[112px] text-inherit no-underline sm:min-h-[124px]">
        <div
          className="flex w-7 shrink-0 items-center justify-center bg-primary text-[9px] font-bold uppercase tracking-wider text-primary-foreground sm:w-8 sm:text-[10px]"
          style={{
            writingMode: 'vertical-rl',
            transform: 'rotate(180deg)',
          }}
        >
          {stage}
        </div>
        <div className="flex w-12 shrink-0 flex-col items-center justify-center border-r border-border px-1 text-center sm:w-16">
          <span className="text-[9px] font-semibold text-muted-foreground sm:text-[10px]">{date.weekday}</span>
          <span className="score-number tabular-nums text-xl font-bold leading-none text-foreground sm:text-2xl" data-tabular>{date.day}</span>
          <span className="text-[9px] font-semibold text-muted-foreground sm:text-[10px]">{date.month}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-2 py-2 sm:gap-1.5 sm:px-3">
          <div className="truncate text-[9px] font-semibold text-muted-foreground sm:text-[10px]">
            {match.format.toUpperCase()} • {stage}
            {match.venue && <span className="font-normal"> • {match.venue}</span>}
          </div>
          <TeamRow name={homeName} innings={homeInnings} meta={homeMeta} isWinner={homeIsWinner} />
          <TeamRow name={awayName} innings={awayInnings} meta={awayMeta} isWinner={awayIsWinner} />
          <div className="flex min-w-0 items-center justify-between gap-2 border-t border-border pt-1">
            {result ? (
              <span className="min-w-0 truncate text-[10px] font-medium text-muted-foreground sm:text-[11px]">{result}</span>
            ) : <span />}
            <span className="shrink-0 text-[10px] font-semibold text-primary group-hover:underline sm:text-[11px]">Scorecard →</span>
          </div>
        </div>
      </Link>
    </article>
  );
}

