import { memo, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Lock, Plane, X } from 'lucide-react';
import { ROLE_META, sanitizeUrl } from '../lib/constants';
import {
  getBattingHandTag,
  getRatingBadgeClasses,
  getRatingTier,
  splitPlayerName,
} from '../lib/playerCardUtils';
import type { Player } from '../types/database';
import { NationalityFlag } from './NationalityFlag';
import { PlayerJerseyAvatar } from './player/PlayerJerseyAvatar';
import {
  formatPlayerStyle,
  getPlayerStyleTooltip,
  PlayerRoleStats,
} from './PlayerRoleStats';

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

  const photoUrl = sanitizeUrl(player.image_url);
  const teamLogo = sanitizeUrl(player.team?.logo_url);
  const roleMeta = ROLE_META[player.role];
  const { first, last } = splitPlayerName(player.name);
  const handTag = getBattingHandTag(player.batting_style);
  const ratingTier = getRatingTier(player.overall_rating);
  const ratingBadgeClasses = getRatingBadgeClasses(ratingTier, isCaptain, isViceCaptain);
  const assignedTeams =
    player.teams && player.teams.length > 0
      ? player.teams
      : player.team
      ? [player.team]
      : [];
  const avatarTeam = player.team ?? assignedTeams[0] ?? null;
  const extraTeamsCount = Math.max(0, assignedTeams.length - 1);
  const teamsTooltip =
    assignedTeams.length > 0 ? assignedTeams.map((t) => t.name).join(' · ') : undefined;

  const stopAction = (e: MouseEvent) => {
    e.stopPropagation();
  };

  const renderFooter = () => {
    if (variant === 'directory') {
      return (
        <div className="flex items-center justify-between gap-2">
          <Link
            to={`/players/${player.id}`}
            className="text-[11px] sm:text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:opacity-75 whitespace-nowrap"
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
              className="apple-btn-white px-2.5 py-1 text-[11px] sm:text-xs inline-flex items-center gap-1 whitespace-nowrap"
            >
              <BarChart3 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#6E6E73] dark:text-[#A1A1AA]" />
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
      className={`apple-card-sm flex flex-col justify-between transition-[transform,border-color,background-color] duration-150 ${
        isSelected
          ? 'bg-[#EAF2FF] dark:bg-[#142A48] ring-1 ring-[#007AFF]/40 border-[#007AFF]/30'
          : 'bg-gradient-to-br from-white to-[#F6F7F6] dark:from-[#222523] dark:to-[#1A1C1B] hover:-translate-y-0.5 hover:border-[#007AFF]/35 dark:hover:border-[#007AFF]/45'
      } ${isAddBlocked ? 'opacity-75' : ''} ${className}`}
    >
      <div className="flex-1 flex flex-col justify-between">
        {/* Top Row (Above Line): Left Bare Portrait Touching Line + Right Name & Metadata */}
        <div
          className={`flex flex-row items-end ${
            compact
              ? 'px-2 pt-2 pb-0 gap-2.5'
              : directory
              ? 'px-2 pt-2 pb-0 gap-2 sm:px-3 sm:pt-3 sm:gap-3'
              : 'px-2.5 pt-2.5 sm:px-3 sm:pt-3 pb-0 gap-3'
          }`}
        >
          {/* Left: Portrait (No Container/Background, Flush to Bottom Line) */}
          <Link
            to={`/players/${player.id}`}
            className={`relative block shrink-0 self-end overflow-hidden rounded-tl-xl border border-black/[0.08] dark:border-white/[0.08] ${
              compact
                ? 'w-14 aspect-square sm:w-16'
                : directory
                ? 'w-20 aspect-square sm:w-28'
                : 'w-24 aspect-square sm:w-28'
            } group`}
          >
            <PlayerJerseyAvatar
              name={player.name}
              avatarUrl={photoUrl}
              jerseyUrl={avatarTeam?.jersey_image_url}
              teamColor={avatarTeam?.color_hex}
              className="h-full w-full transition-opacity duration-150 group-hover:opacity-90"
            />
          </Link>

          {/* Right: Role/Team, OVR Badge, Name, Nationality / Style / OS Pill */}
          <div
            className={`flex-1 min-w-0 ${
              compact
                ? 'pb-2 space-y-0.5'
                : directory
                ? 'pb-2 space-y-1 sm:pb-3 sm:space-y-1.5'
                : 'pb-2.5 sm:pb-3 space-y-1.5'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div
                  title={teamsTooltip}
                  className={`flex items-center gap-1.5 min-w-0 ${
                    compact ? 'text-[10px]' : 'text-[11px] sm:text-xs'
                  } font-medium text-[#6E6E73] dark:text-[#A1A1AA]`}
                >
                  {variant === 'selected' && props.battingOrder !== undefined && (
                    <span className="font-display font-semibold text-[#1D1D1F] dark:text-white shrink-0">
                      #{props.battingOrder}
                    </span>
                  )}
                  <span className="truncate">{compact ? player.role : roleMeta.fullName}</span>
                  {(player.team?.short_code || teamLogo) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 shrink-0 text-[#1D1D1F] dark:text-[#E4E4E7]">
                        {teamLogo && (
                          <img
                            src={teamLogo}
                            alt={player.team?.short_code ?? 'Club'}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-3.5 h-3.5 rounded-full object-cover"
                          />
                        )}
                        {player.team?.short_code && (
                          <span>
                            {player.team.short_code}
                            {!compact && extraTeamsCount > 0 ? ` +${extraTeamsCount}` : ''}
                          </span>
                        )}
                      </span>
                    </>
                  )}
                </div>

                <Link to={`/players/${player.id}`} className="block group mt-0.5">
                  {first && (
                    <div
                      className={`${
                        compact
                          ? 'text-[10px]'
                          : directory
                          ? 'text-[10px] sm:text-xs'
                          : 'text-[11px] sm:text-xs'
                      } font-normal text-[#6E6E73] dark:text-[#A1A1AA] leading-tight truncate`}
                    >
                      {first}
                    </div>
                  )}
                  <div
                    className={`font-display ${
                      compact
                        ? 'text-xs sm:text-sm'
                        : directory
                        ? 'text-sm sm:text-lg'
                        : 'text-base sm:text-lg'
                    } font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:opacity-75 transition-opacity leading-[1.1] tracking-tight truncate`}
                  >
                    {last}
                  </div>
                </Link>
              </div>

              {/* Rating Card (OVR / C / VC) */}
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
                className={`shrink-0 rounded-lg text-center ${
                  compact
                    ? 'px-1.5 py-0.5 min-w-8'
                    : directory
                    ? 'px-1.5 py-0.5 min-w-9 sm:px-2 sm:py-1 sm:min-w-10'
                    : 'px-2 py-1 min-w-10'
                } ${ratingBadgeClasses}`}
              >
                <div
                  className={`${
                    compact
                      ? 'text-[9px]'
                      : directory
                      ? 'text-[9px] sm:text-[10px]'
                      : 'text-[10px]'
                  } font-semibold text-[#6E6E73] dark:text-[#A1A1AA] leading-none`}
                >
                  {isCaptain ? '2X' : isViceCaptain ? '1.5X' : 'OVR'}
                </div>
                <div
                  className={`font-display ${
                    compact
                      ? 'text-xs'
                      : 'text-sm sm:text-base'
                  } font-semibold leading-tight  mt-0.5`}
                >
                  {isCaptain
                    ? 'C'
                    : isViceCaptain
                    ? 'VC'
                    : player.overall_rating !== null && player.overall_rating !== undefined
                    ? player.overall_rating
                    : '—'}
                </div>
              </div>
            </div>

            <div
              className={`flex flex-wrap items-center gap-1.5 min-w-0 ${
                compact
                  ? 'text-[10px] sm:text-[11px]'
                  : directory
                  ? 'text-[10px] sm:text-xs'
                  : 'text-[11px] sm:text-xs'
              } text-[#6E6E73] dark:text-[#A1A1AA]`}
            >
              <span className="inline-flex items-center gap-1 min-w-0">
                <NationalityFlag
                  nationality={player.nationality}
                  size={compact ? 'xs' : 'sm'}
                />
                <span className="truncate" title={getPlayerStyleTooltip(player)}>
                  {player.nationality}
                  {!compact && ` · ${formatPlayerStyle(player)}`}
                </span>
              </span>

              {variant === 'selected' && props.showHandTag && handTag && (
                <span className="shrink-0 rounded bg-black/[0.05] dark:bg-white/[0.09] px-1 py-0.5 font-display text-[9px] font-semibold text-[#1D1D1F] dark:text-[#E4E4E7] leading-none">
                  {handTag}
                </span>
              )}

              {player.is_overseas && (
                <span
                  title="Overseas Player"
                  className={`inline-flex items-center gap-0.5 shrink-0 rounded-md border border-black/[0.08] dark:border-white/[0.12] bg-[#F5F5F7] dark:bg-[#18181D] text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold leading-none ${
                    compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
                  }`}
                >
                  <Plane className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} aria-hidden="true" />
                  <span>OS</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Section (Below Divider Line): Full-Width Role Stats Grid */}
        {!compact && (
          <div
            className={`border-t border-black/[0.06] dark:border-white/[0.08] ${
              directory
                ? 'px-2 py-1.5 sm:px-3 sm:py-2.5'
                : 'px-2.5 py-2 sm:px-3 sm:py-2.5'
            }`}
          >
            <PlayerRoleStats player={player} />
          </div>
        )}
      </div>

      {/* Variant Action Footer */}
      <div
        className={`border-t border-black/[0.06] dark:border-white/[0.08] rounded-b-2xl ${
          compact
            ? 'px-2 py-1.5'
            : directory
            ? 'px-2 py-1.5 sm:px-3 sm:py-2'
            : 'px-2.5 sm:px-3 py-2'
        } ${
          isSelected
            ? 'bg-[#EAF3FF]/60 dark:bg-[#0B192E]'
            : 'bg-[#FAFAFC] dark:bg-[#15151A]'
        }`}
      >
        {renderFooter()}
      </div>
    </article>
  );
}

export const PlayerCard = memo(PlayerCardComponent);
PlayerCard.displayName = 'PlayerCard';
