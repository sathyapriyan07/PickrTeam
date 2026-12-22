import type { PlayerRole } from '../types/database';

export const DEFAULT_PLAYER_CARD_IMAGE =
  '/assets/aistudio/cricket-player-3d-icon-png-download-8083972_b33569f8.png';

export interface LeagueTheme {
  accent: string;
  tintBg: string;
  darkTintBg: string;
  textOnAccent: string;
  label: string;
}

export const LEAGUE_THEMES: Record<string, LeagueTheme> = {
  IPL: {
    accent: '#007AFF',
    tintBg: '#EEF5FF',
    darkTintBg: '#0B1829',
    textOnAccent: '#FFFFFF',
    label: 'India T20',
  },
  BBL: {
    accent: '#FF6B00',
    tintBg: '#FFF3EB',
    darkTintBg: '#23140A',
    textOnAccent: '#FFFFFF',
    label: 'Australia T20',
  },
  SA20: {
    accent: '#159947',
    tintBg: '#ECF9F0',
    darkTintBg: '#091F12',
    textOnAccent: '#FFFFFF',
    label: 'South Africa T20',
  },
  MLC: {
    accent: '#0E7490',
    tintBg: '#ECF8FA',
    darkTintBg: '#091E24',
    textOnAccent: '#FFFFFF',
    label: 'USA T20',
  },
};

const FALLBACK_ACCENTS: LeagueTheme[] = [
  {
    accent: '#007AFF',
    tintBg: '#EEF5FF',
    darkTintBg: '#0B1829',
    textOnAccent: '#FFFFFF',
    label: 'T20 League',
  },
  {
    accent: '#FF6B00',
    tintBg: '#FFF3EB',
    darkTintBg: '#23140A',
    textOnAccent: '#FFFFFF',
    label: 'T20 League',
  },
  {
    accent: '#159947',
    tintBg: '#ECF9F0',
    darkTintBg: '#091F12',
    textOnAccent: '#FFFFFF',
    label: 'T20 League',
  },
  {
    accent: '#0E7490',
    tintBg: '#ECF8FA',
    darkTintBg: '#091E24',
    textOnAccent: '#FFFFFF',
    label: 'T20 League',
  },
];

export function getLeagueTheme(code: string, isDark = false): LeagueTheme {
  const upper = code.toUpperCase();
  let theme = LEAGUE_THEMES[upper];
  if (!theme) {
    let hash = 0;
    for (let i = 0; i < upper.length; i++) {
      hash = (hash * 31 + upper.charCodeAt(i)) >>> 0;
    }
    theme = FALLBACK_ACCENTS[hash % FALLBACK_ACCENTS.length];
  }
  return isDark ? { ...theme, tintBg: theme.darkTintBg } : theme;
}

export const ROLE_META: Record<
  PlayerRole,
  {
    label: string;
    fullName: string;
    bg: string;
    text: string;
    darkBg: string;
    darkText: string;
    dot: string;
    min: number;
    max: number;
  }
> = {
  WK: {
    label: 'WK',
    fullName: 'Wicketkeeper',
    bg: '#FFF4DE',
    text: '#9A5B00',
    darkBg: '#2A1D08',
    darkText: '#FBBF24',
    dot: '#FF9500',
    min: 1,
    max: 6,
  },
  BAT: {
    label: 'BAT',
    fullName: 'Batter',
    bg: '#EAF2FF',
    text: '#0056B3',
    darkBg: '#0D2038',
    darkText: '#60A5FA',
    dot: '#007AFF',
    min: 3,
    max: 12,
  },
  AR: {
    label: 'AR',
    fullName: 'All-Rounder',
    bg: '#E8F7F9',
    text: '#0E6B77',
    darkBg: '#0A2229',
    darkText: '#22D3EE',
    dot: '#0891B2',
    min: 1,
    max: 10,
  },
  BOWL: {
    label: 'BOWL',
    fullName: 'Bowler',
    bg: '#E8F8EE',
    text: '#136B36',
    darkBg: '#0C2617',
    darkText: '#4ADE80',
    dot: '#28A745',
    min: 3,
    max: 12,
  },
};

export const ROLES_ORDER: PlayerRole[] = ['WK', 'BAT', 'AR', 'BOWL'];

export const CRICKET_FORMATS = ['T20', 'T20I', 'ODI', 'TEST', 'T10'] as const;

export const BATTING_STYLES = [
  'Right-Handed Bat',
  'Left-Handed Bat',
] as const;

export const BOWLING_STYLES = [
  'Right-Arm Fast',
  'Right-Arm Fast-Medium',
  'Right-Arm Medium',
  'Right-Arm Offbreak',
  'Right-Arm Legbreak',
  'Left-Arm Fast',
  'Left-Arm Fast-Medium',
  'Left-Arm Medium',
  'Slow Left-Arm Orthodox',
  'Left-Arm Wrist-Spin',
  'Does Not Bowl',
] as const;

export const NATIONALITIES = [
  'Afghanistan',
  'Australia',
  'Bangladesh',
  'Canada',
  'England',
  'India',
  'Ireland',
  'Namibia',
  'Nepal',
  'Netherlands',
  'New Zealand',
  'Oman',
  'Pakistan',
  'Scotland',
  'Singapore',
  'South Africa',
  'Sri Lanka',
  'UAE',
  'USA',
  'West Indies',
  'Zimbabwe',
] as const;

export const MIN_SQUAD_PLAYERS = 11;
export const MAX_SQUAD_PLAYERS = 25;
export const MAX_OVERSEAS = 8;

export function sanitizeUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
