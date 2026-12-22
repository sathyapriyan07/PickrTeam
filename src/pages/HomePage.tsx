import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, Trophy } from 'lucide-react';
import { NationalityFlag } from '../components/NationalityFlag';
import { SetupBanner } from '../components/SetupBanner';
import { useTheme } from '../context/ThemeContext';
import { useAllMatchesForResults } from '../hooks/useMatchQueries';
import { useLeagues, usePlayers } from '../hooks/useQueries';
import { getLeagueTheme, sanitizeUrl } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';

function slugifyLeagueCode(code: string): string {
  return (
    code
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'other'
  );
}

export function HomePage() {
  const { isDark } = useTheme();
  const { data: leagues, isLoading, isError, error, refetch } = useLeagues(true);
  const { data: players = [] } = usePlayers(undefined, true);
  const { data: matches = [] } = useAllMatchesForResults();

  const totalSeasons = useMemo(() => {
    const years = new Set<string>();
    for (const m of matches) {
      const yr =
        (m.match_date ?? '').match(/^(\d{4})/)?.[1] ??
        (m.season ?? '').match(/(\d{4})/)?.[1];
      if (yr) years.add(yr);
    }
    return years.size;
  }, [matches]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
      {/* Hero Banner */}
      <section className="apple-card rounded-3xl bg-white p-6 sm:p-10 lg:p-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="text-xs font-semibold text-[#007AFF]">
              T20 Cricket Database
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight leading-[1.12] text-[#1D1D1F] [text-wrap:balance]">
              Explore T20 leagues, players, and match archives
            </h1>
            <p className="text-xs sm:text-sm text-[#6E6E73] max-w-2xl leading-relaxed">
              Browse franchise rosters, career batting and bowling stats, season-by-season
              leaderboards, and full match scorecards across IPL, BBL, SA20, and MLC.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/results"
                className="apple-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>View Results</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/players"
                className="apple-btn-secondary px-5 py-2.5 text-xs inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>Browse Players</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3 sm:gap-4">
            <div className="apple-surface rounded-xl p-3.5 sm:p-4">
              <div className="text-[11px] font-normal text-[#6E6E73]">Leagues</div>
              <div className="text-xl font-semibold text-[#1D1D1F] tabular-nums mt-1">
                {isSupabaseConfigured ? (leagues ? leagues.length : '—') : '—'}
              </div>
              <div className="text-[11px] text-[#86868B] mt-0.5">Active Competitions</div>
            </div>
            <div className="apple-surface rounded-xl p-3.5 sm:p-4">
              <div className="text-[11px] font-normal text-[#6E6E73]">Players</div>
              <div className="text-xl font-semibold text-[#1D1D1F] tabular-nums mt-1">
                {isSupabaseConfigured ? players.length : '—'}
              </div>
              <div className="text-[11px] text-[#86868B] mt-0.5">Indexed Profiles</div>
            </div>
            <div className="rounded-xl bg-[#EEF5FF] border border-[#007AFF]/15 p-3.5 sm:p-4">
              <div className="text-[11px] font-normal text-[#0056B3]">Matches</div>
              <div className="text-xl font-semibold text-[#0056B3] tabular-nums mt-1">
                {isSupabaseConfigured ? matches.length : '—'}
              </div>
              <div className="text-[11px] text-[#0056B3]/75 mt-0.5">Full Scorecards</div>
            </div>
            <div className="apple-surface rounded-xl p-3.5 sm:p-4">
              <div className="text-[11px] font-normal text-[#6E6E73]">Seasons</div>
              <div className="text-xl font-semibold text-[#1D1D1F] tabular-nums mt-1">
                {isSupabaseConfigured ? totalSeasons : '—'}
              </div>
              <div className="text-[11px] text-[#86868B] mt-0.5">Years Archived</div>
            </div>
          </div>
        </div>
      </section>

      {!isSupabaseConfigured && <SetupBanner />}

      {/* Leagues Grid */}
      <section id="leagues" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/[0.08] pb-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-medium tracking-tight text-[#1D1D1F]">
              Leagues Directory
            </h2>
            <p className="text-xs text-[#6E6E73] mt-1">
              Open any league to explore its players, season archives, and leaderboards.
            </p>
          </div>
          {isSupabaseConfigured && (
            <div className="text-xs font-semibold text-[#6E6E73] tabular-nums">
              {leagues ? `${leagues.length} Active Leagues` : 'Loading...'}
            </div>
          )}
        </div>

        {isSupabaseConfigured && isLoading && (
          <div className="grid grid-cols-2 gap-3 sm:gap-6">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="apple-card bg-white p-4 sm:p-6 h-52 sm:h-64 flex flex-col justify-between"
              >
                <div className="h-6 sm:h-8 w-16 sm:w-24 rounded-lg bg-black/[0.05] dark:bg-white/[0.06]" />
                <div className="h-8 sm:h-10 w-3/4 rounded-lg bg-black/[0.05] dark:bg-white/[0.06]" />
                <div className="h-10 sm:h-12 w-full rounded-xl bg-black/[0.05] dark:bg-white/[0.06]" />
              </div>
            ))}
          </div>
        )}

        {isSupabaseConfigured && isError && (
          <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-6 space-y-4">
            <h3 className="font-display text-xl text-[#B42318]">
              Could Not Load Leagues
            </h3>
            <p className="text-xs font-medium text-[#B42318]">
              {error instanceof Error ? error.message : 'Unexpected database error'}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="apple-btn-white px-4 py-2 text-xs inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {isSupabaseConfigured && !isLoading && !isError && leagues && leagues.length === 0 && (
          <div className="apple-card bg-white p-10 text-center space-y-3">
            <Trophy className="w-10 h-10 mx-auto text-[#86868B]" />
            <h3 className="font-display text-xl text-[#1D1D1F]">No Active Leagues Found</h3>
            <p className="text-sm text-[#6E6E73] max-w-md mx-auto">
              Run <code className="bg-[#F5F5F7] px-1.5 py-0.5 rounded text-xs">supabase/seed.sql</code>{' '}
              or add leagues in the Admin Console to populate IPL, BBL, SA20, and MLC.
            </p>
          </div>
        )}

        {isSupabaseConfigured && !isLoading && !isError && leagues && leagues.length > 0 && (
          <div className="grid grid-cols-2 gap-3.5 sm:gap-6">
            {leagues.map((league) => {
              const theme = getLeagueTheme(league.code, isDark);
              const logoUrl = sanitizeUrl(league.logo_url);
              const leagueSlug = slugifyLeagueCode(league.code);
              return (
                <article
                  key={league.id}
                  className="apple-card bg-white rounded-2xl sm:rounded-3xl flex flex-col justify-between overflow-hidden transition-colors duration-150 hover:border-black/[0.14] dark:hover:border-white/[0.18]"
                >
                  <div
                    className="p-3.5 sm:p-7 space-y-3.5 sm:space-y-5 flex-1"
                    style={{ backgroundColor: theme.tintBg }}
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={league.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 sm:w-12 sm:h-12 object-contain shrink-0"
                        />
                      ) : (
                        <div
                          className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl font-display text-xs sm:text-base shrink-0 shadow-xs"
                          style={{ backgroundColor: theme.accent, color: theme.textOnAccent }}
                        >
                          {league.code}
                        </div>
                      )}
                      <div className="inline-flex items-center gap-1.5 min-w-0 text-[11px] sm:text-xs font-medium text-[#6E6E73]">
                        <NationalityFlag nationality={league.country} size="sm" />
                        <span className="truncate">
                          {league.country} · {league.season}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <h3 className="font-display text-sm sm:text-base font-medium tracking-tight leading-tight text-[#1D1D1F]">
                        {league.name}
                      </h3>
                      <div className="text-[11px] sm:text-xs text-[#6E6E73] tabular-nums">
                        {league.team_count} {league.team_count === 1 ? 'Team' : 'Teams'} ·{' '}
                        {league.player_count} {league.player_count === 1 ? 'Player' : 'Players'}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-black/[0.06] bg-white px-3.5 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-end gap-2">
                    <Link
                      to={`/players?league=${encodeURIComponent(league.code)}`}
                      className="apple-btn-secondary flex-1 sm:flex-initial px-3 sm:px-4 py-2 text-[11px] sm:text-xs inline-flex items-center justify-center whitespace-nowrap"
                    >
                      Players
                    </Link>
                    <Link
                      to={`/results?league=${encodeURIComponent(leagueSlug)}`}
                      className="apple-btn-dark flex-1 sm:flex-initial px-3 sm:px-4 py-2 text-[11px] sm:text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Results</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
