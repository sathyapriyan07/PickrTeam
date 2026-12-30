import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Download, Loader2, Upload } from 'lucide-react';
import { fetchFromProviderProxy, useProviderStatus } from '../../hooks/useMatchQueries';
import { useLeagues, useTeams, useTournaments } from '../../hooks/useQueries';
import { getUniqueTeamIdentityMatch, normalizeTeamIdentity } from '../../lib/teamMatcher';
import { getSupabase } from '../../lib/supabase';
import type { CricketFormat, LeagueFormat, Team, Tournament } from '../../types/database';

interface CricbuzzTeam {
  id: string;
  name: string;
  shortCode: string;
  logoUrl: string | null;
}

interface CricbuzzSeries {
  id: string;
  name: string;
  dateRange: string;
  season: string;
  format: CricketFormat;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function normalizeCricbuzzTeams(payload: unknown): CricbuzzTeam[] {
  const root = asRecord(payload);
  const groups = Array.isArray(root.groups) ? root.groups : [];
  const sourceTeams = groups.flatMap((group) => {
    const teams = asRecord(group).teams;
    return Array.isArray(teams) ? teams : [];
  });
  const unique = new Map<string, CricbuzzTeam>();
  for (const value of sourceTeams) {
    const row = asRecord(value);
    const id = row.id === undefined ? '' : String(row.id);
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (!id || !name) continue;
    const shortName = typeof row.short_name === 'string' ? row.short_name : '';
    const initials = name.split(/\s+/).map((part) => part[0]).join('').toUpperCase();
    const compactName = name.replace(/[^a-z0-9]/gi, '').toUpperCase();
    unique.set(id, {
      id,
      name,
      shortCode: (shortName || (initials.length >= 2 ? initials : compactName.slice(0, 2))).toUpperCase().slice(0, 6),
      logoUrl: typeof row.flag === 'string' ? row.flag : null,
    });
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function inferFormat(name: string): CricketFormat {
  const normalized = name.toLowerCase();
  if (/test|four.day|first.class|shield/.test(normalized)) return 'TEST';
  if (/odi|one.day|50.over|world cup/.test(normalized)) return 'ODI';
  if (/t20i|twenty20 international/.test(normalized)) return 'T20I';
  if (/t10|ten10/.test(normalized)) return 'T10';
  return 'T20';
}

function inferSeason(name: string, dateRange: string) {
  const match = `${name} ${dateRange}`.match(/20\d{2}(?:\s*[-/]\s*\d{2,4})?/);
  return match?.[0]?.replace(/\s+/g, '') ?? String(new Date().getFullYear());
}

function toLeagueFormat(format: CricketFormat): LeagueFormat {
  return format.toLowerCase() as LeagueFormat;
}

function makeShortCode(name: string, maxLength = 10) {
  const code = name.split(/[^a-z0-9]+/i).filter(Boolean).map((part) => part[0]).join('').toUpperCase();
  const compactName = name.replace(/[^a-z0-9]/gi, '').toUpperCase();
  const fallback = compactName.slice(0, Math.max(2, Math.min(4, maxLength)));
  return (code.length >= 2 ? code : fallback).slice(0, maxLength) || 'CB';
}

function normalizeCricbuzzSeries(payload: unknown): CricbuzzSeries[] {
  const rows = asRecord(payload).series;
  if (!Array.isArray(rows)) return [];
  const unique = new Map<string, CricbuzzSeries>();
  for (const value of rows) {
    const row = asRecord(value);
    const id = row.id === undefined ? '' : String(row.id);
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (!id || !name) continue;
    const dateRange = typeof row.date_range === 'string' ? row.date_range : '';
    unique.set(id, { id, name, dateRange, season: inferSeason(name, dateRange), format: inferFormat(name) });
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function findTournamentMatch(series: CricbuzzSeries, tournaments: Tournament[]) {
  const normalized = normalizeTeamIdentity(series.name);
  const exact = tournaments.filter((item) => normalizeTeamIdentity(item.name) === normalized && item.season === series.season);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  const prefix = tournaments.filter((item) => normalizeTeamIdentity(item.name) === normalized);
  return prefix.length === 1 ? prefix[0] : null;
}

export function CricbuzzEntityImporter() {
  const qc = useQueryClient();
  const { data: providerStatus } = useProviderStatus();
  const { data: leagues = [] } = useLeagues(false);
  const { data: teams = [] } = useTeams(undefined, false);
  const { data: tournaments = [] } = useTournaments(false);
  const [tab, setTab] = useState<'teams' | 'series'>('teams');
  const [teamType, setTeamType] = useState<'international' | 'league' | 'domestic' | 'women'>('league');
  const [leagueId, setLeagueId] = useState('');
  const [sourceTeams, setSourceTeams] = useState<CricbuzzTeam[]>([]);
  const [teamLinks, setTeamLinks] = useState<Record<string, string>>({});
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [sourceSeries, setSourceSeries] = useState<CricbuzzSeries[]>([]);
  const [selectedSeriesIds, setSelectedSeriesIds] = useState<string[]>([]);
  const [seriesTarget, setSeriesTarget] = useState<'tournaments' | 'leagues'>('tournaments');
  const [seriesLinks, setSeriesLinks] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [leagueSearch, setLeagueSearch] = useState('');
  const [teamLinkSearch, setTeamLinkSearch] = useState('');
  const [competitionSearch, setCompetitionSearch] = useState('');
  const [busy, setBusy] = useState<'fetch' | 'import' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const filteredTeams = useMemo(() => sourceTeams.filter((team) => team.name.toLowerCase().includes(search.toLowerCase())), [sourceTeams, search]);
  const filteredSeries = useMemo(() => sourceSeries.filter((series) => series.name.toLowerCase().includes(search.toLowerCase())), [sourceSeries, search]);
  const teamCandidates = teams.filter((team) => team.league_id === leagueId);
  const filteredLeagues = leagues.filter((league) => league.id === leagueId || `${league.name} ${league.code} ${league.season}`.toLowerCase().includes(leagueSearch.toLowerCase()));
  const filteredTeamCandidates = teamCandidates.filter((team) => `${team.name} ${team.short_code}`.toLowerCase().includes(teamLinkSearch.toLowerCase()));
  const selectedCompetitionIds = new Set(Object.values(seriesLinks));
  const filteredCompetitionOptions = seriesTarget === 'leagues'
    ? leagues.filter((league) => selectedCompetitionIds.has(league.id) || `${league.name} ${league.code} ${league.season}`.toLowerCase().includes(competitionSearch.toLowerCase()))
    : tournaments.filter((tournament) => selectedCompetitionIds.has(tournament.id) || `${tournament.name} ${tournament.short_code} ${tournament.season}`.toLowerCase().includes(competitionSearch.toLowerCase()));

  const fetchTeams = async () => {
    setBusy('fetch'); setError(''); setNotice(''); setSearch('');
    try {
      const payload = await fetchFromProviderProxy({ provider: 'cricbuzz_scraper', endpoint: 'teams', query: { type: teamType } });
      const rows = normalizeCricbuzzTeams(payload);
      if (rows.length === 0) throw new Error('Cricbuzz returned no team records for this group.');
      setSourceTeams(rows);
      const links: Record<string, string> = {};
      for (const row of rows) links[row.id] = getUniqueTeamIdentityMatch(row.name, teamCandidates)?.id ?? '__create__';
      setTeamLinks(links);
      setSelectedTeamIds(rows.filter((row) => links[row.id] !== '__create__').map((row) => row.id));
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : 'Could not fetch Cricbuzz teams.');
    } finally { setBusy(null); }
  };

  const fetchSeries = async () => {
    setBusy('fetch'); setError(''); setNotice(''); setSearch('');
    try {
      const payload = await fetchFromProviderProxy({ provider: 'cricbuzz_scraper', endpoint: 'series' });
      const rows = normalizeCricbuzzSeries(payload);
      if (rows.length === 0) throw new Error('Cricbuzz returned no series records.');
      setSourceSeries(rows);
      setSelectedSeriesIds(rows.map((row) => row.id));
      const links: Record<string, string> = {};
      if (seriesTarget === 'tournaments') {
        for (const row of rows) links[row.id] = findTournamentMatch(row, tournaments)?.id ?? '__create__';
      } else {
        for (const row of rows) {
          const matches = leagues.filter((league) => normalizeTeamIdentity(league.name) === normalizeTeamIdentity(row.name));
          links[row.id] = matches.length === 1 ? matches[0].id : '__create__';
        }
      }
      setSeriesLinks(links);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : 'Could not fetch Cricbuzz series.');
    } finally { setBusy(null); }
  };

  const importTeams = async () => {
    if (!leagueId) { setError('Choose the league these teams belong to first.'); return; }
    const rows = sourceTeams.filter((team) => selectedTeamIds.includes(team.id));
    if (rows.length === 0) { setError('Select at least one team to import.'); return; }
    setBusy('import'); setError(''); setNotice('');
    try {
      const sb = getSupabase();
      let created = 0;
      let linked = 0;
      const reservedTeamCodes = new Set(teamCandidates.map((team) => team.short_code.toUpperCase()));
      for (const row of rows) {
        const selection = teamLinks[row.id] ?? '__create__';
        const selected = teamCandidates.find((team) => team.id === selection);
        if (selected) {
          const { error: updateError } = await sb.from('teams').update({ logo_url: row.logoUrl ?? selected.logo_url }).eq('id', selected.id);
          if (updateError) throw new Error(`${selected.name}: ${updateError.message}`);
          linked += 1;
          continue;
        }
        let code = row.shortCode.slice(0, 6);
        let suffix = 1;
        while (reservedTeamCodes.has(code.toUpperCase())) {
          code = `${row.shortCode.slice(0, 5)}${suffix}`.slice(0, 6);
          suffix += 1;
        }
        reservedTeamCodes.add(code.toUpperCase());
        const { error: insertError } = await sb.from('teams').insert({
          league_id: leagueId,
          name: row.name,
          short_code: code,
          color_hex: '#6B7280',
          logo_url: row.logoUrl,
          is_active: true,
        });
        if (insertError) throw new Error(`${row.name}: ${insertError.message}`);
        created += 1;
      }
      await qc.invalidateQueries({ queryKey: ['teams'] });
      setNotice(`Teams imported: ${created} created, ${linked} linked to existing teams.`);
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Could not import Cricbuzz teams.');
    } finally { setBusy(null); }
  };

  const importSeries = async () => {
    const rows = sourceSeries.filter((series) => selectedSeriesIds.includes(series.id));
    if (rows.length === 0) { setError('Select at least one series to import.'); return; }
    setBusy('import'); setError(''); setNotice('');
    try {
      const sb = getSupabase();
      let created = 0;
      let updated = 0;
      const reservedLeagueCodes = new Set(leagues.map((league) => league.code.toUpperCase()));
      for (const row of rows) {
        const selectedId = seriesLinks[row.id];
        if (seriesTarget === 'tournaments') {
          const existing = tournaments.find((item) => item.id === selectedId);
          const payload = {
            name: row.name,
            short_code: existing?.short_code || makeShortCode(row.name),
            format: row.format,
            season: row.season,
            is_active: true,
          };
          const result = existing
            ? await sb.from('tournaments').update(payload).eq('id', existing.id)
            : await sb.from('tournaments').insert(payload);
          if (result.error) throw new Error(`${row.name}: ${result.error.message}`);
          if (existing) updated += 1; else created += 1;
        } else {
          const existing = leagues.find((item) => item.id === selectedId);
          let code = existing?.code || makeShortCode(row.name, 6);
          let suffix = 1;
          while (!existing && reservedLeagueCodes.has(code.toUpperCase())) {
            code = `${makeShortCode(row.name, 4)}${suffix}`.slice(0, 6);
            suffix += 1;
          }
          reservedLeagueCodes.add(code.toUpperCase());
          const payload = {
            code,
            name: row.name,
            country: 'International',
            season: row.season,
            format: toLeagueFormat(row.format),
            logo_url: null,
            is_active: true,
          };
          const result = existing
            ? await sb.from('leagues').update(payload).eq('id', existing.id)
            : await sb.from('leagues').insert(payload);
          if (result.error) throw new Error(`${row.name}: ${result.error.message}`);
          if (existing) updated += 1; else created += 1;
        }
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['leagues'] }),
        qc.invalidateQueries({ queryKey: ['tournaments'] }),
      ]);
      setNotice(`${seriesTarget === 'tournaments' ? 'Tournaments' : 'Leagues'} imported: ${created} created, ${updated} updated.`);
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Could not import Cricbuzz series.');
    } finally { setBusy(null); }
  };

