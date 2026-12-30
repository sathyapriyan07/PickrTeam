import { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Loader2 } from 'lucide-react';
import {
  fetchFromProviderProxy,
  useRunMatchImportJobMutation,
  useProviderStatus,
} from '../../hooks/useMatchQueries';
import { useLeagues, useTeams, useTournaments } from '../../hooks/useQueries';
import { parseCricbuzzScraperPayload } from '../../lib/scorecardParsers';
import type { CricketFormat, NormalizedScorecardPayload } from '../../types/database';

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
  const [scorecard, setScorecard] = useState<NormalizedScorecardPayload | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fetchScorecard = async () => {
    const id = matchId.trim();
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
