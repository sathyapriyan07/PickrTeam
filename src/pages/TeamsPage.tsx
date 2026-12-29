import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SetupBanner } from '../components/SetupBanner';
import { TeamEmblem } from '../components/TeamEmblem';
import { useLeagues, useTeams } from '../hooks/useQueries';
import { isSupabaseConfigured } from '../lib/supabase';
import { getDisplayCompetitionName } from '../lib/resultsLeague';

export function TeamsPage() {
  const {
    data: teams = [],
    isLoading: teamsLoading,
    isError: teamsError,
    error: teamsLoadError,
    refetch: refetchTeams,
  } = useTeams(undefined, true);
  const { data: leagues = [] } = useLeagues(true);
  const [search, setSearch] = useState('');
  const [leagueFilter, setLeagueFilter] = useState('ALL');

  const filteredTeams = useMemo(() => {
    const query = search.trim().toLowerCase();
    return teams.filter((team) => {
      if (leagueFilter !== 'ALL' && team.league_id !== leagueFilter) return false;
      const league = leagues.find((item) => item.id === team.league_id);
      return (
        !query ||
        team.name.toLowerCase().includes(query) ||
        team.short_code.toLowerCase().includes(query) ||
        (league?.name ?? '').toLowerCase().includes(query) ||
        (league?.code ?? '').toLowerCase().includes(query)
      );
    });
  }, [teams, leagues, search, leagueFilter]);

  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <SetupBanner />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-12 pt-7 sm:px-6 sm:pt-10">
      <header className="flex flex-col justify-between gap-4 border-b-2 border-rule-2 pb-5 sm:flex-row sm:items-end">
        <h1 className="font-display text-4xl font-extrabold leading-none tracking-tight text-ink sm:text-5xl">Teams</h1>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          <span className="console-mono text-ink">{filteredTeams.length}</span>{' '}
          {filteredTeams.length === 1 ? 'team' : 'teams'}
        </p>
      </header>

      <section aria-label="Filter teams" className="grid grid-cols-1 gap-3 border-b border-rule py-5 sm:grid-cols-[minmax(0,1fr)_280px]">
        <label className="block min-w-0">
          <span className="mb-1.5 block text-sm font-medium text-muted-foreground">Search teams</span>
          <span className="relative block">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, code, or league"
              aria-label="Search teams"
              className="h-11 w-full rounded-card border border-rule-2 bg-paper-2 pl-10 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-focus focus-visible:ring-2 focus-visible:ring-focus/30"
            />
          </span>
        </label>
        <label className="block min-w-0">
          <span className="mb-1.5 block text-sm font-medium text-muted-foreground">League</span>
          <select
            value={leagueFilter}
            onChange={(event) => setLeagueFilter(event.target.value)}
            aria-label="Filter teams by league"
            className="h-11 w-full rounded-card border border-rule-2 bg-paper-2 px-3 text-sm font-medium text-ink outline-none focus:border-focus focus-visible:ring-2 focus-visible:ring-focus/30"
          >
            <option value="ALL">All leagues</option>
            {leagues.map((league) => (
              <option key={league.id} value={league.id}>
                {getDisplayCompetitionName(league.code)} / {getDisplayCompetitionName(league.name)}
              </option>
            ))}
          </select>
        </label>
      </section>

      {teamsError ? (
        <section className="space-y-3 border-y border-rule py-6">
          <h2 className="font-display text-2xl font-extrabold text-ink">Could not load teams</h2>
          <p className="text-sm text-muted-foreground">
            {teamsLoadError instanceof Error ? teamsLoadError.message : 'Unexpected database error'}
          </p>
          <button type="button" onClick={() => void refetchTeams()} className="apple-btn-primary px-4 py-2 text-sm">
            Try again
          </button>
        </section>
      ) : teamsLoading ? (
        <div aria-label="Loading teams" className="divide-y divide-rule border-b border-rule-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-20 animate-pulse bg-paper-2" />
          ))}
        </div>
      ) : filteredTeams.length === 0 ? (
        <section className="space-y-2 border-y border-rule py-10">
          <h2 className="font-display text-2xl font-extrabold text-ink">No teams found</h2>
          <p className="text-sm text-muted-foreground">Try another name, code, or league.</p>
        </section>
      ) : (
        <section aria-label="Teams" className="border-b-2 border-rule-2">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(7rem,0.55fr)_5rem] gap-3 border-b border-rule py-2 text-sm font-medium text-muted-foreground sm:grid-cols-[minmax(0,1.2fr)_minmax(8rem,0.65fr)_8rem]">
            <span>Team</span><span>League</span><span className="text-right">Code</span>
          </div>
          {filteredTeams.map((team) => {
            const league = leagues.find((item) => item.id === team.league_id);
            return (
              <Link
                key={team.id}
                to={`/teams/${team.id}`}
                className="group grid min-h-16 grid-cols-[minmax(0,1fr)_minmax(7rem,0.55fr)_5rem] items-center gap-3 border-t border-rule px-1 py-2 text-ink no-underline transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-focus sm:grid-cols-[minmax(0,1.2fr)_minmax(8rem,0.65fr)_8rem] sm:py-3"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <TeamEmblem team={team} size="sm" bare />
                  <span className="min-w-0">
                    <span className="block truncate font-display text-xl font-bold uppercase leading-none text-ink">{team.name}</span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground sm:hidden">{league ? getDisplayCompetitionName(league.name) : 'Independent team'}</span>
                  </span>
                </span>
                <span className="hidden truncate text-sm text-ink-2 sm:block">{league ? getDisplayCompetitionName(league.name) : 'Independent team'}</span>
                <span className="console-mono text-right text-xs text-muted-foreground">{team.short_code}</span>
              </Link>
            );
          })}
        </section>
      )}
    </main>
  );
}