  const cardClass = 'apple-card space-y-4 rounded-2xl bg-white p-4 dark:bg-[#171918] sm:p-5';
  const selectClass = 'min-h-10 w-full rounded-lg border border-black/10 bg-white px-3 text-sm text-[#1D1D1F] dark:border-white/15 dark:bg-[#171918] dark:text-[#f0f2ef]';

  return (
    <section className={cardClass}>
      <div>
        <h2 className="text-xl font-semibold text-[#1D1D1F] dark:text-[#f0f2ef]">Import Cricbuzz teams and competitions</h2>
        <p className="mt-1 text-sm text-[#59685e] dark:text-[#b7c0b9]">Import teams into a selected league, or import Cricbuzz series as app leagues or tournaments.</p>
      </div>
      <div role="tablist" aria-label="Cricbuzz entity import type" className="flex gap-2">
        {(['teams', 'series'] as const).map((item) => (
          <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => { setTab(item); setError(''); setNotice(''); }} className={`min-h-10 rounded-lg px-3 text-sm font-medium ${tab === item ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200' : 'text-[#526156] hover:bg-[#f2f5f2] dark:text-[#b7c0b9]'}`}>
            {item === 'teams' ? 'Teams' : 'Series / Leagues / Tournaments'}
          </button>
        ))}
      </div>
      {!providerStatus?.cricbuzz_scraper && <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Cricbuzz scraper is not configured on the server.</p>}

