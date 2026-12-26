import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  ClipboardList,
  Copy,
  Edit3,
  Plus,
  Search,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  uploadAssetImage,
  useBulkInsertTournamentTeamsMutation,
  useDeleteTournamentMutation,
  useDeleteTournamentTeamMutation,
  useLeagues,
  useTeams,
  useToggleTournamentActiveMutation,
  useTournaments,
  useUpsertTournamentMutation,
  useUpsertTournamentTeamMutation,
} from '../../hooks/useQueries';
import { useMatches } from '../../hooks/useMatchQueries';
import { CRICKET_FORMATS, sanitizeUrl } from '../../lib/constants';
import { getCompetitionDisplayFormat, getDisplayCompetitionName } from '../../lib/resultsLeague';
import { tournamentFormSchema, tournamentTeamFormSchema } from '../../lib/validation';
import type { CricketFormat, Tournament, TournamentTeam } from '../../types/database';
import { ConfirmDialog } from '../ConfirmDialog';

const PAGE_SIZE = 10;

interface TournamentsManagerProps {
  onOpenTournamentMatches?: (tournamentId: string) => void;
}

export function TournamentsManager({ onOpenTournamentMatches }: TournamentsManagerProps) {
  const { data: tournaments = [], isLoading, isError, error } = useTournaments(false);
  const { data: leagues = [] } = useLeagues(false);
  const { data: leagueTeams = [] } = useTeams(undefined, false);
  const { data: allMatches = [] } = useMatches();

  const matchCountByTournament = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of allMatches) {
      if (m.tournament_id) {
        map.set(m.tournament_id, (map.get(m.tournament_id) ?? 0) + 1);
      }
    }
    return map;
  }, [allMatches]);

  const upsertMutation = useUpsertTournamentMutation();
  const toggleActiveMutation = useToggleTournamentActiveMutation();
  const deleteMutation = useDeleteTournamentMutation();
  const upsertTeamMutation = useUpsertTournamentTeamMutation();
  const bulkTeamsMutation = useBulkInsertTournamentTeamsMutation();
  const deleteTeamMutation = useDeleteTournamentTeamMutation();

  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<CricketFormat | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [sortField, setSortField] = useState<'name' | 'format' | 'season'>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  // Create / Edit Tournament Page
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Tournament | null>(null);
  const [formName, setFormName] = useState('');
  const [formShortCode, setFormShortCode] = useState('');
  const [formFormat, setFormFormat] = useState<CricketFormat>('T20');
  const [formSeason, setFormSeason] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Manage Tournament Teams Page
  const [teamsModalTournamentId, setTeamsModalTournamentId] = useState<string | null>(null);
  const [editingTeam, setEditingTeam] = useState<TournamentTeam | null>(null);
  const [teamName, setTeamName] = useState('');
  const [teamShortCode, setTeamShortCode] = useState('');
  const [teamColorHex, setTeamColorHex] = useState('#007AFF');
  const [teamLogoUrl, setTeamLogoUrl] = useState('');
  const [teamError, setTeamError] = useState<string | null>(null);
  const [teamNotice, setTeamNotice] = useState<string | null>(null);
  const [uploadingTeamLogo, setUploadingTeamLogo] = useState(false);
  const [copyLeagueId, setCopyLeagueId] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Tournament | null>(null);
  const [deleteTeamTarget, setDeleteTeamTarget] = useState<TournamentTeam | null>(null);

  const activeTeamsTournament = useMemo(
    () => tournaments.find((t) => t.id === teamsModalTournamentId) ?? null,
    [tournaments, teamsModalTournamentId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tournaments
      .filter((t) => {
        if (formatFilter !== 'ALL' && t.format !== formatFilter) return false;
        if (statusFilter === 'ACTIVE' && !t.is_active) return false;
        if (statusFilter === 'INACTIVE' && t.is_active) return false;
        if (
          q &&
          !t.name.toLowerCase().includes(q) &&
          !t.short_code.toLowerCase().includes(q) &&
          !t.season.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortAsc ? 1 : -1;
        return a[sortField].localeCompare(b[sortField]) * dir;
      });
  }, [tournaments, search, formatFilter, statusFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreate = () => {
    setEditing(null);
    setFormName('');
    setFormShortCode('');
    setFormFormat('T20');
    setFormSeason(String(new Date().getFullYear()));
    setFormActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (tournament: Tournament) => {
    setEditing(tournament);
    setFormName(tournament.name);
    setFormShortCode(tournament.short_code);
    setFormFormat(tournament.format);
    setFormSeason(tournament.season);
    setFormActive(tournament.is_active);
    setFormError(null);
    setModalOpen(true);
  };

  const openTeamsModal = (tournament: Tournament) => {
    setTeamsModalTournamentId(tournament.id);
    setEditingTeam(null);
    setTeamName('');
    setTeamShortCode('');
    setTeamColorHex('#007AFF');
    setTeamLogoUrl('');
    setTeamError(null);
    setTeamNotice(null);
    setCopyLeagueId('');
  };

  const resetTeamForm = () => {
    setEditingTeam(null);
    setTeamName('');
    setTeamShortCode('');
    setTeamColorHex('#007AFF');
    setTeamLogoUrl('');
    setTeamError(null);
  };

  const startEditTeam = (team: TournamentTeam) => {
    setEditingTeam(team);
    setTeamName(team.name);
    setTeamShortCode(team.short_code);
    setTeamColorHex(team.color_hex);
    setTeamLogoUrl(team.logo_url ?? '');
    setTeamError(null);
    setTeamNotice(null);
  };

  const handleSubmitTournament = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = tournamentFormSchema.safeParse({
      name: formName,
      short_code: formShortCode,
      format: formFormat,
      season: formSeason,
      is_active: formActive,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid tournament details');
      return;
    }

    try {
      await upsertMutation.mutateAsync({
        id: editing?.id,
        ...parsed.data,
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save tournament');
    }
  };

  const handleSubmitTeam = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTeamsTournament) return;
    setTeamError(null);
    setTeamNotice(null);

    const parsed = tournamentTeamFormSchema.safeParse({
      tournament_id: activeTeamsTournament.id,
      name: teamName,
      short_code: teamShortCode,
      color_hex: teamColorHex,
      logo_url: teamLogoUrl || null,
    });

    if (!parsed.success) {
      setTeamError(parsed.error.issues[0]?.message ?? 'Invalid team details');
      return;
    }

    try {
      await upsertTeamMutation.mutateAsync({
        id: editingTeam?.id,
        ...parsed.data,
      });
      setTeamNotice(editingTeam ? 'Team updated' : 'Team added to tournament');
      resetTeamForm();
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Failed to save team');
    }
  };

  const handleTeamLogoFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setTeamError(null);
    setUploadingTeamLogo(true);
    try {
      const publicUrl = await uploadAssetImage(file, 'tournament-teams');
      setTeamLogoUrl(publicUrl);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Failed to upload team logo');
    } finally {
      setUploadingTeamLogo(false);
    }
  };

  const handleCopyLeagueTeams = async () => {
    if (!activeTeamsTournament || !copyLeagueId) return;
    setTeamError(null);
    setTeamNotice(null);

    const sourceTeams = leagueTeams.filter((t) => t.league_id === copyLeagueId);
    if (sourceTeams.length === 0) {
      setTeamError('No teams found in the selected league');
      return;
    }

    try {
      await bulkTeamsMutation.mutateAsync(
        sourceTeams.map((t) => ({
          tournament_id: activeTeamsTournament.id,
          name: t.name,
          short_code: t.short_code,
          color_hex: t.color_hex,
          logo_url: t.logo_url,
        }))
      );
      setTeamNotice(`Copied ${sourceTeams.length} team(s) into ${activeTeamsTournament.short_code}`);
      setCopyLeagueId('');
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Failed to copy league teams');
    }
  };

  const handleSort = (field: 'name' | 'format' | 'season') => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="apple-card bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
              placeholder="Search tournaments"
              className="apple-input w-full pl-10 pr-3.5 py-2 text-xs"
            />
          </div>

          <select
            value={formatFilter}
            onChange={(e) => {
              setFormatFilter(e.target.value as CricketFormat | 'ALL');
              setPage(1);
            }}
            className="apple-input px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">All Formats</option>
            {CRICKET_FORMATS.map((fmt) => (
              <option key={fmt} value={fmt}>
                {fmt}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE');
              setPage(1);
            }}
            className="apple-input px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="apple-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Tournament</span>
        </button>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="apple-card bg-white h-60" />
      ) : isError ? (
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-4 text-xs font-medium text-[#1D1D1F]">
          {error instanceof Error ? error.message : 'Failed to load tournaments'}
        </div>
      ) : (
        <div className="apple-card bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] bg-[#FAFAFC] text-xs font-medium text-[#6E6E73]">
                  <th className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#1D1D1F]"
                    >
                      Tournament <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSort('format')}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#1D1D1F]"
                    >
                      Format <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSort('season')}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#1D1D1F]"
                    >
                      Season <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">Teams</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] text-xs text-[#1D1D1F]">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-[#6E6E73]">
                      No tournaments found. Click Add Tournament to create one with a format and teams.
                    </td>
                  </tr>
                ) : (
                  rows.map((tournament) => {
                    const tTeams = tournament.teams ?? [];
                    return (
                      <tr key={tournament.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                        <td className="px-3 py-2 font-medium">{getDisplayCompetitionName(tournament.name)}</td>
                        <td className="px-3 py-2 font-medium text-[#6E6E73] ">
                          {getDisplayCompetitionName(tournament.short_code)}
                        </td>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#EEF5FF] text-[#1D1D1F] text-[11px] font-medium">
                            {getCompetitionDisplayFormat(tournament.format, tournament.name)}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-normal text-[#6E6E73] ">
                          {tournament.season || '—'}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-normal text-[#6E6E73] ">
                              {tTeams.length}
                            </span>
                            {tTeams.length > 0 && (
                              <span className="text-[11px] text-[#86868B] truncate max-w-[160px]">
                                ({tTeams.slice(0, 4).map((tm) => tm.short_code).join(', ')}
                                {tTeams.length > 4 ? ` +${tTeams.length - 4}` : ''})
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => openTeamsModal(tournament)}
                              className="apple-btn-white px-2.5 py-0.5 text-[11px] inline-flex items-center gap-1"
                            >
                              <Shield className="w-3 h-3 text-[#1D1D1F]" />
                              <span>Teams</span>
                            </button>
                            {onOpenTournamentMatches && (
                              <button
                                type="button"
                                onClick={() => onOpenTournamentMatches(tournament.id)}
                                className="apple-btn-white px-2.5 py-0.5 text-[11px] inline-flex items-center gap-1"
                              >
                                <ClipboardList className="w-3 h-3 text-[#1D1D1F]" />
                                <span className="">
                                  Matches ({matchCountByTournament.get(tournament.id) ?? 0})
                                </span>
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() =>
                              toggleActiveMutation.mutate({
                                id: tournament.id,
                                is_active: !tournament.is_active,
                              })
                            }
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                              tournament.is_active
                                ? 'bg-[#E8F8EE] text-[#1D1D1F] hover:bg-[#D4F3DF]'
                                : 'bg-[#FEECEE] text-[#1D1D1F] hover:bg-[#FDD8DD]'
                            }`}
                          >
                            {tournament.is_active ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(tournament)}
                            className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#EEF5FF] inline-flex transition-colors"
                            aria-label={`Edit ${getDisplayCompetitionName(tournament.name)}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(tournament)}
                            className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#FEECEE] inline-flex transition-colors"
                            aria-label={`Delete ${getDisplayCompetitionName(tournament.name)}`}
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

          <div className="border-t border-black/[0.06] bg-[#FAFAFC] px-3 py-2 flex items-center justify-between text-xs font-normal text-[#6E6E73]">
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

      {/* Create / Edit Tournament Page */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F5F5F3] p-4 dark:bg-[#111312] sm:p-8">
          <div className="mx-auto w-full max-w-3xl">
            <div className="apple-card bg-white p-6 dark:bg-[#1C1C21]">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-3.5 mb-4">
              <h3 className="font-display text-base font-medium text-[#1D1D1F]">
                {editing ? `Edit Tournament (${editing.short_code})` : 'Create Tournament'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#6E6E73] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Tournaments
              </button>
            </div>

            <form onSubmit={handleSubmitTournament} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                  Tournament Name
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="ICC T20 World Cup 2024"
                  className="apple-input w-full px-3 py-2 text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Short Code
                  </label>
                  <input
                    type="text"
                    value={formShortCode}
                    onChange={(e) => setFormShortCode(e.target.value.toUpperCase())}
                    placeholder="T20WC24"
                    maxLength={20}
                    className="apple-input w-full px-3 py-2 text-xs uppercase"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Format
                  </label>
                  <select
                    value={formFormat}
                    onChange={(e) => setFormFormat(e.target.value as CricketFormat)}
                    className="apple-input w-full px-3 py-2 text-xs font-medium"
                  >
                    {CRICKET_FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                  Season / Year (Optional)
                </label>
                <input
                  type="text"
                  value={formSeason}
                  onChange={(e) => setFormSeason(e.target.value)}
                  placeholder="2025"
                  className="apple-input w-full px-3 py-2 text-xs"
                />
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#007AFF]"
                />
                <span className="text-xs font-medium text-[#1D1D1F]">Active Tournament</span>
              </label>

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
                  disabled={upsertMutation.isPending}
                  className="apple-btn-primary px-5 py-2 text-xs"
                >
                  {upsertMutation.isPending ? 'Saving' : 'Save Tournament'}
                </button>
              </div>
            </form>
          </div>
        </div>
        </div>
      )}

      {/* Manage Teams Under Tournament Page */}
      {activeTeamsTournament && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F5F5F3] p-4 dark:bg-[#111312] sm:p-8">
          <div className="apple-card mx-auto w-full max-w-5xl space-y-4 bg-white p-6 dark:bg-[#1C1C21]">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-3.5">
              <div>
                <div className="inline-flex items-center gap-2">
                  <h3 className="font-display text-base font-medium text-[#1D1D1F]">
                    Teams in {activeTeamsTournament.name}
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-[#EEF5FF] text-[#1D1D1F] text-[10px] font-medium">
                    {getCompetitionDisplayFormat(
                      activeTeamsTournament.format,
                      activeTeamsTournament.name
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-[#6E6E73] mt-0.5">
                  Create teams under this tournament so admins can log player batting & bowling figures against them.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTeamsModalTournamentId(null)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#6E6E73] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            </div>

            {/* Quick copy from League */}
            {leagues.length > 0 && (
              <div className="apple-surface p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[#6E6E73]">
                  Quick import teams from an existing league:
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={copyLeagueId}
                    onChange={(e) => setCopyLeagueId(e.target.value)}
                    className="apple-input bg-white px-2.5 py-1.5 text-[11px] font-medium"
                  >
                    <option value="">Select League</option>
                    {leagues.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} — {l.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!copyLeagueId || bulkTeamsMutation.isPending}
                    onClick={handleCopyLeagueTeams}
                    className="apple-btn-white px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3 h-3 text-[#1D1D1F]" />
                    <span>{bulkTeamsMutation.isPending ? 'Copying' : 'Copy Teams'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Add / Edit Team Form */}
            <form onSubmit={handleSubmitTeam} className="apple-surface p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#1D1D1F]">
                  {editingTeam ? `Edit Team (${editingTeam.short_code})` : 'Add Team to Tournament'}
                </span>
                {editingTeam && (
                  <button
                    type="button"
                    onClick={resetTeamForm}
                    className="text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5">
                  <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                    Team Name
                  </label>
                  <input
                    type="text"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Australia / Mumbai Indians"
                    className="apple-input bg-white w-full px-2.5 py-1.5 text-xs"
                    required
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                    Short Code
                  </label>
                  <input
                    type="text"
                    value={teamShortCode}
                    onChange={(e) => setTeamShortCode(e.target.value.toUpperCase())}
                    placeholder="AUS"
                    maxLength={10}
                    className="apple-input bg-white w-full px-2.5 py-1.5 text-xs uppercase"
                    required
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-medium text-[#6E6E73] mb-1">
                    Color Hex
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/.test(teamColorHex) ? teamColorHex : '#007AFF'}
                      onChange={(e) => setTeamColorHex(e.target.value.toUpperCase())}
                      className="w-8 h-8 rounded-lg border border-black/10 bg-white cursor-pointer p-0.5 shrink-0"
                    />
                    <input
                      type="text"
                      value={teamColorHex}
                      onChange={(e) => setTeamColorHex(e.target.value.toUpperCase())}
                      className="apple-input bg-white flex-1 px-2 py-1.5 text-xs uppercase"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="apple-btn-white px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                  <Upload className="w-3 h-3" />
                  <span>{uploadingTeamLogo ? 'Uploading' : 'Logo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleTeamLogoFile}
                    disabled={uploadingTeamLogo}
                    className="hidden"
                  />
                </label>
                <input
                  type="url"
                  value={teamLogoUrl}
                  onChange={(e) => setTeamLogoUrl(e.target.value)}
                  placeholder="Optional logo URL (https://)"
                  className="apple-input bg-white flex-1 min-w-[160px] px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={upsertTeamMutation.isPending || uploadingTeamLogo}
                  className="apple-btn-primary px-4 py-1.5 text-xs shrink-0"
                >
                  {upsertTeamMutation.isPending
                    ? 'Saving'
                    : editingTeam
                    ? 'Update Team'
                    : 'Add Team'}
                </button>
              </div>

              {teamError && (
                <div className="rounded-xl bg-[#FEECEE] border border-[#FF3B30]/20 p-2 text-[11px] font-medium text-[#1D1D1F]">
                  {teamError}
                </div>
              )}
              {teamNotice && (
                <div className="rounded-xl bg-[#E8F8EE] border border-[#28A745]/20 p-2 text-[11px] font-medium text-[#1D1D1F]">
                  {teamNotice}
                </div>
              )}
            </form>

            {/* Teams List */}
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[#6E6E73]">
                Created Teams ({activeTeamsTournament.teams?.length ?? 0})
              </div>
              {(activeTeamsTournament.teams ?? []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-black/15 p-5 text-center text-xs text-[#6E6E73]">
                  No teams created under {activeTeamsTournament.short_code} yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(activeTeamsTournament.teams ?? []).map((tm) => {
                    const logo = sanitizeUrl(tm.logo_url);
                    return (
                      <div
                        key={tm.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.08] bg-white px-3 py-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {logo ? (
                            <img
                              src={logo}
                              alt={tm.name}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 rounded-md object-cover border border-black/10 shrink-0"
                            />
                          ) : (
                            <span
                              className="w-6 h-6 rounded-md flex items-center justify-center text-[9px] font-semibold text-white shrink-0"
                              style={{ backgroundColor: tm.color_hex }}
                            >
                              {tm.short_code.slice(0, 3)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[#1D1D1F] truncate">
                              {tm.name}
                            </div>
                            <div className="text-[10px] text-[#6E6E73]">{tm.short_code}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditTeam(tm)}
                            className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#EEF5FF] transition-colors"
                            aria-label={`Edit ${tm.name}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTeamTarget(tm)}
                            className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#FEECEE] transition-colors"
                            aria-label={`Delete ${tm.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setTeamsModalTournamentId(null)}
                className="apple-btn-secondary px-5 py-2 text-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Tournament"
        message={
          deleteTarget
            ? `Delete "${getDisplayCompetitionName(deleteTarget.name)}" (${getCompetitionDisplayFormat(deleteTarget.format, deleteTarget.name)})? This will also remove its tournament teams and any player stats logged under this tournament.`
            : ''
        }
        confirmLabel="Delete Tournament"
        busy={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteMutation.mutateAsync(deleteTarget.id);
          if (teamsModalTournamentId === deleteTarget.id) {
            setTeamsModalTournamentId(null);
          }
          setDeleteTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTeamTarget)}
        title="Delete Tournament Team"
        message={
          deleteTeamTarget
            ? `Remove "${deleteTeamTarget.name}" (${deleteTeamTarget.short_code}) from this tournament? Any player match figures logged against this team will also be removed.`
            : ''
        }
        confirmLabel="Delete Team"
        busy={deleteTeamMutation.isPending}
        onCancel={() => setDeleteTeamTarget(null)}
        onConfirm={async () => {
          if (!deleteTeamTarget) return;
          await deleteTeamMutation.mutateAsync(deleteTeamTarget.id);
          if (editingTeam?.id === deleteTeamTarget.id) {
            resetTeamForm();
          }
          setDeleteTeamTarget(null);
        }}
      />
    </div>
  );
}
