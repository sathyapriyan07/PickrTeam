import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ClipboardEdit,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  useDeleteMatchMutation,
  useMatches,
  useMatchScorecard,
  useRecalculatePlayerStatsMutation,
  useUpsertMatchMutation,
} from '../../hooks/useMatchQueries';
import { useLeagues, usePlayers, useTeams, useTournaments } from '../../hooks/useQueries';
import { CRICKET_FORMATS } from '../../lib/constants';
import {
  getCompetitionDisplayFormat,
  getDisplayCompetitionName,
  getMatchDisplayFormat,
  isHundredCompetition,
} from '../../lib/resultsLeague';
import type { CricketFormat, CricketMatch, MatchStatus } from '../../types/database';
import { MatchScorecardView } from '../match/MatchScorecardView';
import { MatchScorecardEditorModal } from './MatchScorecardEditorModal';
import { TeamEmblem } from '../TeamEmblem';

const STATUS_OPTIONS: MatchStatus[] = ['Scheduled', 'Live', 'Completed', 'Abandoned'];

interface MatchFormState {
  id?: string;
  external_match_id: string;
  data_source: string;
  league_id: string;
  tournament_id: string;
  season: string;
  series_name: string;
  format: CricketFormat;
  match_number: string;
  title: string;
  home_team_id: string;
  away_team_id: string;
  home_tournament_team_id: string;
  away_tournament_team_id: string;
  home_team_name: string;
  away_team_name: string;
  venue: string;
  match_date: string;
  toss_winner: string;
  toss_decision: string;
  match_result: string;
  winning_team: string;
  player_of_match_player_id: string;
  player_of_match_name: string;
  status: MatchStatus;
}

const emptyMatchForm = (): MatchFormState => ({
  external_match_id: '',
  data_source: 'manual',
  league_id: '',
  tournament_id: '',
  season: String(new Date().getFullYear()),
  series_name: '',
  format: 'T20',
  match_number: '',
  title: '',
  home_team_id: '',
  away_team_id: '',
  home_tournament_team_id: '',
  away_tournament_team_id: '',
  home_team_name: '',
  away_team_name: '',
  venue: '',
  match_date: new Date().toISOString().slice(0, 10),
  toss_winner: '',
  toss_decision: '',
  match_result: '',
  winning_team: '',
  player_of_match_player_id: '',
  player_of_match_name: '',
  status: 'Completed',
});

