import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, ArrowRight, RefreshCw, Search } from 'lucide-react';
import { PlayerCard } from '../components/PlayerCard';
import { PlayerStatsModal } from '../components/PlayerStatsModal';
import { SetupBanner } from '../components/SetupBanner';
import { useLeagues, usePlayers, useTeams } from '../hooks/useQueries';
import { ROLES_ORDER } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';
import type { Player, PlayerRole } from '../types/database';

type SortOption =
  | 'NAME_ASC'
  | 'OVR_DESC'
  | 'RUNS_DESC'
  | 'WICKETS_DESC'
  | 'SR_DESC';
type OverseasFilter = 'ALL' | 'DOMESTIC' | 'OVERSEAS';
const PAGE_SIZE = 30;

export function PlayersPage() {
  const [searchParams] = useSearchParams();
  const { data: leagues = [] } = useLeagues(true);
  const { data: teams = [] } = useTeams(undefined, true);
  const {
    data: players = [],
    isLoading,
    isError,
    error,
    refetch,
  } = usePlayers(undefined, true, true);

  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [leagueFilter, setLeagueFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState<PlayerRole | 'ALL'>('ALL');
  const [overseasFilter, setOverseasFilter] = useState<OverseasFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('NAME_ASC');
  const [page, setPage] = useState(1);
  const [statsPlayer, setStatsPlayer] = useState<Player | null>(null);

  useEffect(() => {
    const param = (searchParams.get('league') ?? '').trim().toLowerCase();
    if (!param || leagues.length === 0) return;
    const match = leagues.find(
      (l) => l.id.toLowerCase() === param || l.code.toLowerCase() === param
    );
    if (match) {
      setLeagueFilter(match.id);
      setTeamFilter('ALL');
    }
  }, [searchParams, leagues]);

  useEffect(() => {
    setPage(1);
  }, [search, leagueFilter, teamFilter, roleFilter, overseasFilter, sortBy]);

  const handleViewStats = useCallback((p: Player) => {
    setStatsPlayer(p);
  }, []);

  const handleCloseStats = useCallback(() => {
    setStatsPlayer(null);
  }, []);

  const teamsInLeague = useMemo(() => {
    if (leagueFilter === 'ALL' || leagueFilter === 'NONE') return teams;
    return teams.filter((t) => t.league_id === leagueFilter);
  }, [teams, leagueFilter]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = players.filter((p) => {
      const assignedTeams = p.teams ?? [];
      const assignedTeamIds = p.team_ids ?? (p.team_id ? [p.team_id] : []);
      if (leagueFilter === 'NONE' && (p.league_id !== null || assignedTeams.length > 0)) {
        return false;
      }
      if (
        leagueFilter !== 'ALL' &&
        leagueFilter !== 'NONE' &&
        p.league_id !== leagueFilter &&
        !assignedTeams.some((t) => t.league_id === leagueFilter)
      ) {
        return false;
      }
      if (teamFilter === 'UNASSIGNED' && (p.team_id !== null || assignedTeamIds.length > 0)) {
        return false;
      }
      if (
        teamFilter !== 'ALL' &&
        teamFilter !== 'UNASSIGNED' &&
        p.team_id !== teamFilter &&
        !assignedTeamIds.includes(teamFilter)
      ) {
        return false;
      }
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (overseasFilter === 'OVERSEAS' && !p.is_overseas) return false;
      if (overseasFilter === 'DOMESTIC' && p.is_overseas) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.full_name ?? '').toLowerCase().includes(q) &&
        !p.nationality.toLowerCase().includes(q) &&
        !(p.team?.short_code ?? '').toLowerCase().includes(q) &&
        !(p.team?.name ?? '').toLowerCase().includes(q) &&
        !assignedTeams.some(
          (t) => t.short_code.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)
        ) &&
        !(p.batting_style ?? '').toLowerCase().includes(q) &&
        !(p.bowling_style ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'OVR_DESC') {
        return (b.overall_rating ?? -1) - (a.overall_rating ?? -1) || a.name.localeCompare(b.name);
      }
      if (sortBy === 'RUNS_DESC') return b.t20_runs - a.t20_runs || a.name.localeCompare(b.name);
      if (sortBy === 'WICKETS_DESC') {
        return b.t20_wickets - a.t20_wickets || a.name.localeCompare(b.name);
      }
      if (sortBy === 'SR_DESC') {
        return b.t20_strike_rate - a.t20_strike_rate || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
  }, [players, search, leagueFilter, teamFilter, roleFilter, overseasFilter, sortBy]);
  const pageCount = Math.max(1, Math.ceil(filteredPlayers.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visiblePlayers = filteredPlayers.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );
  const firstVisiblePlayer = filteredPlayers.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const lastVisiblePlayer = Math.min(currentPage * PAGE_SIZE, filteredPlayers.length);

  const clearFilters = () => {
    setSearch('');
    setLeagueFilter('ALL');
    setTeamFilter('ALL');
    setRoleFilter('ALL');
    setOverseasFilter('ALL');
    setSortBy('NAME_ASC');
  };

  if (!isSupabaseConfigured) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Page Header */}
      <section className="apple-card rounded-3xl bg-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-[#1D1D1F]">
            T20 Player Database
          </div>
          <h1 className="font-display text-lg sm:text-xl font-medium tracking-tight text-[#1D1D1F]">
            All Players
          </h1>
          <p className="text-xs text-[#6E6E73] max-w-2xl">
            Scout batting and bowling styles, compare T20 career numbers, and open full player profiles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="apple-surface px-4 py-2 text-xs font-semibold text-[#1D1D1F] ">
            {filteredPlayers.length} / {players.length} Players
          </div>
          <Link
            to="/results"
            className="apple-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span>View Results</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>

      {/* Search, Filters & Sort */}
      <section className="apple-card bg-white p-3 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-2 sm:gap-3">
          <div className="relative sm:col-span-2 xl:col-span-4">
            <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, country, club, or style"
              aria-label="Search players"
              className="apple-input w-full pl-8 sm:pl-10 pr-2 sm:pr-3.5 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className="sm:col-span-1 xl:col-span-2">
            <select
              value={leagueFilter}
              onChange={(e) => {
                setLeagueFilter(e.target.value);
                setTeamFilter('ALL');
              }}
              aria-label="Filter by league"
              className="apple-input w-full px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-semibold"
            >
              <option value="ALL">All Leagues</option>
              <option value="NONE">Global (No League)</option>
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-1 xl:col-span-3">
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              aria-label="Filter by team"
              className="apple-input w-full px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-semibold"
            >
              <option value="ALL">All Teams</option>
              <option value="UNASSIGNED">Free Agents</option>
              {teamsInLeague.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.short_code} — {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 xl:col-span-3">
            <div className="relative">
              <ArrowDownUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 text-[#86868B] pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort players"
                className="apple-input w-full pl-6 sm:pl-9 pr-1.5 sm:pr-3 py-2 text-[11px] sm:text-xs font-semibold"
              >
                <option value="NAME_ASC">Name: A–Z</option>
                <option value="OVR_DESC">Overall Rating: High–Low</option>
                <option value="RUNS_DESC">T20 Runs: High–Low</option>
                <option value="WICKETS_DESC">T20 Wickets: High–Low</option>
                <option value="SR_DESC">Strike Rate: High–Low</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="apple-segmented inline-flex w-fit items-center gap-0.5">
            <button
              type="button"
              onClick={() => setRoleFilter('ALL')}
              className={`px-2 sm:px-3 py-1 sm:py-1.5 text-[10px] sm:text-xs font-semibold transition-colors  whitespace-nowrap ${
                roleFilter === 'ALL'
                  ? 'apple-segment-active'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              All ({players.length})
            </button>
            {ROLES_ORDER.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`px-1.5 sm:px-3 py-1 sm:py-1.5 text-[10px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                  roleFilter === r
                    ? 'apple-segment-active'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="apple-segmented inline-flex w-fit items-center gap-0.5">
            {([
              { id: 'ALL', label: 'All' },
              { id: 'DOMESTIC', label: 'Domestic' },
              { id: 'OVERSEAS', label: 'Overseas' },
            ] as Array<{ id: OverseasFilter; label: string }>).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOverseasFilter(opt.id)}
                className={`px-1.5 sm:px-3 py-1 sm:py-1.5 text-[10px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                  overseasFilter === opt.id
                    ? 'apple-segment-active'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Player Grid Cards */}
      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="apple-card bg-white h-52" />
          ))}
        </div>
      ) : isError ? (
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-6 space-y-3">
          <h2 className="font-display text-lg text-[#1D1D1F]">Could Not Load Players</h2>
          <p className="text-xs font-medium text-[#1D1D1F]">
            {error instanceof Error ? error.message : 'Unexpected database error'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="apple-btn-white px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : filteredPlayers.length === 0 ? (
        <div className="apple-card bg-white p-10 text-center space-y-3">
          <h2 className="font-display text-xl text-[#1D1D1F]">No Matching Players</h2>
          <p className="text-sm text-[#6E6E73]">
            Try adjusting your search, club, role, or overseas filters.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="apple-btn-primary px-5 py-2.5 text-xs"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-4">
          {visiblePlayers.map((player) => (
            <PlayerCard
              key={player.id}
              player={player}
              variant="directory"
              onViewStats={handleViewStats}
            />
          ))}
        </div>
      )}

      {!isLoading && !isError && filteredPlayers.length > PAGE_SIZE && (
        <nav
          aria-label="Player pages"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
            Showing {firstVisiblePlayer}–{lastVisiblePlayer} of {filteredPlayers.length} players
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={currentPage === 1}
              className="apple-btn-white px-3 py-1.5 text-xs disabled:opacity-50"
            >
              Previous
            </button>
            <span className="min-w-16 text-center text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              {currentPage} / {pageCount}
            </span>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              disabled={currentPage === pageCount}
              className="apple-btn-white px-3 py-1.5 text-xs disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </nav>
      )}

      <PlayerStatsModal player={statsPlayer} onClose={handleCloseStats} />
    </main>
  );
}
