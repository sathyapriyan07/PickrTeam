import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { SetupBanner } from '../components/SetupBanner';
import { useHomeMatchesAndStandings } from '../hooks/useHomeQueries';
import { sanitizeUrl } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketMatch, MatchInnings } from '../types/database';

const ARCHIVE_LINKS = [
  { label: 'Players', detail: 'Batting and bowling records', to: '/players', index: '01' },
  { label: 'Teams', detail: 'Clubs and franchises', to: '/teams', index: '02' },
  { label: 'Results', detail: 'Match scorecards', to: '/results', index: '03' },
  { label: 'Leagues', detail: 'Seasons and standings', to: '/leagues', index: '04' },
];

function normalizeTeamName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getTeamForSide(match: CricketMatch, side: 'home' | 'away') {
  const tournamentTeam = side === 'home' ? match.home_tournament_team : match.away_tournament_team;
  const leagueTeam = side === 'home' ? match.home_team : match.away_team;
  return tournamentTeam?.logo_url || tournamentTeam?.short_code ? tournamentTeam : leagueTeam;
}

function getTeamName(match: CricketMatch, side: 'home' | 'away'): string {
  const team = getTeamForSide(match, side);
  return team?.name || (side === 'home' ? match.home_team_name : match.away_team_name) || 'TBD';
}

function getTeamCode(match: CricketMatch, side: 'home' | 'away'): string {
  const name = getTeamName(match, side);
  const team = getTeamForSide(match, side);
  return (team?.short_code || name.slice(0, 3)).toUpperCase();
}

function getTeamColor(match: CricketMatch, side: 'home' | 'away'): string {
  return getTeamForSide(match, side)?.color_hex || '#8a9aab';
}

function getTeamLogo(match: CricketMatch, side: 'home' | 'away'): string | null {
  return sanitizeUrl(getTeamForSide(match, side)?.logo_url);
}

function getSideInnings(match: CricketMatch, side: 'home' | 'away'): MatchInnings | undefined {
  const team = getTeamForSide(match, side);
  const names = new Set(
    [side === 'home' ? match.home_team_name : match.away_team_name, team?.name, team?.short_code]
      .filter((name): name is string => Boolean(name))
      .map(normalizeTeamName)
  );
  return [...(match.innings ?? [])]
    .filter((innings) => !innings.super_over)
    .sort((a, b) => a.innings_number - b.innings_number)
    .find((innings) => names.has(normalizeTeamName(innings.batting_team_name)));
}

function matchWinnerIsSide(match: CricketMatch, side: 'home' | 'away'): boolean {
  const winner = normalizeTeamName(match.winning_team ?? '');
  if (!winner) return false;
  const team = getTeamForSide(match, side);
  return [side === 'home' ? match.home_team_name : match.away_team_name, team?.name, team?.short_code]
    .some((candidate) => Boolean(candidate) && normalizeTeamName(candidate ?? '') === winner);
}

function formatMatchDate(matchDate: string): string {
  if (!matchDate) return 'Date unavailable';
  const date = new Date(`${matchDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return matchDate;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function TeamIdentity({ match, side, compact = false }: { match: CricketMatch; side: 'home' | 'away'; compact?: boolean }) {
  const code = getTeamCode(match, side);
  const logo = getTeamLogo(match, side);
  const color = getTeamColor(match, side);
  const name = getTeamName(match, side);

  return (
    <div className={`flex min-w-0 items-center ${compact ? 'gap-2' : 'flex-col gap-2 text-center'}`}>
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-console-rule ${compact ? 'h-9 w-9' : 'h-14 w-14 sm:h-16 sm:w-16'}`}
        style={{ backgroundColor: `${color}18` }}
      >
        {logo ? (
          <img src={logo} alt={`${name} logo`} loading={compact ? 'lazy' : 'eager'} decoding="async" referrerPolicy="no-referrer" className={`${compact ? 'h-7 w-7' : 'h-10 w-10 sm:h-12 sm:w-12'} object-contain`} />
        ) : (
          <span className={`font-semibold ${compact ? 'text-[10px]' : 'text-sm'}`} style={{ color }}>{code.slice(0, 3)}</span>
        )}
      </div>
      <div className={`min-w-0 ${compact ? '' : 'w-full'}`}>
        <div className={`truncate font-medium text-console-ink ${compact ? 'text-xs' : 'text-sm'}`}>{name}</div>
        {!compact && <div className="console-mono mt-1 text-[10px] text-console-muted">{code}</div>}
      </div>
    </div>
  );
}

