import { useMemo, useState } from 'react';
import { ChevronRight, Search, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SetupBanner } from '../components/SetupBanner';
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
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-3 px-3 py-3 sm:space-y-4 sm:px-6 sm:py-5">
      <section className="flex items-center justify-between gap-3 border-b border-border pb-2">
        <h1 className="font-display text-lg font-bold tracking-tight text-foreground sm:text-xl">Teams</h1>
        <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <Shield className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{filteredTeams.length} {filteredTeams.length === 1 ? 'team' : 'teams'}</span>
        </div>
      </section>

      <section aria-label="Filter teams" className="border-b border-border pb-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_220px] sm:gap-3">
          <label className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#86868B]" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search teams or leagues"
              aria-label="Search teams"
              className="apple-input w-full rounded-sm py-2 pl-9 pr-3 text-xs sm:pl-10 sm:text-sm"
            />
          </label>
          <select
            value={leagueFilter}
            onChange={(event) => setLeagueFilter(event.target.value)}
            aria-label="Filter teams by league"
            className="apple-input w-full rounded-sm px-2.5 py-2 text-xs sm:px-3 sm:text-sm"
          >
            <option value="ALL">All leagues</option>
            {leagues.map((league) => (
              <option key={league.id} value={league.id}>
                {getDisplayCompetitionName(league.code)} Â· {getDisplayCompetitionName(league.name)}
              </option>
            ))}
          </select>
        </div>
      </section>

      {teamsError ? (
        <section className="space-y-2 border-y border-border py-4">
          <h2 className="font-display text-sm font-semibold text-foreground">
            Could not load teams
          </h2>
          <p className="text-xs text-muted-foreground">
            {teamsLoadError instanceof Error ? teamsLoadError.message : 'Unexpected database error'}
          </p>
          <button
            type="button"
            onClick={() => void refetchTeams()}
            className="apple-btn-primary rounded-sm px-3 py-1.5 text-xs"
          >
            Try again
          </button>
        </section>
      ) : teamsLoading ? (
        <div className="grid grid-cols-2 gap-x-3 sm:gap-x-4 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="h-14 animate-pulse border-b border-border bg-surface-raised"
            />
          ))}
        </div>
      ) : filteredTeams.length === 0 ? (
        <section className="space-y-2 border-y border-border py-8 text-center">
          <h2 className="font-display text-sm font-semibold text-foreground">
            No teams found
          </h2>
          <p className="text-xs text-muted-foreground">
            Try a different search or league.
          </p>
        </section>
      ) : (
        <section aria-label="Teams" className="grid grid-cols-2 gap-x-3 sm:gap-x-4 xl:grid-cols-3">
          {filteredTeams.map((team) => {
            const color = team.color_hex?.startsWith('#') ? team.color_hex : `#${team.color_hex ?? '1a1a2e'}`;
            const league = leagues.find((item) => item.id === team.league_id);
            return (
              <Link
                key={team.id}
                to={`/teams/${team.id}`}
                className="group flex min-w-0 items-center gap-2 border-b border-border px-1.5 py-2 transition-colors hover:bg-surface-raised focus-visible:bg-surface-raised sm:gap-3 sm:px-2"
                style={{ borderLeft: `2px solid ${color}` }}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center sm:h-9 sm:w-9">
                  {team.logo_url ? (
                    <img
                      src={team.logo_url}
                      alt={team.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="grid h-7 w-7 place-items-center rounded-sm text-[9px] font-bold text-white" style={{ backgroundColor: color }}>
                      {team.short_code}
                    </span>
                  )}
                </div>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-semibold leading-tight text-foreground sm:text-xs">{team.name}</span>
                  <span className="mt-0.5 block truncate text-[9px] font-medium text-muted-foreground sm:text-[10px]">{league ? getDisplayCompetitionName(league.name) : team.short_code}</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            );
          })}
        </section>
      )}

    </main>
  );
}
