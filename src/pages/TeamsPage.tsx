import { useMemo, useState } from 'react';
import { ArrowRight, Search, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SetupBanner } from '../components/SetupBanner';
import { TeamEmblem } from '../components/TeamEmblem';
import { useLeagues, usePlayers, useTeams } from '../hooks/useQueries';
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
  const {
    data: players = [],
    isLoading: playersLoading,
    isError: playersError,
    error: playersLoadError,
  } = usePlayers(undefined, true);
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

  const getRosterSize = (teamId: string) =>
    players.filter(
      (player) =>
        player.team_id === teamId ||
        player.team?.id === teamId ||
        player.team_ids?.includes(teamId) ||
        player.teams?.some((assignedTeam) => assignedTeam.id === teamId)
    ).length;

  if (!isSupabaseConfigured) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-10 space-y-4 sm:space-y-6">
      <section className="apple-card rounded-2xl sm:rounded-3xl bg-white dark:bg-[#1C1C21] p-3 sm:p-7 flex flex-col md:flex-row md:items-end md:justify-between gap-3 sm:gap-5">
        <div className="space-y-1.5 sm:space-y-2">
          <div className="text-[11px] font-semibold tracking-wide text-[#007AFF] dark:text-[#64B5F6]">
            TEAM DIRECTORY
          </div>
          <h1 className="font-display text-xl sm:text-3xl font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
            Teams
          </h1>
          <p className="max-w-2xl text-xs sm:text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            Explore clubs across the leagues and view each team’s active player roster.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs sm:text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
          <Shield className="w-4 h-4" />
          <span>
            {filteredTeams.length} {filteredTeams.length === 1 ? 'team' : 'teams'}
          </span>
        </div>
      </section>

      <section className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-2.5 sm:p-4">
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_220px] gap-2 sm:gap-3">
          <label className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#86868B]" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search teams or leagues"
              aria-label="Search teams"
              className="apple-input w-full pl-9 sm:pl-10 pr-3 py-2 text-xs sm:text-sm"
            />
          </label>
          <select
            value={leagueFilter}
            onChange={(event) => setLeagueFilter(event.target.value)}
            aria-label="Filter teams by league"
            className="apple-input w-full px-2.5 sm:px-3 py-2 text-xs sm:text-sm"
          >
            <option value="ALL">All leagues</option>
            {leagues.map((league) => (
              <option key={league.id} value={league.id}>
                {getDisplayCompetitionName(league.code)} · {getDisplayCompetitionName(league.name)}
              </option>
            ))}
          </select>
        </div>
      </section>

      {teamsError ? (
        <section className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-6 space-y-3">
          <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Could not load teams
          </h2>
          <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            {teamsLoadError instanceof Error ? teamsLoadError.message : 'Unexpected database error'}
          </p>
          <button
            type="button"
            onClick={() => void refetchTeams()}
            className="apple-btn-primary px-4 py-2 text-sm"
          >
            Try again
          </button>
        </section>
      ) : teamsLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-4">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] h-28 sm:h-36 animate-pulse"
            />
          ))}
        </div>
      ) : filteredTeams.length === 0 ? (
        <section className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-10 text-center space-y-2">
          <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            No teams found
          </h2>
          <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            Try a different search or league.
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-4">
          {filteredTeams.map((team) => {
            const league = leagues.find((item) => item.id === team.league_id) ?? team.league;
            const rosterSize = getRosterSize(team.id);
            return (
              <Link
                key={team.id}
                to={`/teams/${team.id}`}
                className="apple-card group rounded-2xl bg-white dark:bg-[#1C1C21] p-3 sm:p-5 flex items-center gap-3 sm:gap-4 hover:-translate-y-0.5 hover:shadow-md transition-all"
              >
                <TeamEmblem team={team} size="responsive" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-display text-sm sm:text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {team.name}
                    </span>
                    <span className="shrink-0 rounded-md bg-[#F2F4F7] dark:bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-[#6E6E73] dark:text-[#C4C4CC]">
                      {team.short_code}
                    </span>
                  </div>
                  <div className="mt-0.5 sm:mt-1 truncate text-[11px] sm:text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    {getDisplayCompetitionName(league?.name ?? 'League not set')}
                  </div>
                  <div className="mt-2 sm:mt-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {playersLoading ? 'Loading roster…' : `${rosterSize} active players`}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-[#86868B] transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </Link>
            );
          })}
        </section>
      )}

      {playersError && (
        <p role="status" className="text-xs text-amber-700 dark:text-amber-400">
          Team rosters are temporarily unavailable: {playersLoadError instanceof Error ? playersLoadError.message : 'player data could not be loaded'}.
        </p>
      )}
    </main>
  );
}
