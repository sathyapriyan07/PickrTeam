import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Search, Trophy } from 'lucide-react';
import { SetupBanner } from '../components/SetupBanner';
import { useHomeMatchesAndStandings } from '../hooks/useHomeQueries';
import { sanitizeUrl } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketMatch } from '../types/database';

function normalizeTeamName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function matchWinnerIsSide(match: CricketMatch, side: 'home' | 'away'): boolean {
  const winner = normalizeTeamName(match.winning_team ?? '');
  if (!winner) return false;
  const name = side === 'home' ? match.home_team_name : match.away_team_name;
  const team = side === 'home' ? match.home_team : match.away_team;
  return [name, team?.name ?? '', team?.short_code ?? '']
    .some((c) => c && normalizeTeamName(c) === winner);
}

function dateParts(matchDate: string) {
  if (!matchDate) return { weekday: 'TBD', day: '--', month: '' };
  const d = new Date(`${matchDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return { weekday: 'TBD', day: '--', month: '' };
  return {
    weekday: d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
    day: d.toLocaleDateString('en-US', { day: 'numeric' }),
    month: d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
  };
}

const QUICK_LINKS = [
  { label: 'Players', to: '/players' },
  { label: 'Teams', to: '/teams' },
  { label: 'Results', to: '/results' },
  { label: 'Leagues', to: '/leagues' },
];

export function HomePage() {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { data: homeData } = useHomeMatchesAndStandings();

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    navigate(`/players?q=${encodeURIComponent(q)}`);
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      {/* Search Hero */}
      <section className="flex flex-col items-center text-center gap-6 py-6 sm:py-10">
        <div className="space-y-2">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.08] text-[#1D1D1F] [text-wrap:balance]">
            Search players, teams,<br className="hidden sm:block" /> and scorecards
          </h1>
        </div>

        <form onSubmit={handleSearch} className="w-full max-w-xl">
          <div className="relative flex items-center">
            <Search className="absolute left-4 w-4 h-4 text-[#86868B] pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search players, teams, leagues…"
              className="w-full rounded-2xl border border-black/[0.1] bg-[#F5F5F7] py-3.5 pl-11 pr-28 text-sm text-[#1D1D1F] placeholder:text-[#86868B] outline-none focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/20 transition"
            />
            <button
              type="submit"
              className="absolute right-2 apple-btn-primary px-4 py-2 text-xs"
            >
              Search
            </button>
          </div>
        </form>

        <div className="flex w-full flex-wrap items-center justify-center gap-2">
          {QUICK_LINKS.map(({ label, to }) => (
            <Link
              key={to}
              to={to}
              className="whitespace-nowrap rounded-full border border-black/[0.1] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#E8E8ED] transition-colors"
            >
              {label}
            </Link>
          ))}
        </div>
      </section>

      {!isSupabaseConfigured && <SetupBanner />}

      {/* Recent Matches */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-black/[0.08] pb-3">
          <h2 className="font-display text-lg font-medium tracking-tight text-[#1D1D1F]">Recent Matches</h2>
          <Link to="/results" className="inline-flex items-center gap-1 text-xs font-semibold text-[#007AFF] hover:underline">
            View all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {isSupabaseConfigured && (!homeData || homeData.recentMatches.length === 0) && (
          <div className="apple-card bg-white p-8 text-center space-y-2">
            <Trophy className="w-8 h-8 mx-auto text-[#86868B]" />
            <p className="text-sm text-[#6E6E73]">No recent matches found. Import scorecards in the Admin Console.</p>
          </div>
        )}

        {isSupabaseConfigured && homeData && homeData.recentMatches.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {homeData.recentMatches.map((match) => {
              const date = dateParts(match.match_date);
              const homeInnings = [...(match.innings ?? [])]
                .filter((i) => !i.super_over)
                .find((i) => normalizeTeamName(i.batting_team_name) === normalizeTeamName(match.home_team_name));
              const awayInnings = [...(match.innings ?? [])]
                .filter((i) => !i.super_over)
                .find((i) => normalizeTeamName(i.batting_team_name) === normalizeTeamName(match.away_team_name));
              const homeWon = matchWinnerIsSide(match, 'home');
              const awayWon = matchWinnerIsSide(match, 'away');
              const homeLogo = sanitizeUrl(match.home_team?.logo_url);
              const awayLogo = sanitizeUrl(match.away_team?.logo_url);
              const homeColor = match.home_team?.color_hex || '#334155';
              const awayColor = match.away_team?.color_hex || '#334155';
              const homeCode = (match.home_team?.short_code || match.home_team_name.slice(0, 3)).toUpperCase();
              const awayCode = (match.away_team?.short_code || match.away_team_name.slice(0, 3)).toUpperCase();

              return (
                <Link
                  key={match.id}
                  to={`/matches/${match.id}`}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-black/[0.07] bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md no-underline"
                >
                  {/* Dual-color top bar */}
                  <div className="flex h-1 w-full shrink-0">
                    <div className="flex-1" style={{ backgroundColor: homeColor }} />
                    <div className="flex-1" style={{ backgroundColor: awayColor }} />
                  </div>

                  {/* Meta row */}
                  <div className="flex items-center justify-between px-4 pt-3 pb-1">
                    <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73]">
                      {match.format}
                    </span>
                    <span className="text-[10px] font-medium text-[#86868B]">
                      {date.day} {date.month}
                    </span>
                  </div>

                  {/* Teams vs layout */}
                  <div className="flex items-center gap-2 px-4 py-3">
                    {/* Home */}
                    <div className="flex flex-1 min-w-0 flex-col items-center gap-1.5 text-center">
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-xl"
                        style={{ backgroundColor: `${homeColor}18` }}
                      >
                        {homeLogo
                          ? <img src={homeLogo} alt={homeCode} className="h-8 w-8 object-contain" referrerPolicy="no-referrer" />
                          : <span className="text-sm font-bold" style={{ color: homeColor }}>{homeCode.slice(0, 3)}</span>
                        }
                      </div>
                      <span className="w-full truncate text-[11px] font-semibold text-[#1D1D1F]">{homeCode}</span>
                      <span
                        className="text-lg font-bold leading-none tabular-nums"
                        style={{ color: homeWon ? homeColor : '#6E6E73' }}
                      >
                        {homeInnings ? `${homeInnings.total_runs}/${homeInnings.total_wickets}` : '—'}
                      </span>
                      {homeInnings && (
                        <span className="text-[10px] text-[#86868B]">{homeInnings.overs} ov</span>
                      )}
                    </div>

                    {/* VS badge */}
                    <div className="flex shrink-0 flex-col items-center gap-1">
                      <span className="text-[10px] font-bold text-[#86868B] uppercase tracking-widest">vs</span>
                      {(homeWon || awayWon) && (
                        <span
                          className="mt-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase text-white"
                          style={{ backgroundColor: homeWon ? homeColor : awayColor }}
                        >
                          {homeWon ? homeCode : awayCode}
                        </span>
                      )}
                    </div>

                    {/* Away */}
                    <div className="flex flex-1 min-w-0 flex-col items-center gap-1.5 text-center">
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-xl"
                        style={{ backgroundColor: `${awayColor}18` }}
                      >
                        {awayLogo
                          ? <img src={awayLogo} alt={awayCode} className="h-8 w-8 object-contain" referrerPolicy="no-referrer" />
                          : <span className="text-sm font-bold" style={{ color: awayColor }}>{awayCode.slice(0, 3)}</span>
                        }
                      </div>
                      <span className="w-full truncate text-[11px] font-semibold text-[#1D1D1F]">{awayCode}</span>
                      <span
                        className="text-lg font-bold leading-none tabular-nums"
                        style={{ color: awayWon ? awayColor : '#6E6E73' }}
                      >
                        {awayInnings ? `${awayInnings.total_runs}/${awayInnings.total_wickets}` : '—'}
                      </span>
                      {awayInnings && (
                        <span className="text-[10px] text-[#86868B]">{awayInnings.overs} ov</span>
                      )}
                    </div>
                  </div>

                  {/* Result footer */}
                  <div className="mt-auto border-t border-black/[0.06] px-4 py-2.5 flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[10px] text-[#6E6E73]">
                      {match.match_result || (match.venue ? match.venue : 'Result')}
                    </span>
                    <span className="shrink-0 text-[10px] font-semibold text-[#007AFF] opacity-0 transition-opacity group-hover:opacity-100">
                      Scorecard →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

    </main>
  );
}
