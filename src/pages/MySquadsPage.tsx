import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, CopyPlus, Edit3, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SetupBanner } from '../components/SetupBanner';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  useDeleteSquadMutation,
  useDuplicateSquadMutation,
  useMySquads,
} from '../hooks/useQueries';
import { getLeagueTheme, ROLES_ORDER, sanitizeUrl } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';
import type { Squad } from '../types/database';

export function MySquadsPage() {
  const { user, loading: authLoading } = useAuth();
  const { isDark } = useTheme();
  const { data: squads, isLoading, isError, error } = useMySquads(user?.id);
  const duplicateMutation = useDuplicateSquadMutation();
  const deleteMutation = useDeleteSquadMutation();

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Squad | null>(null);

  if (!isSupabaseConfigured) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  if (authLoading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="apple-card bg-white h-40 animate-pulse" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="apple-card rounded-3xl bg-white p-8 space-y-4">
          <h1 className="font-display text-2xl sm:text-3xl tracking-tight text-[#1D1D1F]">
            Sign In to View Your Squads
          </h1>
          <p className="text-sm text-[#6E6E73]">
            Save, edit, duplicate, and share your custom T20 lineups across IPL,
            BBL, SA20, and MLC.
          </p>
          <Link
            to="/auth?redirect=/my-squads"
            className="inline-block apple-btn-primary rounded-full px-6 py-3 text-xs"
          >
            Sign In / Create Account
          </Link>
        </div>
      </main>
    );
  }

  const handleCopyShare = async (id: string) => {
    const url = `${window.location.origin}/squad/${id}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleDuplicate = async (squad: Squad) => {
    await duplicateMutation.mutateAsync({ squad, userId: user.id });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteMutation.mutateAsync({ squadId: deleteTarget.id, userId: user.id });
    setDeleteTarget(null);
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/[0.08] pb-5">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-medium tracking-tight text-[#1D1D1F]">
            My Saved Squads
          </h1>
          <p className="text-xs text-[#6E6E73] mt-1">
            Signed in as <span className="font-medium text-[#1D1D1F]">{user.email}</span>
          </p>
        </div>
        <Link
          to="/build/IPL"
          className="apple-btn-primary rounded-full px-5 py-2.5 text-xs inline-flex items-center gap-1.5 self-start"
        >
          <Plus className="w-4 h-4" />
          <span>New Squad</span>
        </Link>
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[0, 1].map((idx) => (
            <div key={idx} className="apple-card bg-white h-56 animate-pulse" />
          ))}
        </div>
      )}

      {isError && (
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-6 text-sm font-medium text-[#B42318]">
          {error instanceof Error ? error.message : 'Failed to load saved squads.'}
        </div>
      )}

      {!isLoading && !isError && squads && squads.length === 0 && (
        <div className="apple-card rounded-3xl bg-white p-10 text-center space-y-4">
          <h2 className="font-display text-2xl text-[#1D1D1F]">No Squads Saved Yet</h2>
          <p className="text-sm text-[#6E6E73] max-w-md mx-auto">
            Pick any league to draft 11–25 players (max 8 overseas).
          </p>
          <Link
            to="/"
            className="inline-block apple-btn-primary rounded-full px-6 py-2.5 text-xs"
          >
            Browse Leagues
          </Link>
        </div>
      )}

      {!isLoading && !isError && squads && squads.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {squads.map((squad) => {
            const leagueCode = squad.league?.code ?? 'IPL';
            const theme = getLeagueTheme(leagueCode, isDark);
            const players = squad.players ?? [];
            const captain = players.find((p) => p.id === squad.captain_id);
            const viceCaptain = players.find((p) => p.id === squad.vice_captain_id);

            return (
              <article
                key={squad.id}
                className="apple-card rounded-3xl bg-white flex flex-col justify-between overflow-hidden"
              >
                <div>
                  <div
                    className="border-b border-black/[0.06] px-5 py-3.5 flex items-center justify-between gap-3"
                    style={{ backgroundColor: theme.tintBg }}
                  >
                    <span className="font-display text-sm tracking-wide text-[#1D1D1F]">
                      {leagueCode} {squad.league?.season ? `· ${squad.league.season}` : ''}
                    </span>
                    <span className="text-xs font-semibold text-[#6E6E73] tabular-nums">
                      {players.length} Players
                    </span>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="flex items-center gap-3">
                      {squad.team &&
                        (sanitizeUrl(squad.team.logo_url) ? (
                          <img
                            src={sanitizeUrl(squad.team.logo_url) as string}
                            alt={squad.team.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-xl object-cover border border-black/[0.08] bg-white shrink-0"
                          />
                        ) : (
                          <span
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold text-white shrink-0"
                            style={{ backgroundColor: squad.team.color_hex }}
                          >
                            {squad.team.short_code}
                          </span>
                        ))}
                      <div className="min-w-0">
                        <h2 className="font-display text-base font-medium tracking-tight text-[#1D1D1F] truncate">
                          {squad.name}
                        </h2>
                        <p className="text-xs text-[#86868B] mt-0.5">
                          {squad.team ? `${squad.team.short_code} · ` : ''}
                          Created {new Date(squad.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="apple-surface p-3">
                        <div className="text-[11px] font-medium text-[#6E6E73]">
                          Captain (2×)
                        </div>
                        <div className="font-semibold text-[#1D1D1F] truncate mt-0.5">
                          {captain?.name ?? '—'}
                        </div>
                      </div>
                      <div className="apple-surface p-3">
                        <div className="text-[11px] font-medium text-[#6E6E73]">
                          Vice-Captain (1.5×)
                        </div>
                        <div className="font-semibold text-[#1D1D1F] truncate mt-0.5">
                          {viceCaptain?.name ?? '—'}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      {ROLES_ORDER.map((role) => {
                        const count = players.filter((p) => p.role === role).length;
                        return (
                          <div
                            key={role}
                            className="rounded-xl border border-black/[0.06] bg-white py-1.5 text-center text-xs font-semibold text-[#1D1D1F] tabular-nums"
                          >
                            <span className="text-[#6E6E73]">{role}</span> {count}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="border-t border-black/[0.06] bg-[#FAFAFC] px-4 py-3 flex flex-wrap items-center gap-2">
                  <Link
                    to={`/squad/${squad.id}`}
                    className="apple-btn-white px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View</span>
                  </Link>
                  <Link
                    to={`/build/${leagueCode}/edit/${squad.id}`}
                    className="apple-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(squad)}
                    disabled={duplicateMutation.isPending}
                    className="apple-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyShare(squad.id)}
                    className="apple-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                  >
                    {copiedId === squad.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#157347]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(squad)}
                    className="ml-auto px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#FF3B30] hover:bg-[#FEECEE] inline-flex items-center gap-1 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Squad"
        message={`Delete "${deleteTarget?.name}" permanently? This action cannot be undone.`}
        confirmLabel="Delete Squad"
        busy={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </main>
  );
}
