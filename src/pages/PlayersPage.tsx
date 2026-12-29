import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, ArrowRight, RefreshCw, Search } from 'lucide-react';
import { PlayerCard } from '../components/PlayerCard';
import { PlayerStatsModal } from '../components/PlayerStatsModal';
import { SetupBanner } from '../components/SetupBanner';
import { useLeagues, usePlayers, useTeams } from '../hooks/useQueries';
import { ROLE_META, ROLES_ORDER } from '../lib/constants';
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
  const hasActiveFilters = Boolean(
    search.trim() ||
    leagueFilter !== 'ALL' ||
    teamFilter !== 'ALL' ||
    roleFilter !== 'ALL' ||
    overseasFilter !== 'ALL' ||
    sortBy !== 'NAME_ASC'
  );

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
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      {/* Page Header */}
      <section className="flex flex-col justify-between gap-5 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div className="max-w-2xl">
          <div className="text-sm font-medium text-primary">Player directory</div>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">T20 players</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Compare roles, teams, and career numbers, then open a profile for the full record.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-5">
          <div className="text-sm text-muted-foreground" aria-live="polite">
            <span className="font-semibold tabular-nums text-foreground">{filteredPlayers.length}</span>
            <span> of </span>
            <span className="tabular-nums text-foreground">{players.length}</span>
            <span> players</span>
          </div>
          <Link to="/results" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:opacity-75">
            Results <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Search, Filters & Sort */}
      <section aria-label="Filter players" className="space-y-4 border-b border-border pb-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="block min-w-0 sm:col-span-2 xl:col-span-1">
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Search players</span>
            <span className="relative block">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, country, team, or style"
                aria-label="Search players"
                className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </span>
          </label>

          <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">League</span>
            <select
              value={leagueFilter}
              onChange={(e) => { setLeagueFilter(e.target.value); setTeamFilter('ALL'); }}
              aria-label="Filter by league"
              className="h-11 w-full rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            >
              <option value="ALL">All leagues</option>
              <option value="NONE">Global (no league)</option>
              {leagues.map((l) => <option key={l.id} value={l.id}>{l.code}</option>)}
            </select>
          </label>

          <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Team</span>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              aria-label="Filter by team"
              className="h-11 w-full rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            >
              <option value="ALL">All teams</option>
              <option value="UNASSIGNED">Free agents</option>
              {teamsInLeague.map((t) => <option key={t.id} value={t.id}>{t.short_code} ? {t.name}</option>)}
            </select>
          </label>

          <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Sort by</span>
            <span className="relative block">
              <ArrowDownUp aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort players"
                className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-sm font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              >
                <option value="NAME_ASC">Name (A to Z)</option>
                <option value="OVR_DESC">Overall rating (high to low)</option>
                <option value="RUNS_DESC">T20 runs (high to low)</option>
                <option value="WICKETS_DESC">T20 wickets (high to low)</option>
                <option value="SR_DESC">Strike rate (high to low)</option>
              </select>
            </span>
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">Role</span>
            <div role="group" aria-label="Filter by player role" className="flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={roleFilter === 'ALL'}
                onClick={() => setRoleFilter('ALL')}
                className={`min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${roleFilter === 'ALL' ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'}`}
              >All roles</button>
              {ROLES_ORDER.map((role) => (
                <button
                  key={role}
                  type="button"
                  aria-pressed={roleFilter === role}
                  onClick={() => setRoleFilter(role)}
                  className={`min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${roleFilter === role ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'}`}
                >{ROLE_META[role].fullName}</button>
              ))}
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">Player type</span>
            <div role="group" aria-label="Filter by player type" className="flex flex-wrap gap-1.5">
              {([
                { id: 'ALL', label: 'All players' },
                { id: 'DOMESTIC', label: 'Domestic' },
                { id: 'OVERSEAS', label: 'Overseas' },
              ] as Array<{ id: OverseasFilter; label: string }>).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={overseasFilter === opt.id}
                  onClick={() => setOverseasFilter(opt.id)}
                  className={`min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${overseasFilter === opt.id ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'}`}
                >{opt.label}</button>
              ))}
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex justify-end border-t border-border pt-3">
            <button type="button" onClick={clearFilters} className="text-xs font-medium text-primary transition-colors hover:opacity-75">
              Clear filters
            </button>
          </div>
        )}
      </section>

      {/* Player Grid Cards */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} aria-hidden="true" className="h-64 rounded-xl border border-border bg-card" />
          ))}
        </div>
      ) : isError ? (
        <div role="alert" className="space-y-3 rounded-xl border border-[#d6a9a5] bg-[#fbf2f1] p-6 dark:border-[#653c38] dark:bg-[#251817]">
          <h2 className="font-display text-lg font-semibold text-foreground">Could not load players</h2>
          <p className="text-sm text-muted-foreground">
            {error instanceof Error ? error.message : 'Unexpected database error'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Retry</span>
          </button>
        </div>
      ) : filteredPlayers.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-border bg-card px-6 py-12 text-center">
          <h2 className="font-display text-xl font-semibold text-foreground">No matching players</h2>
          <p className="text-sm text-muted-foreground">Try changing the search or filters.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-2 min-h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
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
        <nav aria-label="Player pages" className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Showing <span className="tabular-nums">{firstVisiblePlayer}?{lastVisiblePlayer}</span> of <span className="tabular-nums">{filteredPlayers.length}</span> players
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={currentPage === 1}
              className="min-h-10 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >Previous</button>
            <span className="min-w-16 text-center text-sm tabular-nums text-muted-foreground">
              {currentPage} / {pageCount}
            </span>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              disabled={currentPage === pageCount}
              className="min-h-10 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >Next</button>
          </div>
        </nav>
      )}

      <PlayerStatsModal player={statsPlayer} onClose={handleCloseStats} />
    </main>
  );
}
