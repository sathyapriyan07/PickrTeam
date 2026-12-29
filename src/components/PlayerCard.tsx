import { memo, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Lock, Plane, X } from 'lucide-react';
import { ROLE_META, sanitizeUrl } from '../lib/constants';
import type { Player } from '../types/database';
import { PlayerCardArt } from './player/PlayerCardArt';
import { PlayerRoleStats } from './PlayerRoleStats';

export interface PlayerCardBaseProps {
  player: Player;
  className?: string;
}

export type PlayerCardDirectoryProps = PlayerCardBaseProps & {
  variant: 'directory';
  onViewStats?: (player: Player) => void;
};

export type PlayerCardSharedProps = PlayerCardBaseProps & {
  variant: 'shared';
  isCaptain?: boolean;
  isViceCaptain?: boolean;
  onViewStats: (player: Player) => void;
};

export type PlayerCardPoolProps = PlayerCardBaseProps & {
  variant: 'pool';
  isSelected: boolean;
  isCaptain?: boolean;
  isViceCaptain?: boolean;
  isSquadFull?: boolean;
  isOverseasCapReached?: boolean;
  onToggle: (player: Player) => void;
  onViewStats: (player: Player) => void;
  onSetCaptain?: (playerId: string) => void;
  onSetViceCaptain?: (playerId: string) => void;
};

export type PlayerCardSelectedProps = PlayerCardBaseProps & {
  variant: 'selected';
  isCaptain?: boolean;
  isViceCaptain?: boolean;
  battingOrder?: number;
  showHandTag?: boolean;
  onSetCaptain: (playerId: string) => void;
  onSetViceCaptain: (playerId: string) => void;
  onRemove: (player: Player) => void;
};

export type PlayerCardProps =
  | PlayerCardDirectoryProps
  | PlayerCardSharedProps
  | PlayerCardPoolProps
  | PlayerCardSelectedProps;

