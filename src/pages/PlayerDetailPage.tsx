import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Shield } from 'lucide-react';
import { NationalityFlag } from '../components/NationalityFlag';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { RoleBadge } from '../components/RoleBadge';
import { SetupBanner } from '../components/SetupBanner';
import { usePlayerById } from '../hooks/useQueries';
import { ROLE_META, sanitizeUrl } from '../lib/constants';
import { getAvailablePlayerFormats, getPlayerFormatStats } from '../lib/formatStats';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketFormat, PlayerTeamSummary } from '../types/database';

export function PlayerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: player, isLoading, isError, error } = usePlayerById(id);
  const [selectedFormat, setSelectedFormat] = useState<CricketFormat>('T20');

  useEffect(() => {
    if (player) {
      const fmts = getAvailablePlayerFormats(player);
      setSelectedFormat(fmts[0] ?? 'T20');
    }
  }, [player]);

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

  const photoUrl = sanitizeUrl(player.image_url);
  const roleMeta = ROLE_META[player.role];
  const assignedTeams: PlayerTeamSummary[] =
    player.teams && player.teams.length > 0
      ? player.teams
      : player.team
      ? [player.team]
      : [];
  const leagueCodes = Array.from(
    new Set(
      [player.league?.code, ...assignedTeams.map((t) => t.league?.code)].filter(
        (code): code is string => Boolean(code)
      )
    )
  );
  const builderLeagueCode = player.league?.code ?? leagueCodes[0] ?? 'IPL';
  const isBowler = player.role === 'BOWL';

  const availableFormats = getAvailablePlayerFormats(player);
  const activeFormat = availableFormats.includes(selectedFormat)
    ? selectedFormat
    : availableFormats[0] ?? 'T20';
  const formatStats = getPlayerFormatStats(player, activeFormat);

  const battingStats = [
    { label: 'Innings', value: formatStats.innings },
    { label: 'Runs', value: formatStats.runs },
    { label: 'Not Outs', value: formatStats.not_outs },
    { label: 'Highest Score', value: formatStats.highest || '0' },
    { label: 'Batting Avg', value: formatStats.avg.toFixed(2) },
    { label: 'Strike Rate', value: formatStats.strike_rate.toFixed(2) },
    { label: '50s', value: formatStats.fifties },
    { label: '100s', value: formatStats.hundreds },
    { label: '4s', value: formatStats.fours },
    { label: '6s', value: formatStats.sixes },
  ];

  const bowlingStats = [
    { label: 'Matches', value: formatStats.matches },
    { label: 'Wickets', value: formatStats.wickets },
    { label: 'Best Bowling', value: formatStats.best_bowling || '0/0' },
    { label: 'Economy', value: formatStats.economy.toFixed(2) },
    { label: 'Bowling Avg', value: formatStats.bowling_avg.toFixed(2) },
  ];

  const overviewRows: Array<{
    label: string;
    value: string | number;
  }> = isBowler
    ? [
        { label: 'Matches', value: formatStats.matches },
        { label: 'Wickets', value: formatStats.wickets },
        { label: 'Economy', value: formatStats.economy.toFixed(2) },
        { label: 'Total Runs', value: formatStats.runs },
        { label: 'Strike Rate', value: formatStats.strike_rate.toFixed(2) },
      ]
    : [
        { label: 'Matches', value: formatStats.matches },
        { label: 'Total Runs', value: formatStats.runs },
        { label: 'Strike Rate', value: formatStats.strike_rate.toFixed(2) },
        { label: 'Wickets', value: formatStats.wickets },
        { label: 'Economy', value: formatStats.economy.toFixed(2) },
      ];

  const BattingBreakdownCard = (
    <section
      key="batting-career"
      className="lg:col-span-7 apple-card bg-white overflow-hidden"
    >
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 sm:px-6 py-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">
          {activeFormat} Batting Career
        </h2>
        {!isBowler && (
          <span className="text-[11px] font-semibold text-[#6E6E73]">Primary Craft</span>
        )}
      </div>
      <dl className="divide-y divide-black/[0.06]">
        {battingStats.map((stat) => (
          <div
            key={stat.label}
            className="px-5 sm:px-6 py-2.5 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
          >
            <dt className="text-sm font-medium text-[#6E6E73]">{stat.label}</dt>
            <dd className="font-display text-base sm:text-lg font-bold tabular-nums text-[#1D1D1F]">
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
          {activeFormat} Bowling Career
        </h2>
        {isBowler && (
          <span className="text-[11px] font-semibold text-[#6E6E73]">Primary Craft</span>
        )}
      </div>
      <dl className="divide-y divide-black/[0.06]">
        {bowlingStats.map((stat) => (
          <div
            key={stat.label}
            className="px-5 sm:px-6 py-2.5 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
          >
            <dt className="text-sm font-medium text-[#6E6E73]">{stat.label}</dt>
            <dd className="font-display text-base sm:text-lg font-bold tabular-nums text-[#1D1D1F]">
              {stat.value}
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
        <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-4 sm:px-6 py-3 sm:py-3.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 text-[11px] sm:text-xs text-[#6E6E73] min-w-0">
            <RoleBadge role={player.role} />
            {assignedTeams.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1D1D1F]">
                <Shield className="w-3.5 h-3.5 text-[#86868B] shrink-0" />
                <span>Free Agent</span>
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                {assignedTeams.map((team) => {
                  const logo = sanitizeUrl(team.logo_url);
                  return (
                    <span
                      key={team.id}
                      className="inline-flex items-center gap-1.5 font-medium text-[#1D1D1F]"
                    >
                      {logo ? (
                        <img
                          src={logo}
                          alt={team.name}
                          referrerPolicy="no-referrer"
                          className="w-4 h-4 rounded object-cover border border-black/10 shrink-0"
                        />
                      ) : (
                        <Shield className="w-3.5 h-3.5 text-[#86868B] shrink-0" />
                      )}
                      <span>
                        {assignedTeams.length === 1
                          ? `${team.short_code} — ${team.name}`
                          : team.short_code}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium text-[#6E6E73] shrink-0">
            <span>{leagueCodes.length > 0 ? leagueCodes.join(' · ') : 'All Leagues'}</span>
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

      {/* Headline Format Summary */}
      <section className="apple-card bg-white overflow-hidden">
        <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">
            {activeFormat} Overview
          </h2>
          {availableFormats.length > 1 && (
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-black/[0.05] p-1">
              {availableFormats.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSelectedFormat(fmt)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    activeFormat === fmt
                      ? 'bg-white text-[#1D1D1F] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          )}
        </div>
        <dl className="divide-y divide-black/[0.06]">
          {overviewRows.map((item) => (
            <div
              key={item.label}
              className="px-5 sm:px-6 py-3 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
            >
              <dt className="text-sm font-medium text-[#6E6E73]">{item.label}</dt>
              <dd className="font-display text-lg sm:text-xl font-bold tabular-nums text-[#1D1D1F]">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>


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
