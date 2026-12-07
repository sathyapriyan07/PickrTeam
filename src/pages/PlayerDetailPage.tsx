import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Shield } from 'lucide-react';
import { NationalityFlag } from '../components/NationalityFlag';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { RoleBadge } from '../components/RoleBadge';
import { SetupBanner } from '../components/SetupBanner';
import { usePlayerById, usePlayers } from '../hooks/useQueries';
import { ROLE_META, sanitizeUrl } from '../lib/constants';
import {
  computeDerivedEfficiency,
  computeRoleBenchmarks,
  type StatBenchmark,
} from '../lib/playerAnalytics';
import { isSupabaseConfigured } from '../lib/supabase';

export function PlayerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: player, isLoading, isError, error } = usePlayerById(id);
  const { data: activePool = [] } = usePlayers(undefined, true);

  const efficiency = useMemo(
    () => (player ? computeDerivedEfficiency(player) : null),
    [player]
  );

  const benchmarks = useMemo(
    () => (player ? computeRoleBenchmarks(player, activePool) : null),
    [player, activePool]
  );

  if (!isSupabaseConfigured) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  if (isLoading) {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-9 w-40 rounded-xl bg-black/[0.06] animate-pulse" />
        <div className="apple-card bg-white h-56 animate-pulse" />
        <div className="apple-card bg-white h-64 animate-pulse" />
      </main>
    );
  }

  if (isError || !player || !efficiency || !benchmarks) {
    return (
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-8 space-y-4">
          <h1 className="font-display text-2xl text-[#B42318]">Player Not Found</h1>
          <p className="text-sm text-[#B42318]">
            {isError && error instanceof Error
              ? error.message
              : 'This player record does not exist or could not be loaded.'}
          </p>
          <Link to="/players" className="inline-block apple-btn-white px-5 py-2.5 text-xs">
            Back to Players
          </Link>
        </div>
      </main>
    );
  }

  const teamLogo = sanitizeUrl(player.team?.logo_url);
  const photoUrl = sanitizeUrl(player.image_url);
  const roleMeta = ROLE_META[player.role];
  const builderLeagueCode = player.league?.code ?? 'IPL';
  const isBowler = player.role === 'BOWL';

  const battingStats = [
    { label: 'Innings', value: player.t20_innings },
    { label: 'Runs', value: player.t20_runs, accent: 'blue' as const },
    { label: 'Not Outs', value: player.t20_not_outs },
    { label: 'Highest Score', value: player.t20_highest || '0' },
    { label: 'Batting Avg', value: player.t20_avg.toFixed(2) },
    { label: 'Strike Rate', value: player.t20_strike_rate.toFixed(2), accent: 'green' as const },
    { label: '50s', value: player.t20_50s },
    { label: '100s', value: player.t20_100s },
    { label: '4s', value: player.t20_4s },
    { label: '6s', value: player.t20_6s },
  ];

  const bowlingStats = [
    { label: 'Matches', value: player.t20_matches },
    { label: 'Wickets', value: player.t20_wickets, accent: 'purple' as const },
    { label: 'Best Bowling', value: player.t20_best_bowling || '0/0' },
    { label: 'Economy', value: player.t20_economy.toFixed(2) },
    { label: 'Bowling Avg', value: player.t20_bowling_avg.toFixed(2) },
  ];

  const overviewBenchmarkedRows: Array<{
    label: string;
    value: string | number;
    accent: 'blue' | 'green' | 'purple';
    barColor: string;
    avgDisplay: string;
    benchmark: StatBenchmark;
  }> = isBowler
    ? [
        {
          label: 'Wickets',
          value: player.t20_wickets,
          accent: 'purple',
          barColor: '#5856D6',
          avgDisplay: benchmarks.wickets.roleAverage.toFixed(0),
          benchmark: benchmarks.wickets,
        },
        {
          label: 'Economy',
          value: player.t20_economy.toFixed(2),
          accent: 'green',
          barColor: '#159947',
          avgDisplay: benchmarks.economy.roleAverage.toFixed(2),
          benchmark: benchmarks.economy,
        },
        {
          label: 'Total Runs',
          value: player.t20_runs,
          accent: 'blue',
          barColor: '#007AFF',
          avgDisplay: benchmarks.runs.roleAverage.toFixed(0),
          benchmark: benchmarks.runs,
        },
        {
          label: 'Strike Rate',
          value: player.t20_strike_rate.toFixed(2),
          accent: 'green',
          barColor: '#159947',
          avgDisplay: benchmarks.strikeRate.roleAverage.toFixed(2),
          benchmark: benchmarks.strikeRate,
        },
      ]
    : [
        {
          label: 'Total Runs',
          value: player.t20_runs,
          accent: 'blue',
          barColor: '#007AFF',
          avgDisplay: benchmarks.runs.roleAverage.toFixed(0),
          benchmark: benchmarks.runs,
        },
        {
          label: 'Strike Rate',
          value: player.t20_strike_rate.toFixed(2),
          accent: 'green',
          barColor: '#159947',
          avgDisplay: benchmarks.strikeRate.roleAverage.toFixed(2),
          benchmark: benchmarks.strikeRate,
        },
        {
          label: 'Wickets',
          value: player.t20_wickets,
          accent: 'purple',
          barColor: '#5856D6',
          avgDisplay: benchmarks.wickets.roleAverage.toFixed(0),
          benchmark: benchmarks.wickets,
        },
        {
          label: 'Economy',
          value: player.t20_economy.toFixed(2),
          accent: 'green',
          barColor: '#159947',
          avgDisplay: benchmarks.economy.roleAverage.toFixed(2),
          benchmark: benchmarks.economy,
        },
      ];

  const battingEfficiencyRows = [
    {
      label: 'Boundary %',
      hint:
        player.t20_runs > 0
          ? `${efficiency.boundaryRuns} of ${player.t20_runs} runs via 4s & 6s`
          : 'Runs from 4s & 6s',
      value: efficiency.boundaryPct !== null ? `${efficiency.boundaryPct.toFixed(1)}%` : '—',
      accent: 'blue' as const,
    },
    {
      label: 'Balls per Boundary',
      hint: 'Average balls faced per 4 or 6',
      value:
        efficiency.ballsPerBoundary !== null
          ? efficiency.ballsPerBoundary.toFixed(1)
          : '—',
    },
    {
      label: 'Impact Index',
      hint: 'Batting Avg + Strike Rate',
      value: efficiency.impactIndex !== null ? efficiency.impactIndex.toFixed(1) : '—',
      accent: 'green' as const,
    },
  ];

  const bowlingEfficiencyRows = [
    {
      label: 'Dot / Control Indicator',
      hint:
        player.t20_economy > 0
          ? `Derived from Econ ${player.t20_economy.toFixed(2)} vs Avg ${player.t20_bowling_avg.toFixed(2)}`
          : 'Requires bowling economy',
      value:
        efficiency.controlScore !== null
          ? `${efficiency.controlScore}/100 · ${efficiency.controlLabel}`
          : '—',
      accent: 'purple' as const,
    },
    {
      label: 'Wickets per Match',
      hint:
        player.t20_matches > 0
          ? `${player.t20_wickets} wickets in ${player.t20_matches} matches`
          : 'Career strike rate per match',
      value:
        efficiency.wicketsPerMatch !== null
          ? efficiency.wicketsPerMatch.toFixed(2)
          : '—',
    },
  ];

  const valueColorStyle = (accent?: 'blue' | 'green' | 'purple') => {
    if (accent === 'blue') return 'text-[#0056B3]';
    if (accent === 'green') return 'text-[#136B36]';
    if (accent === 'purple') return 'text-[#5841C0]';
    return 'text-[#1D1D1F]';
  };

  const BattingBreakdownCard = (
    <section
      key="batting-career"
      className="lg:col-span-7 apple-card bg-white overflow-hidden"
    >
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 sm:px-6 py-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">
          T20 Batting Career
        </h2>
        {!isBowler && (
          <span className="text-[11px] font-semibold text-[#007AFF]">Primary Craft</span>
        )}
      </div>
      <dl className="divide-y divide-black/[0.06]">
        {battingStats.map((stat) => (
          <div
            key={stat.label}
            className="px-5 sm:px-6 py-2.5 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
          >
            <dt className="text-sm font-medium text-[#6E6E73]">{stat.label}</dt>
            <dd
              className={`font-display text-base sm:text-lg font-bold tabular-nums ${valueColorStyle(
                stat.accent
              )}`}
            >
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );

  const BowlingBreakdownCard = (
    <section
      key="bowling-career"
      className="lg:col-span-5 apple-card bg-white overflow-hidden"
    >
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 sm:px-6 py-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">
          T20 Bowling Career
        </h2>
        {isBowler && (
          <span className="text-[11px] font-semibold text-[#5856D6]">Primary Craft</span>
        )}
      </div>
      <dl className="divide-y divide-black/[0.06]">
        {bowlingStats.map((stat) => (
          <div
            key={stat.label}
            className="px-5 sm:px-6 py-2.5 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
          >
            <dt className="text-sm font-medium text-[#6E6E73]">{stat.label}</dt>
            <dd
              className={`font-display text-base sm:text-lg font-bold tabular-nums ${valueColorStyle(
                stat.accent
              )}`}
            >
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );

  const BattingEfficiencyCard = (
    <section
      key="batting-efficiency"
      className="lg:col-span-6 apple-card bg-white overflow-hidden"
    >
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 sm:px-6 py-3">
        <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">
          Batting Efficiency Metrics
        </h2>
      </div>
      <dl className="divide-y divide-black/[0.06]">
        {battingEfficiencyRows.map((row) => (
          <div
            key={row.label}
            className="px-5 sm:px-6 py-3 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
          >
            <dt className="min-w-0">
              <div className="text-sm font-medium text-[#1D1D1F]">{row.label}</div>
              <div className="text-[11px] text-[#86868B]">{row.hint}</div>
            </dt>
            <dd
              className={`font-display text-base sm:text-lg font-bold tabular-nums shrink-0 ${valueColorStyle(
                row.accent
              )}`}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );

  const BowlingEfficiencyCard = (
    <section
      key="bowling-efficiency"
      className="lg:col-span-6 apple-card bg-white overflow-hidden"
    >
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 sm:px-6 py-3">
        <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">
          Bowling Efficiency Metrics
        </h2>
      </div>
      <dl className="divide-y divide-black/[0.06]">
        {bowlingEfficiencyRows.map((row) => (
          <div
            key={row.label}
            className="px-5 sm:px-6 py-3 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
          >
            <dt className="min-w-0">
              <div className="text-sm font-medium text-[#1D1D1F]">{row.label}</div>
              <div className="text-[11px] text-[#86868B]">{row.hint}</div>
            </dt>
            <dd
              className={`font-display text-base sm:text-lg font-bold tabular-nums shrink-0 ${valueColorStyle(
                row.accent
              )}`}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Action Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/players"
          className="apple-btn-white rounded-full px-4 py-2 text-xs inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Players</span>
        </Link>

        <Link
          to={`/build/${builderLeagueCode}`}
          className="apple-btn-primary rounded-full px-5 py-2 text-xs inline-flex items-center gap-1.5"
        >
          <span>Draft in Squad Builder</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Player Hero Card */}
      <section className="apple-card rounded-3xl bg-white overflow-hidden">
        <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-4 sm:px-6 py-3 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-2.5 text-[11px] sm:text-xs text-[#6E6E73] min-w-0">
            <RoleBadge role={player.role} />
            <span className="inline-flex items-center gap-1.5 font-medium text-[#1D1D1F] truncate">
              {teamLogo ? (
                <img
                  src={teamLogo}
                  alt={player.team?.name ?? 'Club'}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 rounded object-cover border border-black/10 shrink-0"
                />
              ) : (
                <Shield className="w-3.5 h-3.5 text-[#86868B] shrink-0" />
              )}
              <span className="truncate">
                {player.team ? `${player.team.short_code} — ${player.team.name}` : 'Free Agent'}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium text-[#6E6E73] shrink-0">
            <span>{player.league ? player.league.code : 'All Leagues'}</span>
            <span aria-hidden="true">·</span>
            <span className={player.is_overseas ? 'text-[#007AFF] font-semibold' : 'text-[#157347] font-semibold'}>
              {player.is_overseas ? 'Overseas' : 'Domestic'}
            </span>
          </div>
        </div>

        <div className="px-4 pt-4 sm:px-8 sm:pt-8 pb-0 flex flex-row items-end gap-3.5 sm:gap-6">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt={player.name}
              referrerPolicy="no-referrer"
              className="w-24 h-28 sm:w-44 sm:h-48 shrink-0 self-end object-contain object-bottom block select-none"
            />
          ) : (
            <div className="shrink-0 self-end pb-4 sm:pb-8">
              <PlayerAvatar
                name={player.name}
                imageUrl={null}
                accentHex={player.team?.color_hex ?? '#007AFF'}
                size="lg"
              />
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-2.5 sm:space-y-4 pb-4 sm:pb-8">
            <div className="flex items-start justify-between gap-2 sm:gap-3">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 max-w-full text-[11px] sm:text-xs font-semibold text-[#6E6E73]">
                  <span className="shrink-0">{roleMeta.fullName}</span>
                  <span aria-hidden="true">·</span>
                  <NationalityFlag nationality={player.nationality} size="sm" />
                  <span className="truncate">{player.nationality}</span>
                </div>
                <h1 className="font-display text-2xl sm:text-4xl tracking-tight text-[#1D1D1F] mt-0.5 sm:mt-1 truncate">
                  {player.name}
                </h1>
              </div>

              {player.overall_rating !== null && player.overall_rating !== undefined && (
                <div className="shrink-0 rounded-xl sm:rounded-2xl bg-[#052E5C] dark:border dark:border-white/15 text-white px-2.5 py-1.5 sm:px-4 sm:py-2 text-center shadow-xs">
                  <div className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-white/75">
                    OVR Rating
                  </div>
                  <div className="font-display text-lg sm:text-2xl font-extrabold leading-tight tabular-nums">
                    {player.overall_rating}
                  </div>
                </div>
              )}
            </div>

            <div
              className={`grid ${
                player.role === 'WK' || player.role === 'BAT' ? 'grid-cols-1' : 'grid-cols-2'
              } gap-2 sm:gap-3`}
            >
              <div className="apple-surface p-2.5 sm:p-3.5">
                <div className="text-[10px] sm:text-[11px] font-medium text-[#6E6E73]">Batting Style</div>
                <div className="text-xs sm:text-base font-semibold text-[#1D1D1F] mt-0.5 truncate">
                  {player.batting_style || 'Not specified'}
                </div>
              </div>

              {player.role !== 'WK' && player.role !== 'BAT' && (
                <div className="apple-surface p-2.5 sm:p-3.5">
                  <div className="text-[10px] sm:text-[11px] font-medium text-[#6E6E73]">Bowling Style</div>
                  <div className="text-xs sm:text-base font-semibold text-[#1D1D1F] mt-0.5 truncate">
                    {player.bowling_style || 'Not specified'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Headline T20 Summary + Role Percentile Benchmarks */}
      <section className="apple-card bg-white overflow-hidden">
        <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">T20 Overview</h2>
          <span className="text-[11px] font-medium text-[#6E6E73] tabular-nums">
            Benchmarked vs {benchmarks.peerCount} active {benchmarks.rolePlural}
          </span>
        </div>
        <dl className="divide-y divide-black/[0.06]">
          <div className="px-5 sm:px-6 py-3 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors">
            <dt className="text-sm font-medium text-[#6E6E73]">Matches</dt>
            <dd className="font-display text-lg sm:text-xl font-bold tabular-nums text-[#1D1D1F]">
              {player.t20_matches}
            </dd>
          </div>

          {overviewBenchmarkedRows.map((item) => (
            <div
              key={item.label}
              className="px-5 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-6 hover:bg-[#FAFAFC] transition-colors"
            >
              <div className="flex items-center justify-between sm:justify-start gap-4 sm:min-w-[140px]">
                <dt className="text-sm font-medium text-[#6E6E73]">{item.label}</dt>
                <dd
                  className={`sm:hidden font-display text-lg font-bold tabular-nums ${valueColorStyle(
                    item.accent
                  )}`}
                >
                  {item.value}
                </dd>
              </div>

              <div className="flex-1 max-w-md space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className={`font-semibold ${
                      item.benchmark.hasData && item.benchmark.aboveAverage
                        ? 'text-[#136B36]'
                        : 'text-[#6E6E73]'
                    }`}
                  >
                    {item.benchmark.summaryText}
                  </span>
                  {item.benchmark.roleAverage > 0 && (
                    <span className="text-[#86868B] tabular-nums shrink-0">
                      Role avg {item.avgDisplay}
                    </span>
                  )}
                </div>
                <div
                  className="h-1.5 w-full rounded-full bg-black/[0.06] overflow-hidden"
                  role="progressbar"
                  aria-valuenow={item.benchmark.barPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${item.label} percentile among ${benchmarks.rolePlural}`}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${item.benchmark.hasData ? item.benchmark.barPct : 0}%`,
                      backgroundColor: item.barColor,
                    }}
                  />
                </div>
              </div>

              <dd
                className={`hidden sm:block font-display text-xl font-bold tabular-nums shrink-0 min-w-[72px] text-right ${valueColorStyle(
                  item.accent
                )}`}
              >
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Derived T20 Efficiency Metrics (role-prioritized order) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {isBowler ? (
          <>
            {BowlingEfficiencyCard}
            {BattingEfficiencyCard}
          </>
        ) : (
          <>
            {BattingEfficiencyCard}
            {BowlingEfficiencyCard}
          </>
        )}
      </div>

      {/* Full T20 Career Breakdown Lists (role-prioritized order) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {isBowler ? (
          <>
            {BowlingBreakdownCard}
            {BattingBreakdownCard}
          </>
        ) : (
          <>
            {BattingBreakdownCard}
            {BowlingBreakdownCard}
          </>
        )}
      </div>
    </main>
  );
}
