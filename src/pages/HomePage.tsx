import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, Trophy } from 'lucide-react';
import { NationalityFlag } from '../components/NationalityFlag';
import { SetupBanner } from '../components/SetupBanner';
import { useTheme } from '../context/ThemeContext';
import { useAllMatchesForResults } from '../hooks/useMatchQueries';
import { useLeagues, usePlayers } from '../hooks/useQueries';
import { getLeagueTheme, sanitizeUrl } from '../lib/constants';
import { getDisplayCompetitionName } from '../lib/resultsLeague';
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
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      {/* Hero Banner */}
      <section className="apple-card bg-white p-6 sm:p-8 lg:p-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="text-xs font-semibold text-[#1D1D1F]">
              Cricket archive
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.08] text-[#1D1D1F] [text-wrap:balance]">
              League seasons, player records, and full scorecards
            </h1>
            <p className="text-sm text-[#6E6E73] max-w-2xl leading-relaxed">
              Browse franchise rosters, career batting and bowling stats, season leaderboards,
              and scorecards across IPL, BBL, SA20, and MLC.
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

          <div className="lg:col-span-5">
            <div className="apple-card-sm grid grid-cols-2 overflow-hidden divide-x divide-y sm:grid-cols-4 sm:divide-y-0 divide-black/[0.08]">
              <div className="p-3.5 sm:p-4">
                <div className="text-xs text-[#6E6E73]">Leagues</div>
                <div className="text-2xl font-semibold text-[#1D1D1F] mt-1">
                {isSupabaseConfigured ? (leagues ? leagues.length : '—') : '—'}
              </div>
                <div className="text-[11px] text-[#86868B] mt-0.5">Active competitions</div>
              </div>
              <div className="p-3.5 sm:p-4">
                <div className="text-xs text-[#6E6E73]">Players</div>
                <div className="text-2xl font-semibold text-[#1D1D1F] mt-1">
                {isSupabaseConfigured ? players.length : '—'}
              </div>
                <div className="text-[11px] text-[#86868B] mt-0.5">Indexed profiles</div>
              </div>
              <div className="p-3.5 sm:p-4">
                <div className="text-xs text-[#6E6E73]">Matches</div>
                <div className="text-2xl font-semibold text-[#1D1D1F] mt-1">
                {isSupabaseConfigured ? matches.length : '—'}
              </div>
                <div className="text-[11px] text-[#86868B] mt-0.5">Full scorecards</div>
              </div>
              <div className="p-3.5 sm:p-4">
                <div className="text-xs text-[#6E6E73]">Seasons</div>
                <div className="text-2xl font-semibold text-[#1D1D1F] mt-1">
                {isSupabaseConfigured ? totalSeasons : '—'}
              </div>
                <div className="text-[11px] text-[#86868B] mt-0.5">Years archived</div>
              </div>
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
            <div className="text-xs font-semibold text-[#6E6E73] ">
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
            <h3 className="font-display text-xl text-[#1D1D1F]">
              Could Not Load Leagues
            </h3>
            <p className="text-xs font-medium text-[#1D1D1F]">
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
                  className="apple-card bg-white flex flex-col justify-between overflow-hidden transition-[transform,border-color] duration-150 hover:-translate-y-0.5 hover:border-[#007AFF]/40 dark:hover:border-[#007AFF]/50"
                >
                  <div
                    className="p-4 sm:p-6 space-y-4 flex-1"
                    style={{ backgroundColor: theme.tintBg }}
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-white/80 dark:bg-[#222523] flex items-center justify-center shrink-0">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt={getDisplayCompetitionName(league.name)}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 sm:w-9 sm:h-9 object-contain"
                          />
                        ) : (
                          <span
                            className="px-2 py-1 rounded-md font-display text-xs"
                            style={{ backgroundColor: theme.accent, color: theme.textOnAccent }}
                          >
                            {getDisplayCompetitionName(league.code)}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs font-medium text-[#6E6E73]">
                        <NationalityFlag nationality={league.country} size="sm" />
                        <span className="truncate">{league.country}</span>
                        <span className="rounded-md border border-black/[0.08] dark:border-white/[0.08] bg-white/70 dark:bg-[#222523] px-2 py-0.5 text-[11px]">
                          {league.season}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <h3 className="font-display text-base sm:text-lg font-semibold tracking-tight leading-tight text-[#1D1D1F]">
                        <Link
                          to={`/leagues/${encodeURIComponent(league.code)}`}
                          className="hover:underline"
                        >
                          {getDisplayCompetitionName(league.name)}
                        </Link>
                      </h3>
                      <div className="text-xs text-[#6E6E73]">
                        {league.team_count} {league.team_count === 1 ? 'Team' : 'Teams'} ·{' '}
                        {league.player_count} {league.player_count === 1 ? 'Player' : 'Players'}
                      </div>
                    </div>
                  </div>

                  <div className="grid min-w-0 grid-cols-2 gap-2 border-t border-black/[0.08] bg-white px-3 py-3">
                    <Link
                      to={`/players?league=${encodeURIComponent(league.code)}`}
                      className="apple-btn-secondary min-w-0 px-2 py-2 text-[11px] inline-flex items-center justify-center whitespace-nowrap sm:px-3.5 sm:text-xs"
                    >
                      Players
                    </Link>
                    <Link
                      to={`/results?league=${encodeURIComponent(leagueSlug)}`}
                      className="apple-btn-primary min-w-0 px-2 py-2 text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap sm:px-3.5 sm:gap-1.5 sm:text-xs"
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
