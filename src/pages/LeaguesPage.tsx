import { useMemo, useState } from 'react';
import { ArrowRight, Search, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { NationalityFlag } from '../components/NationalityFlag';
import { SetupBanner } from '../components/SetupBanner';
import { useLeagues } from '../hooks/useQueries';
import { getDisplayCompetitionName } from '../lib/resultsLeague';
import { isSupabaseConfigured } from '../lib/supabase';

export function LeaguesPage() {
  const {
    data: leagues = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useLeagues(true);
  const [search, setSearch] = useState('');

  const filteredLeagues = useMemo(() => {
    const query = search.trim().toLowerCase();
    return leagues.filter(
      (league) =>
        !query ||
        league.code.toLowerCase().includes(query) ||
        league.name.toLowerCase().includes(query) ||
        league.country.toLowerCase().includes(query) ||
        league.season.toLowerCase().includes(query)
    );
  }, [leagues, search]);

  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <SetupBanner />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-4 px-4 py-5 sm:space-y-6 sm:px-6 sm:py-10">
      <section className="apple-card rounded-2xl bg-white p-4 dark:bg-[#1C1C21] sm:rounded-3xl sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold text-[#007AFF] dark:text-[#64B5F6]">
              COMPETITION DIRECTORY
            </div>
            <h1 className="font-display text-xl font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-3xl">
              Leagues
            </h1>
            <p className="max-w-2xl text-xs text-[#6E6E73] dark:text-[#A1A1AA] sm:text-sm">
              Browse competitions, teams, and player rosters.
            </p>
          </div>
          <div className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
            {isLoading ? 'Loading leagues…' : `${filteredLeagues.length} active leagues`}
          </div>
        </div>
      </section>

      <label className="relative block">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search leagues, countries, or seasons"
          aria-label="Search leagues"
          className="apple-input w-full py-2.5 pl-10 pr-3 text-xs sm:text-sm"
        />
      </label>

      {isError ? (
        <section className="apple-card space-y-3 rounded-2xl bg-white p-6 dark:bg-[#1C1C21]">
          <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Could not load leagues
          </h2>
          <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            {error instanceof Error ? error.message : 'Unexpected database error'}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="apple-btn-primary px-4 py-2 text-xs"
          >
            Try again
          </button>
        </section>
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="apple-card h-36 animate-pulse rounded-2xl bg-white dark:bg-[#1C1C21]"
            />
          ))}
        </div>
      ) : filteredLeagues.length === 0 ? (
        <section className="apple-card space-y-2 rounded-2xl bg-white p-10 text-center dark:bg-[#1C1C21]">
          <Trophy className="mx-auto h-8 w-8 text-[#86868B]" />
          <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {leagues.length === 0 ? 'No active leagues yet' : 'No leagues match your search'}
          </h2>
          <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            {leagues.length === 0
              ? 'Active leagues will appear here when they are available.'
              : 'Try a different league, country, or season.'}
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {filteredLeagues.map((league) => (
            <Link
              key={league.id}
              to={`/leagues/${encodeURIComponent(league.code)}`}
              className="apple-card group rounded-2xl bg-white transition-transform hover:-translate-y-0.5 dark:bg-[#1C1C21]"
            >
              <div className="flex items-center gap-3 p-4 sm:p-5">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                    <NationalityFlag nationality={league.country} size="xs" />
                    <span className="truncate">{league.country}</span>
                  </div>
                  <h2 className="truncate font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-lg">
                    {getDisplayCompetitionName(league.name)}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                    {getDisplayCompetitionName(league.format)}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#6E6E73] transition-transform group-hover:translate-x-1 dark:text-[#A1A1AA]" />
              </div>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
