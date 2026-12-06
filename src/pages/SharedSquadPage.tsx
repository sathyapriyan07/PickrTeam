import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, BarChart3, Check, Copy } from 'lucide-react';
import { PlayerCard } from '../components/PlayerCard';
import { PlayerStatsModal } from '../components/PlayerStatsModal';
import { SetupBanner } from '../components/SetupBanner';
import { useTheme } from '../context/ThemeContext';
import { useSharedSquad } from '../hooks/useQueries';
import { getLeagueTheme, ROLE_META, ROLES_ORDER, sanitizeUrl } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';
import type { Player } from '../types/database';

export function SharedSquadPage() {
  const { id } = useParams<{ id: string }>();
  const { isDark } = useTheme();
  const { data: squad, isLoading, isError } = useSharedSquad(id);
  const [copied, setCopied] = useState(false);
  const [statsPlayer, setStatsPlayer] = useState<Player | null>(null);

  if (!isSupabaseConfigured) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  if (isLoading) {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="apple-card bg-white h-36 animate-pulse" />
        <div className="apple-card bg-white h-96 animate-pulse" />
      </main>
    );
  }

  if (isError || !squad) {
    return (
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-8 space-y-4">
          <h1 className="font-display text-2xl text-[#B42318]">Squad Not Found</h1>
          <p className="text-sm text-[#B42318]">
            This shareable squad link is invalid or the squad was deleted.
          </p>
          <Link to="/" className="inline-block apple-btn-white px-5 py-2.5 text-xs">
            Back to Leagues
          </Link>
        </div>
      </main>
    );
  }

  const theme = getLeagueTheme(squad.league.code, isDark);
  const overseasCount = squad.players.filter((p) => p.is_overseas).length;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header Card */}
      <section
        className="apple-card rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6"
        style={{ backgroundColor: theme.tintBg }}
      >
        <div className="flex items-center gap-4">
          {squad.team &&
            (sanitizeUrl(squad.team.logo_url) ? (
              <img
                src={sanitizeUrl(squad.team.logo_url) as string}
                alt={squad.team.name}
                referrerPolicy="no-referrer"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border border-black/[0.08] bg-white shrink-0 shadow-xs"
              />
            ) : (
              <span
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center font-display text-base font-bold text-white shrink-0 shadow-xs"
                style={{ backgroundColor: squad.team.color_hex }}
              >
                {squad.team.short_code}
              </span>
            ))}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[#6E6E73]">
              Read-Only Squad · {squad.league.code} ({squad.league.season})
              {squad.team ? ` · ${squad.team.short_code}` : ''}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl tracking-tight text-[#1D1D1F]">
              {squad.name}
            </h1>
            <div className="text-xs font-semibold text-[#6E6E73] tabular-nums">
              {squad.players.length} Players · {overseasCount} Overseas
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="apple-btn-white rounded-full px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="w-4 h-4 text-[#157347]" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Link Copied' : 'Copy Share Link'}</span>
          </button>
          <Link
            to={`/build/${squad.league.code}`}
            className="apple-btn-primary rounded-full px-5 py-2.5 text-xs inline-flex items-center gap-1.5"
          >
            <span>Build Your Own</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Formation Grouped by Role */}
      <div className="space-y-6">
        {ROLES_ORDER.map((role) => {
          const group = squad.players.filter((p) => p.role === role);
          if (group.length === 0) return null;
          const meta = ROLE_META[role];

          return (
            <section key={role} className="apple-card rounded-3xl bg-white overflow-hidden">
              <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: meta.dot }}
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-base text-[#1D1D1F]">
                    {meta.fullName}s <span className="text-[#6E6E73] tabular-nums">({group.length})</span>
                  </h2>
                </div>
                <span className="text-xs font-semibold text-[#6E6E73]">{role}</span>
              </div>

              <div className="p-3 sm:p-5 grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
                {group.map((player) => {
                  const isC = player.id === squad.captain_id;
                  const isVC = player.id === squad.vice_captain_id;
                  return (
                    <PlayerCard
                      key={player.id}
                      player={player}
                      isCaptain={isC}
                      isViceCaptain={isVC}
                      footer={
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/players/${player.id}`}
                            className="text-[11px] sm:text-xs font-semibold text-[#007AFF] hover:text-[#0066D6]"
                          >
                            Profile
                          </Link>
                          <button
                            type="button"
                            onClick={() => setStatsPlayer(player)}
                            aria-label={`View T20 stats for ${player.name}`}
                            className="apple-btn-white px-2.5 py-1 text-[10px] sm:text-xs inline-flex items-center gap-1"
                          >
                            <BarChart3 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#6E6E73]" />
                            <span>Stats</span>
                          </button>
                        </div>
                      }
                    />
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <PlayerStatsModal
        player={statsPlayer}
        onClose={() => setStatsPlayer(null)}
      />
    </main>
  );
}
