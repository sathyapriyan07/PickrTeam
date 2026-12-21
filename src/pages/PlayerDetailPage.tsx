import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Award, ExternalLink, Shield } from 'lucide-react';
import { NationalityFlag } from '../components/NationalityFlag';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { RoleBadge } from '../components/RoleBadge';
import { SetupBanner } from '../components/SetupBanner';
import { usePlayerMatchScores } from '../hooks/useMatchQueries';
import { usePlayerById } from '../hooks/useQueries';
import { ROLE_META, sanitizeUrl } from '../lib/constants';
import { getAvailablePlayerFormats, getPlayerFormatStats } from '../lib/formatStats';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketFormat, PlayerTeamSummary } from '../types/database';

export function PlayerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: player, isLoading, isError, error } = usePlayerById(id);
  const { data: matchScores = [] } = usePlayerMatchScores(id);
  const [selectedFormat, setSelectedFormat] = useState<CricketFormat>('T20');
  const [tournamentTabs, setTournamentTabs] = useState<Record<string, 'batting' | 'bowling'>>({});

  const availableFormats = useMemo(() => {
    const base = player ? getAvailablePlayerFormats(player) : [];
    const set = new Set<CricketFormat>(base);
    for (const ms of matchScores) {
      if (ms.match.format) set.add(ms.match.format);
    }
    return set.size > 0 ? [...set] : base;
  }, [player, matchScores]);

  useEffect(() => {
    if (player && availableFormats.length > 0 && !availableFormats.includes(selectedFormat)) {
      setSelectedFormat(availableFormats[0]);
    }
  }, [player?.id, availableFormats.join(',')]);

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
        <div className="h-9 w-40 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]" />
        <div className="apple-card bg-white h-56" />
        <div className="apple-card bg-white h-64" />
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

  const activeFormat = availableFormats.includes(selectedFormat)
    ? selectedFormat
    : availableFormats[0] ?? 'T20';
  const formatStats = getPlayerFormatStats(player, activeFormat);
  const recentTournamentsForFormat = (player.recent_tournaments ?? []).filter(
    (t) => t.format === activeFormat
  );
  const formatMatchScores = matchScores.filter((entry) => entry.match.format === activeFormat);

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
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex items-center justify-between gap-2">
        <h2 className="font-display text-xs font-medium text-[#1D1D1F]">
          {activeFormat} Batting Career
        </h2>
        {!isBowler && (
          <span className="text-[10px] font-medium text-[#6E6E73]">Primary Craft</span>
        )}
      </div>
      <dl className="divide-y divide-black/[0.06]">
        {battingStats.map((stat) => (
          <div
            key={stat.label}
            className="px-3.5 py-1.5 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
          >
            <dt className="text-[11px] font-normal text-[#6E6E73]">{stat.label}</dt>
            <dd className="text-[12px] font-medium tabular-nums text-[#1D1D1F]">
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
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex items-center justify-between gap-2">
        <h2 className="font-display text-xs font-medium text-[#1D1D1F]">
          {activeFormat} Bowling Career
        </h2>
        {isBowler && (
          <span className="text-[10px] font-medium text-[#6E6E73]">Primary Craft</span>
        )}
      </div>
      <dl className="divide-y divide-black/[0.06]">
        {bowlingStats.map((stat) => (
          <div
            key={stat.label}
            className="px-3.5 py-1.5 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
          >
            <dt className="text-[11px] font-normal text-[#6E6E73]">{stat.label}</dt>
            <dd className="text-[12px] font-medium tabular-nums text-[#1D1D1F]">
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
          className="apple-btn-white px-4 py-2 text-xs inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Players</span>
        </Link>

        <Link
          to={`/build/${builderLeagueCode}`}
          className="apple-btn-primary px-5 py-2 text-xs inline-flex items-center gap-1.5"
        >
          <span>Draft in Squad Builder</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Player Hero Card */}
      <section className="apple-card rounded-3xl bg-white overflow-hidden">
        <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-[9px] sm:text-[10px] text-[#6E6E73] min-w-0">
            <RoleBadge role={player.role} size="sm" />
            {assignedTeams.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 font-normal text-[#1D1D1F]">
                <Shield className="w-3 h-3 text-[#86868B] shrink-0" />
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
                          className="w-3.5 h-3.5 rounded object-cover border border-black/10 shrink-0"
                        />
                      ) : (
                        <Shield className="w-3 h-3 text-[#86868B] shrink-0" />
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

          <div className="flex items-center gap-1.5 sm:gap-2 text-[9px] sm:text-[10px] font-normal text-[#6E6E73] shrink-0">
            <span>{leagueCodes.length > 0 ? leagueCodes.join(' · ') : 'All Leagues'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium">
              {player.is_overseas ? 'Overseas' : 'Domestic'}
            </span>
          </div>
        </div>

        <div className="px-4 pt-3 sm:px-8 sm:pt-5 pb-0 flex flex-row items-end gap-3.5 sm:gap-6">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt={player.name}
              referrerPolicy="no-referrer"
              className="w-32 h-40 sm:w-56 sm:h-64 md:w-64 md:h-72 shrink-0 self-end object-contain object-bottom block select-none"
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

          <div className="flex-1 min-w-0 space-y-2 pb-4 sm:pb-6">
            <div className="flex items-start justify-between gap-2 sm:gap-3">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 max-w-full text-[10px] sm:text-[11px] font-medium text-[#6E6E73]">
                  <span className="shrink-0">{roleMeta.fullName}</span>
                  <span aria-hidden="true">·</span>
                  <NationalityFlag nationality={player.nationality} size="xs" />
                  <span className="truncate">{player.nationality}</span>
                </div>
                <h1 className="font-display text-[15px] sm:text-[18px] font-semibold tracking-tight text-[#1D1D1F] mt-0.5 truncate">
                  {player.name}
                </h1>
              </div>

              {player.overall_rating !== null && player.overall_rating !== undefined && (
                <div className="shrink-0 rounded-xl border border-black/[0.06] dark:border-white/[0.1] bg-[#F5F5F7] dark:bg-[#18181D] text-[#1D1D1F] dark:text-[#F5F5F7] px-2.5 py-1 text-center">
                  <div className="text-[10px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                    OVR
                  </div>
                  <div className="font-display text-[13px] sm:text-[15px] font-semibold leading-tight tabular-nums">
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
              <div className="apple-surface p-2 sm:p-2.5">
                <div className="text-[9px] sm:text-[10px] font-normal text-[#6E6E73]">Batting Style</div>
                <div className="text-[11px] sm:text-xs font-medium text-[#1D1D1F] mt-0.5 truncate">
                  {player.batting_style || 'Not specified'}
                </div>
              </div>

              {player.role !== 'WK' && player.role !== 'BAT' && (
                <div className="apple-surface p-2 sm:p-2.5">
                  <div className="text-[9px] sm:text-[10px] font-normal text-[#6E6E73]">Bowling Style</div>
                  <div className="text-[11px] sm:text-xs font-medium text-[#1D1D1F] mt-0.5 truncate">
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
        <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xs font-medium text-[#1D1D1F]">
            {activeFormat} Overview
          </h2>
          {availableFormats.length > 1 && (
            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-black/[0.05] p-0.5">
              {availableFormats.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSelectedFormat(fmt)}
                  className={`px-2.5 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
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
              className="px-3.5 py-1.5 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
            >
              <dt className="text-[11px] font-normal text-[#6E6E73]">{item.label}</dt>
              <dd className="text-[12px] font-medium tabular-nums text-[#1D1D1F]">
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
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-xs font-medium text-[#1D1D1F]">
              {activeFormat} Recent Tournaments
            </h2>
            <span className="text-[10px] font-normal text-[#6E6E73] tabular-nums">
              {recentTournamentsForFormat.length}{' '}
              {recentTournamentsForFormat.length === 1 ? 'Tournament' : 'Tournaments'}
            </span>
          </div>

          <div className="space-y-3">
            {recentTournamentsForFormat.map((tEntry) => {
              const entryKey = tEntry.id ?? tEntry.tournament_id;
              const activeCraftTab: 'batting' | 'bowling' =
                tournamentTabs[entryKey] ?? (isBowler ? 'bowling' : 'batting');
              const tName = tEntry.tournament?.name ?? 'Tournament';
              const tShortCode = tEntry.tournament?.short_code;
              const tSeason = tEntry.tournament?.season;

              const tBattingList = [
                { label: 'Innings', value: tEntry.innings },
                { label: 'Runs', value: tEntry.runs },
                { label: 'Not Outs', value: tEntry.not_outs },
                { label: 'Highest Score', value: tEntry.highest || '0' },
                { label: 'Batting Avg', value: tEntry.avg.toFixed(2) },
                { label: 'Strike Rate', value: tEntry.strike_rate.toFixed(2) },
                { label: '50s / 100s', value: `${tEntry.fifties} / ${tEntry.hundreds}` },
                { label: '4s', value: tEntry.fours },
                { label: '6s', value: tEntry.sixes },
              ];

              const tBowlingList = [
                { label: 'Wickets', value: tEntry.wickets },
                { label: 'Best Bowling', value: tEntry.best_bowling || '0/0' },
                { label: 'Bowling Avg', value: tEntry.bowling_avg.toFixed(2) },
                { label: 'Economy', value: tEntry.economy.toFixed(2) },
                { label: 'Strike Rate', value: tEntry.bowling_strike_rate.toFixed(2) },
              ];

              const activeStatList =
                activeCraftTab === 'batting' ? tBattingList : tBowlingList;

              const filteredPerformances = (tEntry.performances ?? []).filter((perf) =>
                activeCraftTab === 'batting'
                  ? Boolean(perf.batting_figure.trim())
                  : Boolean(perf.bowling_figure.trim())
              );

              const tournamentScorecards = formatMatchScores.filter(
                (ms) => ms.match.tournament_id === tEntry.tournament_id
              );

              return (
                <div
                  key={entryKey}
                  className="apple-card bg-white overflow-hidden"
                >
                  <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h3 className="font-display text-xs font-medium text-[#1D1D1F] truncate">
                        {tName}
                      </h3>
                      {(tShortCode || tSeason) && (
                        <span className="text-[10px] font-normal text-[#6E6E73] tabular-nums shrink-0">
                          {[tShortCode, tSeason].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setTournamentTabs((prev) => ({
                            ...prev,
                            [entryKey]: 'batting',
                          }))
                        }
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                          activeCraftTab === 'batting'
                            ? 'bg-white dark:bg-[#1C1C21] text-[#1D1D1F] dark:text-white shadow-xs'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-white'
                        }`}
                      >
                        Batting
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTournamentTabs((prev) => ({
                            ...prev,
                            [entryKey]: 'bowling',
                          }))
                        }
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                          activeCraftTab === 'bowling'
                            ? 'bg-white dark:bg-[#1C1C21] text-[#1D1D1F] dark:text-white shadow-xs'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-white'
                        }`}
                      >
                        Bowling
                      </button>
                    </div>
                  </div>

                  <dl className="divide-y divide-black/[0.06]">
                    {activeStatList.map((stat) => (
                      <div
                        key={stat.label}
                        className="px-3.5 py-1.5 flex items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
                      >
                        <dt className="text-[11px] font-normal text-[#6E6E73]">
                          {stat.label}
                        </dt>
                        <dd className="text-[12px] font-medium tabular-nums text-[#1D1D1F]">
                          {stat.value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {filteredPerformances.length > 0 && (
                    <div className="border-t border-black/[0.06] bg-white dark:bg-[#111114]">
                      <div className="border-b border-black/[0.06] bg-[#FAFAFC] dark:bg-[#18181D] px-3.5 py-1.5 text-[10px] font-medium text-[#6E6E73]">
                        {activeCraftTab === 'batting' ? 'Batting' : 'Bowling'} Figures vs Teams
                      </div>
                      <div className="flex overflow-x-auto divide-x divide-black/[0.08] dark:divide-white/[0.08]">
                        {filteredPerformances.map((perf, idx) => {
                          const teamLabel = perf.team?.short_code || perf.team?.name || 'Team';
                          const figure =
                            activeCraftTab === 'batting'
                              ? perf.batting_figure.trim()
                              : perf.bowling_figure.trim();

                          return (
                            <div
                              key={perf.id ?? `${perf.tournament_team_id}-${idx}`}
                              className="flex-1 min-w-[88px] px-3 py-2 flex flex-col items-center justify-center text-center gap-0.5"
                            >
                              <div className="text-[12px] font-medium tabular-nums text-[#1D1D1F] whitespace-nowrap">
                                {figure}
                              </div>
                              <div className="text-[10px] font-normal text-[#6E6E73] whitespace-nowrap">
                                vs {teamLabel}, {tEntry.format}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {tournamentScorecards.length > 0 && (
                    <div className="border-t border-black/[0.06] bg-white dark:bg-[#111114]">
                      <div className="border-b border-black/[0.06] bg-[#FAFAFC] dark:bg-[#18181D] px-3.5 py-1.5 flex items-center justify-between gap-2 text-[10px] font-medium text-[#6E6E73]">
                        <span>Match Scorecards</span>
                        <span className="tabular-nums">{tournamentScorecards.length}</span>
                      </div>
                      <div className="flex overflow-x-auto divide-x divide-black/[0.08] dark:divide-white/[0.08]">
                        {tournamentScorecards.map((ms) => {
                          const battingSummary = ms.battingEntries
                            .filter((b) => !b.did_not_bat)
                            .map((b) => `${b.runs}${b.is_not_out ? '*' : ''} (${b.balls})`)
                            .join(' & ');
                          const bowlingSummary = ms.bowlingEntries
                            .map((bw) => `${bw.wickets}/${bw.runs_conceded} (${bw.overs})`)
                            .join(' & ');
                          const primaryFigure =
                            activeCraftTab === 'batting'
                              ? battingSummary || (ms.battingEntries.some((b) => b.did_not_bat) ? 'DNB' : '—')
                              : bowlingSummary || '—';

                          return (
                            <Link
                              key={ms.match.id}
                              to={`/matches/${ms.match.id}`}
                              className="flex-1 min-w-[120px] px-3 py-2 flex flex-col items-center justify-center text-center gap-0.5 hover:bg-[#F5F5F7] dark:hover:bg-white/[0.04] transition-colors group"
                            >
                              <div className="text-[12px] font-medium tabular-nums text-[#1D1D1F] group-hover:text-[#007AFF] whitespace-nowrap">
                                {primaryFigure}
                              </div>
                              <div className="text-[10px] font-normal text-[#6E6E73] whitespace-nowrap">
                                vs {ms.opponentName}
                              </div>
                              <div className="inline-flex items-center gap-1 text-[10px] font-medium text-[#007AFF] mt-0.5">
                                <span>Scorecard</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </div>
                            </Link>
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

      {/* Match Scores for Active Format (with direct links to full scorecards) */}
      {formatMatchScores.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-xs font-medium text-[#1D1D1F]">
              {activeFormat} Match Scores
            </h2>
            <span className="text-[10px] font-normal text-[#6E6E73] tabular-nums">
              {formatMatchScores.length}{' '}
              {formatMatchScores.length === 1 ? 'Match' : 'Matches'}
            </span>
          </div>

          <div className="apple-card bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.06] bg-[#FAFAFC] text-[11px] font-medium text-[#6E6E73]">
                    <th className="px-3.5 py-2">Match</th>
                    <th className="px-3 py-2 text-right">Batting</th>
                    <th className="px-3 py-2 text-right">Bowling</th>
                    <th className="px-3.5 py-2 text-right">Scorecard</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] text-xs text-[#1D1D1F]">
                  {formatMatchScores.map((entry) => {
                    const activeBatting = entry.battingEntries.filter((b) => !b.did_not_bat);
                    const onlyDnb =
                      entry.battingEntries.length > 0 && activeBatting.length === 0;
                    const competitionLabel =
                      entry.match.tournament?.short_code ||
                      entry.match.tournament?.name ||
                      entry.match.series_name ||
                      entry.match.format;

                    return (
                      <tr
                        key={entry.match.id}
                        className="hover:bg-[#FAFAFC] transition-colors"
                      >
                        <td className="px-3.5 py-2.5 min-w-[200px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Link
                              to={`/matches/${entry.match.id}`}
                              className="font-medium text-[#1D1D1F] hover:text-[#007AFF] transition-colors"
                            >
                              vs {entry.opponentName}
                            </Link>
                            {entry.isPotm && (
                              <span
                                title="Player of the Match"
                                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#B45309]"
                              >
                                <Award className="w-3 h-3" />
                                <span>POTM</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-normal text-[#6E6E73] mt-0.5 tabular-nums">
                            {[entry.match.match_date, competitionLabel, entry.match.venue]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                          {entry.match.match_result && (
                            <div className="text-[10px] font-normal text-[#6E6E73] truncate max-w-xs mt-0.5">
                              {entry.match.match_result}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-2.5 text-right align-top tabular-nums whitespace-nowrap">
                          {activeBatting.length > 0 ? (
                            <div className="space-y-0.5">
                              {activeBatting.map((b) => (
                                <div key={b.id}>
                                  <span className="font-medium text-[#1D1D1F]">
                                    {b.runs}
                                    {b.is_not_out ? '*' : ''}
                                  </span>{' '}
                                  <span className="text-[10px] text-[#6E6E73]">
                                    ({b.balls})
                                  </span>
                                  <div className="text-[10px] text-[#6E6E73]">
                                    {entry.battingEntries.length > 1 && b.innings
                                      ? `Inn ${b.innings.innings_number} · `
                                      : ''}
                                    {b.fours}×4 {b.sixes}×6 · SR{' '}
                                    {Number(b.strike_rate).toFixed(1)}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : onlyDnb ? (
                            <span className="text-[11px] text-[#6E6E73]">DNB</span>
                          ) : (
                            <span className="text-[11px] text-[#6E6E73]">—</span>
                          )}
                        </td>

                        <td className="px-3 py-2.5 text-right align-top tabular-nums whitespace-nowrap">
                          {entry.bowlingEntries.length > 0 ? (
                            <div className="space-y-0.5">
                              {entry.bowlingEntries.map((bw) => (
                                <div key={bw.id}>
                                  <span className="font-medium text-[#1D1D1F]">
                                    {bw.wickets}/{bw.runs_conceded}
                                  </span>{' '}
                                  <span className="text-[10px] text-[#6E6E73]">
                                    ({bw.overs} ov)
                                  </span>
                                  <div className="text-[10px] text-[#6E6E73]">
                                    {entry.bowlingEntries.length > 1 && bw.innings
                                      ? `Inn ${bw.innings.innings_number} · `
                                      : ''}
                                    Econ {Number(bw.economy).toFixed(2)}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#6E6E73]">—</span>
                          )}
                        </td>

                        <td className="px-3.5 py-2.5 text-right align-top whitespace-nowrap">
                          <Link
                            to={`/matches/${entry.match.id}`}
                            className="apple-btn-white px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                          >
                            <span>View</span>
                            <ExternalLink className="w-3 h-3 text-[#007AFF]" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
