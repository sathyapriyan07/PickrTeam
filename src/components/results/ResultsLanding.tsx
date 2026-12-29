import { useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, Search, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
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
    <main className="min-h-screen bg-[#F3F4F2] text-[#18251F]">
      <header className="bg-[#14251E] text-white" style={{ backgroundColor: '#14251E' }}>
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#C5D6B4]">Cricket results archive</p>
              <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Results by season
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/75 sm:text-base">
                Browse league seasons, match records, standings, and player leaderboards.
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-5 border-t border-white/15 pt-4 lg:min-w-[320px] lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div>
                <dt className="text-xs text-white/65">Matches</dt>
                <dd className="mt-1 font-display text-xl font-medium tabular-nums sm:text-2xl">{matchCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-white/65">Seasons</dt>
                <dd className="mt-1 font-display text-xl font-medium tabular-nums sm:text-2xl">{seasonCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-white/65">Completed</dt>
                <dd className="mt-1 font-display text-xl font-medium tabular-nums sm:text-2xl">{completedCount}</dd>
              </div>
            </dl>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
        {leagues.length > 0 && (
          <nav
            aria-label="Filter results by league"
            className="-mx-4 flex gap-2 overflow-x-auto border-b border-[#D8DDD8] px-4 py-4 sm:mx-0 sm:px-0"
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
                  style={selected ? { backgroundColor: '#233D30', borderColor: '#233D30' } : undefined}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315840] focus-visible:ring-offset-2 ${
                    selected
                      ? 'border-[#233D30] bg-[#233D30] text-white'
                      : 'border-[#D8DDD8] bg-white text-[#45534B] hover:bg-[#E9ECE9]'
                  }`}
                >
                  {logo && (
                    <img
                      src={logo}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-4 w-4 object-contain"
                    />
                  )}
                  <span>{league.info.label}</span>
                  <span className={selected ? 'tabular-nums text-white/70' : 'tabular-nums text-[#77827A]'}>
                    {league.matches.length}
                  </span>
                </button>
              );
            })}
          </nav>
        )}

        <section className="pt-6 sm:pt-8">
          <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-medium text-[#52665A]">
                {activeLeague?.info.label ?? 'All competitions'}
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                Season archive
              </h2>
            </div>
            <label className="block sm:w-72">
              <span className="mb-1.5 block text-xs font-medium text-[#52665A]">Search seasons</span>
              <span className="relative block">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#758178]" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Year, team, or format"
                  aria-label="Search seasons"
                  className="h-11 w-full rounded-lg border border-[#D5DAD5] bg-white pl-10 pr-3 text-sm text-[#18251F] outline-none placeholder:text-[#758178] focus:border-[#315840] focus:ring-2 focus:ring-[#315840]/15"
                />
              </span>
            </label>
          </div>

          {visibleSeasons.length ? (
            <ol className="overflow-hidden rounded-xl border border-[#D8DDD8] bg-white">
              {visibleSeasons.map((season) => (
                <li key={`${activeLeague?.info.key ?? 'league'}-${season.year}`}>
                  <Link
                    to={buildResultsUrl(season.year, activeLeague?.info.key)}
                    className="group grid gap-4 border-b border-[#E5E8E5] px-4 py-5 last:border-b-0 hover:bg-[#F8F9F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#315840] sm:grid-cols-[minmax(120px,0.7fr)_minmax(180px,1.4fr)_minmax(220px,1.1fr)_auto] sm:items-center sm:px-6"
                  >
                    <div>
                      <div className="font-display text-2xl font-medium tracking-tight tabular-nums">
                        {season.year}
                      </div>
                      <div className="mt-1 text-sm text-[#66736A]">
                        {season.formats.join(' / ') || 'Season'}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-xs text-[#66736A]">Season winner</div>
                      <div className="mt-1 flex min-w-0 items-center gap-2 text-sm font-medium">
                        <Trophy aria-hidden="true" className="h-4 w-4 shrink-0 text-[#8A6B31]" />
                        <span className="truncate">{season.winner ?? 'Not recorded'}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#66736A]">
                      <span><span className="tabular-nums text-[#18251F]">{season.matches.length}</span> matches</span>
                      <span><span className="tabular-nums text-[#18251F]">{season.completedCount}</span> completed</span>
                      {season.firstDate && season.lastDate && (
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
                          {displayDate(season.firstDate)} – {displayDate(season.lastDate)}
                        </span>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-2 text-sm font-medium text-[#315840]">
                      Open season
                      <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <div className="border-y border-[#D8DDD8] px-6 py-10 text-center">
              <h3 className="font-display text-lg font-medium">
                {seasons.length ? 'No seasons found' : 'No match results yet'}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#66736A]">
                {seasons.length
                  ? 'Try another search to find a season or team.'
                  : 'Import scorecards to start building your cricket results archive.'}
              </p>
              {!seasons.length && (
                <Link
                  to="/admin"
                  className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#233D30] px-4 text-sm font-medium text-white transition-colors hover:bg-[#315840] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315840] focus-visible:ring-offset-2"
                >
                  Open admin importer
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
