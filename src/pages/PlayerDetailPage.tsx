import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Shield } from 'lucide-react';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { RoleBadge } from '../components/RoleBadge';
import { SetupBanner } from '../components/SetupBanner';
import { usePlayerById } from '../hooks/useQueries';
import { ROLE_META, sanitizeUrl } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';

export function PlayerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: player, isLoading, isError, error } = usePlayerById(id);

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

  if (isError || !player) {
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

  const valueColorStyle = (accent?: 'blue' | 'green' | 'purple') => {
    if (accent === 'blue') return 'text-[#0056B3]';
    if (accent === 'green') return 'text-[#136B36]';
    if (accent === 'purple') return 'text-[#5841C0]';
    return 'text-[#1D1D1F]';
  };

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
                <div className="text-[11px] sm:text-xs font-semibold text-[#6E6E73] truncate">
                  {roleMeta.fullName} · {player.nationality}
                </div>
                <h1 className="font-display text-2xl sm:text-4xl tracking-tight text-[#1D1D1F] mt-0.5 sm:mt-1 truncate">
                  {player.name}
                </h1>
              </div>

              {player.overall_rating !== null && player.overall_rating !== undefined && (
                <div className="shrink-0 rounded-xl sm:rounded-2xl bg-[#052E5C] text-white px-2.5 py-1.5 sm:px-4 sm:py-2 text-center shadow-xs">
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

      {/* Headline T20 Summary List */}
      <section className="apple-card bg-white overflow-hidden">
        <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 sm:px-6 py-3">
          <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">T20 Overview</h2>
        </div>
        <dl className="divide-y divide-black/[0.06]">
          {[
            { label: 'Matches', value: player.t20_matches },
            { label: 'Total Runs', value: player.t20_runs, accent: 'blue' as const },
            { label: 'Wickets', value: player.t20_wickets, accent: 'purple' as const },
            { label: 'Strike Rate', value: player.t20_strike_rate.toFixed(2), accent: 'green' as const },
          ].map((item) => (
            <div
              key={item.label}
              className="px-5 sm:px-6 py-3 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
            >
              <dt className="text-sm font-medium text-[#6E6E73]">{item.label}</dt>
              <dd
                className={`font-display text-lg sm:text-xl font-bold tabular-nums ${valueColorStyle(
                  item.accent
                )}`}
              >
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Full T20 Career Breakdown Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 apple-card bg-white overflow-hidden">
          <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 sm:px-6 py-3">
            <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">
              T20 Batting Career
            </h2>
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

        <section className="lg:col-span-5 apple-card bg-white overflow-hidden">
          <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 sm:px-6 py-3">
            <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">
              T20 Bowling Career
            </h2>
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
      </div>
    </main>
  );
}
