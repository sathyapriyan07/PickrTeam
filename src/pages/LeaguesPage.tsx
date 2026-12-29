import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { NationalityFlag } from '../components/NationalityFlag';
import { SetupBanner } from '../components/SetupBanner';
import { useLeagues } from '../hooks/useQueries';
import { getDisplayCompetitionName } from '../lib/resultsLeague';
import { isSupabaseConfigured } from '../lib/supabase';
import { sanitizeUrl } from '../lib/constants';
import type { League } from '../types/database';

function LeagueMark({ league }: { league: League }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const logoUrl = sanitizeUrl(league.logo_url);

  return (
    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-surface-raised sm:h-16 sm:w-16">
      {logoUrl && failedUrl !== logoUrl ? (
        <img
          src={logoUrl}
          alt={`${getDisplayCompetitionName(league.name)} logo`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(logoUrl)}
          className="h-10 w-10 object-contain sm:h-12 sm:w-12"
        />
      ) : (
        <span className="font-display text-sm font-medium text-muted-foreground" aria-hidden="true">
          {league.code.slice(0, 4)}
        </span>
      )}
    </span>
  );
}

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
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-primary">Competition directory</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Leagues
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Browse competitions, teams, and player rosters.
          </p>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {isLoading ? (
            'Loading leagues'
          ) : (
            <>
              <span className="font-medium tabular-nums text-foreground">{filteredLeagues.length}</span>{' '}
              {filteredLeagues.length === 1 ? 'active league' : 'active leagues'}
            </>
          )}
        </p>
      </header>

      <section aria-label="Search leagues" className="border-b border-border pb-6">
        <label className="block max-w-2xl">
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Search leagues
          </span>
          <span className="relative block">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, country, or season"
              aria-label="Search leagues"
              className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </span>
        </label>
      </section>

      {isError ? (
        <section className="space-y-3 border-y border-border py-6">
          <h2 className="font-display text-base font-semibold text-foreground">
            Could not load leagues
          </h2>
          <p className="text-sm text-muted-foreground">
            {error instanceof Error ? error.message : 'Unexpected database error'}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="apple-btn-primary rounded-lg px-4 py-2 text-sm"
          >
            Try again
          </button>
        </section>
      ) : isLoading ? (
        <div aria-label="Loading leagues" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-40 rounded-xl border border-border bg-surface-raised" />
          ))}
        </div>
      ) : filteredLeagues.length === 0 ? (
        <section className="space-y-2 border-y border-border py-10 text-center">
          <h2 className="font-display text-base font-semibold text-foreground">
            {leagues.length === 0 ? 'No active leagues yet' : 'No leagues match your search'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {leagues.length === 0
              ? 'Active leagues will appear here when they are available.'
              : 'Try a different league, country, or season.'}
          </p>
        </section>
      ) : (
        <section aria-label="Leagues" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredLeagues.map((league) => (
            <Link
              key={league.id}
              to={`/leagues/${encodeURIComponent(league.code)}`}
              className="group flex min-h-48 flex-col rounded-xl border border-border bg-card p-5 transition-colors hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <div className="flex items-start gap-4">
                <LeagueMark league={league} />
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-xs font-medium tabular-nums text-muted-foreground">
                    {league.code} <span aria-hidden="true">·</span> {league.season}
                  </p>
                  <h2 className="mt-1 truncate font-display text-lg font-medium leading-snug text-foreground">
                    {getDisplayCompetitionName(league.name)}
                  </h2>
                  <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                    <NationalityFlag nationality={league.country} size="sm" />
                    <span className="truncate">{league.country}</span>
                  </p>
                </div>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3 border-t border-border pt-4">
                <span className="text-sm text-muted-foreground">
                  {getDisplayCompetitionName(league.format)}
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                />
              </div>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
