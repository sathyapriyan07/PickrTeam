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
    <main className="min-h-screen bg-[#f3f5f2] text-[#18251f]">
      <section className="relative overflow-hidden bg-[#14251e] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-40 h-[28rem] w-[28rem] rounded-full border border-white/[0.08]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-28 h-[22rem] w-[22rem] rounded-full border border-white/[0.08]" />
        <div className="relative mx-auto max-w-6xl px-5 pb-8 pt-9 sm:px-8 sm:pb-10 sm:pt-12">
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#b9d57c]">Cricket results archive</div>
          <div className="mt-3 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Results, season by season.</h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/65 sm:text-base">
                Browse league seasons, match records, standings, and player leaderboards in one place.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-5 border-t border-white/15 pt-4 md:min-w-[330px] md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <div><div className="text-2xl font-semibold tabular-nums sm:text-3xl">{matchCount}</div><div className="mt-1 text-[10px] uppercase tracking-wider text-white/50">Matches</div></div>
              <div><div className="text-2xl font-semibold tabular-nums sm:text-3xl">{seasonCount}</div><div className="mt-1 text-[10px] uppercase tracking-wider text-white/50">Seasons</div></div>
              <div><div className="text-2xl font-semibold tabular-nums sm:text-3xl">{completedCount}</div><div className="mt-1 text-[10px] uppercase tracking-wider text-white/50">Completed</div></div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 pb-12 sm:px-8">
        {leagues.length > 0 && (
          <nav aria-label="Filter results by league" className="-mx-5 flex gap-2 overflow-x-auto border-b border-[#d9ded9] px-5 py-4 sm:mx-0 sm:px-0">
            {leagues.map((league) => {
              const selected = activeLeague?.info.key === league.info.key;
              const logo = leagueLogos.get(league.info.key);
              return (
                <button
                  key={league.info.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectLeague(league.info.key)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${selected ? 'border-[#233d30] bg-[#233d30] text-white' : 'border-[#d5dbd5] bg-white text-[#45534b] hover:border-[#87958b]'}`}
                >
                  {logo && <img src={logo} alt="" className="h-4 w-4 object-contain" referrerPolicy="no-referrer" />}
                  {league.info.label}
                  <span className={selected ? 'text-white/65' : 'text-[#88938b]'}>{league.matches.length}</span>
                </button>
              );
            })}
          </nav>
        )}

        <section className="pt-6 sm:pt-8">
          <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#718078]">{activeLeague?.info.label ?? 'All competitions'}</div>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">Season archive</h2>
            </div>
            <label className="relative block sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#829087]" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find a season or team"
                className="w-full rounded-xl border border-[#d9ded9] bg-white py-2.5 pl-9 pr-3 text-sm outline-none placeholder:text-[#97a198] focus:border-[#496a53] focus:ring-2 focus:ring-[#496a53]/15"
              />
            </label>
          </div>

          {visibleSeasons.length ? (
            <div className="overflow-hidden rounded-2xl border border-[#d9ded9] bg-white shadow-[0_8px_30px_rgba(26,45,34,0.04)]">
              {visibleSeasons.map((season, index) => (
                <Link
                  key={`${activeLeague?.info.key ?? 'league'}-${season.year}`}
                  to={buildResultsUrl(season.year, activeLeague?.info.key)}
                  className="group grid gap-4 border-b border-[#e8ebe8] px-4 py-5 last:border-b-0 hover:bg-[#f8faf7] sm:grid-cols-[minmax(100px,0.7fr)_minmax(180px,1.4fr)_minmax(170px,1fr)_auto] sm:items-center sm:px-6"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-semibold tabular-nums text-[#a0aaa2]">{String(index + 1).padStart(2, '0')}</span>
                    <div>
                      <div className="font-display text-2xl font-semibold tracking-tight">{season.year}</div>
                      <div className="mt-0.5 text-[11px] text-[#7c8980]">{season.formats.join(' / ') || 'Season'}</div>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#89958c]">Season winner</div>
                    <div className="mt-1 flex items-center gap-2 text-sm font-semibold">
                      <Trophy className="h-4 w-4 shrink-0 text-[#a17a36]" />
                      <span className="truncate">{season.winner ?? 'Not recorded'}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#68776d]">
                    <span>{season.matches.length} matches</span>
                    <span>{season.completedCount} completed</span>
                    {season.firstDate && season.lastDate && (
                      <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{displayDate(season.firstDate)} – {displayDate(season.lastDate)}</span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#315840]">Explore <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#cbd4cc] bg-white px-6 py-12 text-center">
              <Trophy className="mx-auto h-8 w-8 text-[#8a9a8e]" />
              <h3 className="mt-3 font-display text-xl font-semibold">{seasons.length ? 'No seasons found' : 'No match results yet'}</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#718078]">
                {seasons.length ? 'Try another search to find a season or team.' : 'Import scorecards to start building your cricket results archive.'}
              </p>
              {!seasons.length && <Link to="/admin" className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#233d30] px-4 py-2 text-xs font-semibold text-white hover:bg-[#315840]">Open Admin Importer <ArrowRight className="h-3.5 w-3.5" /></Link>}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
