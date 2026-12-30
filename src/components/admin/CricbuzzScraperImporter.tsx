import { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Loader2, Search } from 'lucide-react';
import {
  fetchFromProviderProxy,
  useRunMatchImportJobMutation,
  useProviderStatus,
} from '../../hooks/useMatchQueries';
import { useLeagues, useTeams, useTournaments } from '../../hooks/useQueries';
import { parseCricbuzzScraperPayload } from '../../lib/scorecardParsers';
import type { CricketFormat, NormalizedScorecardPayload } from '../../types/database';

interface CricbuzzMatchOption {
  id: string;
  title: string;
  teams: string;
  series: string;
  format: string;
  date: string;
  status: string;
}

function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function textOf(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  const record = recordOf(value);
  return String(record.name ?? record.teamName ?? record.short_name ?? record.shortName ?? '');
}

function extractMatchOptions(payloads: unknown[]): CricbuzzMatchOption[] {
  const found = new Map<string, CricbuzzMatchOption>();
  const visited = new WeakSet<object>();
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== 'object' || visited.has(value)) return;
    visited.add(value);
    const record = recordOf(value);
    const idValue = record.id ?? record.matchId ?? record.match_id;
    const team1 = textOf(record.team1 ?? record.team_1);
    const team2 = textOf(record.team2 ?? record.team_2);
    const title = String(record.description ?? record.name ?? record.title ?? '');
    const format = String(record.format ?? record.matchFormat ?? record.match_format ?? '');
    if (idValue !== undefined && (team1 || team2 || format) && (title || team1 || team2)) {
      const seriesValue = record.series ?? record.seriesName ?? record.series_name;
      const venueValue = record.venue;
      const option: CricbuzzMatchOption = {
        id: String(idValue),
        title: title || `${team1 || 'Team 1'} vs ${team2 || 'Team 2'}`,
        teams: [team1, team2].filter(Boolean).join(' vs '),
        series: textOf(seriesValue),
        format,
        date: String(record.start_time ?? record.startTime ?? record.date ?? ''),
        status: String(record.status ?? record.state ?? ''),
      };
      found.set(option.id, option);
      if (venueValue && !option.series) option.series = textOf(venueValue);
    }
    Object.values(record).forEach(visit);
  };
  payloads.forEach(visit);
  return [...found.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function CricbuzzScraperImporter() {
  const { data: providerStatus } = useProviderStatus();
  const { data: leagues = [] } = useLeagues(false);
  const { data: teams = [] } = useTeams(undefined, false);
  const { data: tournaments = [] } = useTournaments(false);
  const runImport = useRunMatchImportJobMutation();

  const [matchId, setMatchId] = useState('');
  const [leagueId, setLeagueId] = useState('');
  const [tournamentId, setTournamentId] = useState('');
  const [season, setSeason] = useState(String(new Date().getFullYear()));
  const [format, setFormat] = useState<CricketFormat>('T20');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<CricbuzzMatchOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [scorecard, setScorecard] = useState<NormalizedScorecardPayload | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fetchScorecard = async (matchIdOverride?: string) => {
    const id = (matchIdOverride ?? matchId).trim();
    if (!id) {
      setError('Enter a Cricbuzz match ID first.');
      return;
    }
    setError('');
    setNotice('');
    setScorecard(null);
    try {
      const payload = await fetchFromProviderProxy({
        provider: 'cricbuzz_scraper',
        endpoint: 'matches/scorecard',
        query: { match: id },
      });
      const cards = parseCricbuzzScraperPayload(payload, {
        leagueId: leagueId || null,
        tournamentId: tournamentId || null,
        defaultSeason: season,
        defaultFormat: format,
        externalMatchIdHint: id,
      });
      if (cards.length !== 1) throw new Error(`Expected one match scorecard, received ${cards.length}.`);
      setScorecard(cards[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch this Cricbuzz scorecard.');
    }
  };

  const searchMatches = async () => {
    setError('');
    setNotice('');
    setSearching(true);
    try {
      const [recent, upcoming] = await Promise.all([
        fetchFromProviderProxy({ provider: 'cricbuzz_scraper', endpoint: 'matches/recent' }),
        fetchFromProviderProxy({ provider: 'cricbuzz_scraper', endpoint: 'matches/upcoming' }),
      ]);
      const matches = extractMatchOptions([recent, upcoming]);
      const term = searchTerm.trim().toLowerCase();
      const filtered = term
        ? matches.filter((match) =>
            [match.id, match.title, match.teams, match.series, match.format, match.status]
              .some((value) => value.toLowerCase().includes(term))
          )
        : matches;
      setSearchResults(filtered.slice(0, 40));
      if (filtered.length === 0) setNotice('No recent or upcoming matches matched that search. You can still enter a Cricbuzz match ID below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not search Cricbuzz matches.');
    } finally {
      setSearching(false);
    }
  };

  const importScorecard = async () => {
    if (!scorecard) return;
    setError('');
    setNotice('');
    try {
      const result = await runImport.mutateAsync({
        jobName: `Cricbuzz Scraper: ${scorecard.title}`,
        dataSource: 'cricbuzz_scraper',
        scope: 'individual',
        tournamentId: tournamentId || null,
        leagueId: leagueId || null,
        season,
        scorecards: [scorecard],
        duplicatePolicy: 'update',
        autoCreateMissingPlayers: true,
        defaultPlayerNationality: 'Unknown',
        playerResolutions: {},
        teams,
        tournaments,
        batchSize: 1,
      });
      setNotice(`Import ${result.status}: ${result.imported} added, ${result.updated} updated, ${result.skipped} skipped, ${result.failed} failed.`);
      if (result.errors.length) setError(result.errors.map((item) => item.message).join(' '));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cricbuzz scorecard import failed.');
    }
  };

  const inputClass = 'mt-1.5 min-h-10 w-full rounded-lg border border-black/10 bg-white px-3 text-sm text-[#1D1D1F] dark:border-white/15 dark:bg-[#171918] dark:text-[#f0f2ef]';

  return (
    <div className="space-y-4">
      <section className="apple-card space-y-4 rounded-2xl bg-white p-4 dark:bg-[#171918] sm:p-5">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-[#f0f2ef]">Cricbuzz API Import</h2>
          <p className="mt-1 text-sm text-[#59685e] dark:text-[#b7c0b9]">
            Fetch a match scorecard by Cricbuzz match ID, review it, then import it into the results archive.
          </p>
        </div>

        {!providerStatus?.cricbuzz_scraper && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100">
            Configure <code>CRICBUZZ_SCRAPER_API_KEY</code> for Omkar Cloud, or set <code>CRICBUZZ_SCRAPER_BASE_URL</code> to a reachable HTTPS scraper URL. The key stays on the server.
          </div>
        )}

        <div className="rounded-xl border border-[#dce2dc] bg-[#f8faf8] p-3 dark:border-white/10 dark:bg-[#111312] sm:p-4">
          <label className="text-xs font-semibold text-[#455449] dark:text-[#c2cbc4]">
            Search recent and upcoming matches
            <div className="mt-1.5 flex gap-2">
              <input className={`${inputClass} mt-0`} value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void searchMatches(); } }} placeholder="Team, series, format, or match ID" />
              <button type="button" onClick={() => void searchMatches()} disabled={!providerStatus?.cricbuzz_scraper || searching} className="apple-btn-primary inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm disabled:opacity-50">
                {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                <span className="hidden sm:inline">Search</span>
              </button>
            </div>
          </label>
          {searchResults.length > 0 && (
            <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto">
              {searchResults.map((match) => (
                <li key={match.id}>
                  <button type="button" onClick={() => { setMatchId(match.id); setError(''); setNotice(''); void fetchScorecard(match.id); }} className="w-full rounded-lg border border-[#dce2dc] bg-white px-3 py-2.5 text-left transition-colors hover:border-[#9fb3a4] hover:bg-[#f5f8f5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#315b45] dark:border-white/10 dark:bg-[#171918] dark:hover:bg-[#222523]">
                    <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="font-semibold text-[#1D1D1F] dark:text-[#f0f2ef]">{match.teams || match.title}</span>
                      <span className="text-[11px] font-medium text-[#526156] dark:text-[#b7c0b9]">ID {match.id}</span>
                    </span>
                    <span className="mt-1 block text-xs text-[#526156] dark:text-[#b7c0b9]">{match.title}{match.series ? ` · ${match.series}` : ''}{match.format ? ` · ${match.format}` : ''}</span>
                    <span className="mt-1 block text-[11px] text-[#68766d] dark:text-[#a1aaa3]">{[match.date ? new Date(match.date).toLocaleDateString() : '', match.status].filter(Boolean).join(' · ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {searchResults.length === 40 && <p className="mt-2 text-xs text-[#68766d] dark:text-[#a1aaa3]">Showing the first 40 results. Refine the search to narrow them down.</p>}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-[#455449] dark:text-[#c2cbc4] sm:col-span-2">
            Cricbuzz match ID
            <input className={inputClass} value={matchId} onChange={(event) => setMatchId(event.target.value)} placeholder="e.g. 155409" inputMode="numeric" />
          </label>
          <label className="text-xs font-semibold text-[#455449] dark:text-[#c2cbc4]">
            League (optional)
            <select className={inputClass} value={leagueId} onChange={(event) => setLeagueId(event.target.value)}>
              <option value="">No league</option>
              {leagues.map((league) => <option key={league.id} value={league.id}>{league.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#455449] dark:text-[#c2cbc4]">
            Tournament (optional)
            <select className={inputClass} value={tournamentId} onChange={(event) => setTournamentId(event.target.value)}>
              <option value="">No tournament</option>
              {tournaments.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#455449] dark:text-[#c2cbc4]">
            Season fallback
            <input className={inputClass} value={season} onChange={(event) => setSeason(event.target.value)} />
          </label>
          <label className="text-xs font-semibold text-[#455449] dark:text-[#c2cbc4]">
            Format fallback
            <select className={inputClass} value={format} onChange={(event) => setFormat(event.target.value as CricketFormat)}>
              {(['T20', 'T20I', 'ODI', 'TEST', 'T10'] as CricketFormat[]).map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>

        <button type="button" onClick={() => void fetchScorecard()} disabled={!providerStatus?.cricbuzz_scraper || runImport.isPending} className="apple-btn-primary inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm disabled:opacity-50">
          {runImport.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Fetch scorecard
        </button>

        {scorecard && (
          <div className="rounded-xl border border-[#dce2dc] bg-[#f5f8f5] p-4 dark:border-white/10 dark:bg-[#111312]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[#1D1D1F] dark:text-[#f0f2ef]">{scorecard.title}</h3>
                <p className="mt-1 text-sm text-[#526156] dark:text-[#b7c0b9]">
                  {scorecard.home_team_name} vs {scorecard.away_team_name} · {scorecard.format} · {scorecard.season}
                </p>
                <p className="mt-1 text-xs text-[#526156] dark:text-[#b7c0b9]">
                  {scorecard.innings.length} innings · {scorecard.innings.reduce((sum, innings) => sum + innings.batting.length, 0)} batting entries · {scorecard.innings.reduce((sum, innings) => sum + innings.bowling.length, 0)} bowling entries
                </p>
              </div>
              <button type="button" onClick={() => void importScorecard()} disabled={runImport.isPending} className="apple-btn-primary inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm disabled:opacity-50">
                {runImport.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Import match
              </button>
            </div>
          </div>
        )}

        {error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</p>}
      </section>
    </div>
  );
}