      {tab === 'teams' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
            <label className="text-xs font-semibold text-[#455449] dark:text-[#c2cbc4]">Cricbuzz team group
              <select className={`${selectClass} mt-1.5`} value={teamType} onChange={(event) => setTeamType(event.target.value as typeof teamType)}>
                <option value="league">League teams</option><option value="international">International teams</option><option value="domestic">Domestic teams</option><option value="women">Women’s teams</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-[#455449] dark:text-[#c2cbc4]">Search leagues
              <input className={`${selectClass} mt-1.5`} value={leagueSearch} onChange={(event) => setLeagueSearch(event.target.value)} placeholder="Search league name or season…" />
            </label>
            <label className="text-xs font-semibold text-[#455449] dark:text-[#c2cbc4]">Import teams into league
              <select className={`${selectClass} mt-1.5`} value={leagueId} onChange={(event) => {
                const nextLeagueId = event.target.value;
                setLeagueId(nextLeagueId);
                const candidates = teams.filter((team) => team.league_id === nextLeagueId);
                const autoMatchedIds: string[] = [];
                const nextLinks = Object.fromEntries(sourceTeams.map((team) => [
                  team.id,
                  (() => {
                    const previous = teamLinks[team.id];
                    const selected = previous && previous !== '__create__' && candidates.some((candidate) => candidate.id === previous)
                      ? previous
                      : getUniqueTeamIdentityMatch(team.name, candidates)?.id ?? '__create__';
                    if (selected !== '__create__') autoMatchedIds.push(team.id);
                    return selected;
                  })(),
                ]));
                setTeamLinks(nextLinks);
                setSelectedTeamIds((current) => [...new Set([...current, ...autoMatchedIds])]);
              }}>
                <option value="">Choose a league…</option>
                {filteredLeagues.map((league) => <option key={league.id} value={league.id}>{league.name} · {league.season}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => void fetchTeams()} disabled={!providerStatus?.cricbuzz_scraper || busy !== null} className="apple-btn-primary inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm disabled:opacity-50">
              {busy === 'fetch' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Fetch teams
            </button>
          </div>
          {sourceTeams.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input className={`${selectClass} max-w-sm`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Filter Cricbuzz teams…" />
                <button type="button" onClick={() => setSelectedTeamIds(selectedTeamIds.length === sourceTeams.length ? [] : sourceTeams.map((row) => row.id))} className="text-sm font-medium text-blue-700 dark:text-blue-300">{selectedTeamIds.length === sourceTeams.length ? 'Clear selection' : 'Select all teams'}</button>
              </div>
              <input className={`${selectClass} max-w-md`} value={teamLinkSearch} onChange={(event) => setTeamLinkSearch(event.target.value)} placeholder="Search existing teams to link…" />
              <div className="max-h-[28rem] space-y-2 overflow-y-auto">
                {filteredTeams.map((row) => (
                  <div key={row.id} className="grid gap-2 rounded-lg border border-black/10 p-2.5 dark:border-white/10 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center">
                    <input type="checkbox" aria-label={`Import ${row.name}`} checked={selectedTeamIds.includes(row.id)} onChange={(event) => setSelectedTeamIds((current) => event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id))} />
                    <span className="min-w-0"><span className="block truncate text-sm font-medium text-[#1D1D1F] dark:text-[#f0f2ef]">{row.name}</span><span className="text-[11px] text-[#68766d]">Cricbuzz ID {row.id} · {row.shortCode}</span></span>
                    <select aria-label={`Map ${row.name} to an existing team`} className={selectClass} value={teamLinks[row.id] ?? '__create__'} disabled={!leagueId} onChange={(event) => { setTeamLinks((current) => ({ ...current, [row.id]: event.target.value })); setSelectedTeamIds((current) => current.includes(row.id) ? current : [...current, row.id]); }}>
                      <option value="__create__">Create team in selected league</option>
                      {teamCandidates.filter((team) => team.id === teamLinks[row.id] || filteredTeamCandidates.some((candidate) => candidate.id === team.id)).map((team) => <option key={team.id} value={team.id}>{team.name} ({team.short_code})</option>)}
                    </select>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => void importTeams()} disabled={busy !== null || !leagueId || selectedTeamIds.length === 0} className="apple-btn-primary inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm disabled:opacity-50">
                {busy === 'import' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Import {selectedTeamIds.length} selected teams
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="text-xs font-semibold text-[#455449] dark:text-[#c2cbc4]">Import Cricbuzz series as
              <select className={`${selectClass} mt-1.5`} value={seriesTarget} onChange={(event) => { setSeriesTarget(event.target.value as typeof seriesTarget); setSourceSeries([]); setSeriesLinks({}); }}>
                <option value="tournaments">Tournaments</option><option value="leagues">Leagues</option>
              </select>
            </label>
            <p className="pb-2 text-xs text-[#68766d] dark:text-[#a1aaa3]">Unique existing names are matched automatically; change a row’s destination before importing.</p>
            <button type="button" onClick={() => void fetchSeries()} disabled={!providerStatus?.cricbuzz_scraper || busy !== null} className="apple-btn-primary inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm disabled:opacity-50">
              {busy === 'fetch' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Fetch series
            </button>
          </div>
          {sourceSeries.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input className={`${selectClass} max-w-sm`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Filter Cricbuzz series…" />
                <input className={`${selectClass} max-w-sm`} value={competitionSearch} onChange={(event) => setCompetitionSearch(event.target.value)} placeholder={`Search existing ${seriesTarget === 'leagues' ? 'leagues' : 'tournaments'}…`} />
                <button type="button" onClick={() => setSelectedSeriesIds(selectedSeriesIds.length === sourceSeries.length ? [] : sourceSeries.map((row) => row.id))} className="text-sm font-medium text-blue-700 dark:text-blue-300">{selectedSeriesIds.length === sourceSeries.length ? 'Clear selection' : 'Select all series'}</button>
              </div>
              <div className="max-h-[28rem] space-y-2 overflow-y-auto">
                {filteredSeries.map((row) => (
                  <div key={row.id} className="grid gap-2 rounded-lg border border-black/10 p-2.5 dark:border-white/10 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.1fr)] sm:items-center">
                    <input type="checkbox" aria-label={`Import ${row.name}`} checked={selectedSeriesIds.includes(row.id)} onChange={(event) => setSelectedSeriesIds((current) => event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id))} />
                    <span className="min-w-0"><span className="block truncate text-sm font-medium text-[#1D1D1F] dark:text-[#f0f2ef]">{row.name}</span><span className="text-[11px] text-[#68766d]">ID {row.id} · {row.season} · {row.format}{row.dateRange ? ` · ${row.dateRange}` : ''}</span></span>
                    <select aria-label={`Map ${row.name} to an existing ${seriesTarget === 'leagues' ? 'league' : 'tournament'}`} className={selectClass} value={seriesLinks[row.id] ?? '__create__'} onChange={(event) => setSeriesLinks((current) => ({ ...current, [row.id]: event.target.value }))}>
                      <option value="__create__">Create new {seriesTarget === 'leagues' ? 'league' : 'tournament'}</option>
                      {filteredCompetitionOptions.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.season}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => void importSeries()} disabled={busy !== null || selectedSeriesIds.length === 0} className="apple-btn-primary inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm disabled:opacity-50">
                {busy === 'import' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Import {selectedSeriesIds.length} selected {seriesTarget === 'leagues' ? 'leagues' : 'tournaments'}
              </button>
            </>
          )}
        </>
      )}
      {error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</p>}
    </section>
  );
}
