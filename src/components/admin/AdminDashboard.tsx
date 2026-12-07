import { useTheme } from '../../context/ThemeContext';
import { useAdminSquadCount, useLeagues, usePlayers, useTeams } from '../../hooks/useQueries';
import { getLeagueTheme, ROLE_META, ROLES_ORDER } from '../../lib/constants';

export function AdminDashboard() {
  const { isDark } = useTheme();
  const { data: leagues = [], isLoading: lLoading } = useLeagues(false);
  const { data: teams = [], isLoading: tLoading } = useTeams(undefined, false);
  const { data: players = [], isLoading: pLoading } = usePlayers(undefined, false);
  const { data: totalSquads = 0 } = useAdminSquadCount(true);

  const loading = lLoading || tLoading || pLoading;

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="apple-card bg-white h-28 animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="apple-card bg-white p-5">
          <div className="text-xs font-medium text-[#6E6E73]">Total Leagues</div>
          <div className="font-display text-3xl font-bold text-[#1D1D1F] tabular-nums mt-1.5">
            {leagues.length}
          </div>
          <div className="text-[11px] font-semibold text-[#007AFF] mt-1 tabular-nums">
            {leagues.filter((l) => l.is_active).length} active
          </div>
        </div>

        <div className="apple-card bg-white p-5">
          <div className="text-xs font-medium text-[#6E6E73]">Total Teams</div>
          <div className="font-display text-3xl font-bold text-[#1D1D1F] tabular-nums mt-1.5">
            {teams.length}
          </div>
          <div className="text-[11px] font-semibold text-[#157347] mt-1 tabular-nums">
            {teams.filter((t) => t.is_active).length} active
          </div>
        </div>

        <div className="apple-card bg-white p-5">
          <div className="text-xs font-medium text-[#6E6E73]">Total Players</div>
          <div className="font-display text-3xl font-bold text-[#1D1D1F] tabular-nums mt-1.5">
            {players.length}
          </div>
          <div className="text-[11px] font-semibold text-[#5841C0] mt-1 tabular-nums">
            {players.filter((p) => p.is_active).length} active
          </div>
        </div>

        <div className="apple-card bg-white p-5">
          <div className="text-xs font-medium text-[#6E6E73]">Saved Squads</div>
          <div className="font-display text-3xl font-bold text-[#1D1D1F] tabular-nums mt-1.5">
            {totalSquads}
          </div>
          <div className="text-[11px] font-medium text-[#86868B] mt-1">
            User lineups
          </div>
        </div>
      </div>

      {/* Counts Per League */}
      <section className="apple-card rounded-3xl bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3">
          <h2 className="font-display text-lg text-[#1D1D1F]">
            Counts Per League
          </h2>
          <span className="text-xs font-medium text-[#6E6E73] tabular-nums">
            Global / Unassigned:{' '}
            {players.filter((p) => !p.league_id && (p.teams?.length ?? 0) === 0).length} · Available
            in all leagues
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {leagues.map((league) => {
            const theme = getLeagueTheme(league.code, isDark);
            const leaguePlayers = players.filter(
              (p) =>
                p.league_id === league.id ||
                (p.teams ?? []).some((t) => t.league_id === league.id)
            );
            const overseasCount = leaguePlayers.filter((p) => p.is_overseas).length;
            return (
              <div
                key={league.id}
                className="rounded-2xl border border-black/[0.06] p-4 flex items-center justify-between gap-4"
                style={{ backgroundColor: theme.tintBg }}
              >
                <div className="min-w-0">
                  <div className="font-display text-xl text-[#1D1D1F]">{league.code}</div>
                  <div className="text-xs text-[#6E6E73] truncate">{league.name}</div>
                </div>
                <div className="flex items-center gap-2 text-xs tabular-nums shrink-0">
                  <div className="bg-white/90 rounded-xl border border-black/[0.06] px-2.5 py-1.5 text-center">
                    <div className="text-[10px] font-medium text-[#6E6E73]">Teams</div>
                    <div className="font-display text-base font-bold text-[#1D1D1F]">
                      {league.team_count}
                    </div>
                  </div>
                  <div className="bg-white/90 rounded-xl border border-black/[0.06] px-2.5 py-1.5 text-center">
                    <div className="text-[10px] font-medium text-[#6E6E73]">Players</div>
                    <div className="font-display text-base font-bold text-[#1D1D1F]">
                      {league.player_count}
                    </div>
                  </div>
                  <div className="bg-white/90 rounded-xl border border-black/[0.06] px-2.5 py-1.5 text-center">
                    <div className="text-[10px] font-medium text-[#6E6E73]">OS</div>
                    <div className="font-display text-base font-bold text-[#1D1D1F]">
                      {overseasCount}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Players Per Role */}
      <section className="apple-card rounded-3xl bg-white p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg text-[#1D1D1F] border-b border-black/[0.06] pb-3">
          Players Per Role
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {ROLES_ORDER.map((role) => {
            const meta = ROLE_META[role];
            const rolePlayers = players.filter((p) => p.role === role);
            const activeRolePlayers = rolePlayers.filter((p) => p.is_active).length;
            return (
              <div
                key={role}
                className="rounded-2xl border border-black/[0.05] p-4 space-y-1"
                style={{ backgroundColor: isDark ? meta.darkBg : meta.bg }}
              >
                <div
                  className="flex items-center gap-1.5 text-xs font-semibold"
                  style={{ color: isDark ? meta.darkText : meta.text }}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: meta.dot }}
                    aria-hidden="true"
                  />
                  <span>
                    {meta.fullName} ({meta.label})
                  </span>
                </div>
                <div className="font-display text-3xl font-bold text-[#1D1D1F] tabular-nums">
                  {rolePlayers.length}
                </div>
                <div className="text-[11px] font-medium text-[#6E6E73] tabular-nums">
                  {activeRolePlayers} active
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
