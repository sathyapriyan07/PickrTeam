import { useEffect, useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getAvailablePlayerFormats, getPlayerFormatStats } from '../lib/formatStats';
import type { CricketFormat, Player } from '../types/database';
import { NationalityFlag } from './NationalityFlag';
import { PlayerAvatar } from './PlayerAvatar';
import { RoleBadge } from './RoleBadge';

interface PlayerStatsModalProps {
  player: Player | null;
  onClose: () => void;
}

export function PlayerStatsModal({ player, onClose }: PlayerStatsModalProps) {
  const availableFormats = player ? getAvailablePlayerFormats(player) : (['T20'] as CricketFormat[]);
  const [selectedFormat, setSelectedFormat] = useState<CricketFormat>('T20');

  useEffect(() => {
    if (player) {
      const fmts = getAvailablePlayerFormats(player);
      setSelectedFormat(fmts[0] ?? 'T20');
    }
  }, [player]);

  if (!player) return null;

  const activeFormat = availableFormats.includes(selectedFormat)
    ? selectedFormat
    : availableFormats[0] ?? 'T20';
  const stats = getPlayerFormatStats(player, activeFormat);

  const statBoxes: Array<{ label: string; value: string | number; highlight?: 'blue' | 'green' | 'purple' }> = [
    { label: 'Matches', value: stats.matches },
    { label: 'Innings', value: stats.innings },
    { label: 'Runs', value: stats.runs, highlight: 'blue' },
    { label: 'Not Outs', value: stats.not_outs },
    { label: 'Highest', value: stats.highest || '0' },
    { label: 'Avg', value: stats.avg.toFixed(2) },
    { label: '50s', value: stats.fifties },
    { label: '100s', value: stats.hundreds },
    { label: 'Strike Rate', value: stats.strike_rate.toFixed(2), highlight: 'green' },
    { label: '4s', value: stats.fours },
    { label: '6s', value: stats.sixes },
    { label: 'Wickets', value: stats.wickets, highlight: 'purple' },
    { label: 'Economy', value: stats.economy.toFixed(2) },
    { label: 'Bowling Avg', value: stats.bowling_avg.toFixed(2) },
    { label: 'Best Bowling', value: stats.best_bowling || '0/0' },
  ];

  const highlightStyle = (highlight?: 'blue' | 'green' | 'purple') => {
    if (highlight === 'blue') return 'bg-[#EEF5FF] border-[#007AFF]/20';
    if (highlight === 'green') return 'bg-[#E8F8EE] border-[#28A745]/20';
    if (highlight === 'purple') return 'bg-[#F2EFFE] border-[#5856D6]/20';
    return 'bg-[#F5F5F7] border-black/[0.04]';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-stats-title"
    >
      <div className="apple-sheet w-full max-w-2xl p-6 my-8 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.08] pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <PlayerAvatar
              name={player.name}
              imageUrl={player.image_url}
              accentHex={player.team?.color_hex ?? '#007AFF'}
              size="lg"
            />
            <div className="min-w-0 space-y-1">
              <h2
                id="player-stats-title"
                className="font-display text-xl tracking-tight text-[#1D1D1F] truncate"
              >
                {player.name}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73]">
                <RoleBadge role={player.role} size="sm" />
                {player.overall_rating !== null && player.overall_rating !== undefined && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#052E5C] text-white px-2.5 py-0.5 text-[11px] font-display font-bold tabular-nums">
                    OVR {player.overall_rating}
                  </span>
                )}
                <span className="font-medium text-[#1D1D1F]">
                  {player.teams && player.teams.length > 0
                    ? player.teams.map((t) => t.short_code).join(' / ')
                    : player.team?.short_code ?? 'Free Agent'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <NationalityFlag nationality={player.nationality} size="sm" />
                  <span>{player.nationality}</span>
                </span>
                {player.is_overseas && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#1D1D1F]">Overseas</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#6E6E73] hover:text-[#1D1D1F] flex items-center justify-center transition-colors shrink-0"
            aria-label="Close stats modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Batting & Bowling Styles */}
        <div
          className={`grid grid-cols-1 ${
            player.role === 'WK' || player.role === 'BAT' ? '' : 'sm:grid-cols-2'
          } gap-3`}
        >
          <div className="apple-surface p-3.5">
            <div className="text-[11px] font-medium text-[#6E6E73]">Batting Style</div>
            <div className="text-sm font-semibold text-[#1D1D1F] mt-0.5">
              {player.batting_style || 'Not specified'}
            </div>
          </div>

          {player.role !== 'WK' && player.role !== 'BAT' && (
            <div className="apple-surface p-3.5">
              <div className="text-[11px] font-medium text-[#6E6E73]">Bowling Style</div>
              <div className="text-sm font-semibold text-[#1D1D1F] mt-0.5">
                {player.bowling_style || 'Not specified'}
              </div>
            </div>
          )}
        </div>

        {/* Format Career Stats */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#6E6E73] tracking-wide uppercase">
              {activeFormat} Career Stats
            </div>
            {availableFormats.length > 1 && (
              <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#F5F5F7] p-1">
                {availableFormats.map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setSelectedFormat(fmt)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      activeFormat === fmt
                        ? 'bg-white text-[#1D1D1F] shadow-xs'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {statBoxes.map((stat) => (
              <div
                key={stat.label}
                className={`rounded-xl border p-2.5 ${highlightStyle(stat.highlight)}`}
              >
                <div className="text-[10px] font-medium text-[#6E6E73] truncate">
                  {stat.label}
                </div>
                <div className="font-display text-base font-bold text-[#1D1D1F] tabular-nums mt-0.5">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Link
            to={`/players/${player.id}`}
            onClick={onClose}
            className="apple-btn-primary px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
          >
            <span>Full Profile</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="apple-btn-secondary px-5 py-2.5 text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
