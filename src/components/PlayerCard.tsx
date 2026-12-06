import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ROLE_META, sanitizeUrl } from '../lib/constants';
import type { Player } from '../types/database';
import { formatPlayerStyle, PlayerRoleStats } from './PlayerRoleStats';

interface PlayerCardProps {
  player: Player;
  isSelected?: boolean;
  isCaptain?: boolean;
  isViceCaptain?: boolean;
  compact?: boolean;
  showStats?: boolean;
  footer: ReactNode;
}

function splitPlayerName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { first: '', last: parts[0] ?? 'Player' };
  }
  return {
    first: parts.slice(0, -1).join(' '),
    last: parts[parts.length - 1],
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'XI';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function PlayerCard({
  player,
  isSelected = false,
  isCaptain = false,
  isViceCaptain = false,
  compact = false,
  showStats = true,
  footer,
}: PlayerCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const photoUrl = sanitizeUrl(player.image_url);
  const teamLogo = sanitizeUrl(player.team?.logo_url);
  const roleMeta = ROLE_META[player.role];
  const { first, last } = splitPlayerName(player.name);

  return (
    <article
      className={`apple-card-sm flex flex-col justify-between transition-all ${
        isSelected
          ? 'bg-[#F4F9FF] dark:bg-[#0D1E36] ring-2 ring-[#007AFF] border-transparent'
          : 'bg-white dark:bg-[#111114] hover:shadow-[0_10px_24px_rgba(0,0,0,0.06)] dark:hover:shadow-[0_10px_28px_rgba(0,0,0,0.75)]'
      }`}
    >
      <div
        className={`${
          compact ? 'p-1.5 sm:p-2 gap-1.5' : 'p-2.5 sm:p-3 gap-2.5'
        } flex-1 flex flex-col justify-between`}
      >
        {/* Top Visual Portrait Stage */}
        <Link
          to={`/players/${player.id}`}
          className={`block relative ${compact ? 'h-20 sm:h-24' : 'h-36 sm:h-48'} group`}
        >
          {/* Rounded Stage Backdrop */}
          <div
            className={`absolute inset-x-0 bottom-0 ${
              compact ? 'top-1.5 rounded-lg sm:rounded-xl' : 'top-2.5 sm:top-3 rounded-xl sm:rounded-2xl'
            } overflow-hidden bg-[#F2F1E8] dark:bg-[#1A1D24]`}
          >
            {/* Diagonal Navy Accent Wedge */}
            <div
              className="absolute inset-0 bg-[#052E5C]"
              style={{ clipPath: 'polygon(74% 0%, 100% 0%, 100% 100%, 54% 100%)' }}
              aria-hidden="true"
            />

            {/* Vertical Role Label (top-left) */}
            <span
              className={`absolute ${
                compact
                  ? 'left-1.5 top-2 text-[7px] sm:text-[8px]'
                  : 'left-2 sm:left-2.5 top-2.5 sm:top-3.5 text-[9px] sm:text-[11px]'
              } font-bold uppercase tracking-[0.08em] text-[#052E5C] dark:text-white/90 leading-none z-20`}
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              {compact ? player.role : roleMeta.fullName}
            </span>

            {/* Team Crest / Code Badge (top-right on navy wedge) */}
            <div
              className={`absolute ${
                compact ? 'right-1.5 top-1.5' : 'right-2 sm:right-2.5 top-2.5 sm:top-3'
              } z-20 flex flex-col items-center gap-0.5 text-white text-center`}
            >
              {teamLogo ? (
                <img
                  src={teamLogo}
                  alt={player.team?.short_code ?? 'Club'}
                  referrerPolicy="no-referrer"
                  className={`${
                    compact ? 'w-3.5 h-3.5 sm:w-4 sm:h-4' : 'w-5 h-5 sm:w-6 sm:h-6'
                  } rounded-full object-cover bg-white/95 p-0.5 shadow-xs`}
                />
              ) : (
                <span
                  className={`font-display ${
                    compact ? 'text-[8px] sm:text-[9px]' : 'text-[10px] sm:text-xs'
                  } font-bold tracking-wide text-white/95`}
                >
                  {player.team?.short_code ?? (player.is_overseas ? 'OS' : 'T20')}
                </span>
              )}
              {player.team?.short_code && teamLogo && (
                <span
                  className={`font-display ${
                    compact ? 'text-[7px] sm:text-[8px]' : 'text-[9px] sm:text-[10px]'
                  } font-bold tracking-wider text-white/90`}
                >
                  {player.team.short_code}
                </span>
              )}
            </div>
          </div>

          {/* Cutout Portrait (head extends above stage top, bottom clipped to stage bottom corners) */}
          <div className="relative z-10 h-full w-full flex items-end justify-center overflow-hidden rounded-b-xl sm:rounded-b-2xl">
            {photoUrl && !imgFailed ? (
              <img
                src={photoUrl}
                alt={player.name}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-auto max-w-[88%] object-contain object-bottom transition-transform duration-200 group-hover:scale-[1.02] select-none"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 mb-5 rounded-2xl bg-[#052E5C] text-white font-display text-xl sm:text-2xl flex items-center justify-center shadow-sm select-none">
                {getInitials(player.name)}
              </div>
            )}
          </div>

          {/* Bottom-Right Overlapping Circle Badge */}
          <div
            title={
              isCaptain
                ? 'Captain (2x)'
                : isViceCaptain
                ? 'Vice-Captain (1.5x)'
                : player.overall_rating !== null && player.overall_rating !== undefined
                ? `Overall Rating: ${player.overall_rating}`
                : 'Overall Rating not set'
            }
            className={`absolute ${
              compact
                ? '-bottom-2 right-1.5 w-6 h-6 sm:w-7 sm:h-7 text-[10px] sm:text-xs'
                : '-bottom-3 right-2 sm:right-2.5 w-8 h-8 sm:w-10 sm:h-10 text-xs sm:text-sm'
            } z-30 rounded-full flex items-center justify-center font-display font-bold tabular-nums shadow-[0_2px_8px_rgba(0,0,0,0.12)] ${
              isCaptain
                ? 'bg-[#FF9500] text-white'
                : isViceCaptain
                ? 'bg-[#5856D6] text-white'
                : 'bg-white dark:bg-[#1C1C22] text-[#052E5C] dark:text-white border border-black/[0.06] dark:border-white/15'
            }`}
          >
            {isCaptain
              ? 'C'
              : isViceCaptain
              ? 'VC'
              : player.overall_rating !== null && player.overall_rating !== undefined
              ? player.overall_rating
              : '—'}
          </div>
        </Link>

        {/* Name, Nationality/Style & Role Stats */}
        <div className={`${compact ? 'pt-0.5 space-y-1' : 'pt-1.5 space-y-2'}`}>
          <Link to={`/players/${player.id}`} className="block group">
            {first && (
              <div
                className={`${
                  compact ? 'text-[10px]' : 'text-[11px] sm:text-sm'
                } font-medium text-[#052E5C]/85 dark:text-[#A1A1AA] leading-tight truncate`}
              >
                {first}
              </div>
            )}
            <div
              className={`font-display ${
                compact ? 'text-xs sm:text-sm' : 'text-base sm:text-xl'
              } font-extrabold text-[#052E5C] dark:text-[#F5F5F7] group-hover:text-[#007AFF] transition-colors leading-[1.08] tracking-tight truncate`}
            >
              {last}
            </div>
          </Link>

          <div
            className={`${
              compact ? 'text-[9px] sm:text-[10px]' : 'text-[10px] sm:text-[11px]'
            } text-[#6E6E73] dark:text-[#A1A1AA] truncate`}
          >
            {player.nationality}
            {player.is_overseas ? ' · OS' : ''}
            {!compact && ` · ${formatPlayerStyle(player)}`}
          </div>

          {showStats && (
            <PlayerRoleStats
              player={player}
              compact={compact}
              bgClass={isSelected ? 'bg-white dark:bg-[#091527]' : 'bg-[#F5F5F7] dark:bg-[#18181D]'}
            />
          )}
        </div>
      </div>

      {/* Card Footer */}
      <div
        className={`border-t border-black/[0.06] dark:border-white/[0.08] rounded-b-2xl ${
          compact ? 'px-1.5 py-1' : 'px-2.5 sm:px-3 py-2'
        } ${isSelected ? 'bg-[#EAF3FF]/60 dark:bg-[#0B192E]' : 'bg-[#FAFAFC] dark:bg-[#15151A]'}`}
      >
        {footer}
      </div>
    </article>
  );
}
