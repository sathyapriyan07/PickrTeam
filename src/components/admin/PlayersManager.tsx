import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Award,
  Check,
  CheckSquare,
  ChevronDown,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  uploadAssetImage,
  uploadPlayerImage,
  useBulkUpdatePlayersFlagsMutation,
  useBulkUpsertPlayersMutation,
  useDeletePlayerMutation,
  useLeagues,
  useNationalityFlags,
  usePlayerTournaments,
  usePlayers,
  useTeams,
  useTogglePlayerActiveMutation,
  useTournaments,
  useUpsertNationalityFlagMutation,
  useUpsertPlayerMutation,
} from '../../hooks/useQueries';
import { usePlayerMatchActivity } from '../../hooks/useMatchQueries';
import {
  BATTING_STYLES,
  BOWLING_STYLES,
  CRICKET_FORMATS,
  NATIONALITIES,
  ROLES_ORDER,
} from '../../lib/constants';
import {
  buildSpreadsheetPreview,
  downloadSamplePlayersExcel,
  exportPlayersToExcel,
  extractSinglePlayerStatsFromFile,
  parseCsvTextRows,
  parseSpreadsheetFile,
  type ParsedWorkbook,
} from '../../lib/excelPlayers';
import {
  createEmptyFormatStats,
  getAvailablePlayerFormats,
  getPlayerFormatStats,
  hasFormatStats,
} from '../../lib/formatStats';
import { formatPlayerTeamSeasons, parsePlayerTeamSeasons } from '../../lib/playerTeamSeasons';
import {
  fetchWikipediaPlayerInfo,
  searchWikipediaArticles,
  splitWikipediaBioAttribution,
  type WikipediaSearchResult,
} from '../../lib/wikipediaPlayerInfo';
import { getCompetitionDisplayFormat, getDisplayCompetitionName } from '../../lib/resultsLeague';
import { playerFormSchema, playerTournamentEntrySchema } from '../../lib/validation';
import type {
  CricketFormat,
  FormatCareerStats,
  Player,
  PlayerFormatStatsMap,
  PlayerRole,
  PlayerTournamentStats,
} from '../../types/database';
import { ConfirmDialog } from '../ConfirmDialog';
import { NationalityFlag } from '../NationalityFlag';
import { PlayerAvatar } from '../PlayerAvatar';
import { PlayerStatsModal } from '../PlayerStatsModal';
import { RoleBadge } from '../RoleBadge';
import { PlayerCardImageCropper } from './PlayerCardImageCropper';

const PAGE_SIZE = 10;

const WIKIPEDIA_TEAM_ALIASES: Record<string, string> = {
  delhidaredevils: 'delhicapitals',
  kingsxipunjab: 'punjabkings',
  royalchallengersbangalore: 'royalchallengersbengaluru',
};

function normalizeWikipediaTeamName(name: string): string {
  const normalized = name
    .toLowerCase()
    .replace(/\bcricket team\b/g, '')
    .replace(/[^a-z0-9]/g, '');
  return WIKIPEDIA_TEAM_ALIASES[normalized] ?? normalized;
}

interface InlineSearchOption {
  value: string;
  label: string;
}