function ScoreForSide({ match, side }: { match: CricketMatch; side: 'home' | 'away' }) {
  const innings = getSideInnings(match, side);
  const won = matchWinnerIsSide(match, side);
  return (
    <div className="mt-3 text-center">
      <div className={`console-mono text-xl leading-none sm:text-2xl ${won ? 'text-console-cool' : 'text-console-ink'}`}>
        {innings ? `${innings.total_runs}/${innings.total_wickets}` : '—'}
      </div>
      <div className="console-mono mt-2 text-[10px] text-console-muted">
        {innings ? `${innings.overs} ov` : 'No innings'}
      </div>
    </div>
  );
}

function FeaturedMatch({ match }: { match: CricketMatch }) {
  const homeWon = matchWinnerIsSide(match, 'home');
  const awayWon = matchWinnerIsSide(match, 'away');
  const winner = homeWon ? getTeamName(match, 'home') : awayWon ? getTeamName(match, 'away') : '';
  const result = match.match_result?.trim() || (winner ? `${winner} won` : 'Open scorecard');

  return (
    <Link
      to={`/matches/${match.id}`}
      aria-label={`Open scorecard: ${getTeamName(match, 'home')} versus ${getTeamName(match, 'away')}`}
      className="console-card group block w-full min-w-0 p-4 text-inherit no-underline transition-colors hover:border-console-rule-2 focus-visible:outline-2 focus-visible:outline-offset-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-4 border-b border-console-rule pb-3">
        <div>
          <div className="text-xs font-medium text-console-ink">Latest scorecard</div>
          <div className="console-mono mt-1 text-[10px] text-console-muted">{match.format} / {formatMatchDate(match.match_date)}</div>
        </div>
          <span className="console-mono rounded-sm bg-console-cool-soft px-2 py-1 text-[10px] text-console-cool">Latest</span>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_32px_minmax(0,1fr)] items-center gap-2 py-5 sm:gap-4 sm:py-6">
        <div className="min-w-0">
          <TeamIdentity match={match} side="home" />
          <ScoreForSide match={match} side="home" />
        </div>
        <div className="flex flex-col items-center justify-center" aria-hidden="true">
          <span className="h-6 w-px bg-console-rule-2" />
          <span className="console-mono py-2 text-[10px] text-console-muted">vs</span>
          <span className="h-6 w-px bg-console-rule-2" />
        </div>
        <div className="min-w-0">
          <TeamIdentity match={match} side="away" />
          <ScoreForSide match={match} side="away" />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-console-rule pt-3">
        <span className="min-w-0 truncate text-xs text-console-ink-2">{result}</span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-console-accent">Scorecard <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></span>
      </div>
    </Link>
  );
}

function RecentMatchRow({ match }: { match: CricketMatch }) {
  const homeInnings = getSideInnings(match, 'home');
  const awayInnings = getSideInnings(match, 'away');
  const result = match.match_result?.trim() || 'Result not recorded';

  return (
    <Link
      to={`/matches/${match.id}`}
      aria-label={`Open scorecard: ${getTeamName(match, 'home')} versus ${getTeamName(match, 'away')}`}
      className="group grid gap-3 border-t border-console-rule py-3 text-inherit no-underline transition-colors hover:bg-console-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 sm:grid-cols-[minmax(115px,0.8fr)_minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-5 sm:py-4"
    >
      <div className="console-mono text-[10px] text-console-muted">{formatMatchDate(match.match_date)} <span className="px-1 text-console-rule-2">/</span> {match.format}</div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] items-center gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <TeamIdentity match={match} side="home" compact />
          <span className="console-mono shrink-0 text-xs text-console-ink">{homeInnings ? `${homeInnings.total_runs}/${homeInnings.total_wickets}` : '—'}</span>
        </div>
        <span className="console-mono text-center text-[10px] text-console-muted">vs</span>
        <div className="flex min-w-0 items-center justify-end gap-2">
          <span className="console-mono shrink-0 text-xs text-console-ink">{awayInnings ? `${awayInnings.total_runs}/${awayInnings.total_wickets}` : '—'}</span>
          <TeamIdentity match={match} side="away" compact />
        </div>
      </div>
      <div className="truncate text-xs text-console-ink-2">{result}</div>
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-console-accent">Open <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></span>
    </Link>
  );
}

