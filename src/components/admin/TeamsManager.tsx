import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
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
  useDeleteTeamMutation,
  useLeagues,
  useTeams,
  useToggleTeamActiveMutation,
  useUpsertTeamMutation,
} from '../../hooks/useQueries';
import { teamFormSchema } from '../../lib/validation';
import { fetchWikipediaTeamBranding } from '../../lib/wikipediaTeamBranding';
import {
  searchWikipediaArticles,
  type WikipediaSearchResult,
} from '../../lib/wikipediaPlayerInfo';
import type { Team } from '../../types/database';
import { ConfirmDialog } from '../ConfirmDialog';
import { PlayerAvatar } from '../PlayerAvatar';
import { PlayerJerseyAvatar } from '../player/PlayerJerseyAvatar';

export function TeamsManager() {
  const { data: leagues = [] } = useLeagues(false);
  const { data: teams = [], isLoading, isError, error } = useTeams(undefined, false);
  const upsertMutation = useUpsertTeamMutation();
  const toggleActiveMutation = useToggleTeamActiveMutation();
  const deleteMutation = useDeleteTeamMutation();

  const [search, setSearch] = useState('');
  const [leagueFilter, setLeagueFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [sortField, setSortField] = useState<'short_code' | 'name'>('name');
  const [sortAsc, setSortAsc] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Team | null>(null);
  const [formLeagueId, setFormLeagueId] = useState('');
  const [formName, setFormName] = useState('');
  const [formShortCode, setFormShortCode] = useState('');
  const [formColorHex, setFormColorHex] = useState('#007AFF');
  const [formLogoUrl, setFormLogoUrl] = useState('');
  const [formJerseyUrl, setFormJerseyUrl] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingJersey, setUploadingJersey] = useState(false);
  const [wikipediaSearchQuery, setWikipediaSearchQuery] = useState('');
  const [wikipediaSearchResults, setWikipediaSearchResults] = useState<WikipediaSearchResult[]>(
    []
  );
  const [wikipediaSelectedTitle, setWikipediaSelectedTitle] = useState('');
  const [wikipediaSearchLoading, setWikipediaSearchLoading] = useState(false);
  const [wikipediaImportLoading, setWikipediaImportLoading] = useState(false);
  const [wikipediaImportNotice, setWikipediaImportNotice] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const wikipediaSearchRequestId = useRef(0);
  const wikipediaImportRequestId = useRef(0);

  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);

  const closeTeamForm = () => {
    wikipediaSearchRequestId.current += 1;
    wikipediaImportRequestId.current += 1;
    setWikipediaSearchLoading(false);
    setWikipediaImportLoading(false);
    setModalOpen(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teams
      .filter((t) => {
        if (leagueFilter !== 'ALL' && t.league_id !== leagueFilter) return false;
        if (statusFilter === 'ACTIVE' && !t.is_active) return false;
        if (statusFilter === 'INACTIVE' && t.is_active) return false;
        if (
          q &&
          !t.name.toLowerCase().includes(q) &&
          !t.short_code.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortAsc ? 1 : -1;
        return a[sortField].localeCompare(b[sortField]) * dir;
      });
  }, [teams, search, leagueFilter, statusFilter, sortField, sortAsc]);

  const rows = filtered;

  const openCreate = () => {
    wikipediaSearchRequestId.current += 1;
    wikipediaImportRequestId.current += 1;
    setEditing(null);
    setFormLeagueId(leagues[0]?.id ?? '');
    setFormName('');
    setFormShortCode('');
    setFormColorHex('#007AFF');
    setFormLogoUrl('');
    setFormJerseyUrl('');
    setFormActive(true);
    setFormError(null);
    setWikipediaSearchQuery('');
    setWikipediaSearchResults([]);
    setWikipediaSelectedTitle('');
    setWikipediaSearchLoading(false);
    setWikipediaImportLoading(false);
    setWikipediaImportNotice(null);
    setModalOpen(true);
  };

  const openEdit = (team: Team) => {
    wikipediaSearchRequestId.current += 1;
    wikipediaImportRequestId.current += 1;
    setEditing(team);
    setFormLeagueId(team.league_id);
    setFormName(team.name);
    setFormShortCode(team.short_code);
    setFormColorHex(team.color_hex);
    setFormLogoUrl(team.logo_url ?? '');
    setFormJerseyUrl(team.jersey_image_url ?? '');
    setFormActive(team.is_active);
    setFormError(null);
    setWikipediaSearchQuery(team.name);
    setWikipediaSearchResults([]);
    setWikipediaSelectedTitle('');
    setWikipediaSearchLoading(false);
    setWikipediaImportLoading(false);
    setWikipediaImportNotice(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = teamFormSchema.safeParse({
      league_id: formLeagueId,
      name: formName,
      short_code: formShortCode,
      color_hex: formColorHex,
      logo_url: formLogoUrl || null,
      jersey_image_url: formJerseyUrl || null,
      is_active: formActive,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid team fields');
      return;
    }

    try {
      await upsertMutation.mutateAsync({
        id: editing?.id,
        ...parsed.data,
      });
      closeTeamForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save team');
    }
  };

  const searchWikipediaTeam = async () => {
    const query = wikipediaSearchQuery.trim() || formName.trim() || formShortCode.trim();
    if (!query) {
      setWikipediaImportNotice({
        type: 'error',
        text: 'Enter a team name to search Wikipedia.',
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
          type: 'warning',
          text: `No Wikipedia articles matched "${query}".`,
        });
      }
    } catch (error) {
      if (requestId !== wikipediaSearchRequestId.current) return;
      setWikipediaImportNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not search Wikipedia.',
      });
    } finally {
      if (requestId === wikipediaSearchRequestId.current) setWikipediaSearchLoading(false);
    }
  };

  const importWikipediaTeamBranding = async () => {
    if (!wikipediaSelectedTitle) {
      setWikipediaImportNotice({
        type: 'error',
        text: 'Search Wikipedia and select a team article before importing.',
      });
      return;
    }

    const requestId = ++wikipediaImportRequestId.current;
    setWikipediaImportLoading(true);
    setWikipediaImportNotice(null);
    try {
      const branding = await fetchWikipediaTeamBranding(wikipediaSelectedTitle);
      if (requestId !== wikipediaImportRequestId.current) return;

      const importedFields: string[] = [];
      if (branding.colorHex) {
        setFormColorHex(branding.colorHex);
        importedFields.push('team color');
      }
      if (branding.logoUrl) {
        setFormLogoUrl(branding.logoUrl);
        importedFields.push('logo');
      }

      setWikipediaImportNotice({
        type: branding.logoNotice || importedFields.length === 0 ? 'warning' : 'success',
        text: `${
          importedFields.length
            ? `Imported ${importedFields.join(' and ')} from ${wikipediaSelectedTitle}.`
            : `No importable logo or team color was found in ${wikipediaSelectedTitle}.`
        }${branding.logoNotice ? ` ${branding.logoNotice}` : ''}`,
      });
    } catch (error) {
      if (requestId !== wikipediaImportRequestId.current) return;
      setWikipediaImportNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not import team branding.',
      });
    } finally {
      if (requestId === wikipediaImportRequestId.current) setWikipediaImportLoading(false);
    }
  };

  const handleLogoFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setUploadingLogo(true);
    try {
      const publicUrl = await uploadAssetImage(file, 'teams');
      setFormLogoUrl(publicUrl);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to upload team logo'
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleJerseyFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setUploadingJersey(true);
    try {
      const publicUrl = await uploadAssetImage(file, 'teams');
      setFormJerseyUrl(publicUrl);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to upload team jersey image'
      );
    } finally {
      setUploadingJersey(false);
      e.target.value = '';
    }
  };

  const handleSort = (field: 'short_code' | 'name') => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  return (
    <div className="space-y-4">
      <div className="apple-card bg-white p-3 flex flex-col sm:flex-row sm:items-end gap-2.5">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
              placeholder="Search teams"
              className="apple-input w-full py-1.5 pl-9 pr-3 text-[11px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={leagueFilter}
              onChange={(e) => {
                setLeagueFilter(e.target.value);
              }}
              className="apple-input w-full min-w-0 px-2 py-1.5 text-[11px] font-semibold"
            >
              <option value="ALL">All Leagues</option>
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE');
              }}
              className="apple-input w-full min-w-0 px-2 py-1.5 text-[11px] font-semibold"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="apple-btn-primary w-full px-3 py-1.5 text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap sm:w-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Team</span>
        </button>
      </div>

      {isLoading ? (
        <div className="apple-card bg-white h-60" />
      ) : isError ? (
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-4 text-xs font-medium text-[#1D1D1F]">
          {error instanceof Error ? error.message : 'Failed to load teams'}
        </div>
      ) : (
        <div className="apple-card bg-white overflow-hidden">
          <div className="divide-y divide-black/[0.05] sm:hidden">
            {rows.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#6E6E73]">
                No teams match your filters.
              </p>
            ) : (
              rows.map((team) => (
                <article key={team.id} className="space-y-3 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PlayerAvatar
                      name={team.short_code}
                      imageUrl={team.logo_url}
                      accentHex={team.color_hex}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#1D1D1F]">
                        {team.short_code}
                      </p>
                      <p className="text-xs text-[#6E6E73]">{team.name}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#F5F5F7] px-2 py-1 text-[11px] font-medium text-[#6E6E73]">
                      {team.league?.code ?? '—'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t border-black/[0.05] pt-2 pl-11">
                    <div className="flex items-center gap-2 text-[11px] text-[#6E6E73]">
                      <span
                        className="h-3.5 w-3.5 rounded-md border border-black/10"
                        style={{ backgroundColor: team.color_hex }}
                        aria-hidden="true"
                      />
                      <span>{team.color_hex}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          toggleActiveMutation.mutate({
                            id: team.id,
                            is_active: !team.is_active,
                          })
                        }
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          team.is_active
                            ? 'bg-[#E8F8EE] text-[#1D1D1F] hover:bg-[#D4F3DF]'
                            : 'bg-[#FEECEE] text-[#1D1D1F] hover:bg-[#FDD8DD]'
                        }`}
                      >
                        {team.is_active ? 'Active' : 'Inactive'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(team)}
                        className="inline-flex rounded-lg p-2 text-[#6E6E73] hover:bg-[#EEF5FF] hover:text-[#1D1D1F]"
                        aria-label={`Edit ${team.name}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(team)}
                        className="inline-flex rounded-lg p-2 text-[#6E6E73] hover:bg-[#FEECEE] hover:text-[#1D1D1F]"
                        aria-label={`Delete ${team.name}`}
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
                  <th className="px-3 py-2">League</th>
                  <th className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleSort('short_code')}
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
                      Team Name <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2">Color</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] text-xs text-[#1D1D1F]">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-[#6E6E73]">
                      No teams match your filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((team) => (
                    <tr key={team.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                      <td className="px-3 py-2 font-medium text-[#6E6E73]">
                        {team.league?.code ?? '—'}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <PlayerAvatar
                            name={team.short_code}
                            imageUrl={team.logo_url}
                            accentHex={team.color_hex}
                            size="sm"
                          />
                          <span className="font-medium">{team.short_code}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 font-medium">{team.name}</td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 text-[#6E6E73]">
                          <span
                            className="w-3.5 h-3.5 rounded-md border border-black/10 inline-block"
                            style={{ backgroundColor: team.color_hex }}
                          />
                          {team.color_hex}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            toggleActiveMutation.mutate({
                              id: team.id,
                              is_active: !team.is_active,
                            })
                          }
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                            team.is_active
                              ? 'bg-[#E8F8EE] text-[#1D1D1F] hover:bg-[#D4F3DF]'
                              : 'bg-[#FEECEE] text-[#1D1D1F] hover:bg-[#FDD8DD]'
                          }`}
                        >
                          {team.is_active ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(team)}
                          className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#EEF5FF] inline-flex transition-colors"
                          aria-label={`Edit ${team.name}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(team)}
                          className="p-1 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#FEECEE] inline-flex transition-colors"
                          aria-label={`Delete ${team.name}`}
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

          <div className="border-t border-black/[0.06] bg-[#FAFAFC] px-3 py-2 text-xs font-normal text-[#6E6E73]">
            Showing {filtered.length} of {teams.length} teams
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F5F5F3] p-4 dark:bg-[#111312] sm:p-8">
          <div className="mx-auto w-full max-w-3xl">
            <div className="apple-card bg-white p-6 dark:bg-[#1C1C21]">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-3.5 mb-4">
              <h3 className="font-display text-lg text-[#1D1D1F]">
                {editing ? `Edit Team (${editing.short_code})` : 'Create Team'}
              </h3>
              <button
                type="button"
                onClick={closeTeamForm}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#6E6E73] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Teams
              </button>
            </div>

            <div className="mb-4 space-y-2.5 rounded-xl border border-black/[0.08] p-3.5">
              <div>
                <p className="text-xs font-semibold text-[#1D1D1F]">
                  Import logo and color from Wikipedia
                </p>
                <p className="mt-1 text-[11px] text-[#6E6E73]">
                  Search for the team article. Color codes are imported when available; logos are
                  imported automatically only when marked public domain or CC0.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  type="search"
                  value={wikipediaSearchQuery}
                  onChange={(event) => {
                    wikipediaSearchRequestId.current += 1;
                    wikipediaImportRequestId.current += 1;
                    setWikipediaSearchLoading(false);
                    setWikipediaImportLoading(false);
                    setWikipediaSearchQuery(event.target.value);
                    setWikipediaSearchResults([]);
                    setWikipediaSelectedTitle('');
                    setWikipediaImportNotice(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void searchWikipediaTeam();
                    }
                  }}
                  aria-label="Search Wikipedia for a team article"
                  placeholder={formName || formShortCode || 'Search team articles'}
                  className="apple-input min-w-0 flex-1 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void searchWikipediaTeam()}
                  disabled={wikipediaSearchLoading || wikipediaImportLoading}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-black/10 px-3 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-black/[0.03] disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  {wikipediaSearchLoading ? 'Searching…' : 'Search'}
                </button>
              </div>
              {wikipediaSearchResults.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Wikipedia team articles"
                  className="max-h-36 overflow-y-auto rounded-lg border border-black/[0.08]"
                >
                  {wikipediaSearchResults.map((result) => (
                    <button
                      key={result.title}
                      type="button"
                      role="option"
                      aria-selected={wikipediaSelectedTitle === result.title}
                      onClick={() => {
                        wikipediaImportRequestId.current += 1;
                        setWikipediaImportLoading(false);
                        setWikipediaSelectedTitle(result.title);
                        setWikipediaImportNotice(null);
                      }}
                      className={`block w-full border-b border-black/[0.05] px-3 py-2 text-left text-xs last:border-b-0 ${
                        wikipediaSelectedTitle === result.title
                          ? 'bg-black/[0.05] font-semibold text-[#1D1D1F]'
                          : 'text-[#3A3A3C] hover:bg-black/[0.03]'
                      }`}
                    >
                      {result.title}
                    </button>
                  ))}
                </div>
              )}
              {wikipediaSelectedTitle && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[11px] text-[#6E6E73]">
                    Selected: {wikipediaSelectedTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => void importWikipediaTeamBranding()}
                    disabled={wikipediaImportLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-3 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:bg-black/[0.03] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {wikipediaImportLoading ? 'Importing…' : 'Import logo and color'}
                  </button>
                </div>
              )}
              {wikipediaImportNotice && (
                <p
                  role={wikipediaImportNotice.type === 'error' ? 'alert' : 'status'}
                  className={`text-[11px] ${
                    wikipediaImportNotice.type === 'error'
                      ? 'text-red-600'
                      : wikipediaImportNotice.type === 'warning'
                      ? 'text-amber-700'
                      : 'text-[#238636]'
                  }`}
                >
                  {wikipediaImportNotice.text}
                </p>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">League</label>
                <select
                  value={formLeagueId}
                  onChange={(e) => setFormLeagueId(e.target.value)}
                  className="apple-input w-full px-3 py-2 text-sm font-medium"
                  required
                >
                  {leagues.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Short Code</label>
                  <input
                    type="text"
                    value={formShortCode}
                    onChange={(e) => setFormShortCode(e.target.value)}
                    placeholder="MI"
                    className="apple-input w-full px-3 py-2 text-sm uppercase font-semibold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Color Hex</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/.test(formColorHex) ? formColorHex : '#007AFF'}
                      onChange={(e) => setFormColorHex(e.target.value.toUpperCase())}
                      className="w-10 h-10 rounded-xl border border-black/10 bg-white cursor-pointer p-0.5"
                    />
                    <input
                      type="text"
                      value={formColorHex}
                      onChange={(e) => setFormColorHex(e.target.value)}
                      className="apple-input flex-1 px-3 py-2 text-sm uppercase"
                      required
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Team Name</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Mumbai Indians"
                  className="apple-input w-full px-3 py-2 text-sm"
                  required
                />
              </div>

              <div className="apple-surface p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1D1D1F]">
                    Team Logo
                  </span>
                  <PlayerAvatar
                    name={formShortCode || formName || 'TM'}
                    imageUrl={formLogoUrl}
                    accentHex={/^#[0-9A-Fa-f]{6}$/.test(formColorHex) ? formColorHex : '#007AFF'}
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

              <div className="apple-surface p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-[#1D1D1F]">
                      Common Jersey Image
                    </span>
                    <span className="text-[10px] text-[#6E6E73]">
                      Transparent PNG/WebP works best for player cards.
                    </span>
                  </div>
                  <PlayerJerseyAvatar
                    name={formName || formShortCode || 'Team'}
                    jerseyUrl={formJerseyUrl}
                    teamColor={formColorHex}
                    className="h-14 w-14 shrink-0 rounded-lg border border-black/10"
                  />
                </div>
                <label className="apple-btn-white px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingJersey ? 'Uploading' : 'Upload PNG/JPG/WebP'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleJerseyFile}
                    disabled={uploadingJersey}
                    className="hidden"
                  />
                </label>
                <input
                  type="url"
                  value={formJerseyUrl}
                  onChange={(e) => setFormJerseyUrl(e.target.value)}
                  placeholder="Or paste https:// jersey image URL"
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
                <span className="text-xs font-semibold text-[#1D1D1F]">Active Team</span>
              </label>

              {formError && (
                <div className="rounded-xl bg-[#FEECEE] border border-[#FF3B30]/20 p-2.5 text-xs font-medium text-[#1D1D1F]">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeTeamForm}
                  className="apple-btn-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    upsertMutation.isPending ||
                    uploadingLogo ||
                    uploadingJersey ||
                    wikipediaImportLoading
                  }
                  className="apple-btn-primary px-5 py-2 text-xs"
                >
                  {upsertMutation.isPending ? 'Saving' : 'Save Team'}
                </button>
              </div>
            </form>
          </div>
        </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Team"
        message={`Delete ${deleteTarget?.name} (${deleteTarget?.short_code})? All players assigned to this team will also be deleted.`}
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
