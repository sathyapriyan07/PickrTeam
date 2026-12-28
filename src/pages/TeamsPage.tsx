import { useMemo, useState } from 'react';
import { Search, Shield } from 'lucide-react';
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
        <section className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
          {filteredTeams.map((team) => {
            const color = team.color_hex?.startsWith('#') ? team.color_hex : `#${team.color_hex ?? '1a1a2e'}`;
            return (
              <Link
                key={team.id}
                to={`/teams/${team.id}`}
                className="rounded-2xl overflow-hidden shadow-md"
              >
                {/* Coloured hero with burst */}
                <div
                  className="relative flex items-center justify-center"
                  style={{
                    backgroundColor: color,
                    height: '160px',
                    background: `radial-gradient(ellipse at 60% 40%, ${color}cc 0%, ${color} 60%), repeating-conic-gradient(${color}33 0deg 10deg, transparent 10deg 20deg)`,
                  }}
                >
                  {/* Sunburst lines overlay */}
                  <div
                    className="absolute inset-0 opacity-20"
                    style={{
                      background: `repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.15) 0deg 8deg, transparent 8deg 18deg)`,
                    }}
                  />
                  {team.logo_url ? (
                    <img
                      src={team.logo_url}
                      alt={team.name}
                      className="relative z-10 w-20 h-20 sm:w-24 sm:h-24 object-contain drop-shadow-lg"
                    />
                  ) : (
                    <span className="relative z-10 text-3xl font-bold text-white/80">
                      {team.short_code}
                    </span>
                  )}
                </div>

              </Link>
            );
          })}
        </section>
      )}

    </main>
  );
}
