import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Search, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { MatchResultCard } from '../components/MatchResultCard';
import { MatchCardsCarousel } from '../components/MatchCardsCarousel';
import { SetupBanner } from '../components/SetupBanner';
import { TeamEmblem } from '../components/TeamEmblem';
import { useTheme } from '../context/ThemeContext';
import { useAllMatchesForResults } from '../hooks/useMatchQueries';
import { useLeagueByCode, usePlayers, useTeams } from '../hooks/useQueries';
import { getLeagueTheme, ROLE_META, sanitizeUrl } from '../lib/constants';
import { getDisplayCompetitionName, getMatchLeagueInfo } from '../lib/resultsLeague';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketMatch, League } from '../types/database';

function getMatchYear(match: CricketMatch): string {
  return (
    match.match_date.match(/^(\d{4})/)?.[1] ??
    match.season.match(/(\d{4})/)?.[1] ??
    ''
  );
}

function matchesLeague(match: CricketMatch, league: League, teamIds: Set<string>): boolean {
  const linkedLeagueId = match.league_id ?? match.league?.id;
  if (linkedLeagueId) return linkedLeagueId === league.id;

  const matchCompetition = getMatchLeagueInfo(match);
  const normalizedCode = (value: string | undefined) => value?.trim().toLowerCase() ?? '';
  if (
    [matchCompetition.code, matchCompetition.shortCode].some(
      (code) => normalizedCode(code) === normalizedCode(league.code)
    ) ||
    normalizedCode(matchCompetition.label) === normalizedCode(league.name)
  ) {
    return true;
  }

  return Boolean(
    (match.home_team_id && teamIds.has(match.home_team_id)) ||
      (match.away_team_id && teamIds.has(match.away_team_id))
  );
}

function SearchableYearSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (year: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const filteredOptions = options.filter((option) =>
    (option === 'ALL' ? 'All years' : option).toLowerCase().includes(search.trim().toLowerCase())
  );
  const selectedLabel = value === 'ALL' ? 'All years' : value;

  return (
    <div className="relative w-full sm:w-52">
      <label htmlFor="league-results-year" className="sr-only">
        Search results by year
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
        <input
          id="league-results-year"
          type="text"
          role="combobox"
          aria-label="Search results by year"
          aria-expanded={open}
          aria-autocomplete="list"
          value={open ? search : selectedLabel}
          onFocus={() => {
            setSearch('');
            setOpen(true);
          }}
          onChange={(event) => {
            setSearch(event.target.value);
            setOpen(true);
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
            if (event.key === 'Enter' && filteredOptions[0]) {
              onChange(filteredOptions[0]);
              setSearch('');
              setOpen(false);
            }
          }}
          placeholder="Search year…"
          className="apple-input w-full py-2 pl-9 pr-9 text-xs"
        />
        <button
          type="button"
          aria-label={open ? 'Close year options' : 'Open year options'}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setSearch('');
            setOpen((isOpen) => !isOpen);
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#86868B] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && (
        <div
          role="listbox"
          aria-label="Available match result years"
          className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-black/[0.08] bg-white p-1 shadow-lg dark:border-white/[0.1] dark:bg-[#202124]"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option) => (
              <button
                key={option}
                type="button"
                role="option"
                aria-selected={value === option}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(option);
                  setSearch('');
                  setOpen(false);
                }}
                className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                  value === option
                    ? 'bg-[#EAF2FF] text-[#005DBA] dark:bg-[#142A48] dark:text-[#B9D7FF]'
                    : 'text-[#1D1D1F] hover:bg-[#F6F7F6] dark:text-[#F5F5F7] dark:hover:bg-white/[0.06]'
                }`}
              >
                {option === 'ALL' ? 'All years' : option}
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              No matching years
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LeagueDetailContent({ league }: { league: League }) {
  const { isDark } = useTheme();
  const {
    data: allLeagueTeams = [],
    isLoading: teamsLoading,
    isError: teamsError,
    error: teamsErrorDetails,
    refetch: refetchTeams,
  } = useTeams(league.id, false);
  const {
    data: players = [],
    isLoading: playersLoading,
    isError: playersError,
    error: playersErrorDetails,
    refetch: refetchPlayers,
  } = usePlayers(league.id, true, true);
  const {
    data: allMatches = [],
    isLoading: matchesLoading,
    isError: matchesError,
    error: matchesErrorDetails,
    refetch: refetchMatches,
  } = useAllMatchesForResults();
  const [selectedMatchYear, setSelectedMatchYear] = useState('ALL');
  const [showAllMatchResults, setShowAllMatchResults] = useState(false);

  const theme = getLeagueTheme(league.code, isDark);
  const logoUrl = sanitizeUrl(league.logo_url);
  const teams = useMemo(
    () => allLeagueTeams.filter((team) => team.is_active),
    [allLeagueTeams]
  );
  const leagueTeamIds = useMemo(
    () => new Set(allLeagueTeams.map((team) => team.id)),
    [allLeagueTeams]
  );
  const leagueMatches = useMemo(
    () =>
      allMatches
        .filter((match) => matchesLeague(match, league, leagueTeamIds))
        .sort(
          (a, b) =>
            (b.match_date || '').localeCompare(a.match_date || '') ||
            (b.created_at || '').localeCompare(a.created_at || '')
        ),
    [allMatches, league, leagueTeamIds]
  );
  const matchYears = useMemo(
    () =>
      [...new Set(leagueMatches.map(getMatchYear).filter(Boolean))].sort((a, b) =>
        b.localeCompare(a)
      ),
    [leagueMatches]
  );
  const matchYearOptions = useMemo(() => ['ALL', ...matchYears], [matchYears]);
  const filteredLeagueMatches = useMemo(
    () =>
      selectedMatchYear === 'ALL'
        ? leagueMatches
        : leagueMatches.filter((match) => getMatchYear(match) === selectedMatchYear),
    [leagueMatches, selectedMatchYear]
  );
  const visibleLeagueMatches = showAllMatchResults
    ? filteredLeagueMatches
    : filteredLeagueMatches.slice(0, 3);
  const playersByTeam = useMemo(() => {
    const counts = new Map<string, number>();
    for (const player of players) {
      const teamIds = new Set([
        ...(player.team_id ? [player.team_id] : []),
        ...(player.team_ids ?? []),
        ...(player.teams ?? []).map((team) => team.id),
      ]);
      for (const teamId of teamIds) counts.set(teamId, (counts.get(teamId) ?? 0) + 1);
    }
    return counts;
  }, [players]);

  const playersHref = `/players?league=${encodeURIComponent(league.code)}`;

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:space-y-7 sm:px-6 sm:py-10">
      <Link
        to="/leagues"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All leagues
      </Link>

      <section
        className="apple-card overflow-hidden rounded-2xl bg-white dark:bg-[#1C1C21] sm:rounded-3xl"
        style={{ borderColor: `${theme.accent}40` }}
      >
        <div className="flex flex-col gap-5 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-7" style={{ backgroundColor: theme.tintBg }}>
          <div className="flex min-w-0 items-center gap-4">
            <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-black/[0.08] bg-white/80 dark:border-white/[0.08] dark:bg-[#222523] sm:h-20 sm:w-20">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 object-contain sm:h-14 sm:w-14"
                />
              ) : (
                <span
                  className="rounded-lg px-2.5 py-1.5 font-display text-sm font-semibold"
                  style={{ backgroundColor: theme.accent, color: theme.textOnAccent }}
                >
                  {league.code}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                <span>{league.country}</span>
                <span aria-hidden="true">·</span>
                <span>{getDisplayCompetitionName(league.format)}</span>
              </div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-3xl">
                {getDisplayCompetitionName(league.name)}
              </h1>
              <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                {league.season} season · {league.is_active ? 'Active competition' : 'Archived competition'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={playersHref} className="apple-btn-secondary px-3 py-2 text-xs">
              Browse players
            </Link>
            <Link to="/teams" className="apple-btn-primary px-3 py-2 text-xs">
              Browse teams
            </Link>
          </div>
        </div>

        <dl className="grid grid-cols-2 divide-x divide-black/[0.06] dark:divide-white/[0.08] sm:grid-cols-3">
          <div className="px-4 py-3 sm:px-6">
            <dt className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">Teams</dt>
            <dd className="mt-0.5 text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {teamsLoading ? '—' : teams.length}
            </dd>
          </div>
          <div className="px-4 py-3 sm:px-6">
            <dt className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">Active players</dt>
            <dd className="mt-0.5 text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {playersLoading ? '—' : players.length}
            </dd>
          </div>
          <div className="col-span-2 px-4 py-3 sm:col-span-1 sm:px-6">
            <dt className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">League code</dt>
            <dd className="mt-0.5 text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {league.code}
            </dd>
          </div>
        </dl>
      </section>

      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Match Results
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              {filteredLeagueMatches.length > 3 && !showAllMatchResults
                ? `Showing 3 most recent of ${filteredLeagueMatches.length} matches`
                : `${filteredLeagueMatches.length} ${filteredLeagueMatches.length === 1 ? 'match' : 'matches'}`}
              {selectedMatchYear !== 'ALL' ? ` in ${selectedMatchYear}` : ' across all years'}
            </p>
          </div>
          <SearchableYearSelect
            value={selectedMatchYear}
            options={matchYearOptions}
            onChange={(year) => {
              setSelectedMatchYear(year);
              setShowAllMatchResults(false);
            }}
          />
        </div>

        {matchesError ? (
          <div className="apple-card space-y-3 rounded-xl bg-white p-4 dark:bg-[#1C1C21]">
            <p className="text-xs text-red-600 dark:text-red-400">
              {matchesErrorDetails instanceof Error
                ? matchesErrorDetails.message
                : 'Could not load match results.'}
            </p>
            <button
              type="button"
              onClick={() => void refetchMatches()}
              className="apple-btn-secondary px-3 py-1.5 text-xs"
            >
              Try again
            </button>
          </div>
        ) : matchesLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((item) => (
              <div key={item} className="apple-card h-20 animate-pulse bg-white dark:bg-[#1C1C21]" />
            ))}
          </div>
        ) : filteredLeagueMatches.length === 0 ? (
          <div className="apple-card rounded-xl bg-white p-5 text-xs text-[#6E6E73] dark:bg-[#1C1C21] dark:text-[#A1A1AA]">
            No match results are available{selectedMatchYear !== 'ALL' ? ` for ${selectedMatchYear}` : ''}.
          </div>
        ) : (
          <div className="space-y-2">
            <MatchCardsCarousel
              matches={visibleLeagueMatches}
              ariaLabel={`${league.name} match results`}
              renderMatch={(match) => <MatchResultCard key={match.id} match={match} />}
            />
            {filteredLeagueMatches.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllMatchResults((showAll) => !showAll)}
                className="w-full py-2 text-xs font-medium text-[#005DBA] hover:underline dark:text-[#8ABEFF]"
              >
                {showAllMatchResults ? 'Show only 3 recent matches' : `Show all ${filteredLeagueMatches.length} matches`}
              </button>
            )}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Teams
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              Active teams in {getDisplayCompetitionName(league.name)}.
            </p>
          </div>
          <Link
            to="/teams"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#005DBA] hover:underline dark:text-[#8ABEFF]"
          >
            All teams <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {teamsError ? (
          <div className="apple-card space-y-3 rounded-xl bg-white p-4 dark:bg-[#1C1C21]">
            <p className="text-xs text-red-600 dark:text-red-400">
              {teamsErrorDetails instanceof Error ? teamsErrorDetails.message : 'Could not load teams.'}
            </p>
            <button type="button" onClick={() => void refetchTeams()} className="apple-btn-secondary px-3 py-1.5 text-xs">
              Try again
            </button>
          </div>
        ) : teamsLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="apple-card h-24 animate-pulse bg-white dark:bg-[#1C1C21]" />
            ))}
          </div>
        ) : teams.length === 0 ? (
          <div className="apple-card rounded-xl bg-white p-5 text-xs text-[#6E6E73] dark:bg-[#1C1C21] dark:text-[#A1A1AA]">
            No active teams are assigned to this league.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {teams.map((team) => (
              <Link
                key={team.id}
                to={`/teams/${team.id}`}
                className="apple-card group flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 transition-transform hover:-translate-y-0.5 dark:bg-[#1C1C21]"
              >
                <TeamEmblem team={team} size="sm" bare />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {team.name}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                    {team.short_code} · {playersLoading ? 'Loading players…' : `${playersByTeam.get(team.id) ?? 0} players`}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#86868B] transition-transform group-hover:translate-x-1" />
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="apple-card flex flex-col gap-3 rounded-2xl bg-white p-4 dark:bg-[#1C1C21] sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-[#EAF2FF] text-[#005DBA] dark:bg-[#142A48] dark:text-[#B9D7FF]">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              League player directory
            </h2>
            <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
              Browse all active player profiles assigned to this league.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {playersError && (
            <button
              type="button"
              onClick={() => void refetchPlayers()}
              className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
            >
              {playersErrorDetails instanceof Error ? 'Retry player list' : 'Players unavailable'}
            </button>
          )}
          <Link to={playersHref} className="apple-btn-primary inline-flex items-center gap-1.5 px-3 py-2 text-xs">
            Browse players <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </main>
  );
}

export function LeagueDetailPage() {
  const { code = '' } = useParams<{ code: string }>();
  const { data: league, isLoading, isError, error, refetch } = useLeagueByCode(code);

  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <SetupBanner />
      </main>
    );
  }

  if (isLoading) {
    return (
      <main className="mx-auto max-w-7xl space-y-4 px-4 py-8 sm:px-6">
        <div className="apple-card h-40 animate-pulse bg-white dark:bg-[#1C1C21]" />
        <div className="apple-card h-56 animate-pulse bg-white dark:bg-[#1C1C21]" />
      </main>
    );
  }

  if (isError) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <section className="apple-card space-y-3 rounded-2xl bg-white p-6 dark:bg-[#1C1C21]">
          <h1 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Could not load league
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            {error instanceof Error ? error.message : 'Unexpected database error'}
          </p>
          <button type="button" onClick={() => void refetch()} className="apple-btn-primary px-4 py-2 text-xs">
            Try again
          </button>
        </section>
      </main>
    );
  }

  if (!league) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <section className="apple-card space-y-3 rounded-2xl bg-white p-6 dark:bg-[#1C1C21]">
          <h1 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            League not found
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            No league matches the code “{code}”.
          </p>
          <Link to="/leagues" className="apple-btn-primary inline-flex px-4 py-2 text-xs">
            Browse leagues
          </Link>
        </section>
      </main>
    );
  }

  return <LeagueDetailContent league={league} />;
}
