import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, ShieldCheck, Trophy, Users } from 'lucide-react';
import { SetupBanner } from '../components/SetupBanner';
import { useTheme } from '../context/ThemeContext';
import { useLeagues } from '../hooks/useQueries';
import { getLeagueTheme, sanitizeUrl } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';

export function HomePage() {
  const { isDark } = useTheme();
  const { data: leagues, isLoading, isError, error, refetch } = useLeagues(true);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
      {/* Hero Banner */}
      <section className="apple-card rounded-3xl bg-white p-6 sm:p-10 lg:p-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="text-xs font-semibold tracking-wide text-[#007AFF]">
              11–25 Players · Max 8 Overseas · Captain 2× · Vice-Captain 1.5×
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.85rem] tracking-tight leading-[1.08] text-[#1D1D1F] [text-wrap:balance]">
              Build your ultimate T20 League XI
            </h1>
            <p className="text-base sm:text-lg text-[#6E6E73] max-w-2xl leading-relaxed">
              Draft across IPL, BBL, SA20, and MLC with live role quotas, overseas
              limits, T20 career stats, and shareable matchday squads.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#leagues"
                className="apple-btn-primary rounded-full px-6 py-3 text-sm inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>Pick a League</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <Link
                to="/my-squads"
                className="apple-btn-secondary rounded-full px-6 py-3 text-sm inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>My Saved Squads</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3 sm:gap-4">
            <div className="apple-surface p-4 sm:p-5">
              <div className="text-xs font-medium text-[#6E6E73]">Squad Size</div>
              <div className="font-display text-3xl font-bold text-[#1D1D1F] tabular-nums mt-1.5">
                25
              </div>
              <div className="text-xs text-[#86868B] mt-1">Max Squad Players</div>
            </div>
            <div className="apple-surface p-4 sm:p-5">
              <div className="text-xs font-medium text-[#6E6E73]">Overseas</div>
              <div className="font-display text-3xl font-bold text-[#1D1D1F] tabular-nums mt-1.5">
                08
              </div>
              <div className="text-xs text-[#86868B] mt-1">Max Imports</div>
            </div>
            <div className="rounded-2xl bg-[#EEF5FF] border border-[#007AFF]/15 p-4 sm:p-5">
              <div className="text-xs font-medium text-[#0056B3]">Captain</div>
              <div className="font-display text-3xl font-bold text-[#0056B3] tabular-nums mt-1.5">
                2.0×
              </div>
              <div className="text-xs text-[#0056B3]/75 mt-1">Points Multiplier</div>
            </div>
            <div className="rounded-2xl bg-[#F2EFFE] border border-[#5856D6]/15 p-4 sm:p-5">
              <div className="text-xs font-medium text-[#5841C0]">Vice-Captain</div>
              <div className="font-display text-3xl font-bold text-[#5841C0] tabular-nums mt-1.5">
                1.5×
              </div>
              <div className="text-xs text-[#5841C0]/75 mt-1">Points Multiplier</div>
            </div>
          </div>
        </div>
      </section>

      {!isSupabaseConfigured && <SetupBanner />}

      {/* Leagues Grid */}
      <section id="leagues" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/[0.08] pb-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl tracking-tight text-[#1D1D1F]">
              Select Active League
            </h2>
            <p className="text-sm text-[#6E6E73] mt-1">
              Choose a league, select any franchise team, and draft your matchday squad.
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
                className="apple-card bg-white p-4 sm:p-6 h-52 sm:h-64 animate-pulse flex flex-col justify-between"
              >
                <div className="h-6 sm:h-8 w-16 sm:w-24 rounded-lg bg-black/[0.06]" />
                <div className="h-8 sm:h-10 w-3/4 rounded-lg bg-black/[0.06]" />
                <div className="h-10 sm:h-12 w-full rounded-xl bg-black/[0.06]" />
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
              return (
                <article
                  key={league.id}
                  className="apple-card bg-white rounded-2xl sm:rounded-3xl flex flex-col justify-between overflow-hidden transition-shadow hover:shadow-[0_12px_28px_rgba(0,0,0,0.07)]"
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
                          className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl object-cover border border-black/[0.08] bg-white shrink-0 shadow-xs"
                        />
                      ) : (
                        <div
                          className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl font-display text-xs sm:text-base tracking-wide shrink-0 shadow-xs"
                          style={{ backgroundColor: theme.accent, color: theme.textOnAccent }}
                        >
                          {league.code}
                        </div>
                      )}
                      <div className="text-[11px] sm:text-xs font-medium text-[#6E6E73] truncate">
                        {league.country} · {league.season}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-display text-base sm:text-2xl lg:text-3xl tracking-tight leading-tight text-[#1D1D1F]">
                        {league.name}
                      </h3>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:gap-3">
                      <div className="bg-white/90 rounded-xl border border-black/[0.06] p-2.5 sm:p-3.5">
                        <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-medium text-[#6E6E73] truncate">
                          <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span className="truncate">Clubs</span>
                        </div>
                        <div className="font-display text-lg sm:text-2xl font-bold text-[#1D1D1F] tabular-nums mt-0.5">
                          {league.team_count}
                        </div>
                      </div>

                      <div className="bg-white/90 rounded-xl border border-black/[0.06] p-2.5 sm:p-3.5">
                        <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-medium text-[#6E6E73] truncate">
                          <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span className="truncate">Players</span>
                        </div>
                        <div className="font-display text-lg sm:text-2xl font-bold text-[#1D1D1F] tabular-nums mt-0.5">
                          {league.player_count}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-black/[0.06] bg-white px-3.5 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2 sm:gap-4">
                    <span className="hidden sm:inline text-xs font-medium text-[#6E6E73]">
                      11–25 Players · Max 8 OS · C 2× · VC 1.5×
                    </span>
                    <Link
                      to={`/build/${league.code}`}
                      className="apple-btn-dark rounded-full w-full sm:w-auto px-3.5 sm:px-5 py-2 text-[11px] sm:text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <span>Build Squad</span>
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
