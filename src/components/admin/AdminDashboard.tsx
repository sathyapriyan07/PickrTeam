import { useTheme } from '../../context/ThemeContext';
import { useAdminSquadCount, useLeagues, usePlayers, useTeams } from '../../hooks/useQueries';
import { getLeagueTheme, ROLE_META, ROLES_ORDER } from '../../lib/constants';
import { getDisplayCompetitionName } from '../../lib/resultsLeague';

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
          <div key={i} className="apple-card bg-white h-28" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="apple-card bg-white p-4">
          <div className="text-[11px] font-normal text-[#6E6E73]">Total Leagues</div>
          <div className="text-xl font-medium text-[#1D1D1F]  mt-1">
            {leagues.length}
          </div>
          <div className="text-[10px] font-medium text-[#1D1D1F] mt-1 ">
            {leagues.filter((l) => l.is_active).length} active
          </div>
        </div>

        <div className="apple-card bg-white p-4">
          <div className="text-[11px] font-normal text-[#6E6E73]">Total Teams</div>
          <div className="text-xl font-medium text-[#1D1D1F]  mt-1">
            {teams.length}
          </div>
          <div className="text-[10px] font-medium text-[#1D1D1F] mt-1 ">
            {teams.filter((t) => t.is_active).length} active
          </div>
        </div>

        <div className="apple-card bg-white p-4">
          <div className="text-[11px] font-normal text-[#6E6E73]">Total Players</div>
          <div className="text-xl font-medium text-[#1D1D1F]  mt-1">
            {players.length}
          </div>
          <div className="text-[10px] font-medium text-[#1D1D1F] mt-1 ">
            {players.filter((p) => p.is_active).length} active
          </div>
        </div>

        <div className="apple-card bg-white p-4">
          <div className="text-[11px] font-normal text-[#6E6E73]">Saved Squads</div>
          <div className="text-xl font-medium text-[#1D1D1F]  mt-1">
            {totalSquads}
          </div>
          <div className="text-[10px] font-normal text-[#86868B] mt-1">
            User lineups
          </div>
        </div>
      </div>

      {/* Counts Per League */}
      <section className="apple-card rounded-3xl bg-white p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-2.5">
          <h2 className="font-display text-sm sm:text-base font-medium text-[#1D1D1F]">
            Counts Per League
          </h2>
          <span className="text-[11px] font-normal text-[#6E6E73] ">
            Global / Unassigned:{' '}
            {players.filter((p) => !p.league_id && (p.teams?.length ?? 0) === 0).length} · Available
            in all leagues
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                className="rounded-2xl border border-black/[0.06] p-3.5 flex items-center justify-between gap-3"
                style={{ backgroundColor: theme.tintBg }}
              >
                <div className="min-w-0">
                  <div className="font-display text-base font-medium text-[#1D1D1F]">
                    {getDisplayCompetitionName(league.code)}
                  </div>
                  <div className="text-[11px] text-[#6E6E73] truncate">
                    {getDisplayCompetitionName(league.name)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-[11px]  shrink-0">
                  <div className="bg-white/90 rounded-xl border border-black/[0.06] px-2 py-1 text-center">
                    <div className="text-[9px] font-normal text-[#6E6E73]">Teams</div>
                    <div className="text-xs font-medium text-[#1D1D1F]">
                      {league.team_count}
                    </div>
                  </div>
                  <div className="bg-white/90 rounded-xl border border-black/[0.06] px-2 py-1 text-center">
                    <div className="text-[9px] font-normal text-[#6E6E73]">Players</div>
                    <div className="text-xs font-medium text-[#1D1D1F]">
                      {league.player_count}
                    </div>
                  </div>
                  <div className="bg-white/90 rounded-xl border border-black/[0.06] px-2 py-1 text-center">
                    <div className="text-[9px] font-normal text-[#6E6E73]">OS</div>
                    <div className="text-xs font-medium text-[#1D1D1F]">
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
      <section className="apple-card rounded-3xl bg-white p-4 sm:p-5 space-y-3.5">
        <h2 className="font-display text-sm sm:text-base font-medium text-[#1D1D1F] border-b border-black/[0.06] pb-2.5">
          Players Per Role
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {ROLES_ORDER.map((role) => {
            const meta = ROLE_META[role];
            const rolePlayers = players.filter((p) => p.role === role);
            const activeRolePlayers = rolePlayers.filter((p) => p.is_active).length;
            return (
              <div
                key={role}
                className="rounded-2xl border border-black/[0.05] p-3.5 space-y-1"
                style={{ backgroundColor: isDark ? meta.darkBg : meta.bg }}
              >
                <div
                  className="flex items-center gap-1.5 text-[11px] font-medium"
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
                <div className="text-xl font-medium text-[#1D1D1F] ">
                  {rolePlayers.length}
                </div>
                <div className="text-[10px] font-normal text-[#6E6E73] ">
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