function normalizeTeamName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function SearchableTeamNameInput({
  id,
  value,
  suggestions,
  placeholder,
  onChange,
}: {
  id: string;
  value: string;
  suggestions: string[];
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const filteredSuggestions = suggestions.filter((name) =>
    name.toLowerCase().includes(value.trim().toLowerCase())
  );
  const visibleSuggestions = filteredSuggestions.slice(0, 20);
  const listId = `${id}-suggestions`;

  const selectSuggestion = (name: string) => {
    onChange(name);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  return (
    <div
      className="relative"
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
          setIsOpen(false);
        }
      }}
    >
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
        <input
          id={id}
          type="text"
          required
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-activedescendant={
            isOpen && activeIndex >= 0
              ? `${listId}-option-${activeIndex}`
              : undefined
          }
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(event) => {
            onChange(event.target.value);
            setActiveIndex(-1);
            setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' && visibleSuggestions.length > 0) {
              event.preventDefault();
              setIsOpen(true);
              setActiveIndex((index) =>
                index < visibleSuggestions.length - 1 ? index + 1 : 0
              );
            } else if (event.key === 'ArrowUp' && visibleSuggestions.length > 0) {
              event.preventDefault();
              setIsOpen(true);
              setActiveIndex((index) =>
                index > 0 ? index - 1 : visibleSuggestions.length - 1
              );
            } else if (
              event.key === 'Enter' &&
              isOpen &&
              visibleSuggestions.length > 0
            ) {
              event.preventDefault();
              selectSuggestion(
                visibleSuggestions[activeIndex >= 0 ? activeIndex : 0]
              );
            } else if (event.key === 'Escape') {
              setIsOpen(false);
              setActiveIndex(-1);
            }
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-black/10 px-3 py-2 pl-9 pr-9 text-[#1D1D1F]"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={isOpen ? 'Hide team suggestions' : 'Show team suggestions'}
          aria-expanded={isOpen}
          aria-controls={listId}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setIsOpen((open) => !open)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#6E6E73] hover:bg-black/[0.05]"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>
      {isOpen && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-black/10 bg-white p-1 shadow-lg dark:border-white/10 dark:bg-[#1C1C21]"
        >
          {visibleSuggestions.length > 0 ? (
            visibleSuggestions.map((name, index) => (
              <li
                key={name}
                id={`${listId}-option-${index}`}
                role="option"
                aria-selected={index === activeIndex}
              >
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectSuggestion(name)}
                  className={`w-full rounded-lg px-2.5 py-2 text-left text-xs text-[#1D1D1F] dark:text-[#F5F5F7] ${
                    index === activeIndex
                      ? 'bg-[#EEF5FF] dark:bg-white/[0.08]'
                      : 'hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  {name}
                </button>
              </li>
            ))
          ) : (
            <li className="px-2.5 py-2 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              No matching existing teams
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

interface MatchManagerProps {
  initialTournamentId?: string;
}

export function MatchManager({ initialTournamentId }: MatchManagerProps = {}) {
  const { data: leagues = [] } = useLeagues(false);
  const { data: tournaments = [] } = useTournaments(false);
  const { data: teams = [] } = useTeams(undefined, false);
  const { data: players = [] } = usePlayers(undefined, false);

  const [leagueFilter, setLeagueFilter] = useState('');
  const [tournamentFilter, setTournamentFilter] = useState(initialTournamentId ?? '');
  const [seasonFilter, setSeasonFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState<CricketFormat | ''>('');
  const [teamFilter, setTeamFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<MatchStatus | ''>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [visibleMatchLimit, setVisibleMatchLimit] = useState(50);
  const deferredSearchTerm = useDeferredValue(searchTerm.trim().toLowerCase());
  const deferredTeamFilter = useDeferredValue(teamFilter.trim().toLowerCase());

  useEffect(() => {
    if (initialTournamentId !== undefined) {
      setTournamentFilter(initialTournamentId);
    }
  }, [initialTournamentId]);

  const { data: allMatches = [], isLoading } = useMatches({
    leagueId: leagueFilter || undefined,
    tournamentId: tournamentFilter || undefined,
    season: seasonFilter || undefined,
    format: formatFilter || undefined,
    status: statusFilter || undefined,
  });

  const filteredMatches = useMemo(
    () =>
      allMatches.filter((match) => {
        const searchText = [
          match.title,
          match.venue,
          match.series_name,
          match.external_match_id,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        const teamText = [
          match.home_team_name,
          match.away_team_name,
          match.home_team?.short_code,
          match.away_team?.short_code,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return (
          (!deferredSearchTerm || searchText.includes(deferredSearchTerm)) &&
          (!deferredTeamFilter || teamText.includes(deferredTeamFilter))
        );
      }),
    [allMatches, deferredSearchTerm, deferredTeamFilter]
  );
  const visibleMatches = filteredMatches.slice(0, visibleMatchLimit);

  useEffect(() => {
    setVisibleMatchLimit(50);
  }, [
    leagueFilter,
    tournamentFilter,
    seasonFilter,
    formatFilter,
    statusFilter,
    deferredSearchTerm,
    deferredTeamFilter,
  ]);

  const seasonsAvailable = useMemo(() => {
    const s = new Set<string>();
    for (const m of allMatches) if (m.season) s.add(m.season);
    for (const t of tournaments) if (t.season) s.add(t.season);
    return [...s].sort().reverse();
  }, [allMatches, tournaments]);

  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const { data: activeScorecard, isLoading: scorecardLoading } = useMatchScorecard(
    selectedMatchId ?? undefined
  );

  const [editingForm, setEditingForm] = useState<MatchFormState | null>(null);
  const [scorecardEditorMatch, setScorecardEditorMatch] = useState<CricketMatch | null>(null);
  const [confirmDeleteMatch, setConfirmDeleteMatch] = useState<CricketMatch | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recalcMode, setRecalcMode] = useState<'preserve_manual' | 'derived_only'>('preserve_manual');
  const [recalcStatus, setRecalcStatus] = useState<string | null>(null);

  const upsertMatch = useUpsertMatchMutation();
  const deleteMatch = useDeleteMatchMutation();
  const recalcStats = useRecalculatePlayerStatsMutation();

  const selectedFilterTournament = useMemo(
    () => tournaments.find((t) => t.id === tournamentFilter) ?? null,
    [tournaments, tournamentFilter]
  );

  const formTournament = useMemo(
    () =>
      editingForm?.tournament_id
        ? tournaments.find((t) => t.id === editingForm.tournament_id) ?? null
        : null,
    [tournaments, editingForm?.tournament_id]
  );

  const teamNameSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const tm of formTournament?.teams ?? []) names.add(tm.name);
    for (const tm of teams) names.add(tm.name);
    return [...names].sort();
  }, [formTournament, teams]);

  const openCreateModal = () => {
    setErrorMsg(null);
    const base = emptyMatchForm();
    if (selectedFilterTournament) {
      base.tournament_id = selectedFilterTournament.id;
      base.format = selectedFilterTournament.format;
      base.season = selectedFilterTournament.season || base.season;
      base.series_name = selectedFilterTournament.name;
    }
    setEditingForm(base);
  };

  const openEditModal = (m: CricketMatch) => {
    setErrorMsg(null);
    setEditingForm({
      id: m.id,
      external_match_id: m.external_match_id ?? '',
      data_source: m.data_source,
      league_id: m.league_id ?? '',
      tournament_id: m.tournament_id ?? '',
      season: m.season,
      series_name: m.series_name,
      format: m.format,
      match_number: m.match_number,
      title: m.title,
      home_team_id: m.home_team_id ?? '',
      away_team_id: m.away_team_id ?? '',
      home_tournament_team_id: m.home_tournament_team_id ?? '',
      away_tournament_team_id: m.away_tournament_team_id ?? '',
      home_team_name: m.home_team_name,
      away_team_name: m.away_team_name,
      venue: m.venue,
      match_date: m.match_date,
      toss_winner: m.toss_winner,
      toss_decision: m.toss_decision,
      match_result: m.match_result,
      winning_team: m.winning_team,
      player_of_match_player_id: m.player_of_match_player_id ?? '',
      player_of_match_name: m.player_of_match_name,
      status: m.status,
    });
  };

  const saveMatchForm = async (openScorecardAfter: boolean) => {
    if (!editingForm) return;
    setErrorMsg(null);
    try {
      const saved = await upsertMatch.mutateAsync({
        id: editingForm.id,
        values: {
          ...editingForm,
          external_match_id: editingForm.external_match_id || null,
          league_id: editingForm.league_id || null,
          tournament_id: editingForm.tournament_id || null,
          home_team_id: editingForm.home_team_id || null,
          away_team_id: editingForm.away_team_id || null,
          home_tournament_team_id: editingForm.home_tournament_team_id || null,
          away_tournament_team_id: editingForm.away_tournament_team_id || null,
          player_of_match_player_id: editingForm.player_of_match_player_id || null,
        },
      });
      setEditingForm(null);
      if (openScorecardAfter) {
        setScorecardEditorMatch(saved);
        setToastMsg('Match saved. You can now add the full scorecard.');
      } else {
        setToastMsg('Match saved successfully.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save match');
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveMatchForm(false);
  };

  const handleRecalculateStats = async () => {
    setErrorMsg(null);
    setToastMsg(null);
    setRecalcStatus('Starting player stats calculation…');
    try {
      const res = await recalcStats.mutateAsync({
        mode: recalcMode,
        onProgress: (msg) => setRecalcStatus(msg),
      });
      setToastMsg(
        `Player statistics updated across ${res.completedMatchesCount} completed matches (${res.playersAffected} players, ${res.tournamentsAffected} tournaments).${
          recalcMode === 'preserve_manual'
            ? ' Manual baselines preserved.'
            : ' Recalculated from imported matches only.'
        }`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Stats aggregation failed');
    } finally {
      setRecalcStatus(null);
    }
  };

  const pendingAggCount = allMatches.filter(
    (m) => m.status === 'Completed' && !m.stats_aggregated
  ).length;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="apple-card rounded-3xl bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold text-[#1D1D1F]">
            Match Data Centre
          </div>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] sm:text-2xl">
            Match Manager &amp; Scorecards
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-snug text-[#6E6E73]">
            Inspect scorecards, manage match metadata, track external data sources, and synchronize player statistics.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex sm:flex-wrap sm:items-center">
          <select
            value={recalcMode}
            disabled={recalcStats.isPending}
            onChange={(e) => setRecalcMode(e.target.value as 'preserve_manual' | 'derived_only')}
            aria-label="Player stats calculation mode"
            className="w-full min-w-0 rounded-xl border border-black/10 bg-[#F5F5F7] px-2.5 py-1.5 text-[11px] font-medium text-[#1D1D1F] disabled:opacity-50 sm:w-auto sm:px-3 sm:py-2 sm:text-xs"
          >
            <option value="preserve_manual">Merge w/ Manual</option>
            <option value="derived_only">Matches Only</option>
          </select>

          <button
            type="button"
            onClick={openCreateModal}
            className="apple-btn-primary w-full rounded-xl px-3 py-1.5 text-[11px] inline-flex items-center justify-center gap-1.5 sm:w-auto sm:px-4 sm:py-2 sm:text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Match</span>
          </button>

          <button
            type="button"
            disabled={recalcStats.isPending}
            onClick={handleRecalculateStats}
            className="apple-btn-secondary col-span-2 w-full rounded-xl px-3 py-1.5 text-[11px] inline-flex items-center justify-center gap-1.5 sm:col-auto sm:w-auto sm:px-4 sm:py-2 sm:text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>
              {recalcStats.isPending
                ? recalcStatus || 'Calculating…'
                : pendingAggCount > 0
                ? `Sync Player Stats (${pendingAggCount} pending)`
                : 'Recalculate Player Stats'}
            </span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="rounded-2xl bg-[#EAF8EE] border border-[#157347]/20 px-4 py-3 text-xs font-medium text-[#1D1D1F] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {toastMsg}
          </span>
          <button type="button" onClick={() => setToastMsg(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl bg-[#FEECEE] border border-[#B42318]/20 px-4 py-3 text-xs font-medium text-[#1D1D1F] flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="apple-card rounded-2xl bg-white p-3 grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-7 gap-2">
        <div className="col-span-2 relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search match, venue, series or ext ID…"
            className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] pl-8 pr-3 py-1.5 text-[11px] text-[#1D1D1F] focus:outline-none focus:border-[#007AFF]"
          />
        </div>

        <select
          value={leagueFilter}
          onChange={(e) => setLeagueFilter(e.target.value)}
          className="w-full min-w-0 rounded-xl border border-black/10 bg-[#F5F5F7] px-2 py-1.5 text-[11px] text-[#1D1D1F]"
        >
          <option value="">All Leagues</option>
          {leagues.map((l) => (
            <option key={l.id} value={l.id}>
              {l.code}
            </option>
          ))}
        </select>

        <select
          value={tournamentFilter}
          onChange={(e) => setTournamentFilter(e.target.value)}
          className="w-full min-w-0 rounded-xl border border-black/10 bg-[#F5F5F7] px-2 py-1.5 text-[11px] text-[#1D1D1F]"
        >
          <option value="">All Tournaments</option>
          {tournaments.map((t) => (
            <option key={t.id} value={t.id}>
              {isHundredCompetition(t.name)
                ? getDisplayCompetitionName(t.name)
                : t.short_code}{' '}
              ({t.season || getCompetitionDisplayFormat(t.format, t.name)})
            </option>
          ))}
        </select>

        <select
          value={seasonFilter}
          onChange={(e) => setSeasonFilter(e.target.value)}
          className="w-full min-w-0 rounded-xl border border-black/10 bg-[#F5F5F7] px-2 py-1.5 text-[11px] text-[#1D1D1F]"
        >
          <option value="">All Seasons</option>
          {seasonsAvailable.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value as CricketFormat | '')}
          className="w-full min-w-0 rounded-xl border border-black/10 bg-[#F5F5F7] px-2 py-1.5 text-[11px] text-[#1D1D1F]"
        >
          <option value="">All Formats</option>
          {CRICKET_FORMATS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as MatchStatus | '')}
          className="w-full min-w-0 rounded-xl border border-black/10 bg-[#F5F5F7] px-2 py-1.5 text-[11px] text-[#1D1D1F]"
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          placeholder="Filter by team name…"
          className="w-full min-w-0 rounded-xl border border-black/10 bg-[#F5F5F7] px-2 py-1.5 text-[11px] text-[#1D1D1F] lg:col-span-7"
        />
      </div>

      {/* Matches Table */}
      <div className="apple-card rounded-3xl bg-white overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-xs text-[#6E6E73]">Loading matches…</div>
        ) : filteredMatches.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="font-display text-lg text-[#1D1D1F]">No Matches Found</div>
            <p className="text-xs text-[#6E6E73] max-w-md mx-auto">
              Import scorecards via the Scorecard Importer tab or add a match manually above.
            </p>
          </div>
        ) : (
          <>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/[0.06] bg-[#F5F5F7]/80 text-[#6E6E73]">
                  <th className="py-3 px-4 font-semibold">Match</th>
                  <th className="py-3 px-3 font-semibold">Format / Competition</th>
                  <th className="py-3 px-3 font-semibold">Scorecard</th>
                  <th className="py-3 px-3 font-semibold">Result</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-3 font-semibold">Source / Sync</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {visibleMatches.map((m) => {
                  const sortedInnings = [...(m.innings ?? [])].sort(
                    (a, b) => a.innings_number - b.innings_number
                  );
                  const hasScorecard = sortedInnings.length > 0;
                  return (
                    <tr key={m.id} className="hover:bg-[#F5F5F7]/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#1D1D1F]">{m.title}</div>
                        <div className="text-[11px] text-[#6E6E73]  mt-0.5">
                          {m.match_date}
                          {m.venue ? ` · ${m.venue}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#1D1D1F]">
                          {getMatchDisplayFormat(m)} {m.season ? `· ${m.season}` : ''}
                        </div>
                        <div className="text-[11px] text-[#6E6E73]">
                          {getDisplayCompetitionName(
                            m.tournament?.name || m.series_name || m.league?.code || '-'
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 min-w-[140px]">
                        {hasScorecard ? (
                          <div className="space-y-0.5 ">
                            {sortedInnings.slice(0, 2).map((inn) => (
                              <div
                                key={inn.id}
                                className="text-[11px] text-[#1D1D1F] whitespace-nowrap"
                              >
                                <span className="text-[#6E6E73] mr-1">
                                  {inn.batting_team_name.length > 10
                                    ? `${inn.batting_team_name.slice(0, 10)}.`
                                    : inn.batting_team_name}
                                </span>
                                <span className="font-semibold">
                                  {inn.total_runs}/{inn.total_wickets}
                                  {inn.declared ? 'd' : ''}
                                </span>{' '}
                                <span className="text-[#6E6E73]">({inn.overs})</span>
                              </div>
                            ))}
                            {sortedInnings.length > 2 && (
                              <div className="text-[10px] text-[#6E6E73]">
                                +{sortedInnings.length - 2} more innings
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#6E6E73]">No scorecard</span>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <div className="text-[#1D1D1F] truncate">
                          {m.match_result || '-'}
                        </div>
                        {m.player_of_match_name && (
                          <div className="text-[11px] text-[#6E6E73] truncate">
                            POTM: {m.player_of_match_name}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                            m.status === 'Completed'
                              ? 'bg-[#EAF8EE] text-[#1D1D1F]'
                              : m.status === 'Live'
                              ? 'bg-[#FEECEE] text-[#1D1D1F]'
                              : m.status === 'Abandoned'
                              ? 'bg-[#F5F5F7] text-[#6E6E73]'
                              : 'bg-[#EEF5FF] text-[#1D1D1F]'
                          }`}
                        >
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[#1D1D1F]">
                          {m.data_source}
                        </div>
                        <div className="text-[11px] text-[#6E6E73] ">
                          {m.stats_aggregated ? 'Stats synced' : 'Pending sync'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setScorecardEditorMatch(m)}
                            title={hasScorecard ? 'Edit Scorecard' : 'Add Scorecard'}
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              hasScorecard
                                ? 'text-[#1D1D1F] bg-[#F5F5F7] hover:bg-[#E8E8ED]'
                                : 'text-[#1D1D1F] bg-[#EEF5FF] hover:bg-[#DCEBFF]'
                            }`}
                          >
                            <ClipboardEdit className="w-3.5 h-3.5" />
                            <span>{hasScorecard ? 'Scorecard' : 'Add Scorecard'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedMatchId(m.id)}
                            title="View Full Scorecard"
                            className="p-1.5 rounded-lg text-[#1D1D1F] hover:bg-[#EEF5FF]"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(m)}
                            title="Edit Match"
                            className="p-1.5 rounded-lg text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMatch(m)}
                            title="Delete Match"
                            className="p-1.5 rounded-lg text-[#1D1D1F] hover:bg-[#FEECEE]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="space-y-2 p-2 sm:hidden">
            {visibleMatches.map((m) => {
              const sortedInnings = [...(m.innings ?? [])].sort(
                (a, b) => a.innings_number - b.innings_number
              );
              const hasScorecard = sortedInnings.length > 0;
              return (
                <article
                  key={m.id}
                  className="space-y-2 rounded-xl border border-black/[0.08] p-3 dark:border-white/[0.1]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {m.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                        {m.match_date}
                        {m.venue ? ` · ${m.venue}` : ''}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold ${
                        m.status === 'Completed'
                          ? 'bg-[#EAF8EE] text-[#1D1D1F]'
                          : m.status === 'Live'
                          ? 'bg-[#FEECEE] text-[#1D1D1F]'
                          : m.status === 'Abandoned'
                          ? 'bg-[#F5F5F7] text-[#6E6E73]'
                          : 'bg-[#EEF5FF] text-[#1D1D1F]'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-y border-black/[0.06] py-2 text-[11px] dark:border-white/[0.08]">
                    <div className="min-w-0">
                      <div className="text-[#6E6E73] dark:text-[#A1A1AA]">
                        {getMatchDisplayFormat(m)} {m.season ? `· ${m.season}` : ''}
                      </div>
                      <div className="truncate font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {getDisplayCompetitionName(
                          m.tournament?.name || m.series_name || m.league?.code || '-'
                        )}
                      </div>
                    </div>
                    <div className="min-w-0 text-right">
                      <div className="text-[#6E6E73] dark:text-[#A1A1AA]">Source / Sync</div>
                      <div className="truncate font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {m.data_source} · {m.stats_aggregated ? 'Stats synced' : 'Pending sync'}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    {hasScorecard ? (
                      sortedInnings.slice(0, 2).map((inn) => (
                        <div
                          key={inn.id}
                          className="flex items-baseline justify-between gap-2 text-xs text-[#1D1D1F] dark:text-[#F5F5F7]"
                        >
                          <span className="min-w-0 truncate text-[#6E6E73] dark:text-[#A1A1AA]">
                            {inn.batting_team_name}
                          </span>
                          <span className="shrink-0 font-semibold">
                            {inn.total_runs}/{inn.total_wickets}
                            {inn.declared ? 'd' : ''} ({inn.overs})
                          </span>
                        </div>
                      ))
                    ) : (
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                        No scorecard
                      </span>
                    )}
                    {sortedInnings.length > 2 && (
                      <div className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                        +{sortedInnings.length - 2} more innings
                      </div>
                    )}
                  </div>

                  {(m.match_result || m.player_of_match_name) && (
                    <div className="text-[11px] text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {m.match_result && <div>{m.match_result}</div>}
                      {m.player_of_match_name && (
                        <div className="text-[#6E6E73] dark:text-[#A1A1AA]">
                          POTM: {m.player_of_match_name}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] pt-2 dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setScorecardEditorMatch(m)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                        hasScorecard
                          ? 'bg-[#F5F5F7] text-[#1D1D1F]'
                          : 'bg-[#EEF5FF] text-[#1D1D1F]'
                      }`}
                    >
                      <ClipboardEdit className="h-3.5 w-3.5" />
                      {hasScorecard ? 'Scorecard' : 'Add Scorecard'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMatchId(m.id)}
                      aria-label={`View scorecard for ${m.title}`}
                      className="rounded-lg p-1.5 text-[#1D1D1F] hover:bg-[#EEF5FF]"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(m)}
                      aria-label={`Edit ${m.title}`}
                      className="rounded-lg p-1.5 text-[#6E6E73] hover:bg-[#F5F5F7]"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMatch(m)}
                      aria-label={`Delete ${m.title}`}
                      className="rounded-lg p-1.5 text-[#1D1D1F] hover:bg-[#FEECEE]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          </>
        )}
        {!isLoading && filteredMatches.length > visibleMatchLimit && (
          <div className="flex justify-center border-t border-black/[0.05] p-3">
            <button
              type="button"
              onClick={() => setVisibleMatchLimit((limit) => limit + 50)}
              className="apple-btn-secondary rounded-xl px-4 py-1.5 text-xs"
            >
              Load next 50 ({visibleMatchLimit} of {filteredMatches.length})
            </button>
          </div>
        )}
      </div>

      {/* Scorecard Modal */}
      {selectedMatchId && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#F5F5F7] dark:bg-[#09090B] rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-black/10">
            <div className="px-5 py-3.5 bg-white border-b border-black/[0.06] flex items-center justify-between">
              <div className="font-display text-lg font-semibold text-[#1D1D1F]">
                Match Scorecard
              </div>
              <button
                type="button"
                onClick={() => setSelectedMatchId(null)}
                className="p-1.5 rounded-lg hover:bg-[#F5F5F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              {scorecardLoading || !activeScorecard ? (
                <div className="p-10 text-center text-xs text-[#6E6E73]">
                  Loading scorecard…
                </div>
              ) : (
                <MatchScorecardView
                  scorecard={activeScorecard}
                  showSourceMetadata
                  publicLinkTo={`/matches/${activeScorecard.match.id}`}
                  compactHeader
                  onEditScorecard={() => {
                    const matchToEdit = activeScorecard.match;
                    setSelectedMatchId(null);
                    setScorecardEditorMatch(matchToEdit);
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit / Create Match Page */}
      {editingForm && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F5F5F3] p-4 dark:bg-[#111312] sm:p-8">
          <form
            onSubmit={handleSaveForm}
            className="apple-card mx-auto w-full max-w-5xl space-y-4 bg-white p-6 dark:bg-[#1C1C21]"
          >
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
              <h3 className="font-display text-xl font-semibold text-[#1D1D1F]">
                {editingForm.id ? 'Edit Match' : 'Add New Match'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingForm(null)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#6E6E73] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Matches
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#6E6E73] mb-1">
                    Match Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingForm.title}
                    onChange={(e) =>
                      setEditingForm({ ...editingForm, title: e.target.value })
                    }
                    placeholder="e.g. CSK vs MI — Match 1"
                    className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#6E6E73] mb-1">
                    Match Number
                  </label>
                  <input
                    type="text"
                    value={editingForm.match_number}
                    onChange={(e) =>
                      setEditingForm({ ...editingForm, match_number: e.target.value })
                    }
                    placeholder="e.g. 18th T20"
                    className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Home Team Name *
                </label>
                <SearchableTeamNameInput
                  id="home-team-name"
                  value={editingForm.home_team_name}
                  suggestions={teamNameSuggestions}
                  placeholder="Search or enter home team"
                  onChange={(val) => {
                    const normalizedName = normalizeTeamName(val);
                    const linked = teams.find(
                      (tm) => normalizeTeamName(tm.name) === normalizedName
                    );
                    const linkedTournamentTeam = formTournament?.teams?.find(
                      (tm) => normalizeTeamName(tm.name) === normalizedName
                    );
                    setEditingForm({
                      ...editingForm,
                      home_team_name: val,
                      home_team_id: linked?.id ?? '',
                      home_tournament_team_id: linkedTournamentTeam?.id ?? '',
                    });
                  }}
                />
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Away Team Name *
                </label>
                <SearchableTeamNameInput
                  id="away-team-name"
                  value={editingForm.away_team_name}
                  suggestions={teamNameSuggestions}
                  placeholder="Search or enter away team"
                  onChange={(val) => {
                    const normalizedName = normalizeTeamName(val);
                    const linked = teams.find(
                      (tm) => normalizeTeamName(tm.name) === normalizedName
                    );
                    const linkedTournamentTeam = formTournament?.teams?.find(
                      (tm) => normalizeTeamName(tm.name) === normalizedName
                    );
                    setEditingForm({
                      ...editingForm,
                      away_team_name: val,
                      away_team_id: linked?.id ?? '',
                      away_tournament_team_id: linkedTournamentTeam?.id ?? '',
                    });
                  }}
                />
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Link Home Club Logo
                </label>
                <select
                  value={editingForm.home_team_id}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, home_team_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                >
                  <option value="">None</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.short_code} · {t.name}
                    </option>
                  ))}
                </select>
                {(() => {
                  const linkedTeam = teams.find(
                    (team) => team.id === editingForm.home_team_id
                  );
                  return linkedTeam ? (
                    <div className="mt-2 flex items-center gap-2">
                      <TeamEmblem team={linkedTeam} size="sm" />
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                        {linkedTeam.logo_url
                          ? `Scorecard logo: ${linkedTeam.name}`
                          : `${linkedTeam.name} has no logo configured; scorecard will show its short code.`}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                      Choose the matching club to display its saved logo on the scorecard.
                    </p>
                  );
                })()}
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Link Away Club Logo
                </label>
                <select
                  value={editingForm.away_team_id}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, away_team_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                >
                  <option value="">None</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.short_code} · {t.name}
                    </option>
                  ))}
                </select>
                {(() => {
                  const linkedTeam = teams.find(
                    (team) => team.id === editingForm.away_team_id
                  );
                  return linkedTeam ? (
                    <div className="mt-2 flex items-center gap-2">
                      <TeamEmblem team={linkedTeam} size="sm" />
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                        {linkedTeam.logo_url
                          ? `Scorecard logo: ${linkedTeam.name}`
                          : `${linkedTeam.name} has no logo configured; scorecard will show its short code.`}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                      Choose the matching club to display its saved logo on the scorecard.
                    </p>
                  );
                })()}
              </div>

              {formTournament?.teams && formTournament.teams.length > 0 && (
                <>
                  <div>
                    <label className="block font-semibold text-[#6E6E73] mb-1">
                      Link Home Tournament Team (optional)
                    </label>
                    <select
                      value={editingForm.home_tournament_team_id}
                      onChange={(e) =>
                        setEditingForm({
                          ...editingForm,
                          home_tournament_team_id: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                    >
                      <option value="">None</option>
                      {formTournament.teams.map((team) => (
                        <option key={team.id} value={team.id}>
                          {team.short_code} · {team.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#6E6E73] mb-1">
                      Link Away Tournament Team (optional)
                    </label>
                    <select
                      value={editingForm.away_tournament_team_id}
                      onChange={(e) =>
                        setEditingForm({
                          ...editingForm,
                          away_tournament_team_id: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                    >
                      <option value="">None</option>
                      {formTournament.teams.map((team) => (
                        <option key={team.id} value={team.id}>
                          {team.short_code} · {team.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">Format</label>
                <select
                  value={editingForm.format}
                  onChange={(e) =>
                    setEditingForm({
                      ...editingForm,
                      format: e.target.value as CricketFormat,
                    })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                >
                  {CRICKET_FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">Status</label>
                <select
                  value={editingForm.status}
                  onChange={(e) =>
                    setEditingForm({
                      ...editingForm,
                      status: e.target.value as MatchStatus,
                    })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Tournament
                </label>
                <select
                  value={editingForm.tournament_id}
                  onChange={(e) => {
                    const tid = e.target.value;
                    const t = tournaments.find((item) => item.id === tid);
                    const tournamentChanged = tid !== editingForm.tournament_id;
                    setEditingForm({
                      ...editingForm,
                      tournament_id: tid,
                      home_tournament_team_id: tournamentChanged
                        ? ''
                        : editingForm.home_tournament_team_id,
                      away_tournament_team_id: tournamentChanged
                        ? ''
                        : editingForm.away_tournament_team_id,
                      format: t && !editingForm.id ? t.format : editingForm.format,
                      season: t && !editingForm.id ? t.season || editingForm.season : editingForm.season,
                      series_name:
                        t && !editingForm.series_name ? t.name : editingForm.series_name,
                    });
                  }}
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                >
                  <option value="">None</option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {getDisplayCompetitionName(t.name)} ({t.season})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">League</label>
                <select
                  value={editingForm.league_id}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, league_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                >
                  <option value="">None</option>
                  {leagues.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} · {l.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Match Date *
                </label>
                <input
                  type="date"
                  required
                  value={editingForm.match_date}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, match_date: e.target.value })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">Season</label>
                <input
                  type="text"
                  value={editingForm.season}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, season: e.target.value })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Series Name
                </label>
                <input
                  type="text"
                  value={editingForm.series_name}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, series_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">Venue</label>
                <input
                  type="text"
                  value={editingForm.venue}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, venue: e.target.value })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Winning Team
                </label>
                <input
                  type="text"
                  value={editingForm.winning_team}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, winning_team: e.target.value })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Player of the Match
                </label>
                <select
                  value={editingForm.player_of_match_player_id}
                  onChange={(e) => {
                    const p = players.find((pl) => pl.id === e.target.value);
                    setEditingForm({
                      ...editingForm,
                      player_of_match_player_id: e.target.value,
                      player_of_match_name: p?.name ?? editingForm.player_of_match_name,
                    });
                  }}
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                >
                  <option value="">Unlinked ({editingForm.player_of_match_name || 'none'})</option>
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Match Result Summary
                </label>
                <input
                  type="text"
                  value={editingForm.match_result}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, match_result: e.target.value })
                  }
                  placeholder="e.g. CSK won by 6 wickets"
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Data Source
                </label>
                <input
                  type="text"
                  value={editingForm.data_source}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, data_source: e.target.value })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  External Match ID
                </label>
                <input
                  type="text"
                  value={editingForm.external_match_id}
                  onChange={(e) =>
                    setEditingForm({
                      ...editingForm,
                      external_match_id: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-black/10 px-3 py-2 text-[#1D1D1F]"
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingForm(null)}
                className="apple-btn-secondary rounded-xl px-4 py-2 text-xs"
              >
                Cancel
              </button>
              {!editingForm.id && (
                <button
                  type="button"
                  disabled={upsertMatch.isPending}
                  onClick={() => saveMatchForm(true)}
                  className="apple-btn-secondary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <ClipboardEdit className="w-3.5 h-3.5 text-[#1D1D1F]" />
                  <span>{upsertMatch.isPending ? 'Saving…' : 'Save & Add Scorecard'}</span>
                </button>
              )}
              <button
                type="submit"
                disabled={upsertMatch.isPending}
                className="apple-btn-primary rounded-xl px-5 py-2 text-xs"
              >
                {upsertMatch.isPending ? 'Saving…' : 'Save Match'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Match Confirm */}
      {confirmDeleteMatch && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#1D1D1F]">
              Delete Match Scorecard?
            </h3>
            <p className="text-xs text-[#6E6E73]">
              Deleting <span className="font-semibold text-[#1D1D1F]">{confirmDeleteMatch.title}</span> permanently removes all innings, batting, bowling, extras, fall of wickets, partnerships, and deliveries for this match.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteMatch(null)}
                className="apple-btn-secondary rounded-xl px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMatch.isPending}
                onClick={async () => {
                  await deleteMatch.mutateAsync(confirmDeleteMatch.id);
                  setConfirmDeleteMatch(null);
                  setToastMsg('Match deleted.');
                }}
                className="rounded-xl px-4 py-2 text-xs font-semibold bg-[#B42318] text-white hover:bg-[#912018]"
              >
                {deleteMatch.isPending ? 'Deleting…' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Match Scorecard Editor Modal */}
      {scorecardEditorMatch && (
        <MatchScorecardEditorModal
          match={scorecardEditorMatch}
          players={players}
          onClose={() => setScorecardEditorMatch(null)}
          onSaved={(msg) => setToastMsg(msg)}
        />
      )}
    </div>
  );
}
