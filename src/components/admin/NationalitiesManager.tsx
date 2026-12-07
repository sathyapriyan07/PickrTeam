import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Edit3, Flag, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import {
  uploadAssetImage,
  useDeleteNationalityFlagMutation,
  useNationalityFlags,
  usePlayers,
  useUpsertNationalityFlagMutation,
} from '../../hooks/useQueries';
import { NATIONALITIES, sanitizeUrl } from '../../lib/constants';
import { nationalityFlagFormSchema } from '../../lib/validation';
import type { NationalityFlag as NationalityFlagRecord } from '../../types/database';
import { ConfirmDialog } from '../ConfirmDialog';

interface NationalityRow {
  nationality: string;
  flagRecord: NationalityFlagRecord | null;
  playerCount: number;
}

const PAGE_SIZE = 10;

export function NationalitiesManager() {
  const { data: flags = [], isLoading, isError, error } = useNationalityFlags();
  const { data: players = [] } = usePlayers(undefined, false);
  const upsertMutation = useUpsertNationalityFlagMutation();
  const deleteMutation = useDeleteNationalityFlagMutation();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'WITH_FLAG' | 'MISSING'>('ALL');
  const [page, setPage] = useState(1);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NationalityFlagRecord | null>(null);
  const [formNationality, setFormNationality] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const [formFlagUrl, setFormFlagUrl] = useState('');
  const [uploadingFlag, setUploadingFlag] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<NationalityFlagRecord | null>(null);

  const allNationalityNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const nat of NATIONALITIES) {
      map.set(nat.toLowerCase(), nat);
    }
    for (const p of players) {
      const trimmed = p.nationality?.trim();
      if (trimmed && !map.has(trimmed.toLowerCase())) {
        map.set(trimmed.toLowerCase(), trimmed);
      }
    }
    for (const f of flags) {
      const trimmed = f.nationality?.trim();
      if (trimmed) {
        map.set(trimmed.toLowerCase(), trimmed);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [players, flags]);

  const rows = useMemo<NationalityRow[]>(() => {
    const flagByKey = new Map<string, NationalityFlagRecord>();
    for (const f of flags) {
      flagByKey.set(f.nationality.trim().toLowerCase(), f);
    }

    const counts = new Map<string, number>();
    for (const p of players) {
      const key = p.nationality?.trim().toLowerCase();
      if (key) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }

    const q = search.trim().toLowerCase();
    return allNationalityNames
      .map((nat) => {
        const key = nat.trim().toLowerCase();
        return {
          nationality: nat,
          flagRecord: flagByKey.get(key) ?? null,
          playerCount: counts.get(key) ?? 0,
        };
      })
      .filter((row) => {
        if (statusFilter === 'WITH_FLAG' && !row.flagRecord) return false;
        if (statusFilter === 'MISSING' && row.flagRecord) return false;
        if (q && !row.nationality.toLowerCase().includes(q)) return false;
        return true;
      });
  }, [allNationalityNames, flags, players, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreate = (presetNationality = '') => {
    const matched = presetNationality
      ? flags.find(
          (f) => f.nationality.trim().toLowerCase() === presetNationality.trim().toLowerCase()
        ) ?? null
      : null;

    setEditing(matched);
    setFormNationality(presetNationality);
    setCustomMode(false);
    setFormFlagUrl(matched?.flag_url ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (record: NationalityFlagRecord) => {
    setEditing(record);
    setFormNationality(record.nationality);
    setCustomMode(false);
    setFormFlagUrl(record.flag_url);
    setFormError(null);
    setModalOpen(true);
  };

  const handleFlagFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setUploadingFlag(true);
    try {
      const publicUrl = await uploadAssetImage(file, 'flags');
      setFormFlagUrl(publicUrl);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to upload flag image');
    } finally {
      setUploadingFlag(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = nationalityFlagFormSchema.safeParse({
      nationality: formNationality,
      flag_url: formFlagUrl,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid flag details');
      return;
    }

    try {
      await upsertMutation.mutateAsync({
        id: editing?.id,
        nationality: parsed.data.nationality,
        flag_url: parsed.data.flag_url,
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save nationality flag');
    }
  };

  const previewUrl = sanitizeUrl(formFlagUrl);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="apple-card bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search nationality..."
              className="apple-input w-full pl-10 pr-3.5 py-2 text-xs"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | 'WITH_FLAG' | 'MISSING');
              setPage(1);
            }}
            className="apple-input px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">All Nationalities ({allNationalityNames.length})</option>
            <option value="WITH_FLAG">Flag Uploaded ({flags.length})</option>
            <option value="MISSING">Missing Flag</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => openCreate('')}
          className="apple-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Upload Flag</span>
        </button>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="apple-card bg-white h-60 animate-pulse" />
      ) : isError ? (
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-4 text-xs font-medium text-[#B42318]">
          {error instanceof Error ? error.message : 'Failed to load nationality flags'}
        </div>
      ) : (
        <div className="apple-card bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] bg-[#FAFAFC] text-xs font-semibold text-[#6E6E73]">
                  <th className="px-4 py-3">Flag</th>
                  <th className="px-4 py-3">Nationality / Country</th>
                  <th className="px-4 py-3 text-right">Players</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] text-xs text-[#1D1D1F]">
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-[#6E6E73]">
                      No nationalities match your filter.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((row) => {
                    const url = sanitizeUrl(row.flagRecord?.flag_url);
                    return (
                      <tr key={row.nationality} className="hover:bg-[#F5F5F7]/70 transition-colors">
                        <td className="px-4 py-2.5">
                          {url ? (
                            <img
                              src={url}
                              alt={`${row.nationality} flag`}
                              referrerPolicy="no-referrer"
                              className="w-8 h-5 rounded-[4px] object-cover border border-black/15 dark:border-white/20"
                            />
                          ) : (
                            <div className="w-8 h-5 rounded-[4px] border border-dashed border-black/15 flex items-center justify-center text-[#86868B]">
                              <Flag className="w-3 h-3" />
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{row.nationality}</td>
                        <td className="px-4 py-2.5 text-right font-display font-bold tabular-nums">
                          {row.playerCount}
                        </td>
                        <td className="px-4 py-2.5">
                          {row.flagRecord ? (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#E8F8EE] text-[#136B36]">
                              Uploaded
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F5F5F7] text-[#6E6E73]">
                              Not Set
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                          {row.flagRecord ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(row.flagRecord as NationalityFlagRecord)}
                                className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#007AFF] hover:bg-[#EEF5FF] inline-flex transition-colors"
                                aria-label={`Edit flag for ${row.nationality}`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget(row.flagRecord as NationalityFlagRecord)
                                }
                                className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#FF3B30] hover:bg-[#FEECEE] inline-flex transition-colors"
                                aria-label={`Delete flag for ${row.nationality}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openCreate(row.nationality)}
                              className="apple-btn-white px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                            >
                              <Upload className="w-3 h-3" />
                              <span>Upload</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-black/[0.06] bg-[#FAFAFC] px-4 py-2.5 flex items-center justify-between text-xs font-medium text-[#6E6E73]">
            <span className="tabular-nums">
              Page {safePage} of {totalPages} ({rows.length} total)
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

      {/* Upload / Edit Flag Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-sm p-4">
          <div className="apple-sheet w-full max-w-md p-6">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-3.5 mb-4">
              <h3 className="font-display text-lg text-[#1D1D1F]">
                {editing ? `Edit Flag (${editing.nationality})` : 'Upload Nationality Flag'}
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
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                  Nationality / Country
                </label>
                {customMode ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={formNationality}
                      onChange={(e) => setFormNationality(e.target.value)}
                      placeholder="Enter country name"
                      className="apple-input flex-1 px-3 py-2 text-sm"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCustomMode(false);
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
                        setCustomMode(true);
                        setFormNationality('');
                      } else {
                        setFormNationality(e.target.value);
                      }
                    }}
                    className="apple-input w-full px-3 py-2 text-xs font-semibold"
                    required
                  >
                    <option value="">Select Nationality</option>
                    {allNationalityNames.map((nat) => (
                      <option key={nat} value={nat}>
                        {nat}
                      </option>
                    ))}
                    <option value="__CUSTOM__">Other (Custom)...</option>
                  </select>
                )}
              </div>

              <div className="apple-surface p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1D1D1F]">
                    Flag Image (Supabase Storage)
                  </span>
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={formNationality || 'Flag preview'}
                      referrerPolicy="no-referrer"
                      className="w-8 h-5 rounded-[4px] object-cover border border-black/15 dark:border-white/20"
                    />
                  ) : (
                    <div className="w-8 h-5 rounded-[4px] border border-dashed border-black/15 flex items-center justify-center text-[#86868B]">
                      <Flag className="w-3 h-3" />
                    </div>
                  )}
                </div>

                <label className="apple-btn-white px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingFlag ? 'Uploading...' : 'Upload PNG/JPG/WebP/SVG'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleFlagFile}
                    disabled={uploadingFlag}
                    className="hidden"
                  />
                </label>

                <input
                  type="url"
                  value={formFlagUrl}
                  onChange={(e) => setFormFlagUrl(e.target.value)}
                  placeholder="Or paste https:// flag image URL"
                  className="apple-input bg-white w-full px-3 py-1.5 text-xs"
                />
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
                  disabled={upsertMutation.isPending || uploadingFlag}
                  className="apple-btn-primary px-5 py-2 text-xs"
                >
                  {upsertMutation.isPending ? 'Saving...' : 'Save Flag'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Nationality Flag"
        message={`Remove the uploaded flag image for ${deleteTarget?.nationality}?`}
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
