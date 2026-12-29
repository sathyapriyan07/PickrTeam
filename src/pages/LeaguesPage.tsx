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
    <span className="grid h-12 w-12 shrink-0 place-items-center border-t-2 border-rule-2 bg-paper-2 sm:h-14 sm:w-14">
      {logoUrl && failedUrl !== logoUrl ? (
        <img
          src={logoUrl}
          alt={`${getDisplayCompetitionName(league.name)} logo`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(logoUrl)}
          className="h-9 w-9 object-contain sm:h-10 sm:w-10"
        />
      ) : (
        <span className="console-mono text-xs text-muted-foreground" aria-hidden="true">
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
    <main className="mx-auto max-w-7xl px-4 pb-12 pt-7 sm:px-6 sm:pt-10">
      <header className="flex flex-col justify-between gap-4 border-b-2 border-rule-2 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-4xl font-extrabold leading-none tracking-tight text-ink sm:text-5xl">Leagues</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Competitions, teams, and player rosters.</p>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {isLoading ? 'Loading leagues' : <><span className="console-mono text-ink">{filteredLeagues.length}</span>{' '}{filteredLeagues.length === 1 ? 'active league' : 'active leagues'}</>}
        </p>
      </header>

      <section aria-label="Search leagues" className="border-b border-rule py-5">
        <label className="block max-w-2xl">
          <span className="mb-1.5 block text-sm font-medium text-muted-foreground">Search leagues</span>
          <span className="relative block">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, country, or season"
              aria-label="Search leagues"
              className="h-11 w-full rounded-card border border-rule-2 bg-paper-2 pl-10 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-focus focus-visible:ring-2 focus-visible:ring-focus/30"
            />
          </span>
        </label>
      </section>

      {isError ? (
        <section className="space-y-3 border-y border-rule py-6">
          <h2 className="font-display text-2xl font-extrabold text-ink">Could not load leagues</h2>
          <p className="text-sm text-muted-foreground">{error instanceof Error ? error.message : 'Unexpected database error'}</p>
          <button type="button" onClick={() => void refetch()} className="apple-btn-primary px-4 py-2 text-sm">Try again</button>
        </section>
      ) : isLoading ? (
        <div aria-label="Loading leagues" className="divide-y divide-rule border-b border-rule-2">
          {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-20 animate-pulse bg-paper-2" />)}
        </div>
      ) : filteredLeagues.length === 0 ? (
        <section className="space-y-2 border-y border-rule py-10">
          <h2 className="font-display text-2xl font-extrabold text-ink">{leagues.length === 0 ? 'No active leagues yet' : 'No leagues match your search'}</h2>
          <p className="text-sm text-muted-foreground">{leagues.length === 0 ? 'Active leagues will appear here when they are available.' : 'Try a different league, country, or season.'}</p>
        </section>
      ) : (
        <section aria-label="Leagues" className="border-b-2 border-rule-2">
          {filteredLeagues.map((league) => (
            <Link
              key={league.id}
              to={`/leagues/${encodeURIComponent(league.code)}`}
              className="group grid min-h-20 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-t border-rule px-1 py-3 text-ink no-underline transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-focus sm:gap-5 sm:px-2"
            >
              <LeagueMark league={league} />
              <span className="min-w-0">
                <span className="block truncate font-display text-xl font-bold uppercase leading-none sm:text-2xl">{getDisplayCompetitionName(league.name)}</span>
                <span className="mt-1.5 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  <NationalityFlag nationality={league.country} size="sm" />
                  <span className="truncate">{league.country}</span>
                  <span aria-hidden="true">/</span>
                  <span className="truncate">{getDisplayCompetitionName(league.format)}</span>
                </span>
              </span>
              <span className="flex items-center gap-3">
                <span className="hidden text-right sm:block"><span className="console-mono block text-sm text-ink">{league.season}</span><span className="mt-1 block text-xs text-muted-foreground">{league.is_active ? 'Active' : 'Archived'}</span></span>
                <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-2 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
