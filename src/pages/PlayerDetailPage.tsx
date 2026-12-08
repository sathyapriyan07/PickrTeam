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
  const recentTournamentsForFormat = (player.recent_tournaments ?? []).filter(
    (t) => t.format === activeFormat
  );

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
        { label: 'Wickets', value: formatStats.wickets },
        { label: 'Economy', value: formatStats.economy.toFixed(2) },
        { label: 'Total Runs', value: formatStats.runs },
        { label: 'Strike Rate', value: formatStats.strike_rate.toFixed(2) },
      ]
    : [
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
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-4 py-2.5 flex items-center justify-between gap-2">
        <h2 className="font-display text-sm sm:text-base font-medium text-[#1D1D1F]">
          {activeFormat} Batting Career
        </h2>
        {!isBowler && (
          <span className="text-xs font-medium text-[#6E6E73]">Primary Craft</span>
        )}
      </div>
      <dl className="divide-y divide-black/[0.06]">
        {battingStats.map((stat) => (
          <div
            key={stat.label}
            className="px-4 py-2 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
          >
            <dt className="text-xs sm:text-sm font-normal text-[#6E6E73]">{stat.label}</dt>
            <dd className="text-sm sm:text-base font-medium tabular-nums text-[#1D1D1F]">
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
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-4 py-2.5 flex items-center justify-between gap-2">
        <h2 className="font-display text-sm sm:text-base font-medium text-[#1D1D1F]">
          {activeFormat} Bowling Career
        </h2>
        {isBowler && (
          <span className="text-xs font-medium text-[#6E6E73]">Primary Craft</span>
        )}
      </div>
      <dl className="divide-y divide-black/[0.06]">
        {bowlingStats.map((stat) => (
          <div
            key={stat.label}
            className="px-4 py-2 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
          >
            <dt className="text-xs sm:text-sm font-normal text-[#6E6E73]">{stat.label}</dt>
            <dd className="text-sm sm:text-base font-medium tabular-nums text-[#1D1D1F]">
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
        <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-[10px] sm:text-[11px] text-[#6E6E73] min-w-0">
            <RoleBadge role={player.role} size="sm" />
            {assignedTeams.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 font-normal text-[#1D1D1F]">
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
                      className="inline-flex items-center gap-1.5 font-normal text-[#1D1D1F]"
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

          <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-normal text-[#6E6E73] shrink-0">
            <span>{leagueCodes.length > 0 ? leagueCodes.join(' · ') : 'All Leagues'}</span>
            <span aria-hidden="true">·</span>
            <span className={player.is_overseas ? 'text-[#007AFF] font-medium' : 'text-[#157347] font-medium'}>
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

          <div className="flex-1 min-w-0 space-y-2 sm:space-y-2.5 pb-4 sm:pb-6">
            <div className="flex items-start justify-between gap-2 sm:gap-3">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 max-w-full text-xs font-medium text-[#6E6E73]">
                  <span className="shrink-0">{roleMeta.fullName}</span>
                  <span aria-hidden="true">·</span>
                  <NationalityFlag nationality={player.nationality} size="sm" />
                  <span className="truncate">{player.nationality}</span>
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#1D1D1F] mt-0.5 truncate">
                  {player.name}
                </h1>
              </div>

              {player.overall_rating !== null && player.overall_rating !== undefined && (
                <div className="shrink-0 rounded-xl bg-[#052E5C] dark:border dark:border-white/15 text-white px-3 py-1.5 text-center shadow-xs">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-white/75">
                    OVR Rating
                  </div>
                  <div className="font-display text-base sm:text-lg font-semibold leading-tight tabular-nums">
                    {player.overall_rating}
                  </div>
                </div>
              )}
            </div>

            <div
              className={`grid ${
                player.role === 'WK' || player.role === 'BAT' ? 'grid-cols-1' : 'grid-cols-2'
              } gap-2`}
            >
              <div className="apple-surface p-2.5 sm:p-3">
                <div className="text-[11px] sm:text-xs font-normal text-[#6E6E73]">Batting Style</div>
                <div className="text-xs sm:text-sm font-medium text-[#1D1D1F] mt-0.5 truncate">
                  {player.batting_style || 'Not specified'}
                </div>
              </div>

              {player.role !== 'WK' && player.role !== 'BAT' && (
                <div className="apple-surface p-2.5 sm:p-3">
                  <div className="text-[11px] sm:text-xs font-normal text-[#6E6E73]">Bowling Style</div>
                  <div className="text-xs sm:text-sm font-medium text-[#1D1D1F] mt-0.5 truncate">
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
        <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm sm:text-base font-medium text-[#1D1D1F]">
            {activeFormat} Overview
          </h2>
          {availableFormats.length > 1 && (
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-black/[0.05] p-0.5">
              {availableFormats.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSelectedFormat(fmt)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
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
              className="px-4 py-2 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
            >
              <dt className="text-xs sm:text-sm font-normal text-[#6E6E73]">{item.label}</dt>
              <dd className="text-sm sm:text-base font-medium tabular-nums text-[#1D1D1F]">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>


      {/* Full Career Breakdown Lists (role-prioritized order) */}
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

      {/* Recent Tournaments for Active Format */}
      {recentTournamentsForFormat.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-sm sm:text-base font-medium text-[#1D1D1F]">
              {activeFormat} Recent Tournaments
            </h2>
            <span className="text-xs font-normal text-[#6E6E73] tabular-nums">
              {recentTournamentsForFormat.length}{' '}
              {recentTournamentsForFormat.length === 1 ? 'Tournament' : 'Tournaments'}
            </span>
          </div>

          <div className="space-y-4">
            {recentTournamentsForFormat.map((tEntry) => {
              const tName = tEntry.tournament?.name ?? 'Tournament';
              const tShortCode = tEntry.tournament?.short_code;
              const tSeason = tEntry.tournament?.season;
              const tStatsGrid = [
                { label: 'Innings', value: tEntry.innings },
                { label: 'Runs', value: tEntry.runs },
                { label: 'Strike Rate', value: tEntry.strike_rate.toFixed(2) },
                { label: 'Avg', value: tEntry.avg.toFixed(2) },
                { label: '4s', value: tEntry.fours },
                { label: '6s', value: tEntry.sixes },
                { label: '50s / 100s', value: `${tEntry.fifties} / ${tEntry.hundreds}` },
                { label: 'Not Outs', value: tEntry.not_outs },
                { label: 'Highest', value: tEntry.highest || '0' },
                { label: 'Wickets', value: tEntry.wickets },
                { label: 'Bowl Avg', value: tEntry.bowling_avg.toFixed(2) },
                { label: 'Best Bowling', value: tEntry.best_bowling || '0/0' },
                { label: 'Economy', value: tEntry.economy.toFixed(2) },
                { label: 'Bowl SR', value: tEntry.bowling_strike_rate.toFixed(2) },
              ];

              return (
                <div
                  key={tEntry.id ?? tEntry.tournament_id}
                  className="apple-card bg-white overflow-hidden"
                >
                  <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <h3 className="font-display text-sm font-medium text-[#1D1D1F] truncate">
                        {tName}
                      </h3>
                      {tSeason && (
                        <span className="text-xs font-normal text-[#6E6E73] tabular-nums">
                          {tSeason}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#6E6E73]">
                      {tShortCode && <span>{tShortCode}</span>}
                      {tShortCode && <span aria-hidden="true">·</span>}
                      <span>{tEntry.format}</span>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y divide-black/[0.05]">
                    {tStatsGrid.map((stat) => (
                      <div
                        key={stat.label}
                        className="px-3.5 py-2.5 flex flex-col justify-between gap-0.5 border-r border-black/[0.05] last:border-r-0"
                      >
                        <dt className="text-[11px] font-normal text-[#6E6E73] truncate">
                          {stat.label}
                        </dt>
                        <dd className="text-sm font-medium tabular-nums text-[#1D1D1F]">
                          {stat.value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {tEntry.performances && tEntry.performances.length > 0 && (
                    <div className="border-t border-black/[0.06] bg-[#FAFAFC] px-4 py-3 space-y-2">
                      <div className="text-xs font-normal text-[#6E6E73]">
                        Figures vs Teams
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {tEntry.performances.map((perf, idx) => {
                          const teamLogo = sanitizeUrl(perf.team?.logo_url);
                          const teamLabel = perf.team?.short_code || perf.team?.name || 'Team';
                          const figures = [perf.batting_figure, perf.bowling_figure]
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .join(' / ');

                          return (
                            <div
                              key={perf.id ?? `${perf.tournament_team_id}-${idx}`}
                              className="inline-flex items-center gap-2 rounded-xl border border-black/[0.07] bg-white px-3 py-1.5 text-xs"
                            >
                              {teamLogo ? (
                                <img
                                  src={teamLogo}
                                  alt={perf.team?.name ?? teamLabel}
                                  referrerPolicy="no-referrer"
                                  className="w-3.5 h-3.5 rounded object-cover border border-black/10 shrink-0"
                                />
                              ) : (
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: perf.team?.color_hex ?? '#007AFF',
                                  }}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="font-normal text-[#6E6E73]">
                                vs <span className="font-medium text-[#1D1D1F]">{teamLabel}</span>
                              </span>
                              {figures && (
                                <span className="font-medium tabular-nums text-[#1D1D1F]">
                                  {figures}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