export function HomePage() {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { data: homeData } = useHomeMatchesAndStandings();
  const recentMatches = homeData?.recentMatches ?? [];
  const featuredMatch = recentMatches[0];
  const moreMatches = recentMatches.slice(1);

  function handleSearch(event: React.FormEvent) {
    event.preventDefault();
    const cleanQuery = query.trim();
    if (cleanQuery) navigate(`/players?q=${encodeURIComponent(cleanQuery)}`);
  }

  return (
    <main className="hallmark-home mx-auto max-w-7xl px-4 pb-8 pt-7 sm:px-6 sm:pt-10">
      <section className="grid min-w-0 items-center gap-7 border-b border-console-rule pb-8 md:grid-cols-[0.9fr_1.1fr] md:gap-10 md:pb-10 lg:gap-14">
        <div className="min-w-0 py-1 sm:py-4">
          <h1 className="max-w-[12ch] font-display text-4xl font-semibold leading-[1.02] tracking-tight text-console-ink sm:text-5xl lg:text-[58px]">
            Cricket, on the record.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-console-ink-2 sm:text-base sm:leading-7">
            Find a player or open a scorecard from the T20 archive.
          </p>

          <form onSubmit={handleSearch} className="mt-6 max-w-lg">
            <label htmlFor="home-player-search" className="console-mono mb-2 block text-[10px] text-console-muted">Player search</label>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-console-muted" />
                <input
                  id="home-player-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Player name"
                  className="console-control h-11 w-full bg-console-paper-2 pl-10 pr-3 text-sm text-console-ink outline-none placeholder:text-console-muted focus:border-console-focus"
                />
              </div>
              <button type="submit" className="console-control h-11 shrink-0 border-console-accent bg-console-accent px-4 text-sm font-semibold text-console-accent-ink transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2">
                Search
              </button>
            </div>
          </form>
        </div>

        <div className="min-w-0">
          {featuredMatch ? (
            <FeaturedMatch match={featuredMatch} />
          ) : (
            <div className="console-card p-5 text-sm text-console-muted">
              Recent scorecards will appear here when match records are available.
            </div>
          )}
        </div>
      </section>

      <nav aria-label="Archive sections" className="grid grid-cols-2 border-b border-console-rule sm:grid-cols-4">
        {ARCHIVE_LINKS.map(({ label, detail, to, index }) => (
          <Link key={to} to={to} className="group flex min-h-24 flex-col justify-between border-b border-r border-console-rule px-3 py-3 text-inherit no-underline transition-colors hover:bg-console-paper-2 focus-visible:outline-2 focus-visible:outline-inset sm:min-h-28 sm:px-4 sm:py-4 sm:border-b-0 last:border-r-0 odd:border-l-0">
            <span className="console-mono text-[10px] text-console-muted">{index}</span>
            <span className="flex items-end justify-between gap-2">
              <span>
                <span className="block text-sm font-semibold text-console-ink">{label}</span>
                <span className="mt-1 block text-[10px] text-console-muted">{detail}</span>
              </span>
              <ArrowRight aria-hidden="true" className="mb-0.5 h-3.5 w-3.5 shrink-0 text-console-accent transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </nav>

      {!isSupabaseConfigured && <div className="py-6"><SetupBanner /></div>}

      {isSupabaseConfigured && (
        <section aria-labelledby="recent-matches-heading" className="pt-7 sm:pt-9">
          <div className="flex items-end justify-between gap-4 pb-2">
            <div>
              <h2 id="recent-matches-heading" className="mt-2 font-display text-2xl font-semibold tracking-tight text-console-ink">Recent matches</h2>
            </div>
            <Link to="/results" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-console-accent transition-colors hover:brightness-125">
              All results <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>

          {moreMatches.length > 0 ? (
            <div className="border-b border-console-rule">
              {moreMatches.map((match) => <RecentMatchRow key={match.id} match={match} />)}
            </div>
          ) : homeData && !featuredMatch ? (
            <p className="border-t border-console-rule py-5 text-sm text-console-muted">No recent matches found. Import scorecards in the Admin Console.</p>
          ) : <p className="border-t border-console-rule py-5 text-sm text-console-muted">Loading recent results</p>}
        </section>
      )}
    </main>
  );
}
