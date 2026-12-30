import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Search, Trophy } from 'lucide-react';
import { buildResultsUrl, type MatchLeagueInfo } from '../../lib/resultsLeague';

interface ResultsLeagueOption {
  info: MatchLeagueInfo;
  matches: unknown[];
  completedCount: number;
}

interface ResultsSeasonOption {
  year: string;
  matches: unknown[];
  completedCount: number;
  formats: string[];
  firstDate: string | null;
  lastDate: string | null;
  topTeam: { name: string; wins: number } | null;
  winner: string | null;
}

interface ResultsLandingProps {
  leagues: ResultsLeagueOption[];
  activeLeague: ResultsLeagueOption | null;
  seasons: ResultsSeasonOption[];
  leagueLogos: Map<string, string>;
  onSelectLeague: (key: string) => void;
}

function displayDate(value: string | null): string {
  if (!value) return 'Dates unavailable';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return 'Dates unavailable';
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function ResultsLanding({
  leagues,
  activeLeague,
  seasons,
  leagueLogos,
  onSelectLeague,
}: ResultsLandingProps) {
  const [search, setSearch] = useState('');
  const visibleSeasons = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return seasons;
    return seasons.filter((season) =>
      [season.year, ...season.formats, season.winner ?? '', season.topTeam?.name ?? '']
        .some((value) => value.toLowerCase().includes(term))
    );
  }, [search, seasons]);

  const matchCount = activeLeague?.matches.length ?? 0;
  const completedCount = activeLeague?.completedCount ?? 0;
  const seasonCount = seasons.filter((season) => season.year !== 'Unknown').length;

  return (
    <main className="min-h-screen bg-[#f5f7f5] text-[#1b2821] dark:bg-[#111312] dark:text-[#f0f2ef]">
      <section className="bg-[#18372b] text-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-9 sm:px-8 sm:py-12 md:grid-cols-[minmax(0,1fr)_minmax(18rem,0.72fr)] md:items-end md:gap-12 md:py-14">
          <div>
            <p className="text-sm font-medium text-[#c0d5c4]">Cricket results archive</p>
            <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              Results, season by season
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-white/75 sm:text-lg">
              Browse league seasons, match records, standings, and player leaderboards in one place.
            </p>
          </div>

          <dl className="grid grid-cols-3 divide-x divide-white/15 border-t border-white/15 pt-5 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            <div className="pr-3">
              <dt className="text-sm text-white/70">Matches</dt>
              <dd className="mt-1 tabular-nums text-3xl font-semibold tracking-tight sm:text-4xl">{matchCount}</dd>
            </div>
            <div className="px-3">
              <dt className="text-sm text-white/70">Seasons</dt>
              <dd className="mt-1 tabular-nums text-3xl font-semibold tracking-tight sm:text-4xl">{seasonCount}</dd>
            </div>
            <div className="pl-3">
              <dt className="text-sm text-white/70">Completed</dt>
              <dd className="mt-1 tabular-nums text-3xl font-semibold tracking-tight sm:text-4xl">{completedCount}</dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 pb-12 sm:px-8">
        {leagues.length > 0 && (
          <nav
            aria-label="Filter results by league"
            className="-mx-5 flex snap-x snap-mandatory gap-2 overflow-x-auto border-b border-[#dce2dc] px-5 py-4 dark:border-white/10 sm:mx-0 sm:snap-none sm:px-0"
          >
            {leagues.map((league) => {
              const selected = activeLeague?.info.key === league.info.key;
              const logo = leagueLogos.get(league.info.key);
              return (
                <button
                  key={league.info.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectLeague(league.info.key)}
                  className={`inline-flex min-h-10 shrink-0 snap-start items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b45] ${
                    selected
                      ? 'border-[#284c3b] bg-[#284c3b] text-white'
                      : 'border-[#d6ddd7] bg-white text-[#435148] hover:border-[#aab7ad] hover:bg-[#f8faf8] dark:border-white/15 dark:bg-[#1a1c1b] dark:text-[#d7ddd8] dark:hover:bg-[#222523]'
                  }`}
                >
                  {logo && (
                    <img
                      src={logo}
                      alt=""
                      className="h-5 w-5 object-contain"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <span>{league.info.label}</span>
                  <span
                    className={`tabular-nums text-xs ${
                      selected ? 'text-white/75' : 'text-[#657268] dark:text-[#a1aaa3]'
                    }`}
                  >
                    {league.matches.length}
                  </span>
                </button>
              );
            })}
          </nav>
        )}

        <section className="pt-7 sm:pt-9">
          <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-medium text-[#59685e] dark:text-[#a1aaa3]">
                {activeLeague?.info.label ?? 'All competitions'}
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                Season archive
              </h2>
            </div>
            <label className="relative block sm:w-80">
              <span className="sr-only">Search seasons or teams</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#617066] dark:text-[#a1aaa3]"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find a season or team"
                className="h-12 w-full rounded-xl border border-[#d5ddd6] bg-white pl-10 pr-4 text-sm text-[#1b2821] outline-none placeholder:text-[#68766d] focus:border-[#42634e] focus:ring-2 focus:ring-[#42634e]/20 dark:border-white/15 dark:bg-[#1a1c1b] dark:text-[#f0f2ef] dark:placeholder:text-[#a1aaa3]"
              />
            </label>
          </div>

          {visibleSeasons.length ? (
            <ul className="relative isolate overflow-hidden rounded-2xl border border-[#cfd8d0] bg-white text-[#1b2821] shadow-[0_1px_3px_rgba(24,45,32,0.06)] dark:border-white/15 dark:bg-[#171918] dark:text-[#f0f2ef] dark:shadow-none">
              {visibleSeasons.map((season, index) => (
                <li key={`${activeLeague?.info.key ?? 'league'}-${season.year}`}>
                  <Link
                    to={buildResultsUrl(season.year, activeLeague?.info.key)}
                    className="group grid grid-cols-2 items-start gap-x-3 gap-y-4 border-b border-[#dfe5df] px-4 py-5 last:border-b-0 hover:bg-[#f5f8f5] focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#315b45] dark:border-white/15 dark:hover:bg-[#222523] sm:grid-cols-4 sm:items-center sm:gap-4 sm:px-6"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 shrink-0 text-xs font-semibold tabular-nums text-[#526156] dark:text-[#b7c0b9]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div>
                        <p className="font-display text-2xl font-semibold tracking-tight">
                          {season.year}
                        </p>
                        <p className="mt-1 text-sm text-[#455449] dark:text-[#b7c0b9]">
                          {season.formats.join(' / ') || 'Season'}
                        </p>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#455449] dark:text-[#b7c0b9]">Season winner</p>
                      <p className="mt-1 flex items-center gap-2 text-sm font-medium">
                        <Trophy
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-[#526b58] dark:text-[#b9d57c]"
                          strokeWidth={1.75}
                        />
                        <span className="truncate">{season.winner ?? 'Not recorded'}</span>
                      </p>
                    </div>

                    <div className="grid grid-cols-2 items-center gap-x-2 gap-y-1 text-xs font-medium text-[#3f4d43] dark:text-[#c2cbc4] sm:flex sm:flex-wrap sm:gap-x-4 sm:gap-y-2 sm:text-sm">
                      <span>{season.matches.length} matches</span>
                      <span>{season.completedCount} completed</span>
                      {season.firstDate && season.lastDate && (
                        <span className="col-span-2 inline-flex min-w-0 items-center gap-1.5 sm:col-auto">
                          <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
                          {displayDate(season.firstDate)} – {displayDate(season.lastDate)}
                        </span>
                      )}
                    </div>

                    <span className="inline-flex min-h-9 items-center gap-2 self-center rounded-lg px-3 text-sm font-medium text-[#284c3b] transition-colors group-hover:bg-[#edf3ee] dark:text-[#c5d8ca] dark:group-hover:bg-[#2a332d] sm:justify-self-end sm:self-center">
                      Explore
                      <ArrowRight
                        aria-hidden="true"
                        className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-2xl border border-[#dce2dc] bg-white px-6 py-12 text-center shadow-[0_1px_3px_rgba(24,45,32,0.06)] dark:border-white/10 dark:bg-[#171918] dark:shadow-none">
              <Trophy
                aria-hidden="true"
                className="mx-auto h-8 w-8 text-[#61766a] dark:text-[#b9d57c]"
                strokeWidth={1.5}
              />
              <h3 className="mt-4 font-display text-xl font-semibold">
                {seasons.length ? 'No seasons found' : 'No match results yet'}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#59685e] dark:text-[#a1aaa3]">
                {seasons.length
                  ? 'Try another search to find a season or team.'
                  : 'Import scorecards to start building your cricket results archive.'}
              </p>
              {!seasons.length && (
                <Link
                  to="/admin"
                  className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#284c3b] px-4 text-sm font-medium text-white transition-colors hover:bg-[#1f3e30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b45]"
                >
                  Open Admin Importer
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
