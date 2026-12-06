import type { PlayerRole } from '../types/database';

export interface LeagueTheme {
  accent: string;
  tintBg: string;
  textOnAccent: string;
  label: string;
}

export const LEAGUE_THEMES: Record<string, LeagueTheme> = {
  IPL: {
    accent: '#007AFF',
    tintBg: '#EEF5FF',
    textOnAccent: '#FFFFFF',
    label: 'India T20',
  },
  BBL: {
    accent: '#FF6B00',
    tintBg: '#FFF3EB',
    textOnAccent: '#FFFFFF',
    label: 'Australia T20',
  },
  SA20: {
    accent: '#159947',
    tintBg: '#ECF9F0',
    textOnAccent: '#FFFFFF',
    label: 'South Africa T20',
  },
  MLC: {
    accent: '#5856D6',
    tintBg: '#F1F0FF',
    textOnAccent: '#FFFFFF',
    label: 'USA T20',
  },
};

const FALLBACK_ACCENTS: LeagueTheme[] = [
  { accent: '#007AFF', tintBg: '#EEF5FF', textOnAccent: '#FFFFFF', label: 'T20 League' },
  { accent: '#FF6B00', tintBg: '#FFF3EB', textOnAccent: '#FFFFFF', label: 'T20 League' },
  { accent: '#159947', tintBg: '#ECF9F0', textOnAccent: '#FFFFFF', label: 'T20 League' },
  { accent: '#5856D6', tintBg: '#F1F0FF', textOnAccent: '#FFFFFF', label: 'T20 League' },
];

export function getLeagueTheme(code: string): LeagueTheme {
  const upper = code.toUpperCase();
  if (LEAGUE_THEMES[upper]) return LEAGUE_THEMES[upper];
  let hash = 0;
  for (let i = 0; i < upper.length; i++) {
    hash = (hash * 31 + upper.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_ACCENTS[hash % FALLBACK_ACCENTS.length];
}

export const ROLE_META: Record<
  PlayerRole,
  {
    label: string;
    fullName: string;
    bg: string;
    text: string;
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
    dot: '#FF9500',
    min: 1,
    max: 6,
  },
  BAT: {
    label: 'BAT',
    fullName: 'Batter',
    bg: '#EAF2FF',
    text: '#0056B3',
    dot: '#007AFF',
    min: 3,
    max: 12,
  },
  AR: {
    label: 'AR',
    fullName: 'All-Rounder',
    bg: '#F2EFFE',
    text: '#5841C0',
    dot: '#5856D6',
    min: 1,
    max: 10,
  },
  BOWL: {
    label: 'BOWL',
    fullName: 'Bowler',
    bg: '#E8F8EE',
    text: '#136B36',
    dot: '#28A745',
    min: 3,
    max: 12,
  },
};

export const ROLES_ORDER: PlayerRole[] = ['WK', 'BAT', 'AR', 'BOWL'];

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
