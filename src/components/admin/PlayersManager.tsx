import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowUpDown,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  uploadAssetImage,
  uploadPlayerImage,
  useBulkUpsertPlayersMutation,
  useDeletePlayerMutation,
  useLeagues,
  useNationalityFlags,
  usePlayers,
  useTeams,
  useTogglePlayerActiveMutation,
  useUpsertNationalityFlagMutation,
  useUpsertPlayerMutation,
} from '../../hooks/useQueries';
import {
  BATTING_STYLES,
  BOWLING_STYLES,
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
import { playerFormSchema } from '../../lib/validation';
import type { Player, PlayerRole } from '../../types/database';
import { ConfirmDialog } from '../ConfirmDialog';
import { NationalityFlag } from '../NationalityFlag';
import { PlayerAvatar } from '../PlayerAvatar';
import { PlayerStatsModal } from '../PlayerStatsModal';
import { RoleBadge } from '../RoleBadge';

const PAGE_SIZE = 10;

export function PlayersManager() {
  const { data: leagues = [] } = useLeagues(false);
  const { data: teams = [] } = useTeams(undefined, false);
  const { data: players = [], isLoading, isError, error } = usePlayers(undefined, false);
  const { data: nationalityFlags = [] } = useNationalityFlags();

  const upsertMutation = useUpsertPlayerMutation();
  const upsertFlagMutation = useUpsertNationalityFlagMutation();
  const bulkUpsertMutation = useBulkUpsertPlayersMutation();
  const toggleActiveMutation = useTogglePlayerActiveMutation();
  const deleteMutation = useDeletePlayerMutation();

  // Table filters & sorting
  const [search, setSearch] = useState('');
  const [leagueFilter, setLeagueFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState<PlayerRole | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [sortField, setSortField] = useState<'name' | 'role' | 'overall_rating'>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Player | null>(null);
  const [formLeagueId, setFormLeagueId] = useState('');
  const [formTeamIds, setFormTeamIds] = useState<string[]>([]);
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState<PlayerRole>('BAT');
  const [formNationality, setFormNationality] = useState('');
  const [customNationalityMode, setCustomNationalityMode] = useState(false);
  const [formOverseas, setFormOverseas] = useState(false);
  const [formOverallRating, setFormOverallRating] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formBattingStyle, setFormBattingStyle] = useState<string>('');
  const [formBowlingStyle, setFormBowlingStyle] = useState<string>('');
  const [formMatches, setFormMatches] = useState('0');
  const [formInnings, setFormInnings] = useState('0');
  const [formRuns, setFormRuns] = useState('0');
  const [formNotOuts, setFormNotOuts] = useState('0');
  const [formHighest, setFormHighest] = useState('0');
  const [formAvg, setFormAvg] = useState('0');
  const [form50s, setForm50s] = useState('0');
  const [form100s, setForm100s] = useState('0');
  const [formStrikeRate, setFormStrikeRate] = useState('0');
  const [form4s, setForm4s] = useState('0');
  const [form6s, setForm6s] = useState('0');
  const [formWickets, setFormWickets] = useState('0');
  const [formEconomy, setFormEconomy] = useState('0');
  const [formBowlingAvg, setFormBowlingAvg] = useState('0');
  const [formBestBowling, setFormBestBowling] = useState('0/0');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [statsUploadNotice, setStatsUploadNotice] = useState<string | null>(null);
  const [importingSingleStats, setImportingSingleStats] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingFlag, setUploadingFlag] = useState(false);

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
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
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
        if (sortField === 'overall_rating') {
          const av = a.overall_rating ?? -1;
          const bv = b.overall_rating ?? -1;
          if (av !== bv) return (av - bv) * dir;
          return a.name.localeCompare(b.name);
        }
        return a[sortField].localeCompare(b[sortField]) * dir;
      });
  }, [players, search, leagueFilter, teamFilter, roleFilter, statusFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreate = () => {
    setEditing(null);
    setFormLeagueId('');
    setFormTeamIds([]);
    setFormName('');
    setFormRole('BAT');
    setFormNationality('');
    setCustomNationalityMode(false);
    setFormOverseas(false);
    setFormOverallRating('');
    setFormImageUrl('');
    setFormBattingStyle('');
    setFormBowlingStyle('');
    setFormMatches('0');
    setFormInnings('0');
    setFormRuns('0');
    setFormNotOuts('0');
    setFormHighest('0');
    setFormAvg('0');
    setForm50s('0');
    setForm100s('0');
    setFormStrikeRate('0');
    setForm4s('0');
    setForm6s('0');
    setFormWickets('0');
    setFormEconomy('0');
    setFormBowlingAvg('0');
    setFormBestBowling('0/0');
    setFormActive(true);
    setFormError(null);
    setStatsUploadNotice(null);
    setModalOpen(true);
  };

  const openEdit = (player: Player) => {
    setEditing(player);
    setFormLeagueId(player.league_id ?? '');
    setFormTeamIds(
      player.team_ids && player.team_ids.length > 0
        ? player.team_ids
        : player.team_id
        ? [player.team_id]
        : []
    );
    setFormName(player.name);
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
    setFormBattingStyle(player.batting_style ?? '');
    setFormBowlingStyle(player.bowling_style ?? '');
    setFormMatches(String(player.t20_matches ?? 0));
    setFormInnings(String(player.t20_innings ?? 0));
    setFormRuns(String(player.t20_runs ?? 0));
    setFormNotOuts(String(player.t20_not_outs ?? 0));
    setFormHighest(player.t20_highest || '0');
    setFormAvg(String(player.t20_avg ?? 0));
    setForm50s(String(player.t20_50s ?? 0));
    setForm100s(String(player.t20_100s ?? 0));
    setFormStrikeRate(String(player.t20_strike_rate ?? 0));
    setForm4s(String(player.t20_4s ?? 0));
    setForm6s(String(player.t20_6s ?? 0));
    setFormWickets(String(player.t20_wickets ?? 0));
    setFormEconomy(String(player.t20_economy ?? 0));
    setFormBowlingAvg(String(player.t20_bowling_avg ?? 0));
    setFormBestBowling(player.t20_best_bowling || '0/0');
    setFormActive(player.is_active);
    setFormError(null);
    setStatsUploadNotice(null);
    setModalOpen(true);
  };

  const handleLeagueChangeInModal = (nextLeagueId: string) => {
    setFormLeagueId(nextLeagueId);
  };

  const handleAddTeam = (teamId: string) => {
    if (!teamId) return;
    setFormTeamIds((prev) => (prev.includes(teamId) ? prev : [...prev, teamId]));
  };

  const handleRemoveTeam = (teamId: string) => {
    setFormTeamIds((prev) => prev.filter((id) => id !== teamId));
  };

  const handleImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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

    setFormError(null);
    setStatsUploadNotice(null);
    setImportingSingleStats(true);

    try {
      const mergedStats: Record<string, unknown> = {};
      const notes: string[] = [];
      let matchedName: string | undefined;

      for (const file of files) {
        const result = await extractSinglePlayerStatsFromFile(
          file,
          formName || editing?.name
        );
        Object.assign(mergedStats, result.stats);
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
      if (stats.t20_matches !== undefined) setFormMatches(String(stats.t20_matches));
      if (stats.t20_innings !== undefined) setFormInnings(String(stats.t20_innings));
      if (stats.t20_runs !== undefined) setFormRuns(String(stats.t20_runs));
      if (stats.t20_not_outs !== undefined) setFormNotOuts(String(stats.t20_not_outs));
      if (stats.t20_highest !== undefined) setFormHighest(stats.t20_highest);
      if (stats.t20_avg !== undefined) setFormAvg(String(stats.t20_avg));
      if (stats.t20_50s !== undefined) setForm50s(String(stats.t20_50s));
      if (stats.t20_100s !== undefined) setForm100s(String(stats.t20_100s));
      if (stats.t20_strike_rate !== undefined) setFormStrikeRate(String(stats.t20_strike_rate));
      if (stats.t20_4s !== undefined) setForm4s(String(stats.t20_4s));
      if (stats.t20_6s !== undefined) setForm6s(String(stats.t20_6s));
      if (stats.t20_wickets !== undefined) setFormWickets(String(stats.t20_wickets));
      if (stats.t20_economy !== undefined) setFormEconomy(String(stats.t20_economy));
      if (stats.t20_bowling_avg !== undefined) setFormBowlingAvg(String(stats.t20_bowling_avg));
      if (stats.t20_best_bowling !== undefined) setFormBestBowling(stats.t20_best_bowling);

      const fieldCount = Object.keys(stats).length;
      setStatsUploadNotice(
        `Loaded ${fieldCount} stat field(s) from ${notes.join(' + ')}${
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

    const parsed = playerFormSchema.safeParse({
      league_id: formLeagueId,
      team_id: formTeamIds[0] ?? '',
      team_ids: formTeamIds,
      name: formName,
      role: formRole,
      nationality: formNationality,
      is_overseas: formOverseas,
      overall_rating: formOverallRating,
      image_url: formImageUrl || null,
      batting_style: formBattingStyle || null,
      bowling_style: formBowlingStyle || null,
      t20_matches: formMatches,
      t20_innings: formInnings,
      t20_runs: formRuns,
      t20_not_outs: formNotOuts,
      t20_highest: formHighest || '0',
      t20_avg: formAvg,
      t20_50s: form50s,
      t20_100s: form100s,
      t20_strike_rate: formStrikeRate,
      t20_4s: form4s,
      t20_6s: form6s,
      t20_wickets: formWickets,
      t20_economy: formEconomy,
      t20_bowling_avg: formBowlingAvg,
      t20_best_bowling: formBestBowling || '0/0',
      is_active: formActive,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid player details');
      return;
    }

    try {
      await upsertMutation.mutateAsync({
        id: editing?.id,
        ...parsed.data,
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

  const handleSort = (field: 'name' | 'role' | 'overall_rating') => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'overall_rating' ? false : true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="apple-card bg-white p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search player, nationality, club..."
                className="apple-input w-full pl-10 pr-3.5 py-2 text-xs"
              />
            </div>

            <select
              value={leagueFilter}
              onChange={(e) => {
                setLeagueFilter(e.target.value);
                setTeamFilter('ALL');
                setPage(1);
              }}
              className="apple-input px-3 py-2 text-xs font-semibold"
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
              className="apple-input px-3 py-2 text-xs font-semibold"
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
              className="apple-input px-3 py-2 text-xs font-semibold"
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
              className="apple-input px-3 py-2 text-xs font-semibold"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportPlayersToExcel(filtered.length > 0 ? filtered : players)}
              disabled={players.length === 0}
              className="apple-btn-white px-3.5 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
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
              className="apple-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#157347]" />
              <span>Upload Excel / CSV</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="apple-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Player</span>
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="apple-card bg-white h-72 animate-pulse" />
      ) : isError ? (
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-4 text-xs font-medium text-[#B42318]">
          {error instanceof Error ? error.message : 'Failed to load players'}
        </div>
      ) : (
        <div className="apple-card bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] bg-[#FAFAFC] text-xs font-semibold text-[#6E6E73]">
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[#1D1D1F]"
                    >
                      Player <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">League / Club</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('role')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[#1D1D1F]"
                    >
                      Role <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Nationality</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('overall_rating')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[#1D1D1F]"
                    >
                      OVR <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] text-xs text-[#1D1D1F]">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-[#6E6E73]">
                      No players match your filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((player) => (
                    <tr key={player.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <PlayerAvatar
                            name={player.name}
                            imageUrl={player.image_url}
                            accentHex={player.team?.color_hex ?? '#007AFF'}
                            size="sm"
                          />
                          <div>
                            <div className="font-semibold">{player.name}</div>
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
                      <td className="px-4 py-2.5 font-medium text-[#6E6E73]">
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
                      <td className="px-4 py-2.5">
                        <RoleBadge role={player.role} size="sm" />
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex items-center gap-1.5">
                          <NationalityFlag nationality={player.nationality} size="sm" />
                          <span>{player.nationality}</span>
                        </span>
                        {player.is_overseas && (
                          <span className="ml-1.5 text-[11px] font-semibold text-[#007AFF]">
                            · OS
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex items-center justify-center min-w-[30px] px-2 py-0.5 rounded-full bg-[#F5F5F7] text-[#052E5C] font-display text-xs font-bold tabular-nums">
                          {player.overall_rating !== null && player.overall_rating !== undefined
                            ? player.overall_rating
                            : '—'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            toggleActiveMutation.mutate({
                              id: player.id,
                              is_active: !player.is_active,
                            })
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                            player.is_active
                              ? 'bg-[#E8F8EE] text-[#136B36] hover:bg-[#D4F3DF]'
                              : 'bg-[#FEECEE] text-[#B42318] hover:bg-[#FDD8DD]'
                          }`}
                        >
                          {player.is_active ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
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
                          className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#007AFF] hover:bg-[#EEF5FF] inline-flex transition-colors"
                          aria-label={`Edit ${player.name}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(player)}
                          className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#FF3B30] hover:bg-[#FEECEE] inline-flex transition-colors"
                          aria-label={`Delete ${player.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-black/[0.06] bg-[#FAFAFC] px-4 py-2.5 flex items-center justify-between text-xs font-medium text-[#6E6E73]">
            <span className="tabular-nums">
              Page {safePage} of {totalPages} ({filtered.length} total)
            </span>
            <div className="flex gap-2">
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

      {/* Create / Edit Player Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="apple-sheet w-full max-w-2xl p-6 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-3.5 mb-4">
              <h3 className="font-display text-lg text-[#1D1D1F]">
                {editing ? `Edit Player (${editing.name})` : 'Create Player'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#6E6E73] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    League (Optional)
                  </label>
                  <select
                    value={formLeagueId}
                    onChange={(e) => handleLeagueChangeInModal(e.target.value)}
                    className="apple-input w-full px-3 py-2 text-xs font-semibold"
                  >
                    <option value="">No League — Global (Optional)</option>
                    {leagues.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} — {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-medium text-[#6E6E73]">
                      Teams (Assign 1 or More)
                    </label>
                    {selectedFormTeams.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setFormTeamIds([])}
                        className="text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                      >
                        Clear ({selectedFormTeams.length})
                      </button>
                    )}
                  </div>
                  <select
                    value=""
                    onChange={(e) => handleAddTeam(e.target.value)}
                    className="apple-input w-full px-3 py-2 text-xs font-semibold"
                  >
                    <option value="">
                      {selectedFormTeams.length === 0
                        ? 'Select team(s) (Optional)...'
                        : 'Add another team...'}
                    </option>
                    {availableTeamsForPicker.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.short_code} — {t.name}
                        {t.league?.code ? ` (${t.league.code})` : ''}
                      </option>
                    ))}
                  </select>
                  {selectedFormTeams.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {selectedFormTeams.map((t) => (
                        <span
                          key={t.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.08] bg-[#F5F5F7] px-2 py-1 text-[11px] font-semibold text-[#1D1D1F]"
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: t.color_hex }}
                            aria-hidden="true"
                          />
                          <span>
                            {t.short_code}
                            {t.league?.code ? ` · ${t.league.code}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveTeam(t.id)}
                            aria-label={`Remove ${t.name}`}
                            className="text-[#6E6E73] hover:text-[#FF3B30] transition-colors cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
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
                <div className="sm:col-span-4">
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
                    className="apple-input w-full px-3 py-2 text-sm font-display font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Role</label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as PlayerRole)}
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
                      <label className="text-[11px] font-semibold text-[#007AFF] hover:text-[#0066D6] inline-flex items-center gap-1 cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>{uploadingFlag ? 'Uploading...' : 'Upload Flag'}</span>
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
                    <select
                      value={formNationality}
                      onChange={(e) => {
                        if (e.target.value === '__CUSTOM__') {
                          setCustomNationalityMode(true);
                          setFormNationality('');
                        } else {
                          setFormNationality(e.target.value);
                        }
                      }}
                      className="apple-input w-full px-3 py-2 text-xs font-semibold"
                      required
                    >
                      <option value="">Select Nationality</option>
                      {nationalityOptions.map((nat) => (
                        <option key={nat} value={nat}>
                          {nat}
                        </option>
                      ))}
                      <option value="__CUSTOM__">Other (Custom)...</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Batting & Bowling Style Dropdowns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Batting Style
                  </label>
                  <select
                    value={formBattingStyle}
                    onChange={(e) => setFormBattingStyle(e.target.value)}
                    className="apple-input w-full px-3 py-2 text-xs font-semibold"
                  >
                    <option value="">Select Batting Style</option>
                    {BATTING_STYLES.map((style) => (
                      <option key={style} value={style}>
                        {style}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Bowling Style
                  </label>
                  <select
                    value={formBowlingStyle}
                    onChange={(e) => setFormBowlingStyle(e.target.value)}
                    className="apple-input w-full px-3 py-2 text-xs font-semibold"
                  >
                    <option value="">Select Bowling Style</option>
                    {BOWLING_STYLES.map((style) => (
                      <option key={style} value={style}>
                        {style}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* T20 Career Stats */}
              <div className="apple-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-2">
                  <span className="text-xs font-semibold text-[#1D1D1F]">
                    T20 Career Stats
                  </span>
                  <label className="apple-btn-white px-2.5 py-1 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#157347]" />
                    <span>{importingSingleStats ? 'Reading...' : 'Import Stats (Excel / CSV)'}</span>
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
                {statsUploadNotice && (
                  <div className="rounded-xl bg-[#E8F8EE] border border-[#28A745]/20 px-3 py-2 text-[11px] font-medium text-[#136B36]">
                    {statsUploadNotice}
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      Matches
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formMatches}
                      onChange={(e) => setFormMatches(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      Innings
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formInnings}
                      onChange={(e) => setFormInnings(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      Runs
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formRuns}
                      onChange={(e) => setFormRuns(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      Not Outs
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formNotOuts}
                      onChange={(e) => setFormNotOuts(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      Highest
                    </label>
                    <input
                      type="text"
                      value={formHighest}
                      onChange={(e) => setFormHighest(e.target.value)}
                      placeholder="113*"
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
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
                      value={formAvg}
                      onChange={(e) => setFormAvg(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      50s
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form50s}
                      onChange={(e) => setForm50s(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      100s
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form100s}
                      onChange={(e) => setForm100s(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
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
                      value={formStrikeRate}
                      onChange={(e) => setFormStrikeRate(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      4s
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form4s}
                      onChange={(e) => setForm4s(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      6s
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form6s}
                      onChange={(e) => setForm6s(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      Wickets
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formWickets}
                      onChange={(e) => setFormWickets(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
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
                      value={formEconomy}
                      onChange={(e) => setFormEconomy(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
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
                      value={formBowlingAvg}
                      onChange={(e) => setFormBowlingAvg(e.target.value)}
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                      Best Bowling
                    </label>
                    <input
                      type="text"
                      value={formBestBowling}
                      onChange={(e) => setFormBestBowling(e.target.value)}
                      placeholder="5/14"
                      className="apple-input bg-white w-full px-2.5 py-1.5 text-xs font-display tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Supabase Storage Image Upload */}
              <div className="apple-surface p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1D1D1F]">
                    Player Photo (Supabase Storage)
                  </span>
                  <PlayerAvatar
                    name={formName || 'XI'}
                    imageUrl={formImageUrl}
                    size="sm"
                  />
                </div>
                <label className="apple-btn-white px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImage ? 'Uploading...' : 'Upload PNG/JPG/WebP'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageFile}
                    disabled={uploadingImage}
                    className="hidden"
                  />
                </label>
                <input
                  type="url"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  placeholder="Or paste https:// image URL"
                  className="apple-input bg-white w-full px-3 py-1.5 text-xs"
                />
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
                <div className="rounded-xl bg-[#FEECEE] border border-[#FF3B30]/20 p-2.5 text-xs font-medium text-[#B42318]">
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
                  disabled={upsertMutation.isPending || uploadingImage}
                  className="apple-btn-primary px-5 py-2 text-xs"
                >
                  {upsertMutation.isPending ? 'Saving...' : 'Save Player'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Excel / CSV Stats Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="apple-sheet w-full max-w-2xl p-6 my-8 space-y-4">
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
                className="w-8 h-8 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#6E6E73] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="apple-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{parsingFile ? 'Reading File...' : 'Choose Excel / CSV File'}</span>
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
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#157347]" />
                  <span>Sample Excel (.xlsx)</span>
                </button>
              </div>
            </div>

            {workbook ? (
              <div className="apple-surface p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet className="w-5 h-5 text-[#157347] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#1D1D1F] truncate">
                      {workbook.fileName}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] tabular-nums">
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
                  Or paste CSV rows directly (supports Excel column names like Name, Matches, Runs, Strike Rate, Wickets, Economy, Best Bowling)
                </label>
                <textarea
                  rows={5}
                  value={csvRaw}
                  onChange={(e) => {
                    setCsvRaw(e.target.value);
                    setImportError(null);
                    setImportSuccessMsg(null);
                  }}
                  placeholder="name,t20_matches,t20_runs,t20_strike_rate,t20_wickets,t20_economy,t20_best_bowling&#10;Jasprit Bumrah,235,70,75.00,295,6.92,5/10"
                  className="apple-input w-full p-3 text-xs"
                />
              </div>
            )}

            {activeSpreadsheetRows.length > 0 && (
              <div className="apple-surface p-3 space-y-2 max-h-52 overflow-y-auto">
                <div className="text-xs font-semibold text-[#1D1D1F] tabular-nums">
                  New Players: {importPreview.inserts.length} · Update Stats:{' '}
                  {importPreview.updates.length} · Errors: {importPreview.errors.length}
                </div>
                {importPreview.errors.map((err, i) => (
                  <div
                    key={`err-${i}`}
                    className="text-xs font-medium text-[#B42318] bg-[#FEECEE] rounded-lg px-2.5 py-1"
                  >
                    {err}
                  </div>
                ))}
                {importPreview.updates.slice(0, 8).map((row, i) => (
                  <div
                    key={`upd-${i}`}
                    className="text-xs font-medium text-[#0056B3] bg-[#EEF5FF] rounded-lg px-2.5 py-1 flex items-center gap-2"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wide">UPDATE</span>
                    <span className="truncate">{row.label}</span>
                  </div>
                ))}
                {importPreview.inserts.slice(0, 8).map((row, i) => (
                  <div
                    key={`ins-${i}`}
                    className="text-xs font-medium text-[#136B36] bg-[#E8F8EE] rounded-lg px-2.5 py-1 flex items-center gap-2"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wide">NEW</span>
                    <span className="truncate">{row.label}</span>
                  </div>
                ))}
              </div>
            )}

            {importError && (
              <div className="rounded-xl bg-[#FEECEE] border border-[#FF3B30]/20 p-2.5 text-xs font-medium text-[#B42318]">
                {importError}
              </div>
            )}

            {importSuccessMsg && (
              <div className="rounded-xl bg-[#E8F8EE] border border-[#28A745]/20 p-2.5 text-xs font-medium text-[#136B36]">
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
                  ? 'Saving...'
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
