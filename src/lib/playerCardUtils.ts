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
  _tier: RatingTier,
  _isCaptain: boolean,
  _isViceCaptain: boolean
): string {
  return 'bg-[#F5F5F7] dark:bg-[#18181D] text-[#1D1D1F] dark:text-[#F5F5F7] border border-black/[0.06] dark:border-white/[0.09]';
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
