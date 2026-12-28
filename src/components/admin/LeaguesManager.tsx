import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  uploadAssetImage,
  useDeleteLeagueMutation,
  useLeagues,
  useTeams,
  useToggleLeagueActiveMutation,
  useUpsertLeagueMutation,
} from '../../hooks/useQueries';
import { getLeagueTheme } from '../../lib/constants';
import { getDisplayCompetitionName } from '../../lib/resultsLeague';
import { leagueFormSchema } from '../../lib/validation';
import type { LeagueFormat, LeagueWithCounts } from '../../types/database';
import { ConfirmDialog } from '../ConfirmDialog';
import { LeagueTeamWikipediaImporter } from './LeagueTeamWikipediaImporter';
import { NationalityFlag } from '../NationalityFlag';
import { PlayerAvatar } from '../PlayerAvatar';

const PAGE_SIZE = 8;
const LEAGUE_FORMATS: { value: LeagueFormat; label: string }[] = [
  { value: 'test', label: 'Test' },
  { value: 'odi', label: 'ODI' },
  { value: 't20', label: 'T20' },
  { value: 't20i', label: 'T20I' },
  { value: 't10', label: 'T10' },
  { value: '100 ball', label: '100 Ball' },
];

export function LeaguesManager() {
  const { data: leagues = [], isLoading, isError, error } = useLeagues(false);
  const { data: teams = [], isLoading: teamsLoading } = useTeams(undefined, false);
  const upsertMutation = useUpsertLeagueMutation();
  const toggleActiveMutation = useToggleLeagueActiveMutation();
  const deleteMutation = useDeleteLeagueMutation();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [sortField, setSortField] = useState<'code' | 'name' | 'team_count'>('code');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LeagueWithCounts | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCountry, setFormCountry] = useState('');
  const [formSeason, setFormSeason] = useState('');
  const [formFormat, setFormFormat] = useState<LeagueFormat>('t20');
  const [formLogoUrl, setFormLogoUrl] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [teamImportLeague, setTeamImportLeague] = useState<LeagueWithCounts | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LeagueWithCounts | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leagues
      .filter((l) => {
        if (statusFilter === 'ACTIVE' && !l.is_active) return false;
        if (statusFilter === 'INACTIVE' && l.is_active) return false;
        if (
          q &&
          !l.code.toLowerCase().includes(q) &&
          !l.name.toLowerCase().includes(q) &&
          !l.country.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortAsc ? 1 : -1;
        if (sortField === 'team_count') return (a.team_count - b.team_count) * dir;
        return a[sortField].localeCompare(b[sortField]) * dir;
      });
  }, [leagues, search, statusFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreate = () => {
    setEditing(null);
    setFormCode('');
    setFormName('');
    setFormCountry('');
    setFormSeason('2025');
    setFormFormat('t20');
    setFormLogoUrl('');
    setFormActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (league: LeagueWithCounts) => {
    setEditing(league);
    setFormCode(league.code);
    setFormName(league.name);
    setFormCountry(league.country);
    setFormSeason(league.season);
    setFormFormat(league.format ?? 't20');
    setFormLogoUrl(league.logo_url ?? '');
    setFormActive(league.is_active);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = leagueFormSchema.safeParse({
      code: formCode,
      name: formName,
      country: formCountry,
      season: formSeason,
      format: formFormat,
      logo_url: formLogoUrl || null,
      is_active: formActive,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid league details');
      return;
    }

    try {
      await upsertMutation.mutateAsync({
        id: editing?.id,
        ...parsed.data,
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save league');
    }
  };

  const handleLogoFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setUploadingLogo(true);
    try {
      const publicUrl = await uploadAssetImage(file, 'leagues');
      setFormLogoUrl(publicUrl);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to upload league logo'
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSort = (field: 'code' | 'name' | 'team_count') => {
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
      <div className="apple-card bg-white p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3 flex-1">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search leagues"
              className="apple-input w-full pl-10 pr-3.5 py-2 text-xs"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE');
              setPage(1);
            }}
            className="apple-input w-[40%] min-w-[112px] shrink-0 px-2.5 py-2 text-xs font-semibold sm:w-auto sm:px-3"
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="apple-btn-primary self-start px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add League</span>
        </button>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="apple-card bg-white h-60" />
      ) : isError ? (
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-4 text-xs font-medium text-[#1D1D1F]">
          {error instanceof Error ? error.message : 'Failed to load leagues'}
        </div>
      ) : (
        <div className="apple-card bg-white overflow-hidden">
          <div className="divide-y divide-black/[0.05] sm:hidden">
            {rows.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#6E6E73]">
                No leagues match your filter.
              </p>
            ) : (
              rows.map((league) => (
                <article key={league.id} className="space-y-3 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PlayerAvatar
                      name={league.code}
                      imageUrl={league.logo_url}
                      accentHex={getLeagueTheme(league.code).accent}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[#1D1D1F]">
                        {getDisplayCompetitionName(league.code)}
                      </p>
                      <p className="text-xs text-[#6E6E73]">
                        {getDisplayCompetitionName(league.name)}
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                    <div className="min-w-0">
                      <dt className="text-[10px] text-[#86868B]">Country</dt>
                      <dd className="mt-0.5 flex items-center gap-1.5 text-[#1D1D1F]">
                        <NationalityFlag nationality={league.country} size="sm" />
                        <span className="truncate">{league.country}</span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-[#86868B]">Season</dt>
                      <dd className="mt-0.5 text-[#1D1D1F]">{league.season}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-[#86868B]">Format</dt>
                      <dd className="mt-0.5 uppercase text-[#1D1D1F]">
                        {league.format ?? 't20'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-[#86868B]">Teams</dt>
                      <dd className="mt-0.5 text-[#1D1D1F]">{league.team_count}</dd>
                    </div>
                  </dl>

                  <div className="flex items-center justify-between border-t border-black/[0.05] pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        toggleActiveMutation.mutate({
                          id: league.id,
                          is_active: !league.is_active,
                        })
                      }
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        league.is_active
                          ? 'bg-[#E8F8EE] text-[#1D1D1F] hover:bg-[#D4F3DF]'
                          : 'bg-[#FEECEE] text-[#1D1D1F] hover:bg-[#FDD8DD]'
                      }`}
                    >
                      {league.is_active ? 'Active' : 'Inactive'}
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setTeamImportLeague(league)}
                        disabled={teamsLoading}
                        className="inline-flex rounded-lg p-2 text-[#6E6E73] hover:bg-[#EEF5FF] hover:text-[#1D1D1F] disabled:opacity-50"
                        aria-label={`Import teams for ${getDisplayCompetitionName(league.code)}`}
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(league)}
                        className="inline-flex rounded-lg p-2 text-[#6E6E73] hover:bg-[#EEF5FF] hover:text-[#1D1D1F]"
                        aria-label={`Edit ${getDisplayCompetitionName(league.code)}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(league)}
                        className="inline-flex rounded-lg p-2 text-[#6E6E73] hover:bg-[#FEECEE] hover:text-[#1D1D1F]"
                        aria-label={`Delete ${getDisplayCompetitionName(league.code)}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>

          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] bg-[#FAFAFC] text-xs font-medium text-[#6E6E73]">
                  <th className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSort('code')}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#1D1D1F]"
                    >
                      Code <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#1D1D1F]"
                    >
                      Name <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">Country</th>
                  <th className="px-3 py-2">Season</th>
                  <th className="px-3 py-2">Format</th>
                  <th className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('team_count')}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#1D1D1F]"
                    >
                      Teams <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] text-xs text-[#1D1D1F]">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-[#6E6E73]">
                      No leagues match your filter.
                    </td>
                  </tr>
                ) : (
                  rows.map((league) => (
                    <tr key={league.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <PlayerAvatar
                            name={league.code}
                            imageUrl={league.logo_url}
                            accentHex={getLeagueTheme(league.code).accent}
                            size="sm"
                          />
                          <span className="font-medium">
                            {getDisplayCompetitionName(league.code)}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 font-medium">{getDisplayCompetitionName(league.name)}</td>
                      <td className="px-3 py-2 text-[#6E6E73]">
                        <span className="inline-flex items-center gap-1.5">
                          <NationalityFlag nationality={league.country} size="sm" />
                          <span>{league.country}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2 ">{league.season}</td>
                      <td className="px-3 py-2">
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-[#EEF5FF] text-[11px] font-semibold uppercase">
                          {league.format ?? 't20'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-medium ">
                        {league.team_count}
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            toggleActiveMutation.mutate({
                              id: league.id,
                              is_active: !league.is_active,
                            })
                          }
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                            league.is_active
                              ? 'bg-[#E8F8EE] text-[#1D1D1F] hover:bg-[#D4F3DF]'
                              : 'bg-[#FEECEE] text-[#1D1D1F] hover:bg-[#FDD8DD]'
                          }`}
                        >
                          {league.is_active ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setTeamImportLeague(league)}
                          disabled={teamsLoading}
                          className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#EEF5FF] inline-flex disabled:opacity-50"
                          aria-label={`Import teams for ${getDisplayCompetitionName(league.code)}`}
                          title="Import teams from Wikipedia"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(league)}
                          className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#EEF5FF] inline-flex transition-colors"
                          aria-label={`Edit ${getDisplayCompetitionName(league.code)}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(league)}
                          className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#FEECEE] inline-flex transition-colors"
                          aria-label={`Delete ${getDisplayCompetitionName(league.code)}`}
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

          {/* Pagination */}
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

      {/* Create / Edit Page */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F5F5F3] p-4 dark:bg-[#111312] sm:p-8">
          <div className="mx-auto w-full max-w-3xl">
            <div className="apple-card bg-white p-6 dark:bg-[#1C1C21]">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-3.5 mb-4">
              <h3 className="font-display text-lg text-[#1D1D1F]">
                {editing ? `Edit League (${editing.code})` : 'Create League'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#6E6E73] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Leagues
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Code</label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="IPL"
                    className="apple-input w-full px-3 py-2 text-sm uppercase font-semibold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Season</label>
                  <input
                    type="text"
                    value={formSeason}
                    onChange={(e) => setFormSeason(e.target.value)}
                    placeholder="2025"
                    className="apple-input w-full px-3 py-2 text-sm font-display "
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">League Name</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Indian Premier League"
                  className="apple-input w-full px-3 py-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Country</label>
                <input
                  type="text"
                  value={formCountry}
                  onChange={(e) => setFormCountry(e.target.value)}
                  placeholder="India"
                  className="apple-input w-full px-3 py-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Format</label>
                <select
                  value={formFormat}
                  onChange={(e) => setFormFormat(e.target.value as LeagueFormat)}
                  className="apple-input w-full px-3 py-2 text-sm"
                  required
                >
                  {LEAGUE_FORMATS.map((format) => (
                    <option key={format.value} value={format.value}>
                      {format.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="apple-surface p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1D1D1F]">
                    League Logo (Supabase Storage)
                  </span>
                  <PlayerAvatar
                    name={formCode || formName || 'LG'}
                    imageUrl={formLogoUrl}
                    accentHex={getLeagueTheme(formCode || 'IPL').accent}
                    size="sm"
                  />
                </div>
                <label className="apple-btn-white px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingLogo ? 'Uploading' : 'Upload PNG/JPG/WebP'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoFile}
                    disabled={uploadingLogo}
                    className="hidden"
                  />
                </label>
                <input
                  type="url"
                  value={formLogoUrl}
                  onChange={(e) => setFormLogoUrl(e.target.value)}
                  placeholder="Or paste https:// logo URL"
                  className="apple-input bg-white w-full px-3 py-1.5 text-xs"
                />
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#007AFF]"
                />
                <span className="text-xs font-semibold text-[#1D1D1F]">Active League</span>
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
                  disabled={upsertMutation.isPending || uploadingLogo}
                  className="apple-btn-primary px-5 py-2 text-xs"
                >
                  {upsertMutation.isPending ? 'Saving' : 'Save League'}
                </button>
              </div>
            </form>
          </div>
        </div>
        </div>
      )}

      {teamImportLeague && (
        <LeagueTeamWikipediaImporter
          league={teamImportLeague}
          teams={teams}
          onClose={() => setTeamImportLeague(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete League"
        message={`Delete ${deleteTarget?.name} (${deleteTarget?.code})? All teams, players, and squads in this league will also be deleted.`}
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
