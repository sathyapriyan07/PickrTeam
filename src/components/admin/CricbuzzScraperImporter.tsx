import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Loader2, Search } from 'lucide-react';
import {
  fetchFromProviderProxy,
  usePlayerExternalIds,
  useRunMatchImportJobMutation,
  useRecalculatePlayerStatsMutation,
  useProviderStatus,
} from '../../hooks/useMatchQueries';
import { useLeagues, usePlayers, useTeams, useTournaments } from '../../hooks/useQueries';
import { buildMatchPlayerPlan, type PlayerIdentityResolutionRow } from '../../lib/playerMatcher';
import { parseCricbuzzScraperPayload } from '../../lib/scorecardParsers';
import { getUniqueTeamIdentityMatch, normalizeTeamIdentity } from '../../lib/teamMatcher';
import { getSupabase } from '../../lib/supabase';
import type { CricketFormat, NormalizedScorecardPayload, Tournament } from '../../types/database';
import { CricbuzzEntityImporter } from './CricbuzzEntityImporter';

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

function findSeriesTournament(seriesName: string, tournaments: Tournament[]) {
  const series = normalizeTeamIdentity(seriesName);
  if (!series) return null;
  const seriesTokens = series.split(' ').filter(Boolean);
  const initials = seriesTokens.map((token) => token[0]).join('');
  const matches = tournaments.filter((tournament) => {
    const name = normalizeTeamIdentity(tournament.name);
    const code = normalizeTeamIdentity(tournament.short_code);
    return name === series || code === series || code === initials ||
      (name.length >= 6 && (series.includes(name) || name.includes(series)));
  });
  return matches.length === 1 ? matches[0] : null;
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

async function fetchScraperEndpoint(
  endpoint: string,
  query?: Record<string, string | number | boolean>
): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await fetchFromProviderProxy({ provider: 'cricbuzz_scraper', endpoint, query });
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      const retryable = /502|fetch failed|network|timeout|abort/i.test(message);
      if (!retryable || attempt === 2) break;
      await new Promise((resolve) => window.setTimeout(resolve, 1200 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Cricbuzz Scraper request failed.');
}

export function CricbuzzScraperImporter() {
  const { data: providerStatus } = useProviderStatus();
  const { data: leagues = [] } = useLeagues(false);
  const { data: players = [], isLoading: playersLoading } = usePlayers(undefined, false);
  const { data: teams = [] } = useTeams(undefined, false);
  const { data: tournaments = [] } = useTournaments(false);
  const { data: externalIds = [], isLoading: externalIdsLoading } = usePlayerExternalIds(true);
  const runImport = useRunMatchImportJobMutation();
  const recalculateStats = useRecalculatePlayerStatsMutation();

  const [matchId, setMatchId] = useState('');
  const [leagueId, setLeagueId] = useState('');
  const [tournamentId, setTournamentId] = useState('');
  const [season, setSeason] = useState(String(new Date().getFullYear()));
  const [format, setFormat] = useState<CricketFormat>('T20');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<CricbuzzMatchOption[]>([]);
  const [playerSearches, setPlayerSearches] = useState<Record<string, string>>({});
  const [searching, setSearching] = useState(false);
  const [scorecard, setScorecard] = useState<NormalizedScorecardPayload | null>(null);
  const [playerSelections, setPlayerSelections] = useState<Record<string, string>>({});
  const [teamSelections, setTeamSelections] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const identityPlan = useMemo(
    () => scorecard ? buildMatchPlayerPlan([scorecard], players, externalIds, 'cricbuzz_scraper') : [],
    [scorecard, players, externalIds]
  );
  const incomingTeams = useMemo(() => scorecard ? [...new Set([
    scorecard.home_team_name,
    scorecard.away_team_name,
  ].map((name) => name.trim()).filter(Boolean))] : [], [scorecard]);
  const leagueTeams = teams.filter((team) => !leagueId || team.league_id === leagueId);
  const allPlayersResolved = identityPlan.every(
    (row) => Boolean(playerSelections[row.key] ?? row.matchedPlayerId)
  ) && !playersLoading && !externalIdsLoading;

  const importSupplementaryMatchData = async (cricbuzzMatchId: string) => {
    const sb = getSupabase();
    const { data: importedMatch, error: matchLookupError } = await sb
      .from('matches')
      .select('id')
      .eq('data_source', 'cricbuzz_scraper')
      .eq('external_match_id', cricbuzzMatchId)
      .maybeSingle();
    if (matchLookupError || !importedMatch) {
      throw new Error(matchLookupError?.message || 'Imported match record could not be found for supplementary data.');
    }

    const requests: Array<{ key: string; endpoint: string; query: Record<string, string> }> = [
      { key: 'partnerships', endpoint: 'matches/partnerships', query: { match: cricbuzzMatchId } },
      { key: 'ball_by_ball', endpoint: 'matches/ball-by-ball', query: { match: cricbuzzMatchId } },
      { key: 'commentary', endpoint: 'matches/commentary', query: { match: cricbuzzMatchId } },
      { key: 'full_commentary', endpoint: 'matches/full-commentary', query: { match: cricbuzzMatchId } },
      { key: 'overs', endpoint: 'matches/overs', query: { match: cricbuzzMatchId } },
      { key: 'graphs', endpoint: 'matches/graphs', query: { match: cricbuzzMatchId } },
    ];
    const playerIds = [...new Set([
      ...identityPlan.map((row) => row.externalPlayerId),
      ...Object.values(scorecard?.player_registry ?? {}),
    ].filter((id) => /^\d+$/.test(id)))];
    requests.push(...playerIds.map((playerId) => ({
      key: `player_performance_${playerId}`,
      endpoint: 'matches/player-performance',
      query: { match: cricbuzzMatchId, player: playerId },
    })));

    const collected: Record<string, unknown> = {};
    const failures: string[] = [];
    for (let index = 0; index < requests.length; index += 4) {
      const group = requests.slice(index, index + 4);
      const results = await Promise.allSettled(group.map((request) => fetchScraperEndpoint(request.endpoint, request.query)));
      results.forEach((result, offset) => {
        const request = group[offset];
        if (result.status === 'fulfilled') collected[request.key] = result.value;
        else failures.push(`${request.endpoint}: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`);
      });
    }

    const performances = Object.entries(collected)
      .filter(([key]) => key.startsWith('player_performance_'))
      .map(([key, data]) => ({ playerId: key.slice('player_performance_'.length), data }));
    const fields: Record<string, unknown> = {};
    for (const key of ['partnerships', 'ball_by_ball', 'commentary', 'full_commentary', 'overs', 'graphs'] as const) {
      if (key in collected) fields[key] = collected[key];
    }
    if (performances.length > 0) fields.player_performance = performances;

    if (Object.keys(fields).length > 0) {
      const { data: existing, error: existingError } = await sb
        .from('match_provider_data')
        .select('*')
        .eq('match_id', importedMatch.id)
        .maybeSingle();
      if (existingError) throw new Error(`Supplementary match data table unavailable: ${existingError.message}`);
      const payload = {
        ...(existing ?? {}),
        ...fields,
        match_id: importedMatch.id,
        cricbuzz_match_id: cricbuzzMatchId,
        updated_at: new Date().toISOString(),
      };
      const saveResult = existing
        ? await sb.from('match_provider_data').update(payload).eq('match_id', importedMatch.id)
        : await sb.from('match_provider_data').insert(payload);
      if (saveResult.error) throw new Error(`Could not save supplementary match data: ${saveResult.error.message}`);
    }
    return { saved: Object.keys(fields).length, failures };
  };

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
      const payload = await fetchScraperEndpoint('matches/scorecard', { match: id });
      const cards = parseCricbuzzScraperPayload(payload, {
        leagueId: leagueId || null,
        tournamentId: tournamentId || null,
        defaultSeason: season,
        defaultFormat: format,
        externalMatchIdHint: id,
      });
      if (cards.length !== 1) throw new Error(`Expected one match scorecard, received ${cards.length}.`);
      const detectedTournament = findSeriesTournament(cards[0].series_name, tournaments);
      if (detectedTournament) setTournamentId(detectedTournament.id);
      setPlayerSelections({});
      setTeamSelections({});
      setPlayerSearches({});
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
        fetchScraperEndpoint('matches/recent'),
        fetchScraperEndpoint('matches/upcoming'),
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
    if (!allPlayersResolved) {
      setError('Resolve every player to an existing record or explicitly choose Create new before importing.');
      return;
    }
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
        scorecards: [{
          ...scorecard,
          league_id: leagueId || null,
          tournament_id: tournamentId || null,
        }],
        duplicatePolicy: 'update',
        autoCreateMissingPlayers: true,
        defaultPlayerNationality: 'Unknown',
        playerResolutions: Object.fromEntries(identityPlan.map((row) => {
          const selected = playerSelections[row.key] ?? row.matchedPlayerId;
          const hasMultipleRoles = row.rolesSeen.includes('BAT') && row.rolesSeen.includes('BOWL');
          const roleHint = hasMultipleRoles ? 'AR' : row.rolesSeen.includes('BOWL') ? 'BOWL' : 'BAT';
          return [row.key, {
            playerId: selected && selected !== '__create_new__' ? selected : null,
            externalPlayerId: row.externalPlayerId,
            externalName: row.externalName,
            roleHint,
            teamNames: row.teamNames,
          }];
        })),
        teamResolutions: Object.fromEntries(incomingTeams.map((name) => {
          const selected = teamSelections[name];
          const autoMatched = getUniqueTeamIdentityMatch(
            name,
            teams.filter((team) => !leagueId || team.league_id === leagueId)
          );
          return [name, selected || autoMatched?.id || null];
        })),
        teams,
        tournaments,
        batchSize: 1,
      });
      let statsNotice = '';
      let supplementaryNotice = '';
      if (result.imported > 0 || result.updated > 0) {
        try {
          const supplementary = await importSupplementaryMatchData(scorecard.external_match_id);
          supplementaryNotice = ` Saved ${supplementary.saved} supplementary data sections`;
          if (supplementary.failures.length > 0) {
            supplementaryNotice += `; ${supplementary.failures.length} endpoint${supplementary.failures.length === 1 ? '' : 's'} unavailable`;
          }
          supplementaryNotice += '.';
        } catch (supplementaryError) {
          const message = supplementaryError instanceof Error ? supplementaryError.message : 'Unknown supplementary import error';
          setError(`Match imported, but supplementary data was not saved: ${message}`);
        }
        try {
          const statsResult = await recalculateStats.mutateAsync({ mode: 'preserve_manual' });
          statsNotice = ` Player stats synced for ${statsResult.playersAffected} players across ${statsResult.completedMatchesCount} completed matches.`;
        } catch (statsError) {
          const message = statsError instanceof Error ? statsError.message : 'Unknown stats sync error';
          setError(`Match import finished, but player stats could not be synced: ${message}`);
        }
      }
      setNotice(`Import ${result.status}: ${result.imported} added, ${result.updated} updated, ${result.skipped} skipped, ${result.failed} failed.${supplementaryNotice}${statsNotice}`);
      if (result.errors.length) setError(result.errors.map((item) => item.message).join(' '));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cricbuzz scorecard import failed.');
    }
  };

  const inputClass = 'mt-1.5 min-h-10 w-full rounded-lg border border-black/10 bg-white px-3 text-sm text-[#1D1D1F] dark:border-white/15 dark:bg-[#171918] dark:text-[#f0f2ef]';

  return (
    <div className="space-y-4">
      <CricbuzzEntityImporter />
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
            {scorecard?.series_name && (
              <span className="mt-1 block font-normal text-[#68766d] dark:text-[#a1aaa3]">
                Cricbuzz series: {scorecard.series_name}
                {findSeriesTournament(scorecard.series_name, tournaments)
                  ? ` · unique match: ${findSeriesTournament(scorecard.series_name, tournaments)?.name}`
                  : ' · choose the matching tournament above if needed'}
              </span>
            )}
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
              <button type="button" onClick={() => void importScorecard()} disabled={runImport.isPending || !allPlayersResolved} className="apple-btn-primary inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm disabled:opacity-50">
                {runImport.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {allPlayersResolved ? 'Import match' : 'Resolve players first'}
              </button>
            </div>
            <div className="mt-4 border-t border-[#dce2dc] pt-4 dark:border-white/10">
              <div className="mb-3">
                <h4 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#f0f2ef]">Link Cricbuzz teams</h4>
                <p className="mt-1 text-xs text-[#526156] dark:text-[#b7c0b9]">
                  Unique team name and short-code matches are selected automatically. Review or change either mapping; unmatched names create team records under the selected league.
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {incomingTeams.map((name) => {
                  const autoMatched = getUniqueTeamIdentityMatch(name, leagueTeams);
                  const selected = teamSelections[name] ?? autoMatched?.id ?? '';
                  return (
                    <label key={name} className="text-xs font-medium text-[#455449] dark:text-[#c2cbc4]">
                      {name}{autoMatched && selected === autoMatched.id ? ' · auto-matched' : ''}
                      <select
                        aria-label={`Link Cricbuzz team ${name}`}
                        className={inputClass}
                        value={selected}
                        disabled={!leagueId}
                        onChange={(event) => setTeamSelections((prev) => ({ ...prev, [name]: event.target.value }))}
                      >
                        <option value="">Auto-match or create from Cricbuzz name</option>
                        <option value="__create_new__">Create a new team record</option>
                        {leagueTeams.map((team) => <option key={team.id} value={team.id}>{team.name} ({team.short_code})</option>)}
                      </select>
                    </label>
                  );
                })}
              </div>
              {!leagueId && <p className="mt-2 text-xs text-amber-800 dark:text-amber-200">Select a league above to link Cricbuzz teams to existing league teams.</p>}
            </div>
            <div className="mt-4 border-t border-[#dce2dc] pt-4 dark:border-white/10">
              <div className="mb-3">
                <h4 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#f0f2ef]">Link Cricbuzz players</h4>
                <p className="mt-1 text-xs text-[#526156] dark:text-[#b7c0b9]">
                  Saved Cricbuzz IDs and unique exact-name matches are linked automatically. Review ambiguous and unmatched names before importing; these links are saved for future imports.
                </p>
              </div>
              <div className="max-h-80 space-y-2 overflow-y-auto">
                {identityPlan.map((row: PlayerIdentityResolutionRow) => {
                  const selected = playerSelections[row.key] ?? row.matchedPlayerId ?? '';
                  const playerSearch = (playerSearches[row.key] ?? '').trim().toLowerCase();
                  const searchedPlayers = playerSearch.length >= 2
                    ? players.filter((player) => player.name.toLowerCase().includes(playerSearch)).slice(0, 12)
                    : [];
                  const statusLabel = row.status === 'exact_external_id'
                    ? 'Saved Cricbuzz ID'
                    : row.status === 'exact_name'
                    ? 'Exact name'
                    : row.status === 'initial_surname'
                    ? 'Initial + surname · auto-linked, editable'
                    : row.status === 'ambiguous'
                    ? 'Needs review'
                    : 'No exact match';
                  return (
                    <div key={row.key} className="grid gap-2 rounded-lg border border-[#dce2dc] bg-white p-2.5 dark:border-white/10 dark:bg-[#111312] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:items-center">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-[#1D1D1F] dark:text-[#f0f2ef]">{row.externalName}</span>
                        <span className="mt-0.5 block text-[11px] text-[#68766d] dark:text-[#a1aaa3]">{statusLabel} · Cricbuzz ID {row.externalPlayerId}</span>
                      </span>
                      <div className="space-y-1.5">
                        <input
                          aria-label={`Search existing players for ${row.externalName}`}
                          className="min-h-9 w-full rounded-lg border border-black/10 bg-white px-2.5 text-xs text-[#1D1D1F] placeholder:text-[#68766d] dark:border-white/15 dark:bg-[#171918] dark:text-[#f0f2ef] dark:placeholder:text-[#a1aaa3]"
                          value={playerSearches[row.key] ?? ''}
                          onChange={(event) => setPlayerSearches((prev) => ({ ...prev, [row.key]: event.target.value }))}
                          placeholder="Search all existing players…"
                        />
                        <select
                          aria-label={`Link ${row.externalName} to an existing player`}
                          className="min-h-9 w-full rounded-lg border border-black/10 bg-white px-2.5 text-xs text-[#1D1D1F] dark:border-white/15 dark:bg-[#171918] dark:text-[#f0f2ef]"
                          value={selected}
                          onChange={(event) => setPlayerSelections((prev) => ({ ...prev, [row.key]: event.target.value }))}
                        >
                          <option value="">Choose a player…</option>
                          {selected && selected !== '__create_new__' && !row.candidates.some((candidate) => candidate.player.id === selected) && !searchedPlayers.some((player) => player.id === selected) && (() => {
                            const selectedPlayer = players.find((player) => player.id === selected);
                            return selectedPlayer ? <option value={selectedPlayer.id}>{selectedPlayer.name} ({selectedPlayer.role})</option> : null;
                          })()}
                          {row.candidates.length > 0 && (
                            <optgroup label="Suggested existing players">
                              {row.candidates.map(({ player, reason }) => (
                                <option key={`candidate-${player.id}`} value={player.id}>{player.name} — {reason}</option>
                              ))}
                            </optgroup>
                          )}
                          {searchedPlayers.length > 0 && (
                            <optgroup label="Search results">
                              {searchedPlayers.map((player) => (
                                <option key={`search-${player.id}`} value={player.id}>{player.name} ({player.role})</option>
                              ))}
                            </optgroup>
                          )}
                          <option value="__create_new__">Create new player record</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-[#526156] dark:text-[#b7c0b9]">
                {identityPlan.filter((row) => Boolean(playerSelections[row.key] ?? row.matchedPlayerId)).length} of {identityPlan.length} players resolved
              </p>
            </div>
          </div>
        )}

        {error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</p>}
      </section>
    </div>
  );
}