function PlayerCardComponent(props: PlayerCardProps) {
  const { player, variant, className = '' } = props;

  const compact = variant === 'selected';
  const directory = variant === 'directory';
  const isSelected = variant === 'pool' ? props.isSelected : false;
  const isCaptain = variant !== 'directory' ? Boolean(props.isCaptain) : false;
  const isViceCaptain = variant !== 'directory' ? Boolean(props.isViceCaptain) : false;

  const isOverseasBlocked =
    variant === 'pool' &&
    !props.isSelected &&
    player.is_overseas &&
    Boolean(props.isOverseasCapReached);
  const isSquadBlocked =
    variant === 'pool' && !props.isSelected && Boolean(props.isSquadFull);
  const isAddBlocked = isOverseasBlocked || isSquadBlocked;

  const photoUrl = sanitizeUrl(player.card_image_url);
  const roleMeta = ROLE_META[player.role];
  const assignedTeams =
    player.teams && player.teams.length > 0
      ? player.teams
      : player.team
      ? [player.team]
      : [];
  const avatarTeam = player.team ?? assignedTeams[0] ?? null;

  const stopAction = (e: MouseEvent) => {
    e.stopPropagation();
  };

  const renderFooter = () => {
    if (variant === 'directory') {
      return (
        <div className="flex items-center justify-between gap-2">
          <Link
            to={`/players/${player.id}`}
            className="text-xs font-medium text-foreground transition-colors hover:opacity-75 whitespace-nowrap"
          >
            Profile
          </Link>
          {props.onViewStats && (
            <button
              type="button"
              onClick={(e) => {
                stopAction(e);
                props.onViewStats?.(player);
              }}
              aria-label={`View T20 stats for ${player.name}`}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted whitespace-nowrap"
            >
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
              <span>Stats</span>
            </button>
          )}
        </div>
      );
    }

    if (variant === 'shared') {
      return (
        <div className="flex items-center justify-between gap-2">
          <Link
            to={`/players/${player.id}`}
            className="text-[11px] sm:text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:opacity-75 whitespace-nowrap"
          >
            Profile
          </Link>
          <button
            type="button"
            onClick={(e) => {
              stopAction(e);
              props.onViewStats(player);
            }}
            aria-label={`View T20 stats for ${player.name}`}
            className="apple-btn-white px-2.5 py-1 text-[11px] sm:text-xs inline-flex items-center gap-1 whitespace-nowrap"
          >
            <BarChart3 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#6E6E73] dark:text-[#A1A1AA]" />
              <span>Stats</span>
          </button>
        </div>
      );
    }

    if (variant === 'pool') {
      const hasQuickCaptainControls =
        props.isSelected && Boolean(props.onSetCaptain) && Boolean(props.onSetViceCaptain);
      const blockedLabel = isOverseasBlocked ? 'OS Cap' : 'Squad Full';

      return (
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              stopAction(e);
              props.onViewStats(player);
            }}
            aria-label={`View T20 stats for ${player.name}`}
            title={`View T20 stats for ${player.name}`}
            className={`apple-btn-white py-1.5 text-[10px] sm:text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 ${
              hasQuickCaptainControls ? 'px-2 sm:px-2.5' : 'px-2 sm:px-2.5'
            }`}
          >
            <BarChart3 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#6E6E73] dark:text-[#A1A1AA]" />
            <span className={hasQuickCaptainControls ? 'hidden sm:inline' : ''}>Stats</span>
          </button>

          {hasQuickCaptainControls && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  stopAction(e);
                  props.onSetCaptain?.(player.id);
                }}
                aria-label={`Set ${player.name} as Captain`}
                aria-pressed={isCaptain}
                title="Set Captain (2x points)"
                className={`min-w-7 px-1.5 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                  isCaptain
                    ? 'bg-[#FF9500] text-white'
                    : 'bg-white dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.12] text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                C
              </button>
              <button
                type="button"
                onClick={(e) => {
                  stopAction(e);
                  props.onSetViceCaptain?.(player.id);
                }}
                aria-label={`Set ${player.name} as Vice-Captain`}
                aria-pressed={isViceCaptain}
                title="Set Vice-Captain (1.5x points)"
                className={`min-w-7 px-1.5 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                  isViceCaptain
                    ? 'bg-[#007AFF] text-white'
                    : 'bg-white dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.12] text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                VC
              </button>
            </>
          )}

          <button
            type="button"
            disabled={isAddBlocked}
            onClick={(e) => {
              stopAction(e);
              props.onToggle(player);
            }}
            aria-label={
              isAddBlocked
                ? `${player.name} unavailable (${blockedLabel})`
                : props.isSelected
                ? `Remove ${player.name} from squad`
                : `Add ${player.name} to squad`
            }
            className={`flex-1 min-w-0 px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-xs text-center whitespace-nowrap rounded-[10px] font-semibold transition-colors inline-flex items-center justify-center gap-1 ${
              isAddBlocked
                ? 'bg-[#E8E8ED] dark:bg-[#1C1C22] text-[#86868B] dark:text-[#71717A] border border-black/[0.06] dark:border-white/[0.08] cursor-not-allowed'
                : props.isSelected
                ? 'apple-btn-dark'
                : 'apple-btn-primary'
            }`}
          >
            {isAddBlocked ? (
              <>
                <Lock className="w-3 h-3 shrink-0" />
                <span className="truncate">{blockedLabel}</span>
              </>
            ) : (
              <>
                <span className={hasQuickCaptainControls ? 'hidden md:inline' : 'xl:hidden'}>
                  {props.isSelected ? 'Remove' : '+ Add'}
                </span>
                {hasQuickCaptainControls && (
                  <span className="md:hidden">{props.isSelected ? '−' : '+'}</span>
                )}
                {!hasQuickCaptainControls && (
                  <span className="hidden xl:inline">
                    {props.isSelected ? 'Remove' : '+ Add to Squad'}
                  </span>
                )}
              </>
            )}
          </button>
        </div>
      );
    }

    // variant === 'selected' (compact)
    return (
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={(e) => {
            stopAction(e);
            props.onSetCaptain(player.id);
          }}
          aria-label={`Set ${player.name} as Captain`}
          aria-pressed={isCaptain}
          title="Set Captain (2x points)"
          className={`flex-1 min-w-8 min-h-8 rounded-md text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center justify-center ${
            isCaptain
              ? 'bg-[#FF9500] text-white'
              : 'bg-white dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.12] text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
          }`}
        >
          C
        </button>
        <button
          type="button"
          onClick={(e) => {
            stopAction(e);
            props.onSetViceCaptain(player.id);
          }}
          aria-label={`Set ${player.name} as Vice-Captain`}
          aria-pressed={isViceCaptain}
          title="Set Vice-Captain (1.5x points)"
          className={`flex-1 min-w-8 min-h-8 rounded-md text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center justify-center ${
            isViceCaptain
              ? 'bg-[#007AFF] text-white'
              : 'bg-white dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.12] text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
          }`}
        >
          VC
        </button>
        <button
          type="button"
          onClick={(e) => {
            stopAction(e);
            props.onRemove(player);
          }}
          aria-label={`Remove ${player.name}`}
          title={`Remove ${player.name}`}
          className="min-w-8 min-h-8 rounded-md bg-white dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.12] text-[#86868B] dark:text-[#A1A1AA] hover:text-[#1D1D1F] hover:border-[#FF3B30]/30 hover:bg-[#FEECEE] dark:hover:bg-[#3A161C] transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  return (
    <article
      className={`flex flex-col justify-between overflow-hidden ${directory ? 'mx-auto w-full max-w-sm rounded-xl pt-0' : 'rounded-sm'} border border-border bg-card transition-colors duration-150 ${
        isSelected
          ? 'ring-1 ring-primary/40 border-primary/40'
          : 'hover:border-foreground/25'
      } ${isAddBlocked ? 'opacity-75' : ''} ${className}`}
    >
      <div className="flex-1 flex flex-col justify-between">
        {directory ? (
          <>
            <Link to={`/players/${player.id}`} className="group relative block h-24 overflow-hidden bg-[#171719]">
              <img
                src={photoUrl || '/assets/placeholder.png'}
                alt={`${player.full_name?.trim() || player.name} player portrait`}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(event) => {
                  if (event.currentTarget.dataset.fallbackApplied) return;
                  event.currentTarget.dataset.fallbackApplied = 'true';
                  event.currentTarget.src = '/assets/placeholder.png';
                }}
                className="relative z-20 h-full w-full scale-100 object-contain transition-transform duration-300 group-hover:scale-[1.05]"
              />
            </Link>
            <div className="px-3 pb-2.5 pt-3">
              <h3 className="truncate text-sm font-semibold tracking-tight text-foreground">
                {player.full_name?.trim() || player.name}
              </h3>
              {player.bio?.trim() && (
                <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-muted-foreground">
                  {player.bio.trim()}
                </p>
              )}
            </div>
          </>
        ) : (
          <Link to={`/players/${player.id}`} className="group block">
            <PlayerCardArt
              name={player.full_name?.trim() || player.name}
              role={roleMeta.fullName}
              avatarUrl={photoUrl}
              teamColor={avatarTeam?.color_hex}
              className={`${compact ? 'h-24' : 'h-32 sm:h-36'}`}
            />
          </Link>
        )}
        {/* Bottom Section (Below Divider Line): Full-Width Role Stats Grid */}
        {!compact && !directory && (
          <div
            className={`border-t border-border ${
              directory
                ? 'px-2 py-1.5 sm:px-3 sm:py-2.5'
                : 'px-2.5 py-2 sm:px-3 sm:py-2.5'
            }`}
          >
            <PlayerRoleStats player={player} />
          </div>
        )}
      </div>

      {!directory && (
        <div
          className={`border-t border-border ${
            compact ? 'px-2 py-1.5' : 'px-2.5 sm:px-3 py-2'
          } ${isSelected ? 'bg-surface-raised' : 'bg-card'}`}
        >
          {renderFooter()}
        </div>
      )}
    </article>
  );
}

export const PlayerCard = memo(PlayerCardComponent);
PlayerCard.displayName = 'PlayerCard';
