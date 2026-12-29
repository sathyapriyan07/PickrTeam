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
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-primary">T20 directory</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Teams
          </h1>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          <span className="font-medium tabular-nums text-foreground">{filteredTeams.length}</span>{' '}
          {filteredTeams.length === 1 ? 'team' : 'teams'}
        </p>
      </header>

      <section aria-label="Filter teams" className="grid grid-cols-1 gap-3 border-b border-border pb-6 sm:grid-cols-[minmax(0,1fr)_280px]">
        <label className="block min-w-0">
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Search teams</span>
          <span className="relative block">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, code, or league"
              aria-label="Search teams"
              className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </span>
        </label>
        <label className="block min-w-0">
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">League</span>
          <select
            value={leagueFilter}
            onChange={(event) => setLeagueFilter(event.target.value)}
            aria-label="Filter teams by league"
            className="h-11 w-full rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          >
            <option value="ALL">All leagues</option>
            {leagues.map((league) => (
              <option key={league.id} value={league.id}>
                {getDisplayCompetitionName(league.code)} · {getDisplayCompetitionName(league.name)}
              </option>
            ))}
          </select>
        </label>
      </section>

      {teamsError ? (
        <section className="space-y-3 border-y border-border py-6">
          <h2 className="font-display text-base font-semibold text-foreground">Could not load teams</h2>
          <p className="text-sm text-muted-foreground">
            {teamsLoadError instanceof Error ? teamsLoadError.message : 'Unexpected database error'}
          </p>
          <button
            type="button"
            onClick={() => void refetchTeams()}
            className="apple-btn-primary rounded-lg px-4 py-2 text-sm"
          >
            Try again
          </button>
        </section>
      ) : teamsLoading ? (
        <div aria-label="Loading teams" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-[88px] rounded-xl border border-border bg-surface-raised" />
          ))}
        </div>
      ) : filteredTeams.length === 0 ? (
        <section className="space-y-2 border-y border-border py-10 text-center">
          <h2 className="font-display text-base font-semibold text-foreground">No teams found</h2>
          <p className="text-sm text-muted-foreground">Try another name, code, or league.</p>
        </section>
      ) : (
        <section aria-label="Teams" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filteredTeams.map((team) => {
            const color = team.color_hex?.startsWith('#')
              ? team.color_hex
              : `#${team.color_hex ?? '1a1a2e'}`;
            const league = leagues.find((item) => item.id === team.league_id);
            return (
              <Link
                key={team.id}
                to={`/teams/${team.id}`}
                className="group flex min-h-[88px] min-w-0 items-center gap-4 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <span aria-hidden="true" className="h-12 w-1 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-surface-raised">
                  <TeamEmblem team={team} size="sm" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-base font-medium leading-snug text-foreground">
                    {team.name}
                  </span>
                  <span className="mt-1 block truncate text-sm text-muted-foreground">
                    {league ? getDisplayCompetitionName(league.name) : 'Independent team'}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                  {team.short_code}
                </span>
              </Link>
            );
          })}
        </section>
      )}
    </main>
  );
}