function InlineSearchSelect({
  id,
  value,
  options,
  placeholder,
  onSelect,
  required = false,
}: {
  id: string;
  value: string;
  options: readonly InlineSearchOption[];
  placeholder: string;
  onSelect: (value: string) => void;
  required?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const listId = `${id}-options`;
  const filteredOptions = options.filter((option) =>
    option.label.toLowerCase().includes(query.trim().toLowerCase())
  );
  const selectedLabel = options.find((option) => option.value === value)?.label ?? value;

  const selectOption = (option: InlineSearchOption) => {
    onSelect(option.value);
    setQuery('');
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
          setQuery('');
          setActiveIndex(-1);
        }
      }}
    >
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
        <input
          id={id}
          type="text"
          value={isOpen ? query : selectedLabel}
          required={required && !value}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-activedescendant={
            isOpen && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined
          }
          onFocus={() => {
            setQuery('');
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(-1);
            setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' && filteredOptions.length > 0) {
              event.preventDefault();
              setIsOpen(true);
              setActiveIndex((index) =>
                index < filteredOptions.length - 1 ? index + 1 : 0
              );
            } else if (event.key === 'ArrowUp' && filteredOptions.length > 0) {
              event.preventDefault();
              setIsOpen(true);
              setActiveIndex((index) =>
                index > 0 ? index - 1 : filteredOptions.length - 1
              );
            } else if (
              event.key === 'Enter' &&
              isOpen &&
              filteredOptions.length > 0
            ) {
              event.preventDefault();
              selectOption(filteredOptions[activeIndex >= 0 ? activeIndex : 0]);
            } else if (event.key === 'Escape') {
              setIsOpen(false);
              setQuery('');
              setActiveIndex(-1);
            }
          }}
          placeholder={placeholder}
          className="apple-input w-full py-2 pl-9 pr-3 text-xs font-semibold"
        />
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
      </div>
      {isOpen && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-black/10 bg-white p-1 shadow-lg"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option, index) => (
              <li
                key={option.value}
                id={`${listId}-option-${index}`}
                role="option"
                aria-selected={option.value === value}
              >
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectOption(option)}
                  className={`w-full rounded-lg px-2.5 py-2 text-left text-xs text-[#1D1D1F] ${
                    index === activeIndex
                      ? 'bg-[#EEF5FF]'
                      : 'hover:bg-[#F5F5F7]'
                  }`}
                >
                  {option.label}
                </button>
              </li>
            ))
          ) : (
            <li className="px-2.5 py-2 text-xs text-[#6E6E73]">
              No matching options.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

interface FormatStatsFormState {
  matches: string;
  innings: string;
  runs: string;
  not_outs: string;
  highest: string;
  avg: string;
  fifties: string;
  hundreds: string;
  strike_rate: string;
  fours: string;
  sixes: string;
  wickets: string;
  economy: string;
  bowling_avg: string;
  best_bowling: string;
}

function toFormatStatsFormState(stats: FormatCareerStats): FormatStatsFormState {
  return {
    matches: String(stats.matches ?? 0),
    innings: String(stats.innings ?? 0),
    runs: String(stats.runs ?? 0),
    not_outs: String(stats.not_outs ?? 0),
    highest: stats.highest || '0',
    avg: String(stats.avg ?? 0),
    fifties: String(stats.fifties ?? 0),
    hundreds: String(stats.hundreds ?? 0),
    strike_rate: String(stats.strike_rate ?? 0),
    fours: String(stats.fours ?? 0),
    sixes: String(stats.sixes ?? 0),
    wickets: String(stats.wickets ?? 0),
    economy: String(stats.economy ?? 0),
    bowling_avg: String(stats.bowling_avg ?? 0),
    best_bowling: stats.best_bowling || '0/0',
  };
}

function createEmptyAllFormatFormState(): Record<CricketFormat, FormatStatsFormState> {
  const empty = toFormatStatsFormState(createEmptyFormatStats());
  return {
    T20: { ...empty },
    T20I: { ...empty },
    ODI: { ...empty },
    TEST: { ...empty },
    T10: { ...empty },
  };
}

function formatFormStateHasData(state: FormatStatsFormState): boolean {
  return hasFormatStats({
    matches: Number(state.matches || 0),
    innings: Number(state.innings || 0),
    runs: Number(state.runs || 0),
    not_outs: Number(state.not_outs || 0),
    highest: state.highest || '0',
    avg: Number(state.avg || 0),
    fifties: Number(state.fifties || 0),
    hundreds: Number(state.hundreds || 0),
    strike_rate: Number(state.strike_rate || 0),
    fours: Number(state.fours || 0),
    sixes: Number(state.sixes || 0),
    wickets: Number(state.wickets || 0),
    economy: Number(state.economy || 0),
    bowling_avg: Number(state.bowling_avg || 0),
    best_bowling: state.best_bowling || '0/0',
  });
}

interface TournamentPerfFormState {
  localKey: string;
  tournament_team_id: string;
  batting_figure: string;
  bowling_figure: string;
}

interface PlayerTournamentFormState {
  tournament_id: string;
  format: CricketFormat;
  innings: string;
  runs: string;
  strike_rate: string;
  avg: string;
  fours: string;
  sixes: string;
  fifties: string;
  hundreds: string;
  not_outs: string;
  highest: string;
  wickets: string;
  bowling_avg: string;
  best_bowling: string;
  economy: string;
  bowling_strike_rate: string;
  performances: TournamentPerfFormState[];
}

function createEmptyTournamentFormState(
  tournamentId: string,
  format: CricketFormat
): PlayerTournamentFormState {
  return {
    tournament_id: tournamentId,
    format,
    innings: '0',
    runs: '0',
    strike_rate: '0',
    avg: '0',
    fours: '0',
    sixes: '0',
    fifties: '0',
    hundreds: '0',
    not_outs: '0',
    highest: '0',
    wickets: '0',
    bowling_avg: '0',
    best_bowling: '0/0',
    economy: '0',
    bowling_strike_rate: '0',
    performances: [],
  };
}

function toTournamentFormState(entry: PlayerTournamentStats): PlayerTournamentFormState {
  return {
    tournament_id: entry.tournament_id,
    format: entry.format,
    innings: String(entry.innings ?? 0),
    runs: String(entry.runs ?? 0),
    strike_rate: String(entry.strike_rate ?? 0),
    avg: String(entry.avg ?? 0),
    fours: String(entry.fours ?? 0),
    sixes: String(entry.sixes ?? 0),
    fifties: String(entry.fifties ?? 0),
    hundreds: String(entry.hundreds ?? 0),
    not_outs: String(entry.not_outs ?? 0),
    highest: entry.highest || '0',
    wickets: String(entry.wickets ?? 0),
    bowling_avg: String(entry.bowling_avg ?? 0),
    best_bowling: entry.best_bowling || '0/0',
    economy: String(entry.economy ?? 0),
    bowling_strike_rate: String(entry.bowling_strike_rate ?? 0),
    performances: (entry.performances ?? []).map((p, idx) => ({
      localKey: p.id ?? `${entry.tournament_id}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      tournament_team_id: p.tournament_team_id,
      batting_figure: p.batting_figure ?? '',
      bowling_figure: p.bowling_figure ?? '',
    })),
  };
}

export function PlayersManager() {
  const { data: leagues = [] } = useLeagues(false);
  const { data: teams = [] } = useTeams(undefined, false);
  const { data: players = [], isLoading, isError, error } = usePlayers(undefined, false);
  const { data: tournaments = [] } = useTournaments(false);
  const { data: nationalityFlags = [] } = useNationalityFlags();
  const { data: matchActivity, isLoading: isMatchActivityLoading } = usePlayerMatchActivity();

  const upsertMutation = useUpsertPlayerMutation();
  const upsertFlagMutation = useUpsertNationalityFlagMutation();
  const bulkUpsertMutation = useBulkUpsertPlayersMutation();
  const toggleActiveMutation = useTogglePlayerActiveMutation();
  const deleteMutation = useDeletePlayerMutation();
  const bulkFlagsMutation = useBulkUpdatePlayersFlagsMutation();

  // Table filters & sorting
  const [search, setSearch] = useState('');
  const [leagueFilter, setLeagueFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState<PlayerRole | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [matchTeamFilter, setMatchTeamFilter] = useState('ALL');
  const [sortField, setSortField] = useState<'recent' | 'name' | 'role' | 'overall_rating'>(
    'recent'
  );
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  // Bulk selection & actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [applyActiveEnabled, setApplyActiveEnabled] = useState(false);
  const [applyActiveValue, setApplyActiveValue] = useState(true);
  const [applyOverseasEnabled, setApplyOverseasEnabled] = useState(false);
  const [applyOverseasValue, setApplyOverseasValue] = useState(true);
  const [applyNationalityEnabled, setApplyNationalityEnabled] = useState(false);
  const [applyNationalityValue, setApplyNationalityValue] = useState('');
  const [applyNationalityCustom, setApplyNationalityCustom] = useState(false);
  const [applyRoleEnabled, setApplyRoleEnabled] = useState(false);
  const [applyRoleValue, setApplyRoleValue] = useState<PlayerRole>('BAT');
  const [applyOvrEnabled, setApplyOvrEnabled] = useState(false);
  const [applyOvrValue, setApplyOvrValue] = useState('');
  const [bulkStatusMsg, setBulkStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Player | null>(null);
  const [formLeagueId, setFormLeagueId] = useState('');
  const [formTeamIds, setFormTeamIds] = useState<string[]>([]);
  const [formTeamSeasons, setFormTeamSeasons] = useState<Record<string, string>>({});
  const [formName, setFormName] = useState('');
  const [formFullName, setFormFullName] = useState('');
  const [formDateOfBirth, setFormDateOfBirth] = useState('');
  const [formBio, setFormBio] = useState('');
  const [formBioSourceTitle, setFormBioSourceTitle] = useState('');
  const [formBioSourceUrl, setFormBioSourceUrl] = useState('');
  const [wikipediaSearchQuery, setWikipediaSearchQuery] = useState('');
  const [wikipediaSearchLoading, setWikipediaSearchLoading] = useState(false);
  const [wikipediaSearchResults, setWikipediaSearchResults] = useState<
    WikipediaSearchResult[]
  >([]);
  const [wikipediaSelectedTitle, setWikipediaSelectedTitle] = useState('');
  const [wikipediaImportLoading, setWikipediaImportLoading] = useState(false);
  const [wikipediaImportNotice, setWikipediaImportNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const wikipediaSearchRequestId = useRef(0);
  const wikipediaImportRequestId = useRef(0);
  const [formRole, setFormRole] = useState<PlayerRole>('BAT');
  const [formNationality, setFormNationality] = useState('');
  const [customNationalityMode, setCustomNationalityMode] = useState(false);
  const [formOverseas, setFormOverseas] = useState(false);
  const [formOverallRating, setFormOverallRating] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formCardImageUrl, setFormCardImageUrl] = useState('');
  const [formTeamCardImageUrls, setFormTeamCardImageUrls] = useState<Record<string, string>>({});
  const [formBannerImageUrl, setFormBannerImageUrl] = useState('');
  const [cardImageToCrop, setCardImageToCrop] = useState<File | null>(null);
  const [teamCardImageToCrop, setTeamCardImageToCrop] = useState<{
    teamId: string;
    file: File;
  } | null>(null);
  const [bannerImageToCrop, setBannerImageToCrop] = useState<File | null>(null);
  const [formBattingStyle, setFormBattingStyle] = useState<string>('');
  const [formBowlingStyle, setFormBowlingStyle] = useState<string>('');
  const [activeStatFormat, setActiveStatFormat] = useState<CricketFormat>('T20');
  const [formFormatStats, setFormFormatStats] = useState<
    Record<CricketFormat, FormatStatsFormState>
  >(() => createEmptyAllFormatFormState());
  const [formRecentTournaments, setFormRecentTournaments] = useState<PlayerTournamentFormState[]>([]);
  const [hydratedTournamentPlayerId, setHydratedTournamentPlayerId] = useState<string | null>(null);
  const [selectedTournamentToAdd, setSelectedTournamentToAdd] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [statsUploadNotice, setStatsUploadNotice] = useState<string | null>(null);
  const [importingSingleStats, setImportingSingleStats] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingCardImage, setUploadingCardImage] = useState(false);
  const [uploadingTeamCardImageFor, setUploadingTeamCardImageFor] = useState<string | null>(null);
  const [uploadingBannerImage, setUploadingBannerImage] = useState(false);
  const [uploadingFlag, setUploadingFlag] = useState(false);

  const {
    data: editingPlayerTournaments,
    isLoading: loadingEditingPlayerTournaments,
  } = usePlayerTournaments(modalOpen && editing ? editing.id : undefined);

  useEffect(() => {
    if (
      modalOpen &&
      editing &&
      hydratedTournamentPlayerId !== editing.id &&
      !loadingEditingPlayerTournaments &&
      editingPlayerTournaments !== undefined
    ) {
      setFormRecentTournaments(editingPlayerTournaments.map(toTournamentFormState));
      setHydratedTournamentPlayerId(editing.id);
    }
  }, [
    modalOpen,
    editing,
    hydratedTournamentPlayerId,
    loadingEditingPlayerTournaments,
    editingPlayerTournaments,
  ]);

  // Excel / CSV Import modal state
  const [importOpen, setImportOpen] = useState(false);
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [csvRaw, setCsvRaw] = useState('');
  const [parsingFile, setParsingFile] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);

  const [statsPlayer, setStatsPlayer] = useState<Player | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Player | null>(null);

  const nationalityOptions = useMemo(() => {
    const set = new Set<string>(NATIONALITIES);
    for (const p of players) {
      const n = p.nationality?.trim();
      if (n) set.add(n);
    }
    for (const f of nationalityFlags) {
      const n = f.nationality?.trim();
      if (n) set.add(n);
    }
    if (formNationality.trim() && !customNationalityMode) {
      set.add(formNationality.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [players, nationalityFlags, formNationality, customNationalityMode]);

  const teamsInFilterLeague = useMemo(() => {
    if (leagueFilter === 'ALL' || leagueFilter === 'NONE') return teams;
    return teams.filter((t) => t.league_id === leagueFilter);
  }, [teams, leagueFilter]);

  const availableTeamsForPicker = useMemo(() => {
    const selectedSet = new Set(formTeamIds);
    const remaining = teams.filter((t) => !selectedSet.has(t.id));
    if (!formLeagueId) return remaining;
    return [...remaining].sort((a, b) => {
      const aMatch = a.league_id === formLeagueId ? 0 : 1;
      const bMatch = b.league_id === formLeagueId ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.short_code.localeCompare(b.short_code);
    });
  }, [teams, formTeamIds, formLeagueId]);

  const selectedFormTeams = useMemo(() => {
    const teamMap = new Map(teams.map((t) => [t.id, t]));
    return formTeamIds
      .map((id) => teamMap.get(id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
  }, [teams, formTeamIds]);

  const availableMatchYears = matchActivity?.years ?? [];
  const availableMatchTeams = useMemo(() => {
    if (!matchActivity) return [];
    if (yearFilter !== 'ALL') {
      return matchActivity.teamsByYear[yearFilter] ?? [];
    }
    return matchActivity.allTeams;
  }, [matchActivity, yearFilter]);

  const getPlayerActivitySnapshot = (playerId: string): { date: string; team: string } => {
    const entry = matchActivity?.byPlayer[playerId];
    if (!entry) return { date: '', team: '' };
    if (yearFilter !== 'ALL') {
      const yEntry = entry.byYear[yearFilter];
      if (!yEntry) return { date: '', team: '' };
      if (matchTeamFilter !== 'ALL') {
        const d = yEntry.teams[matchTeamFilter];
        return d !== undefined ? { date: d, team: matchTeamFilter } : { date: '', team: '' };
      }
      return { date: yEntry.lastDate, team: yEntry.lastTeam };
    }
    if (matchTeamFilter !== 'ALL') {
      let latest = '';
      for (const yEntry of Object.values(entry.byYear)) {
        const d = yEntry.teams[matchTeamFilter];
        if (d !== undefined && (!latest || d > latest)) {
          latest = d;
        }
      }
      return latest ? { date: latest, team: matchTeamFilter } : { date: '', team: '' };
    }
    return { date: entry.lastDate, team: entry.lastTeam };
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players
      .filter((p) => {
        const assignedTeams = p.teams ?? [];
        const assignedTeamIds = p.team_ids ?? (p.team_id ? [p.team_id] : []);
        if (leagueFilter === 'NONE' && (p.league_id !== null || assignedTeams.length > 0)) {
          return false;
        }
        if (
          leagueFilter !== 'ALL' &&
          leagueFilter !== 'NONE' &&
          p.league_id !== leagueFilter &&
          !assignedTeams.some((t) => t.league_id === leagueFilter)
        ) {
          return false;
        }
        if (teamFilter === 'NONE' && (p.team_id !== null || assignedTeamIds.length > 0)) {
          return false;
        }
        if (
          teamFilter !== 'ALL' &&
          teamFilter !== 'NONE' &&
          p.team_id !== teamFilter &&
          !assignedTeamIds.includes(teamFilter)
        ) {
          return false;
        }
        if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
        if (statusFilter === 'ACTIVE' && !p.is_active) return false;
        if (statusFilter === 'INACTIVE' && p.is_active) return false;
        if (yearFilter !== 'ALL' || matchTeamFilter !== 'ALL') {
          const entry = matchActivity?.byPlayer[p.id];
          if (!entry) return false;
          if (yearFilter !== 'ALL') {
            const yEntry = entry.byYear[yearFilter];
            if (!yEntry) return false;
            if (matchTeamFilter !== 'ALL' && yEntry.teams[matchTeamFilter] === undefined) {
              return false;
            }
          } else if (matchTeamFilter !== 'ALL') {
            const played = Object.values(entry.byYear).some(
              (yEntry) => yEntry.teams[matchTeamFilter] !== undefined
            );
            if (!played) return false;
          }
        }
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !(p.full_name ?? '').toLowerCase().includes(q) &&
          !p.nationality.toLowerCase().includes(q) &&
          !(p.team?.short_code ?? '').toLowerCase().includes(q) &&
          !assignedTeams.some(
            (t) => t.short_code.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)
          )
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortAsc ? 1 : -1;
        if (sortField === 'recent') {
          const ad = getPlayerActivitySnapshot(a.id).date;
          const bd = getPlayerActivitySnapshot(b.id).date;
          if (ad && !bd) return -1;
          if (!ad && bd) return 1;
          if (ad !== bd) return ad.localeCompare(bd) * dir;
          return a.name.localeCompare(b.name);
        }
        if (sortField === 'overall_rating') {
          const av = a.overall_rating ?? -1;
          const bv = b.overall_rating ?? -1;
          if (av !== bv) return (av - bv) * dir;
          return a.name.localeCompare(b.name);
        }
        return a[sortField].localeCompare(b[sortField]) * dir;
      });
  }, [
    players,
    matchActivity,
    search,
    leagueFilter,
    teamFilter,
    roleFilter,
    statusFilter,
    yearFilter,
    matchTeamFilter,
    sortField,
    sortAsc,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreate = () => {
    wikipediaSearchRequestId.current += 1;
    wikipediaImportRequestId.current += 1;
    setWikipediaSearchQuery('');
    setWikipediaSearchLoading(false);
    setWikipediaSearchResults([]);
    setWikipediaSelectedTitle('');
    setWikipediaImportLoading(false);
    setEditing(null);
    setWikipediaImportNotice(null);
    setFormLeagueId('');
    setFormTeamIds([]);
    setFormTeamSeasons({});
    setFormName('');
    setFormFullName('');
    setFormDateOfBirth('');
    setFormBio('');
    setFormBioSourceTitle('');
    setFormBioSourceUrl('');
    setFormRole('BAT');
    setFormNationality('');
    setCustomNationalityMode(false);
    setFormOverseas(false);
    setFormOverallRating('');
    setFormImageUrl('');
    setFormCardImageUrl('');
    setFormTeamCardImageUrls({});
    setFormBannerImageUrl('');
    setFormBattingStyle('');
    setFormBowlingStyle('');
    setActiveStatFormat('T20');
    setFormFormatStats(createEmptyAllFormatFormState());
    setFormRecentTournaments([]);
    setHydratedTournamentPlayerId(null);
    setSelectedTournamentToAdd('');
    setFormActive(true);
    setFormError(null);
    setStatsUploadNotice(null);
    setModalOpen(true);
  };

  const openEdit = (player: Player) => {
    wikipediaSearchRequestId.current += 1;
    wikipediaImportRequestId.current += 1;
    setWikipediaSearchQuery(player.full_name?.trim() || player.name);
    setWikipediaSearchLoading(false);
    setWikipediaSearchResults([]);
    setWikipediaSelectedTitle('');
    setWikipediaImportLoading(false);
    setEditing(player);
    setWikipediaImportNotice(null);
    setFormLeagueId(player.league_id ?? '');
    setFormTeamIds(
      player.team_ids && player.team_ids.length > 0
        ? player.team_ids
        : player.team_id
        ? [player.team_id]
        : []
    );
    setFormTeamSeasons(
      Object.fromEntries(
        (player.teams ?? []).map((team) => [
          team.id,
          formatPlayerTeamSeasons(team.seasons),
        ])
      )
    );
    setFormName(player.name);
    setFormFullName(player.full_name ?? '');
    setFormDateOfBirth(player.date_of_birth ?? '');
    const legacyBio = splitWikipediaBioAttribution(player.bio ?? '');
    setFormBio(legacyBio.bio);
    setFormBioSourceTitle(player.bio_source_title ?? legacyBio.title ?? '');
    setFormBioSourceUrl(player.bio_source_url ?? legacyBio.url ?? '');
    setFormRole(player.role);
    setFormNationality(player.nationality);
    setCustomNationalityMode(false);
    setFormOverseas(player.is_overseas);
    setFormOverallRating(
      player.overall_rating !== null && player.overall_rating !== undefined
        ? String(player.overall_rating)
        : ''
    );
    setFormImageUrl(player.image_url ?? '');
    setFormCardImageUrl(player.card_image_url ?? '');
    setFormTeamCardImageUrls(
      Object.fromEntries(
        (player.teams ?? []).map((team) => [team.id, team.scorecard_image_url ?? ''])
      )
    );
    setFormBannerImageUrl(player.banner_image_url ?? '');
    setFormBattingStyle(player.batting_style ?? '');
    setFormBowlingStyle(player.bowling_style ?? '');
    const availableFormats = getAvailablePlayerFormats(player);
    setActiveStatFormat(availableFormats[0] ?? 'T20');
    setFormFormatStats({
      T20: toFormatStatsFormState(getPlayerFormatStats(player, 'T20')),
      T20I: toFormatStatsFormState(getPlayerFormatStats(player, 'T20I')),
      ODI: toFormatStatsFormState(getPlayerFormatStats(player, 'ODI')),
      TEST: toFormatStatsFormState(getPlayerFormatStats(player, 'TEST')),
      T10: toFormatStatsFormState(getPlayerFormatStats(player, 'T10')),
    });
    setFormRecentTournaments([]);
    setHydratedTournamentPlayerId(null);
    setSelectedTournamentToAdd('');
    setFormActive(player.is_active);
    setFormError(null);
    setStatsUploadNotice(null);
    setModalOpen(true);
  };

  const searchWikipedia = async () => {
    const query = wikipediaSearchQuery.trim();
    if (!query) {
      setWikipediaImportNotice({
        type: 'error',
        text: 'Enter a player name to search Wikipedia.',
      });
      return;
    }

    const requestId = ++wikipediaSearchRequestId.current;
    setWikipediaSearchLoading(true);
    setWikipediaSearchResults([]);
    setWikipediaSelectedTitle('');
    setWikipediaImportNotice(null);
    try {
      const results = await searchWikipediaArticles(query);
      if (requestId !== wikipediaSearchRequestId.current) return;
      setWikipediaSearchResults(results);
      if (results.length === 0) {
        setWikipediaImportNotice({
          type: 'success',
          text: `No English Wikipedia articles matched "${query}".`,
        });
      }
    } catch (error) {
      if (requestId !== wikipediaSearchRequestId.current) return;
      setWikipediaImportNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not search Wikipedia.',
      });
    } finally {
      if (requestId === wikipediaSearchRequestId.current) {
        setWikipediaSearchLoading(false);
      }
    }
  };

  const importWikipediaPlayerInfo = async () => {
    if (!wikipediaSelectedTitle) {
      setWikipediaImportNotice({
        type: 'error',
        text: 'Search Wikipedia and select an article before importing.',
      });
      return;
    }

    wikipediaSearchRequestId.current += 1;
    setWikipediaImportLoading(true);
    setWikipediaImportNotice(null);
    const requestId = ++wikipediaImportRequestId.current;
    try {
      const info = await fetchWikipediaPlayerInfo(wikipediaSelectedTitle);
      if (requestId !== wikipediaImportRequestId.current) return;
      setFormFullName(info.fullName);
      if (info.dateOfBirth) {
        setFormDateOfBirth(info.dateOfBirth);
      }
      if (info.bio) {
        setFormBio(info.bio);
        setFormBioSourceTitle(info.bioSourceTitle);
        setFormBioSourceUrl(info.bioSourceUrl);
      }
      if (info.role) {
        setFormRole(info.role);
      }
      if (info.nationality) {
        setFormNationality(info.nationality);
        setCustomNationalityMode(false);
      }
      if (info.battingStyle) {
        setFormBattingStyle(info.battingStyle);
      }
      if (info.bowlingStyle) {
        setFormBowlingStyle(info.bowlingStyle);
      }

      const teamYearsById = new Map<string, Set<number>>();
      const unmatchedTeamNames = new Set<string>();
      for (const importedTeam of info.teamSeasons) {
        const importedName = normalizeWikipediaTeamName(importedTeam.teamName);
        const nameMatches = teams.filter(
          (team) => normalizeWikipediaTeamName(team.name) === importedName
        );
        const codeMatches =
          nameMatches.length === 0
            ? teams.filter(
                (team) => normalizeWikipediaTeamName(team.short_code) === importedName
              )
            : [];
        const matchingTeams =
          nameMatches.length > 0 ? nameMatches : codeMatches.length === 1 ? codeMatches : [];

        if (matchingTeams.length === 0) {
          unmatchedTeamNames.add(importedTeam.teamName);
          continue;
        }

        for (const matchedTeam of matchingTeams) {
          const years = teamYearsById.get(matchedTeam.id) ?? new Set<number>();
          importedTeam.seasons.forEach((year) => years.add(year));
          teamYearsById.set(matchedTeam.id, years);
        }
      }
      const importedTeamYears = Array.from(teamYearsById, ([teamId, years]) => [
        teamId,
        Array.from(years).sort((left, right) => left - right),
      ] as const);
      if (importedTeamYears.length > 0) {
        setFormTeamIds((prev) =>
          Array.from(new Set([...prev, ...importedTeamYears.map(([teamId]) => teamId)]))
        );
        setFormTeamCardImageUrls((prev) => ({
          ...Object.fromEntries(importedTeamYears.map(([teamId]) => [teamId, prev[teamId] ?? ''])),
          ...prev,
        }));
        setFormTeamSeasons((prev) => ({
          ...prev,
          ...Object.fromEntries(
            importedTeamYears.map(([teamId, seasons]) => [
              teamId,
              formatPlayerTeamSeasons(seasons),
            ])
          ),
        }));
      }

      const unavailable = [
        !info.dateOfBirth ? 'date of birth' : null,
        !info.bio ? 'biography' : null,
        !info.role ? 'role' : null,
        !info.nationality ? 'nationality' : null,
        !info.battingStyle ? 'batting style' : null,
        !info.bowlingStyle ? 'bowling style' : null,
        info.teamSeasons.length === 0 ? 'team years' : null,
      ].filter((field): field is string => Boolean(field));
      setWikipediaImportNotice({
        type: 'success',
        text: `Updated available details from ${info.title}${
          importedTeamYears.length
            ? ` and team years for ${importedTeamYears.length} team(s)`
            : ''
        }.${
          unavailable.length ? ` Wikipedia did not provide a ${unavailable.join(' or ')}.` : ''
        }${
          unmatchedTeamNames.size
            ? ` Could not match these Wikipedia teams to teams in the app: ${Array.from(
                unmatchedTeamNames
              ).join(', ')}.`
            : ''
        }`,
      });
    } catch (error) {
      if (requestId !== wikipediaImportRequestId.current) return;
      setWikipediaImportNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not import Wikipedia details.',
      });
    } finally {
      if (requestId === wikipediaImportRequestId.current) {
        setWikipediaImportLoading(false);
      }
    }
  };

  const tournamentsById = useMemo(
    () => new Map(tournaments.map((t) => [t.id, t])),
    [tournaments]
  );

  const availableTournamentsForActiveFormat = useMemo(() => {
    const addedIds = new Set(formRecentTournaments.map((t) => t.tournament_id));
    return tournaments.filter(
      (t) => t.format === activeStatFormat && t.is_active && !addedIds.has(t.id)
    );
  }, [tournaments, activeStatFormat, formRecentTournaments]);

  const activeFormatTournaments = useMemo(
    () => formRecentTournaments.filter((t) => t.format === activeStatFormat),
    [formRecentTournaments, activeStatFormat]
  );

  const handleAddRecentTournament = (tournamentId: string) => {
    if (!tournamentId) return;
    const t = tournamentsById.get(tournamentId);
    if (!t) return;
    setFormRecentTournaments((prev) => {
      if (prev.some((entry) => entry.tournament_id === tournamentId)) return prev;
      return [...prev, createEmptyTournamentFormState(tournamentId, t.format)];
    });
    setSelectedTournamentToAdd('');
  };

  const handleRemoveRecentTournament = (tournamentId: string) => {
    setFormRecentTournaments((prev) =>
      prev.filter((entry) => entry.tournament_id !== tournamentId)
    );
  };

  const updateRecentTournamentField = (
    tournamentId: string,
    field: Exclude<keyof PlayerTournamentFormState, 'tournament_id' | 'format' | 'performances'>,
    value: string
  ) => {
    setFormRecentTournaments((prev) =>
      prev.map((entry) =>
        entry.tournament_id === tournamentId ? { ...entry, [field]: value } : entry
      )
    );
  };

  const handleAddTournamentPerformance = (tournamentId: string) => {
    const tournament = tournamentsById.get(tournamentId);
    const defaultTeamId = tournament?.teams?.[0]?.id ?? '';
    setFormRecentTournaments((prev) =>
      prev.map((entry) =>
        entry.tournament_id === tournamentId
          ? {
              ...entry,
              performances: [
                ...entry.performances,
                {
                  localKey: `${tournamentId}-${Date.now()}-${Math.random()
                    .toString(36)
                    .slice(2, 6)}`,
                  tournament_team_id: defaultTeamId,
                  batting_figure: '',
                  bowling_figure: '',
                },
              ],
            }
          : entry
      )
    );
  };

  const updateTournamentPerformance = (
    tournamentId: string,
    localKey: string,
    field: 'tournament_team_id' | 'batting_figure' | 'bowling_figure',
    value: string
  ) => {
    setFormRecentTournaments((prev) =>
      prev.map((entry) =>
        entry.tournament_id === tournamentId
          ? {
              ...entry,
              performances: entry.performances.map((perf) =>
                perf.localKey === localKey ? { ...perf, [field]: value } : perf
              ),
            }
          : entry
      )
    );
  };

  const handleRemoveTournamentPerformance = (tournamentId: string, localKey: string) => {
    setFormRecentTournaments((prev) =>
      prev.map((entry) =>
        entry.tournament_id === tournamentId
          ? {
              ...entry,
              performances: entry.performances.filter((perf) => perf.localKey !== localKey),
            }
          : entry
      )
    );
  };

  const updateActiveFormatField = (field: keyof FormatStatsFormState, value: string) => {
    setFormFormatStats((prev) => ({
      ...prev,
      [activeStatFormat]: {
        ...prev[activeStatFormat],
        [field]: value,
      },
    }));
  };

  const clearActiveFormatStats = () => {
    setFormFormatStats((prev) => ({
      ...prev,
      [activeStatFormat]: toFormatStatsFormState(createEmptyFormatStats()),
    }));
    setStatsUploadNotice(`Cleared ${activeStatFormat} stats. Click Save Player to apply.`);
  };

  const handleLeagueChangeInModal = (nextLeagueId: string) => {
    setFormLeagueId(nextLeagueId);
  };

  const handleAddTeam = (teamId: string) => {
    if (!teamId) return;
    setFormTeamIds((prev) => (prev.includes(teamId) ? prev : [...prev, teamId]));
    setFormTeamCardImageUrls((prev) => ({ ...prev, [teamId]: prev[teamId] ?? '' }));
    setFormTeamSeasons((prev) => ({ ...prev, [teamId]: prev[teamId] ?? '' }));
  };

  const handleRemoveTeam = (teamId: string) => {
    setFormTeamIds((prev) => prev.filter((id) => id !== teamId));
    setFormTeamCardImageUrls((prev) => {
      const next = { ...prev };
      delete next[teamId];
      return next;
    });
    setFormTeamSeasons((prev) => {
      const next = { ...prev };
      delete next[teamId];
      return next;
    });
  };

  const handleImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    setUploadingImage(true);
    try {
      const publicUrl = await uploadPlayerImage(file);
      setFormImageUrl(publicUrl);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to upload image to Supabase Storage'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleBannerImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    setBannerImageToCrop(file);
  };

  const handleCroppedBannerImage = async (file: File) => {
    setUploadingBannerImage(true);
    try {
      const publicUrl = await uploadPlayerImage(file);
      setFormBannerImageUrl(publicUrl);
      setBannerImageToCrop(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to upload banner image to Supabase Storage';
      setFormError(message);
      throw new Error(message);
    } finally {
      setUploadingBannerImage(false);
    }
  };

  const handleCardImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    setCardImageToCrop(file);
  };

  const handleCroppedCardImage = async (file: File) => {
    setUploadingCardImage(true);
    try {
      const publicUrl = await uploadPlayerImage(file);
      setFormCardImageUrl(publicUrl);
      setCardImageToCrop(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to upload card image to Supabase Storage';
      setFormError(message);
      throw new Error(message);
    } finally {
      setUploadingCardImage(false);
    }
  };

  const handleTeamCardImageFile = (
    teamId: string,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    setTeamCardImageToCrop({ teamId, file });
  };

  const handleCroppedTeamCardImage = async (file: File) => {
    const teamId = teamCardImageToCrop?.teamId;
    if (!teamId) return;
    setUploadingTeamCardImageFor(teamId);
    try {
      const publicUrl = await uploadPlayerImage(file);
      setFormTeamCardImageUrls((prev) => ({ ...prev, [teamId]: publicUrl }));
      setTeamCardImageToCrop(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to upload team scorecard image';
      setFormError(message);
      throw new Error(message);
    } finally {
      setUploadingTeamCardImageFor(null);
    }
  };

  const handleInlineFlagUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetNat = formNationality.trim();
    if (!targetNat) {
      setFormError('Select or enter a nationality before uploading its flag.');
      return;
    }
    setFormError(null);
    setUploadingFlag(true);
    try {
      const flagUrl = await uploadAssetImage(file, 'flags');
      await upsertFlagMutation.mutateAsync({
        nationality: targetNat,
        flag_url: flagUrl,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to upload nationality flag'
      );
    } finally {
      setUploadingFlag(false);
    }
  };

  const handleSinglePlayerStatsExcel = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const targetFormat = activeStatFormat;
    setFormError(null);
    setStatsUploadNotice(null);
    setImportingSingleStats(true);

    try {
      const mergedStats: Record<string, unknown> = {};
      const mergedFormatPatch: Partial<FormatCareerStats> = {};
      const notes: string[] = [];
      let matchedName: string | undefined;

      for (const file of files) {
        const result = await extractSinglePlayerStatsFromFile(
          file,
          formName || editing?.name,
          targetFormat
        );
        Object.assign(mergedStats, result.stats);
        Object.assign(mergedFormatPatch, result.formatStatsPatch);
        if (result.matchedName) matchedName = result.matchedName;
        if (result.summaryNote) {
          notes.push(result.summaryNote);
        } else {
          notes.push(file.name);
        }
      }

      const stats = mergedStats as Awaited<
        ReturnType<typeof extractSinglePlayerStatsFromFile>
      >['stats'];

      if (stats.overall_rating !== undefined && stats.overall_rating !== null) {
        setFormOverallRating(String(stats.overall_rating));
      }
      if (stats.batting_style !== undefined) {
        setFormBattingStyle(stats.batting_style ?? '');
      }
      if (stats.bowling_style !== undefined) {
        setFormBowlingStyle(stats.bowling_style ?? '');
      }

      setFormFormatStats((prev) => {
        const cur = prev[targetFormat];
        return {
          ...prev,
          [targetFormat]: {
            ...cur,
            ...(mergedFormatPatch.matches !== undefined
              ? { matches: String(mergedFormatPatch.matches) }
              : {}),
            ...(mergedFormatPatch.innings !== undefined
              ? { innings: String(mergedFormatPatch.innings) }
              : {}),
            ...(mergedFormatPatch.runs !== undefined
              ? { runs: String(mergedFormatPatch.runs) }
              : {}),
            ...(mergedFormatPatch.not_outs !== undefined
              ? { not_outs: String(mergedFormatPatch.not_outs) }
              : {}),
            ...(mergedFormatPatch.highest !== undefined
              ? { highest: mergedFormatPatch.highest }
              : {}),
            ...(mergedFormatPatch.avg !== undefined
              ? { avg: String(mergedFormatPatch.avg) }
              : {}),
            ...(mergedFormatPatch.fifties !== undefined
              ? { fifties: String(mergedFormatPatch.fifties) }
              : {}),
            ...(mergedFormatPatch.hundreds !== undefined
              ? { hundreds: String(mergedFormatPatch.hundreds) }
              : {}),
            ...(mergedFormatPatch.strike_rate !== undefined
              ? { strike_rate: String(mergedFormatPatch.strike_rate) }
              : {}),
            ...(mergedFormatPatch.fours !== undefined
              ? { fours: String(mergedFormatPatch.fours) }
              : {}),
            ...(mergedFormatPatch.sixes !== undefined
              ? { sixes: String(mergedFormatPatch.sixes) }
              : {}),
            ...(mergedFormatPatch.wickets !== undefined
              ? { wickets: String(mergedFormatPatch.wickets) }
              : {}),
            ...(mergedFormatPatch.economy !== undefined
              ? { economy: String(mergedFormatPatch.economy) }
              : {}),
            ...(mergedFormatPatch.bowling_avg !== undefined
              ? { bowling_avg: String(mergedFormatPatch.bowling_avg) }
              : {}),
            ...(mergedFormatPatch.best_bowling !== undefined
              ? { best_bowling: mergedFormatPatch.best_bowling }
              : {}),
          },
        };
      });

      const fieldCount = Object.keys(stats).length;
      setStatsUploadNotice(
        `Loaded ${fieldCount} ${targetFormat} stat field(s) from ${notes.join(' + ')}${
          matchedName ? ` (${matchedName})` : ''
        }. Click Save Player to apply.`
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to import stats from Excel/CSV file'
      );
    } finally {
      setImportingSingleStats(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const t20State = formFormatStats.T20;
    const formatStatsInput: Partial<Record<CricketFormat, Record<string, unknown>>> = {};
    for (const fmt of CRICKET_FORMATS) {
      const s = formFormatStats[fmt];
      if (fmt === 'T20' || formatFormStateHasData(s)) {
        formatStatsInput[fmt] = {
          matches: s.matches,
          innings: s.innings,
          runs: s.runs,
          not_outs: s.not_outs,
          highest: s.highest || '0',
          avg: s.avg,
          fifties: s.fifties,
          hundreds: s.hundreds,
          strike_rate: s.strike_rate,
          fours: s.fours,
          sixes: s.sixes,
          wickets: s.wickets,
          economy: s.economy,
          bowling_avg: s.bowling_avg,
          best_bowling: s.best_bowling || '0/0',
        };
      }
    }

    const parsed = playerFormSchema.safeParse({
      league_id: formLeagueId,
      team_id: formTeamIds[0] ?? '',
      team_ids: formTeamIds,
      name: formName,
      full_name: formFullName,
      date_of_birth: formDateOfBirth || null,
      bio: formBio,
      bio_source_title: formBioSourceTitle || null,
      bio_source_url: formBioSourceUrl || null,
      role: formRole,
      nationality: formNationality,
      is_overseas: formOverseas,
      overall_rating: formOverallRating,
      image_url: formImageUrl || null,
      card_image_url: formCardImageUrl || null,
      banner_image_url: formBannerImageUrl || null,
      batting_style: formBattingStyle || null,
      bowling_style: formBowlingStyle || null,
      t20_matches: t20State.matches,
      t20_innings: t20State.innings,
      t20_runs: t20State.runs,
      t20_not_outs: t20State.not_outs,
      t20_highest: t20State.highest || '0',
      t20_avg: t20State.avg,
      t20_50s: t20State.fifties,
      t20_100s: t20State.hundreds,
      t20_strike_rate: t20State.strike_rate,
      t20_4s: t20State.fours,
      t20_6s: t20State.sixes,
      t20_wickets: t20State.wickets,
      t20_economy: t20State.economy,
      t20_bowling_avg: t20State.bowling_avg,
      t20_best_bowling: t20State.best_bowling || '0/0',
      format_stats: formatStatsInput,
      is_active: formActive,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid player details');
      return;
    }

    const validatedTournaments: PlayerTournamentStats[] = [];
    for (const entry of formRecentTournaments) {
      const tInfo = tournamentsById.get(entry.tournament_id);
      const tLabel = tInfo?.name ?? 'Recent Tournament';
      const parsedEntry = playerTournamentEntrySchema.safeParse({
        tournament_id: entry.tournament_id,
        format: entry.format,
        innings: entry.innings,
        runs: entry.runs,
        strike_rate: entry.strike_rate,
        avg: entry.avg,
        fours: entry.fours,
        sixes: entry.sixes,
        fifties: entry.fifties,
        hundreds: entry.hundreds,
        not_outs: entry.not_outs,
        highest: entry.highest || '0',
        wickets: entry.wickets,
        bowling_avg: entry.bowling_avg,
        best_bowling: entry.best_bowling || '0/0',
        economy: entry.economy,
        bowling_strike_rate: entry.bowling_strike_rate,
        performances: entry.performances.map((p) => ({
          tournament_team_id: p.tournament_team_id,
          batting_figure: p.batting_figure,
          bowling_figure: p.bowling_figure,
        })),
      });
      if (!parsedEntry.success) {
        setFormError(
          `${getDisplayCompetitionName(tLabel)} (${getCompetitionDisplayFormat(entry.format, tLabel)}): ${
            parsedEntry.error.issues[0]?.message ?? 'Invalid tournament stats'
          }`
        );
        return;
      }
      validatedTournaments.push({
        ...parsedEntry.data,
        performances: parsedEntry.data.performances,
      });
    }

    const shouldSyncTournaments =
      !editing || hydratedTournamentPlayerId === editing.id;
    const scorecardImageUrls = Object.fromEntries(
      formTeamIds.map((teamId) => [
        teamId,
        formTeamCardImageUrls[teamId]?.trim() || null,
      ])
    );
    const invalidTeamImage = Object.entries(scorecardImageUrls).find(([, imageUrl]) => {
      if (!imageUrl) return false;
      try {
        const parsedUrl = new URL(imageUrl);
        return parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:';
      } catch {
        return true;
      }
    });
    if (invalidTeamImage) {
      setFormError('Enter a valid http or https URL for each team scorecard image.');
      return;
    }

    const teamSeasons: Record<string, number[]> = {};
    for (const teamId of formTeamIds) {
      const seasons = parsePlayerTeamSeasons(formTeamSeasons[teamId] ?? '');
      if (!seasons) {
        const teamLabel = teams.find((team) => team.id === teamId)?.short_code ?? 'team';
        setFormError(
          `Enter valid years for ${teamLabel}, for example 2021-23 or 2023 & 2025.`
        );
        return;
      }
      teamSeasons[teamId] = seasons;
    }

    try {
      await upsertMutation.mutateAsync({
        id: editing?.id,
        ...parsed.data,
        format_stats: parsed.data.format_stats as PlayerFormatStatsMap | undefined,
        scorecard_image_urls: scorecardImageUrls,
        team_seasons: teamSeasons,
        recent_tournaments: shouldSyncTournaments ? validatedTournaments : undefined,
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save player');
    }
  };

  const activeSpreadsheetRows = useMemo(() => {
    if (workbook) {
      return workbook.sheets[selectedSheet] ?? [];
    }
    if (csvRaw.trim()) {
      return parseCsvTextRows(csvRaw);
    }
    return [];
  }, [workbook, selectedSheet, csvRaw]);

  const importPreview = useMemo(() => {
    if (activeSpreadsheetRows.length === 0) {
      return { inserts: [], updates: [], errors: [] };
    }
    return buildSpreadsheetPreview(activeSpreadsheetRows, leagues, teams, players);
  }, [activeSpreadsheetRows, leagues, teams, players]);

  const handleSpreadsheetUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    setImportSuccessMsg(null);
    setParsingFile(true);

    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.sheetNames.length === 0) {
        throw new Error('No worksheets found in this file.');
      }
      setWorkbook(parsed);
      setSelectedSheet(parsed.sheetNames[0]);
      setCsvRaw('');
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Could not read Excel or CSV file.'
      );
    } finally {
      setParsingFile(false);
    }
  };

  const handleImportCommit = async () => {
    setImportError(null);
    setImportSuccessMsg(null);
    const totalChanges = importPreview.inserts.length + importPreview.updates.length;
    if (totalChanges === 0) {
      setImportError('No valid player rows found to import or update.');
      return;
    }

    try {
      const insertsPayload = importPreview.inserts.map(({ label: _label, ...rest }) => rest);
      const updatesPayload = importPreview.updates.map(({ id, patch }) => ({ id, patch }));
      const result = await bulkUpsertMutation.mutateAsync({
        inserts: insertsPayload,
        updates: updatesPayload,
      });
      const parts: string[] = [];
      if (result.inserted > 0) parts.push(`added ${result.inserted} player(s)`);
      if (result.updated > 0) parts.push(`updated ${result.updated} player(s)`);
      setImportSuccessMsg(`Successfully ${parts.join(' and ')} in Supabase.`);
      setWorkbook(null);
      setSelectedSheet('');
      setCsvRaw('');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Excel import failed');
    }
  };

  const handleSort = (field: 'recent' | 'name' | 'role' | 'overall_rating') => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'overall_rating' || field === 'recent' ? false : true);
    }
  };

  const allPageSelected =
    rows.length > 0 && rows.every((p) => selectedIds.has(p.id));
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((p) => selectedIds.has(p.id));

  const toggleSelectOne = (id: string) => {
    setBulkStatusMsg(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectPage = () => {
    setBulkStatusMsg(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const p of rows) next.delete(p.id);
      } else {
        for (const p of rows) next.add(p.id);
      }
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    setBulkStatusMsg(null);
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((p) => p.id)));
    }
  };

  const handleApplyBulkFlags = async () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    const patch: {
      is_active?: boolean;
      is_overseas?: boolean;
      nationality?: string;
      role?: PlayerRole;
      overall_rating?: number | null;
    } = {};
    if (applyActiveEnabled) patch.is_active = applyActiveValue;
    if (applyOverseasEnabled) patch.is_overseas = applyOverseasValue;
    if (applyNationalityEnabled) {
      const trimmedNat = applyNationalityValue.trim();
      if (!trimmedNat) {
        setBulkStatusMsg({
          type: 'err',
          text: 'Select or enter a nationality to apply.',
        });
        return;
      }
      patch.nationality = trimmedNat;
    }
    if (applyRoleEnabled) {
      patch.role = applyRoleValue;
    }
    if (applyOvrEnabled) {
      const trimmedOvr = applyOvrValue.trim();
      if (trimmedOvr === '') {
        patch.overall_rating = null;
      } else {
        const parsed = Number(trimmedOvr);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
          setBulkStatusMsg({
            type: 'err',
            text: 'Enter an OVR rating between 0 and 100 (or leave blank to clear).',
          });
          return;
        }
        patch.overall_rating = Math.round(parsed);
      }
    }
    if (Object.keys(patch).length === 0) {
      setBulkStatusMsg({
        type: 'err',
        text: 'Select at least one action (Active, Overseas, Nationality, Role, or OVR) to apply.',
      });
      return;
    }
    setBulkStatusMsg(null);
    try {
      const res = await bulkFlagsMutation.mutateAsync({ ids, patch });
      const labels: string[] = [];
      if (applyActiveEnabled) labels.push(applyActiveValue ? 'Active' : 'Inactive');
      if (applyOverseasEnabled) labels.push(applyOverseasValue ? 'Overseas' : 'Domestic');
      if (applyNationalityEnabled && patch.nationality) {
        labels.push(`Nationality: ${patch.nationality}`);
      }
      if (applyRoleEnabled && patch.role) {
        labels.push(`Role: ${patch.role}`);
      }
      if (applyOvrEnabled) {
        labels.push(
          patch.overall_rating === null ? 'OVR cleared' : `OVR: ${patch.overall_rating}`
        );
      }
      setBulkStatusMsg({
        type: 'ok',
        text: `Applied ${labels.join(' & ')} to ${res.updated} player${res.updated === 1 ? '' : 's'}.`,
      });
      setSelectedIds(new Set());
    } catch (err) {
      setBulkStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Bulk update failed',
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="apple-card bg-white p-4 space-y-3">
        <div className="flex flex-col gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search player, nationality, or club"
                className="apple-input w-full py-1.5 pl-9 pr-3 text-[11px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <select
                value={leagueFilter}
                onChange={(e) => {
                  setLeagueFilter(e.target.value);
                  setTeamFilter('ALL');
                  setPage(1);
                }}
                className="apple-input w-full min-w-0 px-2 py-1.5 text-[11px] font-semibold"
              >
                <option value="ALL">All Leagues</option>
                <option value="NONE">No League (Global)</option>
                {leagues.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code}
                  </option>
                ))}
              </select>

              <select
                value={teamFilter}
                onChange={(e) => {
                  setTeamFilter(e.target.value);
                  setPage(1);
                }}
                className="apple-input w-full min-w-0 px-2 py-1.5 text-[11px] font-semibold"
              >
                <option value="ALL">All Teams</option>
                <option value="NONE">No Team</option>
                {teamsInFilterLeague.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.short_code}
                  </option>
                ))}
              </select>

              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value as PlayerRole | 'ALL');
                  setPage(1);
                }}
                className="apple-input w-full min-w-0 px-2 py-1.5 text-[11px] font-semibold"
              >
                <option value="ALL">All Roles</option>
                {ROLES_ORDER.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE');
                  setPage(1);
                }}
                className="apple-input w-full min-w-0 px-2 py-1.5 text-[11px] font-semibold"
              >
                <option value="ALL">All Status</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              <select
                value={yearFilter}
                onChange={(e) => {
                  setYearFilter(e.target.value);
                  setMatchTeamFilter('ALL');
                  setPage(1);
                }}
                aria-label="Filter by match year"
                disabled={isMatchActivityLoading}
                className="apple-input w-full min-w-0 px-2 py-1.5 text-[11px] font-semibold disabled:opacity-60"
              >
                <option value="ALL">{isMatchActivityLoading ? 'Loading years…' : 'All Years'}</option>
                {availableMatchYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              <select
                value={matchTeamFilter}
                onChange={(e) => {
                  setMatchTeamFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by team played for"
                disabled={isMatchActivityLoading}
                className="apple-input w-full min-w-0 px-2 py-1.5 text-[11px] font-semibold disabled:opacity-60"
              >
                <option value="ALL">
                  {isMatchActivityLoading
                    ? 'Loading played teams…'
                    : yearFilter !== 'ALL'
                    ? `All Teams (${yearFilter})`
                    : 'All Played Teams'}
                </option>
                {availableMatchTeams.map((teamName) => (
                  <option key={teamName} value={teamName}>
                    {teamName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSelectPage}
              disabled={rows.length === 0}
              className="apple-btn-white px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
            >
              {allPageSelected ? (
                <CheckSquare className="w-4 h-4 text-[#1D1D1F]" />
              ) : (
                <Square className="w-4 h-4 text-[#6E6E73]" />
              )}
              <span>{allPageSelected ? 'Unselect Page' : 'Select Page'}</span>
            </button>
            <button
              type="button"
              onClick={toggleSelectAllFiltered}
              disabled={filtered.length === 0}
              className="apple-btn-white px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
            >
              {allFilteredSelected ? (
                <CheckSquare className="w-4 h-4 text-[#1D1D1F]" />
              ) : (
                <Square className="w-4 h-4 text-[#6E6E73]" />
              )}
              <span>
                {allFilteredSelected
                  ? 'Clear Selection'
                  : `Select All (${filtered.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => exportPlayersToExcel(filtered.length > 0 ? filtered : players)}
              disabled={players.length === 0}
              className="apple-btn-white px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#6E6E73]" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setImportError(null);
                setImportSuccessMsg(null);
                setImportOpen(true);
              }}
              className="apple-btn-secondary px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#1D1D1F]" />
              <span>Upload Excel / CSV</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="apple-btn-primary px-3 py-1.5 text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Player</span>
            </button>
          </div>
        </div>

        {/* Bulk Actions Bar: Selectable Active & Overseas + Apply */}
        {(selectedIds.size > 0 || bulkStatusMsg) && (
          <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {selectedIds.size > 0 ? (
                <>
                  <span className="text-xs font-semibold text-[#1D1D1F] dark:text-white ">
                    {selectedIds.size} selected
                  </span>

                  {/* Active Function Selector */}
                  <div className="inline-flex items-center rounded-lg border border-black/[0.08] dark:border-white/[0.1] overflow-hidden bg-[#F5F5F7] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onClick={() => setApplyActiveEnabled((v) => !v)}
                      aria-pressed={applyActiveEnabled}
                      className={`px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        applyActiveEnabled
                          ? 'bg-[#007AFF] text-white'
                          : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                      }`}
                    >
                      {applyActiveEnabled && <Check className="w-3.5 h-3.5" />}
                      <span>Active</span>
                    </button>
                    {applyActiveEnabled && (
                      <select
                        value={applyActiveValue ? 'true' : 'false'}
                        onChange={(e) => setApplyActiveValue(e.target.value === 'true')}
                        aria-label="Set Active status value"
                        className="bg-white dark:bg-[#1C1C21] text-[#1D1D1F] dark:text-white text-xs font-medium px-2 py-1.5 border-l border-black/[0.08] dark:border-white/[0.1] outline-none cursor-pointer"
                      >
                        <option value="true">Set Active</option>
                        <option value="false">Set Inactive</option>
                      </select>
                    )}
                  </div>

                  {/* Overseas Function Selector */}
                  <div className="inline-flex items-center rounded-lg border border-black/[0.08] dark:border-white/[0.1] overflow-hidden bg-[#F5F5F7] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onClick={() => setApplyOverseasEnabled((v) => !v)}
                      aria-pressed={applyOverseasEnabled}
                      className={`px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        applyOverseasEnabled
                          ? 'bg-[#007AFF] text-white'
                          : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                      }`}
                    >
                      {applyOverseasEnabled && <Check className="w-3.5 h-3.5" />}
                      <span>Overseas</span>
                    </button>
                    {applyOverseasEnabled && (
                      <select
                        value={applyOverseasValue ? 'true' : 'false'}
                        onChange={(e) => setApplyOverseasValue(e.target.value === 'true')}
                        aria-label="Set Overseas flag value"
                        className="bg-white dark:bg-[#1C1C21] text-[#1D1D1F] dark:text-white text-xs font-medium px-2 py-1.5 border-l border-black/[0.08] dark:border-white/[0.1] outline-none cursor-pointer"
                      >
                        <option value="true">Set Overseas</option>
                        <option value="false">Set Domestic</option>
                      </select>
                    )}
                  </div>

                  {/* Nationality Function Selector */}
                  <div className="inline-flex items-center rounded-lg border border-black/[0.08] dark:border-white/[0.1] overflow-hidden bg-[#F5F5F7] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onClick={() => setApplyNationalityEnabled((v) => !v)}
                      aria-pressed={applyNationalityEnabled}
                      className={`px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        applyNationalityEnabled
                          ? 'bg-[#007AFF] text-white'
                          : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                      }`}
                    >
                      {applyNationalityEnabled && <Check className="w-3.5 h-3.5" />}
                      <span>Nationality</span>
                    </button>
                    {applyNationalityEnabled &&
                      (applyNationalityCustom ? (
                        <div className="inline-flex items-center bg-white dark:bg-[#1C1C21] border-l border-black/[0.08] dark:border-white/[0.1]">
                          <input
                            type="text"
                            value={applyNationalityValue}
                            onChange={(e) => setApplyNationalityValue(e.target.value)}
                            placeholder="Enter nationality"
                            aria-label="Enter custom nationality value"
                            className="bg-transparent text-[#1D1D1F] dark:text-white text-xs font-medium px-2 py-1.5 w-32 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setApplyNationalityCustom(false);
                              setApplyNationalityValue('');
                            }}
                            className="px-2 py-1.5 text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-white border-l border-black/[0.08] dark:border-white/[0.1] cursor-pointer"
                            title="Choose from list"
                          >
                            List
                          </button>
                        </div>
                      ) : (
                        <select
                          value={applyNationalityValue}
                          onChange={(e) => {
                            if (e.target.value === '__custom__') {
                              setApplyNationalityCustom(true);
                              setApplyNationalityValue('');
                            } else {
                              setApplyNationalityValue(e.target.value);
                            }
                          }}
                          aria-label="Set Nationality value"
                          className="bg-white dark:bg-[#1C1C21] text-[#1D1D1F] dark:text-white text-xs font-medium px-2 py-1.5 border-l border-black/[0.08] dark:border-white/[0.1] outline-none cursor-pointer max-w-[160px]"
                        >
                          <option value="">Select…</option>
                          {nationalityOptions.map((nat) => (
                            <option key={nat} value={nat}>
                              {nat}
                            </option>
                          ))}
                          <option value="__custom__">Custom…</option>
                        </select>
                      ))}
                  </div>

                  {/* Role Function Selector */}
                  <div className="inline-flex items-center rounded-lg border border-black/[0.08] dark:border-white/[0.1] overflow-hidden bg-[#F5F5F7] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onClick={() => setApplyRoleEnabled((v) => !v)}
                      aria-pressed={applyRoleEnabled}
                      className={`px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        applyRoleEnabled
                          ? 'bg-[#007AFF] text-white'
                          : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                      }`}
                    >
                      {applyRoleEnabled && <Check className="w-3.5 h-3.5" />}
                      <span>Role</span>
                    </button>
                    {applyRoleEnabled && (
                      <select
                        value={applyRoleValue}
                        onChange={(e) => setApplyRoleValue(e.target.value as PlayerRole)}
                        aria-label="Set Role value"
                        className="bg-white dark:bg-[#1C1C21] text-[#1D1D1F] dark:text-white text-xs font-medium px-2 py-1.5 border-l border-black/[0.08] dark:border-white/[0.1] outline-none cursor-pointer"
                      >
                        {ROLES_ORDER.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* OVR Function Selector */}
                  <div className="inline-flex items-center rounded-lg border border-black/[0.08] dark:border-white/[0.1] overflow-hidden bg-[#F5F5F7] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onClick={() => setApplyOvrEnabled((v) => !v)}
                      aria-pressed={applyOvrEnabled}
                      className={`px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        applyOvrEnabled
                          ? 'bg-[#007AFF] text-white'
                          : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                      }`}
                    >
                      {applyOvrEnabled && <Check className="w-3.5 h-3.5" />}
                      <span>OVR</span>
                    </button>
                    {applyOvrEnabled && (
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        value={applyOvrValue}
                        onChange={(e) => setApplyOvrValue(e.target.value)}
                        placeholder="0–100"
                        aria-label="Set OVR value"
                        title="Enter 0–100 or leave blank to clear"
                        className="bg-white dark:bg-[#1C1C21] text-[#1D1D1F] dark:text-white text-xs font-medium px-2 py-1.5 w-20 border-l border-black/[0.08] dark:border-white/[0.1] outline-none "
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleApplyBulkFlags}
                    disabled={
                      bulkFlagsMutation.isPending ||
                      (!applyActiveEnabled &&
                        !applyOverseasEnabled &&
                        !applyNationalityEnabled &&
                        !applyRoleEnabled &&
                        !applyOvrEnabled)
                    }
                    className="apple-btn-primary px-3.5 py-1.5 text-xs disabled:opacity-50"
                  >
                    {bulkFlagsMutation.isPending ? 'Applying…' : 'Apply'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds(new Set());
                      setBulkStatusMsg(null);
                    }}
                    className="apple-btn-white px-2.5 py-1.5 text-xs"
                  >
                    Clear
                  </button>
                </>
              ) : null}

              {bulkStatusMsg && (
                <span
                  className={`text-xs font-medium ${
                    bulkStatusMsg.type === 'ok'
                      ? 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                      : 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                  }`}
                >
                  {bulkStatusMsg.text}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="apple-card bg-white h-72" />
      ) : isError ? (
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-4 text-xs font-medium text-[#1D1D1F]">
          {error instanceof Error ? error.message : 'Failed to load players'}
        </div>
      ) : (
        <div className="apple-card bg-white overflow-hidden">
          <div className="sm:hidden">
            <div className="flex items-center gap-2 border-b border-black/[0.06] bg-[#FAFAFC] px-3 py-2 text-xs text-[#6E6E73]">
              <input
                type="checkbox"
                checked={allPageSelected}
                onChange={toggleSelectPage}
                aria-label="Select all players on current page"
                className="h-3.5 w-3.5 rounded accent-[#007AFF] cursor-pointer"
              />
              <span>Select all on this page</span>
            </div>
            {rows.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#6E6E73]">
                No players match your filters.
              </p>
            ) : (
              rows.map((player) => {
                const isSelected = selectedIds.has(player.id);
                const assignedTeams =
                  player.teams && player.teams.length > 0
                    ? player.teams
                    : player.team
                    ? [player.team]
                    : [];
                const teamCodes =
                  assignedTeams.length > 0
                    ? assignedTeams.map((team) => team.short_code).join(', ')
                    : 'Free Agent';
                const snap = getPlayerActivitySnapshot(player.id);
                const lastMatchDate = snap.date
                  ? new Date(`${snap.date}T00:00:00`).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                  : '—';
                const teamObj = snap.team
                  ? teams.find((team) => team.name.toLowerCase() === snap.team.toLowerCase())
                  : undefined;
                const teamLabel = teamObj?.short_code || snap.team;

                return (
                  <article
                    key={player.id}
                    className={`space-y-3 border-b border-black/[0.05] p-3 ${
                      isSelected ? 'bg-[#007AFF]/[0.07]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOne(player.id)}
                        aria-label={`Select ${player.name}`}
                        className="h-3.5 w-3.5 shrink-0 rounded accent-[#007AFF] cursor-pointer"
                      />
                      <PlayerAvatar
                        name={player.name}
                        imageUrl={player.image_url}
                        accentHex={player.team?.color_hex ?? '#007AFF'}
                        size="sm"
                        fallbackToPlayerPlaceholder
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[#1D1D1F]">
                          {player.name}
                        </p>
                        {(player.batting_style || player.bowling_style) && (
                          <p className="truncate text-[10px] text-[#86868B]">
                            {[player.batting_style, player.bowling_style]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      <RoleBadge role={player.role} size="sm" />
                    </div>

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 pl-6 text-xs">
                      <div className="min-w-0">
                        <dt className="text-[10px] text-[#86868B]">League / Club</dt>
                        <dd className="mt-0.5 truncate text-[#1D1D1F]">
                          {player.league?.code ?? 'All'} · {teamCodes}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] text-[#86868B]">Nationality</dt>
                        <dd className="mt-0.5 flex items-center gap-1 text-[#1D1D1F]">
                          <NationalityFlag nationality={player.nationality} size="sm" />
                          <span className="truncate">{player.nationality}</span>
                          {player.is_overseas && <span className="shrink-0 text-[10px]">OS</span>}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-[#86868B]">Overall rating</dt>
                        <dd className="mt-0.5 text-[#1D1D1F]">
                          {player.overall_rating ?? '—'}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] text-[#86868B]">Last match</dt>
                        <dd className="mt-0.5 text-[#1D1D1F]">
                          {lastMatchDate}
                          {teamLabel && (
                            <span className="ml-1 text-[10px] text-[#6E6E73]">
                              {teamLabel}
                            </span>
                          )}
                        </dd>
                      </div>
                    </dl>

                    <div className="flex items-center justify-between border-t border-black/[0.05] pt-2 pl-6">
                      <button
                        type="button"
                        onClick={() =>
                          toggleActiveMutation.mutate({
                            id: player.id,
                            is_active: !player.is_active,
                          })
                        }
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          player.is_active
                            ? 'bg-[#E8F8EE] text-[#1D1D1F] hover:bg-[#D4F3DF]'
                            : 'bg-[#FEECEE] text-[#1D1D1F] hover:bg-[#FDD8DD]'
                        }`}
                      >
                        {player.is_active ? 'Active' : 'Inactive'}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setStatsPlayer(player)}
                          className="apple-btn-white px-2.5 py-1 text-[11px]"
                        >
                          Stats
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(player)}
                          className="inline-flex rounded-lg p-2 text-[#6E6E73] hover:bg-[#EEF5FF] hover:text-[#1D1D1F]"
                          aria-label={`Edit ${player.name}`}
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(player)}
                          className="inline-flex rounded-lg p-2 text-[#6E6E73] hover:bg-[#FEECEE] hover:text-[#1D1D1F]"
                          aria-label={`Delete ${player.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] bg-[#FAFAFC] text-xs font-medium text-[#6E6E73]">
                  <th className="pl-3 pr-1 py-2 w-9">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectPage}
                      aria-label="Select all players on current page"
                      className="w-3.5 h-3.5 rounded accent-[#007AFF] cursor-pointer"
                    />
                  </th>
                  <th className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#1D1D1F]"
                    >
                      Player <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">League / Club</th>
                  <th className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSort('role')}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#1D1D1F]"
                    >
                      Role <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">Nationality</th>
                  <th className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSort('overall_rating')}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#1D1D1F]"
                    >
                      OVR <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSort('recent')}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#1D1D1F] whitespace-nowrap"
                    >
                      Last Match <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] text-xs text-[#1D1D1F]">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-6 text-center text-[#6E6E73]">
                      No players match your filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((player) => {
                    const isSelected = selectedIds.has(player.id);
                    return (
                    <tr
                      key={player.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-[#007AFF]/[0.07] dark:bg-[#007AFF]/[0.14]'
                          : 'hover:bg-[#F5F5F7]/70'
                      }`}
                    >
                      <td className="pl-3 pr-1 py-2 w-9">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(player.id)}
                          aria-label={`Select ${player.name}`}
                          className="w-3.5 h-3.5 rounded accent-[#007AFF] cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <PlayerAvatar
                            name={player.name}
                            imageUrl={player.image_url}
                            accentHex={player.team?.color_hex ?? '#007AFF'}
                            size="sm"
                            fallbackToPlayerPlaceholder
                          />
                          <div>
                            <div className="font-medium">{player.name}</div>
                            {(player.batting_style || player.bowling_style) && (
                              <div className="text-[11px] text-[#86868B]">
                                {[player.batting_style, player.bowling_style]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 font-normal text-[#6E6E73]">
                        {(() => {
                          const assignedTeams =
                            player.teams && player.teams.length > 0
                              ? player.teams
                              : player.team
                              ? [player.team]
                              : [];
                          const teamCodes =
                            assignedTeams.length > 0
                              ? assignedTeams.map((t) => t.short_code).join(', ')
                              : 'Free Agent';
                          return `${player.league?.code ?? 'All'} · ${teamCodes}`;
                        })()}
                      </td>
                      <td className="px-3 py-2">
                        <RoleBadge role={player.role} size="sm" />
                      </td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1.5">
                          <NationalityFlag nationality={player.nationality} size="sm" />
                          <span>{player.nationality}</span>
                        </span>
                        {player.is_overseas && (
                          <span className="ml-1.5 text-[11px] font-medium text-[#1D1D1F]">
                            · OS
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center justify-center min-w-[28px] px-1.5 py-0.5 rounded-md bg-[#F5F5F7] text-[#1D1D1F] text-xs font-medium ">
                          {player.overall_rating !== null && player.overall_rating !== undefined
                            ? player.overall_rating
                            : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[#6E6E73] ">
                        {(() => {
                          const snap = getPlayerActivitySnapshot(player.id);
                          if (!snap.date) return '—';
                          const dateStr = new Date(`${snap.date}T00:00:00`).toLocaleDateString(
                            'en-GB',
                            { day: 'numeric', month: 'short', year: 'numeric' }
                          );
                          const teamObj = snap.team
                            ? teams.find(
                                (t) => t.name.toLowerCase() === snap.team.toLowerCase()
                              )
                            : undefined;
                          const teamLabel = teamObj?.short_code || snap.team;
                          return (
                            <div className="flex flex-col leading-tight">
                              <span className="text-[#1D1D1F]">{dateStr}</span>
                              {teamLabel && (
                                <span className="text-[10px] text-[#6E6E73]">{teamLabel}</span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            toggleActiveMutation.mutate({
                              id: player.id,
                              is_active: !player.is_active,
                            })
                          }
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                            player.is_active
                              ? 'bg-[#E8F8EE] text-[#1D1D1F] hover:bg-[#D4F3DF]'
                              : 'bg-[#FEECEE] text-[#1D1D1F] hover:bg-[#FDD8DD]'
                          }`}
                        >
                          {player.is_active ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setStatsPlayer(player)}
                          className="apple-btn-white px-2.5 py-1 text-[11px] inline-flex"
                        >
                          Stats
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(player)}
                          className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#EEF5FF] inline-flex transition-colors"
                          aria-label={`Edit ${player.name}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(player)}
                          className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#FEECEE] inline-flex transition-colors"
                          aria-label={`Delete ${player.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-black/[0.06] bg-[#FAFAFC] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-normal text-[#6E6E73]">
            <span className="">
              Page {safePage} of {totalPages} ({filtered.length} total)
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="apple-btn-white px-3 py-1 text-xs"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="apple-btn-white px-3 py-1 text-xs"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Player Page */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F5F5F3] p-4 dark:bg-[#111312] sm:p-8">
          <div className="apple-card mx-auto w-full max-w-5xl bg-white p-3 sm:p-6 dark:bg-[#1C1C21]">
            <div className="flex items-center justify-between gap-2 border-b border-black/[0.08] pb-2 sm:pb-3.5 mb-3 sm:mb-4">
              <h3 className="min-w-0 font-display text-base sm:text-lg text-[#1D1D1F]">
                {editing ? `Edit Player (${editing.name})` : 'Create Player'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Back to Players"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-[#6E6E73] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06] sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="sm:hidden">Back</span>
                <span className="hidden sm:inline">Back to Players</span>
              </button>
            </div>

            <div className="mb-3 space-y-2 rounded-xl border border-black/[0.08] p-3 sm:mb-4">
              <p className="text-xs text-[#6E6E73]">
                Search English Wikipedia and select the correct player article to import.
                Available imported values update matching fields and team years.
              </p>
              <div className="flex gap-2">
                <input
                  type="search"
                  value={wikipediaSearchQuery}
                  onChange={(event) => {
                    wikipediaSearchRequestId.current += 1;
                    setWikipediaSearchQuery(event.target.value);
                    setWikipediaSearchLoading(false);
                    setWikipediaSearchResults([]);
                    setWikipediaSelectedTitle('');
                    setWikipediaImportNotice(null);
                  }}
                  placeholder="Search Wikipedia articles"
                  aria-label="Search English Wikipedia"
                  className="apple-input min-w-0 flex-1 px-3 py-2 text-sm"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void searchWikipedia();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    void searchWikipedia();
                  }}
                  disabled={wikipediaSearchLoading}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-black/10 px-3 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-black/[0.03] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  {wikipediaSearchLoading ? 'Searching…' : 'Search'}
                </button>
              </div>
              {wikipediaSearchResults.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Wikipedia search results"
                  className="max-h-48 overflow-y-auto rounded-lg border border-black/[0.08]"
                >
                  {wikipediaSearchResults.map((result) => {
                    const isSelected = wikipediaSelectedTitle === result.title;
                    return (
                      <button
                        key={result.title}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setWikipediaSelectedTitle(result.title);
                          setWikipediaImportNotice(null);
                        }}
                        className={`block w-full border-b border-black/[0.05] px-3 py-2 text-left text-sm last:border-b-0 ${
                          isSelected
                            ? 'bg-black/[0.05] font-semibold text-[#1D1D1F]'
                            : 'text-[#3A3A3C] hover:bg-black/[0.03]'
                        }`}
                      >
                        {result.title}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#6E6E73]">
                  Imports bio, full name, date of birth, role, batting and bowling styles,
                  nationality, and team years for matching teams across all leagues.
                </p>
                <button
                  type="button"
                  onClick={() => void importWikipediaPlayerInfo()}
                  disabled={!wikipediaSelectedTitle || wikipediaImportLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-black/[0.03] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {wikipediaImportLoading ? 'Importing…' : 'Import selected article'}
                </button>
              </div>
              {wikipediaImportNotice && (
                <p
                  role={wikipediaImportNotice.type === 'error' ? 'alert' : 'status'}
                  className={`text-xs ${
                    wikipediaImportNotice.type === 'error'
                      ? 'text-red-600'
                      : 'text-[#6E6E73]'
                  }`}
                >
                  {wikipediaImportNotice.text}
                </p>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    League (Optional)
                  </label>
                  <InlineSearchSelect
                    id="player-league"
                    value={formLeagueId}
                    options={[
                      { value: '', label: 'No League — Global (Optional)' },
                      ...leagues.map((league) => ({
                        value: league.id,
                        label: `${league.code} — ${league.name}`,
                      })),
                    ]}
                    placeholder="Search leagues"
                    onSelect={handleLeagueChangeInModal}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-medium text-[#6E6E73]">
                      Teams (Assign 1 or More)
                    </label>
                    {selectedFormTeams.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormTeamIds([]);
                          setFormTeamCardImageUrls({});
                          setFormTeamSeasons({});
                        }}
                        className="text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                      >
                        Clear ({selectedFormTeams.length})
                      </button>
                    )}
                  </div>
                  <InlineSearchSelect
                    id="player-team"
                    value=""
                    options={availableTeamsForPicker.map((team) => ({
                      value: team.id,
                      label: `${team.short_code} — ${team.name}${
                        team.league?.code
                          ? ` (${getDisplayCompetitionName(team.league.code)})`
                          : ''
                      }`,
                    }))}
                    placeholder={
                      selectedFormTeams.length === 0
                        ? 'Select team(s) (Optional)'
                        : 'Add another team'
                    }
                    onSelect={handleAddTeam}
                  />
                  {selectedFormTeams.length > 0 && (
                    <div className="space-y-1.5 mt-2">
                      {selectedFormTeams.map((t) => (
                        <div
                          key={t.id}
                          className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(180px,1fr)_auto] items-center gap-2 rounded-lg border border-black/[0.08] bg-[#F5F5F7] px-2 py-1.5"
                        >
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1D1D1F]">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: t.color_hex }}
                              aria-hidden="true"
                            />
                            {t.short_code}
                            {t.league?.code
                              ? ` · ${getDisplayCompetitionName(t.league.code)}`
                              : ''}
                          </span>
                          <input
                            type="text"
                            value={formTeamSeasons[t.id] ?? ''}
                            onChange={(event) =>
                              setFormTeamSeasons((prev) => ({
                                ...prev,
                                [t.id]: event.target.value,
                              }))
                            }
                            placeholder="Years (e.g. 2021-23, 2025)"
                            aria-label={`${t.name} seasons`}
                            className="apple-input min-w-0 px-2 py-1 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveTeam(t.id)}
                            aria-label={`Remove ${t.name}`}
                            className="text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Player Name</label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Jasprit Bumrah"
                    className="apple-input w-full px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Full Name</label>
                  <input
                    type="text"
                    value={formFullName}
                    onChange={(e) => setFormFullName(e.target.value)}
                    placeholder="Jasprit Jasbirsingh Bumrah"
                    className="apple-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label
                    htmlFor="player-date-of-birth"
                    className="block text-xs font-medium text-[#6E6E73] mb-1"
                  >
                    Date of Birth
                  </label>
                  <input
                    id="player-date-of-birth"
                    type="date"
                    value={formDateOfBirth}
                    onChange={(e) => setFormDateOfBirth(e.target.value)}
                    className="apple-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Overall Rating (0–100)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={formOverallRating}
                    onChange={(e) => setFormOverallRating(e.target.value)}
                    placeholder="e.g. 98"
                    className="apple-input w-full px-3 py-2 text-sm font-display font-bold "
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="player-bio"
                  className="block text-xs font-medium text-[#6E6E73] mb-1"
                >
                  Bio
                </label>
                <textarea
                  id="player-bio"
                  value={formBio}
                  onChange={(e) => {
                    setFormBio(e.target.value);
                  }}
                  maxLength={2000}
                  rows={4}
                  placeholder="Add a short player biography"
                  className="apple-input w-full resize-y px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Role</label>
                  <select
                    value={formRole}
                    onChange={(e) => {
                      setFormRole(e.target.value as PlayerRole);
                    }}
                    className="apple-input w-full px-3 py-2 text-xs font-semibold"
                  >
                    {ROLES_ORDER.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-medium text-[#6E6E73] inline-flex items-center gap-1.5">
                      <span>Nationality</span>
                      <NationalityFlag nationality={formNationality} size="sm" />
                    </label>
                    {formNationality.trim() && (
                      <label className="text-[11px] font-semibold text-[#1D1D1F] hover:text-[#1D1D1F] inline-flex items-center gap-1 cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>{uploadingFlag ? 'Uploading' : 'Upload Flag'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleInlineFlagUpload}
                          disabled={uploadingFlag}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                  {customNationalityMode ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={formNationality}
                        onChange={(e) => setFormNationality(e.target.value)}
                        placeholder="Enter nationality"
                        className="apple-input flex-1 px-3 py-2 text-sm"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setCustomNationalityMode(false);
                          setFormNationality('');
                        }}
                        className="apple-btn-secondary px-2.5 py-2 text-xs shrink-0"
                      >
                        List
                      </button>
                    </div>
                  ) : (
                    <InlineSearchSelect
                      id="player-nationality"
                      value={formNationality}
                      options={[
                        ...nationalityOptions.map((nationality) => ({
                          value: nationality,
                          label: nationality,
                        })),
                        { value: '__CUSTOM__', label: 'Other (Custom)' },
                      ]}
                      placeholder="Select Nationality"
                      required
                      onSelect={(value) => {
                        if (value === '__CUSTOM__') {
                          setCustomNationalityMode(true);
                          setFormNationality('');
                        } else {
                          setFormNationality(value);
                        }
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Batting & Bowling Style Dropdowns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Batting Style
                  </label>
                  <InlineSearchSelect
                    id="player-batting-style"
                    value={formBattingStyle}
                    options={BATTING_STYLES.map((style) => ({
                      value: style,
                      label: style,
                    }))}
                    placeholder="Select Batting Style"
                    onSelect={setFormBattingStyle}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Bowling Style
                  </label>
                  <InlineSearchSelect
                    id="player-bowling-style"
                    value={formBowlingStyle}
                    options={BOWLING_STYLES.map((style) => ({
                      value: style,
                      label: style,
                    }))}
                    placeholder="Select Bowling Style"
                    onSelect={setFormBowlingStyle}
                  />
                </div>
              </div>

              {/* Multi-Format Career Stats */}
              <div className="apple-surface p-3 sm:p-4 space-y-2 sm:space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CRICKET_FORMATS.map((fmt) => {
                      const isActive = activeStatFormat === fmt;
                      const hasData =
                        formatFormStateHasData(formFormatStats[fmt]) ||
                        formRecentTournaments.some((t) => t.format === fmt);
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            setActiveStatFormat(fmt);
                            setSelectedTournamentToAdd('');
                            setStatsUploadNotice(null);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#1D1D1F] text-white shadow-xs'
                              : 'bg-white text-[#6E6E73] hover:text-[#1D1D1F] border border-black/[0.08]'
                          }`}
                        >
                          <span>{fmt}</span>
                          {hasData && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isActive ? 'bg-[#34C759]' : 'bg-[#007AFF]'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {formatFormStateHasData(formFormatStats[activeStatFormat]) && (
                      <button
                        type="button"
                        onClick={clearActiveFormatStats}
                        className="apple-btn-white px-2.5 py-1 text-[11px] text-[#6E6E73] hover:text-[#1D1D1F]"
                      >
                        Clear {activeStatFormat}
                      </button>
                    )}
                    <label className="apple-btn-white px-2.5 py-1 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#1D1D1F]" />
                      <span>
                        {importingSingleStats
                          ? 'Reading'
                          : `Import ${activeStatFormat} Stats (Excel / CSV)`}
                      </span>
                      <input
                        type="file"
                        multiple
                        accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                        onChange={handleSinglePlayerStatsExcel}
                        disabled={importingSingleStats}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                {statsUploadNotice && (
                  <div className="rounded-xl bg-[#E8F8EE] border border-[#28A745]/20 px-3 py-2 text-[11px] font-medium text-[#1D1D1F]">
                    {statsUploadNotice}
                  </div>
                )}
                {(() => {
                  const activeStats = formFormatStats[activeStatFormat];
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          Innings
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={activeStats.innings}
                          onChange={(e) => updateActiveFormatField('innings', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          Runs
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={activeStats.runs}
                          onChange={(e) => updateActiveFormatField('runs', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          Not Outs
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={activeStats.not_outs}
                          onChange={(e) => updateActiveFormatField('not_outs', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          Highest
                        </label>
                        <input
                          type="text"
                          value={activeStats.highest}
                          onChange={(e) => updateActiveFormatField('highest', e.target.value)}
                          placeholder="113*"
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          Avg
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={activeStats.avg}
                          onChange={(e) => updateActiveFormatField('avg', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          50s
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={activeStats.fifties}
                          onChange={(e) => updateActiveFormatField('fifties', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          100s
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={activeStats.hundreds}
                          onChange={(e) => updateActiveFormatField('hundreds', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          Strike Rate
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={activeStats.strike_rate}
                          onChange={(e) => updateActiveFormatField('strike_rate', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          4s
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={activeStats.fours}
                          onChange={(e) => updateActiveFormatField('fours', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          6s
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={activeStats.sixes}
                          onChange={(e) => updateActiveFormatField('sixes', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          Wickets
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={activeStats.wickets}
                          onChange={(e) => updateActiveFormatField('wickets', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          Economy
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={activeStats.economy}
                          onChange={(e) => updateActiveFormatField('economy', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          Bowling Avg
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={activeStats.bowling_avg}
                          onChange={(e) => updateActiveFormatField('bowling_avg', e.target.value)}
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                          Best Bowling
                        </label>
                        <input
                          type="text"
                          value={activeStats.best_bowling}
                          onChange={(e) => updateActiveFormatField('best_bowling', e.target.value)}
                          placeholder="5/14"
                          className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display "
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Recent Tournaments by Format */}
              <div className="apple-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-2.5">
                  <div className="flex items-center gap-2">
                    <Award className="w-3.5 h-3.5 text-[#1D1D1F]" />
                    <span className="text-xs font-medium text-[#1D1D1F]">
                      Recent Tournaments ({activeStatFormat})
                    </span>
                    <span className="text-[10px] text-[#6E6E73] ">
                      ({activeFormatTournaments.length})
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      value={selectedTournamentToAdd}
                      onChange={(e) => setSelectedTournamentToAdd(e.target.value)}
                      className="apple-input bg-white px-2.5 py-1 text-[11px] font-medium max-w-[220px]"
                    >
                      <option value="">
                        {availableTournamentsForActiveFormat.length === 0
                          ? `No ${activeStatFormat} tournaments left`
                          : `Select ${activeStatFormat} tournament`}
                      </option>
                      {availableTournamentsForActiveFormat.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.season ? ` (${t.season})` : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedTournamentToAdd}
                      onClick={() => handleAddRecentTournament(selectedTournamentToAdd)}
                      className="apple-btn-primary px-2.5 py-1 text-[11px] inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>

                {modalOpen && editing && loadingEditingPlayerTournaments && hydratedTournamentPlayerId !== editing.id ? (
                  <div className="text-[11px] text-[#6E6E73] py-2">
                    Loading saved tournaments
                  </div>
                ) : activeFormatTournaments.length === 0 ? (
                  <div className="text-[11px] text-[#6E6E73]">
                    {tournaments.some((t) => t.format === activeStatFormat && t.is_active)
                      ? `Select a ${activeStatFormat} tournament above and click Add to log stats & vs-team figures.`
                      : `No ${activeStatFormat} tournaments created yet. Create them under Admin → Tournaments.`}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeFormatTournaments.map((entry) => {
                      const tMeta = tournamentsById.get(entry.tournament_id);
                      const tournamentTeams = tMeta?.teams ?? [];
                      return (
                        <div
                          key={entry.tournament_id}
                          className="rounded-xl border border-black/[0.08] bg-white p-3 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] pb-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-medium text-[#1D1D1F] truncate">
                                {getDisplayCompetitionName(tMeta?.name ?? 'Tournament')}
                              </span>
                              {tMeta?.season && (
                                <span className="text-[10px] text-[#6E6E73] ">
                                  {tMeta.season}
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-[#EEF5FF] text-[#1D1D1F] text-[10px] font-medium">
                                {getCompetitionDisplayFormat(entry.format, tMeta?.name)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveRecentTournament(entry.tournament_id)}
                              className="text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>

                          {/* Tournament Totals Grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Innings
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={entry.innings}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'innings',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Runs
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={entry.runs}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'runs',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Strike Rate
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={entry.strike_rate}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'strike_rate',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Avg
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={entry.avg}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'avg',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                4s
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={entry.fours}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'fours',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                6s
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={entry.sixes}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'sixes',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                50s / 100s
                              </label>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  value={entry.fifties}
                                  onChange={(e) =>
                                    updateRecentTournamentField(
                                      entry.tournament_id,
                                      'fifties',
                                      e.target.value
                                    )
                                  }
                                  placeholder="50s"
                                  aria-label="50s"
                                  className="apple-input w-full px-2 py-1 text-xs "
                                />
                                <span className="text-[10px] text-[#86868B]">/</span>
                                <input
                                  type="number"
                                  min="0"
                                  value={entry.hundreds}
                                  onChange={(e) =>
                                    updateRecentTournamentField(
                                      entry.tournament_id,
                                      'hundreds',
                                      e.target.value
                                    )
                                  }
                                  placeholder="100s"
                                  aria-label="100s"
                                  className="apple-input w-full px-2 py-1 text-xs "
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Not Outs
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={entry.not_outs}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'not_outs',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Highest (with balls)
                              </label>
                              <input
                                type="text"
                                value={entry.highest}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'highest',
                                    e.target.value
                                  )
                                }
                                placeholder="143(56)"
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Wickets
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={entry.wickets}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'wickets',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Bowl Avg
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={entry.bowling_avg}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'bowling_avg',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Best Bowling
                              </label>
                              <input
                                type="text"
                                value={entry.best_bowling}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'best_bowling',
                                    e.target.value
                                  )
                                }
                                placeholder="4/17"
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Economy
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={entry.economy}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'economy',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#6E6E73] mb-0.5">
                                Bowl Strike Rate
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={entry.bowling_strike_rate}
                                onChange={(e) =>
                                  updateRecentTournamentField(
                                    entry.tournament_id,
                                    'bowling_strike_rate',
                                    e.target.value
                                  )
                                }
                                className="apple-input w-full px-2 py-1 text-xs "
                              />
                            </div>
                          </div>

                          {/* Match Figures vs Tournament Teams */}
                          <div className="border-t border-black/[0.06] pt-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-[11px] font-medium text-[#1D1D1F]">
                                  Runs / Bowling Figures vs Teams
                                </div>
                                <div className="text-[10px] text-[#86868B]">
                                  e.g. Batting: 42(30), 143(56), 0(5) · Bowling: 4/17, 0/26, 0/39
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={tournamentTeams.length === 0}
                                onClick={() => handleAddTournamentPerformance(entry.tournament_id)}
                                className="apple-btn-white px-2.5 py-1 text-[10px] inline-flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3 text-[#1D1D1F]" />
                                <span>Add Team Figure</span>
                              </button>
                            </div>

                            {tournamentTeams.length === 0 ? (
                              <div className="text-[10px] text-[#1D1D1F]">
                                No teams created under {tMeta?.short_code ?? 'this tournament'} yet. Add teams in Admin → Tournaments first.
                              </div>
                            ) : entry.performances.length === 0 ? (
                              <div className="text-[10px] text-[#86868B]">
                                No team figures added yet.
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {entry.performances.map((perf) => (
                                  <div
                                    key={perf.localKey}
                                    className="grid grid-cols-12 gap-1.5 items-center"
                                  >
                                    <div className="col-span-5">
                                      <select
                                        value={perf.tournament_team_id}
                                        onChange={(e) =>
                                          updateTournamentPerformance(
                                            entry.tournament_id,
                                            perf.localKey,
                                            'tournament_team_id',
                                            e.target.value
                                          )
                                        }
                                        className="apple-input w-full px-2 py-1 text-[11px] font-medium"
                                      >
                                        <option value="">Select Team</option>
                                        {tournamentTeams.map((tm) => (
                                          <option key={tm.id} value={tm.id}>
                                            {tm.short_code} — {tm.name}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div className="col-span-3">
                                      <input
                                        type="text"
                                        value={perf.batting_figure}
                                        onChange={(e) =>
                                          updateTournamentPerformance(
                                            entry.tournament_id,
                                            perf.localKey,
                                            'batting_figure',
                                            e.target.value
                                          )
                                        }
                                        placeholder="42(30)"
                                        className="apple-input w-full px-2 py-1 text-[11px] "
                                      />
                                    </div>
                                    <div className="col-span-3">
                                      <input
                                        type="text"
                                        value={perf.bowling_figure}
                                        onChange={(e) =>
                                          updateTournamentPerformance(
                                            entry.tournament_id,
                                            perf.localKey,
                                            'bowling_figure',
                                            e.target.value
                                          )
                                        }
                                        placeholder="4/17"
                                        className="apple-input w-full px-2 py-1 text-[11px] "
                                      />
                                    </div>
                                    <div className="col-span-1 flex justify-end">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRemoveTournamentPerformance(
                                            entry.tournament_id,
                                            perf.localKey
                                          )
                                        }
                                        aria-label="Remove team figure"
                                        className="p-1 text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Supabase Storage Image Uploads (Avatar, Card Image, and Banner) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                <div className="apple-surface p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-[#1D1D1F] block">
                        Player Image (Hero)
                      </span>
                      <span className="text-[10px] text-[#6E6E73]">
                        Uploaded unchanged without cropping. Displayed in the player hero.
                      </span>
                    </div>
                    <PlayerAvatar
                      name={formName || 'XI'}
                      imageUrl={formImageUrl}
                      size="sm"
                      fallbackToPlayerPlaceholder
                    />
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="apple-btn-white px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingImage ? 'Uploading' : 'Upload Player Image'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleImageFile}
                        disabled={uploadingImage}
                        aria-label="Upload player hero image without cropping"
                        className="hidden"
                      />
                    </label>
                    {formImageUrl && (
                      <button
                        type="button"
                        onClick={() => setFormImageUrl('')}
                        className="text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] px-1.5 py-1"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={formImageUrl}
                    onChange={(e) => setFormImageUrl(e.target.value)}
                    placeholder="Or paste https:// image URL"
                    className="apple-input bg-white w-full px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="apple-surface p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-[#1D1D1F] block">
                        Card Image (Optional)
                      </span>
                      <span className="text-[10px] text-[#6E6E73]">
                        Used on player cards; click Save Player to keep changes
                      </span>
                    </div>
                    <PlayerAvatar
                      name={formName || 'XI'}
                      imageUrl={formCardImageUrl || formImageUrl}
                      size="sm"
                      fallbackToPlayerPlaceholder
                    />
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="apple-btn-white px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingCardImage ? 'Uploading' : 'Upload & Crop Card Image'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleCardImageFile}
                        disabled={uploadingCardImage}
                        className="hidden"
                      />
                    </label>
                    {formCardImageUrl && (
                      <button
                        type="button"
                        onClick={() => setFormCardImageUrl('')}
                        className="text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] px-1.5 py-1"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={formCardImageUrl}
                    onChange={(e) => setFormCardImageUrl(e.target.value)}
                    placeholder="Or paste https:// card image URL"
                    className="apple-input bg-white w-full px-3 py-1.5 text-xs"
                  />
                  {selectedFormTeams.length > 0 && (
                    <div className="space-y-2.5 border-t border-black/[0.08] pt-3">
                      <div>
                        <span className="block text-xs font-semibold text-[#1D1D1F]">
                          Team Scorecard Images
                        </span>
                        <span className="text-[10px] text-[#6E6E73]">
                          Optional image used for this player on each team’s match scorecards
                        </span>
                      </div>
                      {selectedFormTeams.map((team) => (
                        <div
                          key={team.id}
                          className="space-y-2 rounded-lg border border-black/[0.08] bg-white/70 p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#1D1D1F]">
                              {team.short_code} · {team.name}
                            </span>
                            <PlayerAvatar
                              name={formName || 'XI'}
                              imageUrl={formTeamCardImageUrls[team.id] || formCardImageUrl || formImageUrl}
                              size="sm"
                              fallbackToPlayerPlaceholder
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="apple-btn-white inline-flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-[10px]">
                              <Upload className="h-3 w-3" />
                              <span>
                                {uploadingTeamCardImageFor === team.id ? 'Uploading' : 'Upload & Crop'}
                              </span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => handleTeamCardImageFile(team.id, e)}
                                disabled={uploadingTeamCardImageFor === team.id}
                                className="hidden"
                              />
                            </label>
                            {formTeamCardImageUrls[team.id] && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFormTeamCardImageUrls((prev) => ({
                                    ...prev,
                                    [team.id]: '',
                                  }))
                                }
                                className="px-1.5 py-1 text-[10px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          <input
                            type="url"
                            value={formTeamCardImageUrls[team.id] ?? ''}
                            onChange={(e) =>
                              setFormTeamCardImageUrls((prev) => ({
                                ...prev,
                                [team.id]: e.target.value,
                              }))
                            }
                            placeholder={`Or paste ${team.short_code} scorecard image URL`}
                            className="apple-input w-full bg-white px-2.5 py-1.5 text-[11px]"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="apple-surface p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-[#1D1D1F] block">
                        Player Banner (Optional)
                      </span>
                      <span className="text-[10px] text-[#6E6E73]">
                        Displayed across the player detail header
                      </span>
                    </div>
                    {formBannerImageUrl ? (
                      <img
                        src={formBannerImageUrl}
                        alt=""
                        className="aspect-video w-20 rounded-md border border-black/[0.08] object-cover"
                      />
                    ) : (
                      <div className="aspect-video w-20 rounded-md border border-dashed border-black/[0.16] bg-white/50" />
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="apple-btn-white px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingBannerImage ? 'Uploading' : 'Select & Crop Banner'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleBannerImageFile}
                        disabled={uploadingBannerImage}
                        className="hidden"
                      />
                    </label>
                    {formBannerImageUrl && (
                      <button
                        type="button"
                        onClick={() => setFormBannerImageUrl('')}
                        className="text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] px-1.5 py-1"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={formBannerImageUrl}
                    onChange={(e) => setFormBannerImageUrl(e.target.value)}
                    placeholder="Or paste https:// banner image URL"
                    className="apple-input bg-white w-full px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formOverseas}
                    onChange={(e) => setFormOverseas(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#007AFF]"
                  />
                  <span className="text-xs font-semibold text-[#1D1D1F]">Overseas Player</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#007AFF]"
                  />
                  <span className="text-xs font-semibold text-[#1D1D1F]">Active</span>
                </label>
              </div>

              {formError && (
                <div className="rounded-xl bg-[#FEECEE] border border-[#FF3B30]/20 p-2.5 text-xs font-medium text-[#1D1D1F]">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="apple-btn-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    upsertMutation.isPending ||
                    uploadingImage ||
                    uploadingCardImage ||
                    uploadingTeamCardImageFor !== null ||
                    teamCardImageToCrop !== null
                  }
                  className="apple-btn-primary px-5 py-2 text-xs"
                >
                  {upsertMutation.isPending ? 'Saving' : 'Save Player'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Excel / CSV Stats Import Page */}
      {importOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F5F5F3] p-4 dark:bg-[#111312] sm:p-8">
          <div className="apple-card mx-auto w-full max-w-5xl space-y-4 bg-white p-6 dark:bg-[#1C1C21]">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-3.5">
              <div>
                <h3 className="font-display text-lg text-[#1D1D1F]">
                  Upload Player Stats (Excel / CSV)
                </h3>
                <p className="text-[11px] text-[#6E6E73] mt-0.5">
                  Updates stats for matching existing players or adds new players in bulk.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#6E6E73] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Players
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="apple-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{parsingFile ? 'Reading File' : 'Choose Excel / CSV File'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  onChange={handleSpreadsheetUpload}
                  disabled={parsingFile}
                  className="hidden"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {players.length > 0 && (
                  <button
                    type="button"
                    onClick={() => exportPlayersToExcel(players)}
                    className="apple-btn-white px-3 py-2 text-xs inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Current (.xlsx)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={downloadSamplePlayersExcel}
                  className="apple-btn-white px-3 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#1D1D1F]" />
                  <span>Sample Excel (.xlsx)</span>
                </button>
              </div>
            </div>

            {workbook ? (
              <div className="apple-surface p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet className="w-5 h-5 text-[#1D1D1F] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#1D1D1F] truncate">
                      {workbook.fileName}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] ">
                      {activeSpreadsheetRows.length} data row(s) detected
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {workbook.sheetNames.length > 1 && (
                    <select
                      value={selectedSheet}
                      onChange={(e) => setSelectedSheet(e.target.value)}
                      className="apple-input bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {workbook.sheetNames.map((name) => (
                        <option key={name} value={name}>
                          Sheet: {name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setWorkbook(null);
                      setSelectedSheet('');
                    }}
                    className="apple-btn-white px-2.5 py-1.5 text-[11px]"
                  >
                    Clear File
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1.5">
                  Or paste CSV rows directly (include optional <code className="font-semibold">format</code> column: T20, T20I, ODI, TEST, T10)
                </label>
                <textarea
                  rows={5}
                  value={csvRaw}
                  onChange={(e) => {
                    setCsvRaw(e.target.value);
                    setImportError(null);
                    setImportSuccessMsg(null);
                  }}
                  placeholder="name,format,innings,runs,strike_rate,wickets,economy,best_bowling&#10;Jasprit Bumrah,ODI,88,91,68.40,149,4.59,6/19"
                  className="apple-input w-full p-3 text-xs"
                />
              </div>
            )}

            {activeSpreadsheetRows.length > 0 && (
              <div className="apple-surface p-3 space-y-2 max-h-52 overflow-y-auto">
                <div className="text-xs font-semibold text-[#1D1D1F] ">
                  New Players: {importPreview.inserts.length} · Update Stats:{' '}
                  {importPreview.updates.length} · Errors: {importPreview.errors.length}
                </div>
                {importPreview.errors.map((err, i) => (
                  <div
                    key={`err-${i}`}
                    className="text-xs font-medium text-[#1D1D1F] bg-[#FEECEE] rounded-lg px-2.5 py-1"
                  >
                    {err}
                  </div>
                ))}
                {importPreview.updates.slice(0, 8).map((row, i) => (
                  <div
                    key={`upd-${i}`}
                    className="text-xs font-medium text-[#1D1D1F] bg-[#EEF5FF] rounded-lg px-2.5 py-1 flex items-center gap-2"
                  >
                    <span className="text-[10px] font-bold">UPDATE</span>
                    <span className="truncate">{row.label}</span>
                  </div>
                ))}
                {importPreview.inserts.slice(0, 8).map((row, i) => (
                  <div
                    key={`ins-${i}`}
                    className="text-xs font-medium text-[#1D1D1F] bg-[#E8F8EE] rounded-lg px-2.5 py-1 flex items-center gap-2"
                  >
                    <span className="text-[10px] font-bold">NEW</span>
                    <span className="truncate">{row.label}</span>
                  </div>
                ))}
              </div>
            )}

            {importError && (
              <div className="rounded-xl bg-[#FEECEE] border border-[#FF3B30]/20 p-2.5 text-xs font-medium text-[#1D1D1F]">
                {importError}
              </div>
            )}

            {importSuccessMsg && (
              <div className="rounded-xl bg-[#E8F8EE] border border-[#28A745]/20 p-2.5 text-xs font-medium text-[#1D1D1F]">
                {importSuccessMsg}
              </div>
            )}

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="apple-btn-secondary px-4 py-2 text-xs"
              >
                Close
              </button>
              <button
                type="button"
                disabled={
                  bulkUpsertMutation.isPending ||
                  importPreview.inserts.length + importPreview.updates.length === 0
                }
                onClick={handleImportCommit}
                className="apple-btn-primary px-5 py-2 text-xs"
              >
                {bulkUpsertMutation.isPending
                  ? 'Saving'
                  : importPreview.updates.length > 0 && importPreview.inserts.length > 0
                  ? `Add ${importPreview.inserts.length} & Update ${importPreview.updates.length}`
                  : importPreview.updates.length > 0
                  ? `Update ${importPreview.updates.length} Player Stats`
                  : `Import ${importPreview.inserts.length} Players`}
              </button>
            </div>
          </div>
        </div>
      )}

      <PlayerStatsModal
        player={statsPlayer}
        onClose={() => setStatsPlayer(null)}
      />

      {cardImageToCrop && (
        <PlayerCardImageCropper
          file={cardImageToCrop}
          onCancel={() => setCardImageToCrop(null)}
          onApply={handleCroppedCardImage}
        />
      )}

      {teamCardImageToCrop && (
        <PlayerCardImageCropper
          file={teamCardImageToCrop.file}
          onCancel={() => setTeamCardImageToCrop(null)}
          onApply={handleCroppedTeamCardImage}
        />
      )}

      {bannerImageToCrop && (
        <PlayerCardImageCropper
          file={bannerImageToCrop}
          cropType="banner"
          onCancel={() => setBannerImageToCrop(null)}
          onApply={handleCroppedBannerImage}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Player"
        message={`Delete ${deleteTarget?.name}? This removes the player from all pools and saved squads.`}
        busy={deleteMutation.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteMutation.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
