import type { Player } from '../types/database';

export type RatingTier = 'elite' | 'pro' | 'standard' | 'none';

export interface FranchiseWedgeAppearance {
  backgroundColor: string;
  overlayGradient: string;
  isFallback: boolean;
}

const DEFAULT_WEDGE_NAVY = '#052E5C';

export function splitPlayerName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { first: '', last: parts[0] ?? 'Player' };
  }
  return {
    first: parts.slice(0, -1).join(' '),
    last: parts[parts.length - 1],
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'XI';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getBattingHandTag(battingStyle?: string | null): 'LHB' | 'RHB' | null {
  if (!battingStyle) return null;
  const lower = battingStyle.toLowerCase();
  if (lower.includes('left')) return 'LHB';
  if (lower.includes('right')) return 'RHB';
  return null;
}

export function sanitizeHexColor(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

type TeamColorSource = {
  color_hex?: string | null;
  primary_color?: string | null;
} | null;

export function getFranchiseWedgeAppearance(team?: TeamColorSource): FranchiseWedgeAppearance {
  const resolved = sanitizeHexColor(team?.primary_color) ?? sanitizeHexColor(team?.color_hex);
  if (!resolved) {
    return {
      backgroundColor: DEFAULT_WEDGE_NAVY,
      overlayGradient:
        'linear-gradient(155deg, rgba(2, 12, 27, 0.08) 0%, rgba(2, 12, 27, 0.45) 100%)',
      isFallback: true,
    };
  }
  return {
    backgroundColor: resolved,
    overlayGradient:
      'linear-gradient(155deg, rgba(4, 10, 22, 0.24) 0%, rgba(4, 10, 22, 0.62) 100%)',
    isFallback: false,
  };
}

export function getRatingTier(rating?: number | null): RatingTier {
  if (rating === null || rating === undefined || Number.isNaN(rating)) {
    return 'none';
  }
  if (rating >= 90) return 'elite';
  if (rating >= 80) return 'pro';
  return 'standard';
}

export function getRatingBadgeClasses(
  tier: RatingTier,
  isCaptain: boolean,
  isViceCaptain: boolean
): string {
  if (isCaptain) {
    return 'bg-[#FF9500] text-white border border-white/25';
  }
  if (isViceCaptain) {
    return 'bg-[#5856D6] text-white border border-white/25';
  }
  if (tier === 'elite') {
    return 'bg-[#FFF8E1] dark:bg-[#2A200A] text-[#8A5300] dark:text-[#FCD34D] border border-[#F59E0B] dark:border-[#FBBF24] ring-2 ring-[#F59E0B]/30 dark:ring-[#FBBF24]/30';
  }
  if (tier === 'pro') {
    return 'bg-[#F1F5FA] dark:bg-[#192231] text-[#1E3A5F] dark:text-[#CBD5E1] border border-[#64748B]/60 dark:border-[#94A3B8]/60 ring-2 ring-[#64748B]/20 dark:ring-[#94A3B8]/25';
  }
  return 'bg-white dark:bg-[#1C1C22] text-[#052E5C] dark:text-white border border-black/[0.08] dark:border-white/15';
}

export function isStandoutStrikeRate(player: Player): boolean {
  return player.t20_runs >= 100 && player.t20_strike_rate >= 145;
}

export function isStandoutBattingAvg(player: Player): boolean {
  return player.t20_runs >= 200 && player.t20_avg >= 40;
}

export function isStandoutEconomy(player: Player): boolean {
  return player.t20_wickets >= 10 && player.t20_economy > 0 && player.t20_economy <= 7.25;
}

export function isStandoutBowlingAvg(player: Player): boolean {
  return player.t20_wickets >= 15 && player.t20_bowling_avg > 0 && player.t20_bowling_avg <= 20;
}
