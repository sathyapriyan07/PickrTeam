import { z } from 'zod';
import type { Player, PlayerRole } from '../types/database';
import {
  MAX_OVERSEAS,
  MAX_SQUAD_PLAYERS,
  MIN_SQUAD_PLAYERS,
  ROLE_META,
} from './constants';

export const optionalUrlSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .refine(
    (val) => {
      if (!val) return true;
      if (val.startsWith('/')) return true;
      try {
        const u = new URL(val);
        return u.protocol === 'http:' || u.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Must be a valid http(s) URL or empty' }
  );

export const leagueFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Code must be 2–12 characters')
    .max(12, 'Code must be 2–12 characters')
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, 'League name is required').max(80),
  country: z.string().trim().min(2, 'Country is required').max(60),
  season: z.string().trim().min(2, 'Season is required').max(20),
  format: z.enum(['test', 'odi', 't20', 't20i', 't10', '100 ball']),
  logo_url: optionalUrlSchema,
  is_active: z.boolean(),
});

export const teamFormSchema = z.object({
  league_id: z.string().uuid('Select a valid league'),
  name: z.string().trim().min(2, 'Team name is required').max(80),
  short_code: z
    .string()
    .trim()
    .min(2, 'Short code must be 2–6 chars')
    .max(6, 'Short code must be 2–6 chars')
    .transform((v) => v.toUpperCase()),
  color_hex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code like #FFE500'),
  logo_url: optionalUrlSchema,
  jersey_image_url: optionalUrlSchema,
  is_active: z.boolean(),
});

export const nationalityFlagFormSchema = z.object({
  nationality: z.string().trim().min(2, 'Nationality is required').max(60),
  flag_url: z
    .string()
    .trim()
    .min(1, 'Upload a flag image or enter a valid flag URL')
    .refine(
      (val) => {
        if (val.startsWith('/')) return true;
        try {
          const u = new URL(val);
          return u.protocol === 'http:' || u.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'Flag URL must be a valid http(s) URL or relative path' }
    ),
});

const nonNegInt = z.coerce.number().int().min(0, 'Must be 0 or greater');
const nonNegNum = z.coerce.number().min(0, 'Must be 0 or greater');

const highestScoreSchema = z
  .string()
  .trim()
  .regex(/^\d+\*?$/, 'Highest must be a number like 113 or 113*')
  .default('0');

const bestBowlingSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v) => {
    const trimmed = String(v ?? '').trim();
    return trimmed === '' ? '0/0' : trimmed;
  })
  .pipe(
    z
      .string()
      .regex(/^(-|\d{1,2}\/\d{1,3})$/, 'Best bowling must be like 5/14, 0/0, or -')
  );

export const formatCareerStatsSchema = z.object({
  matches: nonNegInt,
  innings: nonNegInt,
  runs: nonNegInt,
  not_outs: nonNegInt,
  highest: highestScoreSchema,
  avg: nonNegNum,
  fifties: nonNegInt,
  hundreds: nonNegInt,
  strike_rate: nonNegNum,
  fours: nonNegInt,
  sixes: nonNegInt,
  wickets: nonNegInt,
  economy: nonNegNum,
  bowling_avg: nonNegNum,
  best_bowling: bestBowlingSchema,
});

export const cricketFormatSchema = z.enum(['T20', 'T20I', 'ODI', 'TEST', 'T10']);

export const tournamentFormSchema = z.object({
  name: z.string().trim().min(2, 'Tournament name is required').max(100),
  short_code: z
    .string()
    .trim()
    .min(2, 'Short code must be 2–20 chars')
    .max(20, 'Short code must be 2–20 chars')
    .transform((v) => v.toUpperCase()),
  format: cricketFormatSchema,
  season: z.string().trim().max(24).default(''),
  is_active: z.boolean(),
});

export const tournamentTeamFormSchema = z.object({
  tournament_id: z.string().uuid('Select a valid tournament'),
  name: z.string().trim().min(2, 'Team name is required').max(80),
  short_code: z
    .string()
    .trim()
    .min(1, 'Short code is required')
    .max(10, 'Short code max 10 chars')
    .transform((v) => v.toUpperCase()),
  color_hex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code like #007AFF'),
  logo_url: optionalUrlSchema,
});

const tournamentHighestSchema = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v) => {
    const trimmed = String(v ?? '').trim();
    return trimmed === '' ? '0' : trimmed;
  })
  .pipe(
    z
      .string()
      .regex(
        /^\d+\*?(\s*\(\d+\))?$/,
        'Highest must be like 143(56), 82*(41), or 113*'
      )
  );

export const playerTournamentPerformanceSchema = z
  .object({
    tournament_team_id: z.string().uuid('Select a team under this tournament'),
    batting_figure: z.string().trim().max(30).default(''),
    bowling_figure: z.string().trim().max(30).default(''),
  })
  .refine(
    (val) => val.batting_figure.length > 0 || val.bowling_figure.length > 0,
    { message: 'Enter at least a batting figure (e.g. 42(30)) or bowling figure (e.g. 4/17)' }
  );

export const playerTournamentEntrySchema = z.object({
  tournament_id: z.string().uuid('Select a tournament'),
  format: cricketFormatSchema,
  innings: nonNegInt,
  runs: nonNegInt,
  strike_rate: nonNegNum,
  avg: nonNegNum,
  fours: nonNegInt,
  sixes: nonNegInt,
  fifties: nonNegInt,
  hundreds: nonNegInt,
  not_outs: nonNegInt,
  highest: tournamentHighestSchema,
  wickets: nonNegInt,
  bowling_avg: nonNegNum,
  best_bowling: bestBowlingSchema,
  economy: nonNegNum,
  bowling_strike_rate: nonNegNum,
  performances: z.array(playerTournamentPerformanceSchema).default([]),
});

const optionalRating = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === null || v === undefined) return null;
    const trimmed = String(v).trim();
    if (trimmed === '') return null;
    return Number(trimmed);
  })
  .pipe(
    z
      .number({ message: 'Overall rating must be a whole number (0–100)' })
      .int('Overall rating must be a whole number (0–100)')
      .min(0, 'Overall rating must be between 0 and 100')
      .max(100, 'Overall rating must be between 0 and 100')
      .nullable()
  );

export const playerFormSchema = z.object({
  league_id: z
    .union([z.string().uuid('Select a valid league'), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v ? v : null)),
  team_id: z
    .union([z.string().uuid('Select a valid team'), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v ? v : null)),
  team_ids: z
    .array(z.string().uuid('Select valid teams'))
    .optional()
    .default([]),
  name: z.string().trim().min(2, 'Player name is required').max(80),
  full_name: z
    .string()
    .trim()
    .max(120, 'Full name must be 120 characters or fewer')
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  date_of_birth: z
    .union([z.string(), z.literal(''), z.null(), z.undefined()])
    .transform((value) => value || null)
    .refine((value) => {
      if (!value) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(`${value}T00:00:00.000Z`);
      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value &&
        value <= new Date().toISOString().slice(0, 10)
      );
    }, 'Enter a valid date of birth that is not in the future'),
  bio: z
    .string()
    .trim()
    .max(2000, 'Bio must be 2000 characters or fewer')
    .optional()
    .nullable()
    .transform((value) => value || null),
  bio_source_title: z
    .string()
    .trim()
    .max(255)
    .optional()
    .nullable()
    .transform((value) => value || null),
  bio_source_url: z
    .string()
    .trim()
    .url()
    .optional()
    .nullable()
    .transform((value) => value || null),
  role: z.enum(['WK', 'BAT', 'AR', 'BOWL']),
  nationality: z.string().trim().min(2, 'Nationality is required').max(60),
  is_overseas: z.boolean(),
  overall_rating: optionalRating,
  image_url: optionalUrlSchema,
  card_image_url: optionalUrlSchema,
  banner_image_url: optionalUrlSchema,
  batting_style: z.string().trim().optional().nullable(),
  bowling_style: z.string().trim().optional().nullable(),
  t20_matches: nonNegInt,
  t20_innings: nonNegInt,
  t20_runs: nonNegInt,
  t20_not_outs: nonNegInt,
  t20_highest: highestScoreSchema,
  t20_avg: nonNegNum,
  t20_50s: nonNegInt,
  t20_100s: nonNegInt,
  t20_strike_rate: nonNegNum,
  t20_4s: nonNegInt,
  t20_6s: nonNegInt,
  t20_wickets: nonNegInt,
  t20_economy: nonNegNum,
  t20_bowling_avg: nonNegNum,
  t20_best_bowling: bestBowlingSchema,
  format_stats: z
    .object({
      T20: formatCareerStatsSchema.optional(),
      T20I: formatCareerStatsSchema.optional(),
      ODI: formatCareerStatsSchema.optional(),
      TEST: formatCareerStatsSchema.optional(),
      T10: formatCareerStatsSchema.optional(),
    })
    .optional(),
  is_active: z.boolean(),
});

const optionalNonNegInt = z
  .union([z.string(), z.number(), z.undefined()])
  .transform((v) => (v === undefined || v === '' ? 0 : Number(v)))
  .pipe(z.number().int().min(0));

const optionalNonNegNum = z
  .union([z.string(), z.number(), z.undefined()])
  .transform((v) => (v === undefined || v === '' ? 0 : Number(v)))
  .pipe(z.number().min(0));

export const csvPlayerRowSchema = z.object({
  league_code: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v.toUpperCase() : '')),
  team_short_code: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v.toUpperCase() : '')),
  format: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v.toUpperCase() : ''))
    .refine(
      (v) => v === '' || ['T20', 'T20I', 'ODI', 'TEST', 'T10'].includes(v),
      { message: 'Format must be T20, T20I, ODI, TEST, or T10' }
    ),
  name: z.string().trim().min(2).max(80),
  role: z.string().trim().toUpperCase().pipe(z.enum(['WK', 'BAT', 'AR', 'BOWL'])),
  nationality: z.string().trim().min(2).max(60),
  is_overseas: z
    .union([z.boolean(), z.string()])
    .transform((v) => {
      if (typeof v === 'boolean') return v;
      const norm = v.trim().toLowerCase();
      return norm === 'true' || norm === '1' || norm === 'yes' || norm === 'y';
    }),
  overall_rating: optionalRating,
  image_url: optionalUrlSchema,
  card_image_url: optionalUrlSchema,
  batting_style: z.string().trim().optional().nullable(),
  bowling_style: z.string().trim().optional().nullable(),
  t20_matches: optionalNonNegInt,
  t20_innings: optionalNonNegInt,
  t20_runs: optionalNonNegInt,
  t20_not_outs: optionalNonNegInt,
  t20_highest: z
    .union([z.string(), z.number(), z.undefined()])
    .transform((v) => {
      if (v === undefined || String(v).trim() === '') return '0';
      return String(v).trim();
    })
    .pipe(z.string().regex(/^\d+\*?$/, 'Highest must be like 98 or 113*')),
  t20_avg: optionalNonNegNum,
  t20_50s: optionalNonNegInt,
  t20_100s: optionalNonNegInt,
  t20_strike_rate: optionalNonNegNum,
  t20_4s: optionalNonNegInt,
  t20_6s: optionalNonNegInt,
  t20_wickets: optionalNonNegInt,
  t20_economy: optionalNonNegNum,
  t20_bowling_avg: optionalNonNegNum,
  t20_best_bowling: bestBowlingSchema,
  is_active: z
    .union([z.boolean(), z.string(), z.undefined()])
    .transform((v) => {
      if (v === undefined || v === '') return true;
      if (typeof v === 'boolean') return v;
      const norm = v.trim().toLowerCase();
      return norm !== 'false' && norm !== '0' && norm !== 'no';
    }),
});

export const squadSaveSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Squad name must be at least 2 characters')
    .max(80, 'Squad name max 80 characters'),
});

export const authSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export interface SquadRuleCheck {
  id: string;
  label: string;
  passed: boolean;
  message: string;
}

export interface SquadValidationResult {
  isValid: boolean;
  totalPlayers: number;
  overseasCount: number;
  roleCounts: Record<PlayerRole, number>;
  rules: SquadRuleCheck[];
  errors: string[];
}

export function validateSquad(
  selectedPlayers: Player[],
  captainId: string | null,
  viceCaptainId: string | null,
  teamSelection?: { required: boolean; teamLabel?: string | null }
): SquadValidationResult {
  const totalPlayers = selectedPlayers.length;
  const overseasCount = selectedPlayers.filter((p) => p.is_overseas).length;

  const roleCounts: Record<PlayerRole, number> = {
    WK: 0,
    BAT: 0,
    AR: 0,
    BOWL: 0,
  };

  for (const player of selectedPlayers) {
    roleCounts[player.role] += 1;
  }

  const selectedIds = new Set(selectedPlayers.map((p) => p.id));
  const captainsValid =
    Boolean(captainId) &&
    Boolean(viceCaptainId) &&
    captainId !== viceCaptainId &&
    selectedIds.has(captainId as string) &&
    selectedIds.has(viceCaptainId as string);

  const rules: SquadRuleCheck[] = [
    ...(teamSelection?.required
      ? [
          {
            id: 'team',
            label: 'SELECT LEAGUE TEAM',
            passed: Boolean(teamSelection.teamLabel),
            message: teamSelection.teamLabel
              ? `Building team: ${teamSelection.teamLabel}`
              : 'Select a team from this league',
          },
        ]
      : []),
    {
      id: 'count',
      label: `${MIN_SQUAD_PLAYERS}–${MAX_SQUAD_PLAYERS} PLAYERS`,
      passed: totalPlayers >= MIN_SQUAD_PLAYERS && totalPlayers <= MAX_SQUAD_PLAYERS,
      message:
        totalPlayers >= MIN_SQUAD_PLAYERS && totalPlayers <= MAX_SQUAD_PLAYERS
          ? `${totalPlayers}/${MAX_SQUAD_PLAYERS} players selected (min ${MIN_SQUAD_PLAYERS})`
          : totalPlayers < MIN_SQUAD_PLAYERS
          ? `Select at least ${MIN_SQUAD_PLAYERS - totalPlayers} more player${
              MIN_SQUAD_PLAYERS - totalPlayers === 1 ? '' : 's'
            } (${totalPlayers}/${MIN_SQUAD_PLAYERS} min · max ${MAX_SQUAD_PLAYERS})`
          : `Remove ${totalPlayers - MAX_SQUAD_PLAYERS} player(s) (${totalPlayers}/${MAX_SQUAD_PLAYERS} max)`,
    },
    {
      id: 'wk',
      label: `${ROLE_META.WK.min}–${ROLE_META.WK.max} WK`,
      passed: roleCounts.WK >= ROLE_META.WK.min && roleCounts.WK <= ROLE_META.WK.max,
      message:
        roleCounts.WK >= ROLE_META.WK.min && roleCounts.WK <= ROLE_META.WK.max
          ? `${roleCounts.WK} WK selected`
          : roleCounts.WK < ROLE_META.WK.min
          ? `Pick at least ${ROLE_META.WK.min} Wicketkeeper (${roleCounts.WK} selected)`
          : `Too many Wicketkeepers: ${roleCounts.WK}/${ROLE_META.WK.max} max`,
    },
    {
      id: 'bat',
      label: `${ROLE_META.BAT.min}–${ROLE_META.BAT.max} BAT`,
      passed: roleCounts.BAT >= ROLE_META.BAT.min && roleCounts.BAT <= ROLE_META.BAT.max,
      message:
        roleCounts.BAT >= ROLE_META.BAT.min && roleCounts.BAT <= ROLE_META.BAT.max
          ? `${roleCounts.BAT} BAT selected`
          : roleCounts.BAT < ROLE_META.BAT.min
          ? `Need ${ROLE_META.BAT.min - roleCounts.BAT} more Batter(s) (${roleCounts.BAT}/${ROLE_META.BAT.min} min)`
          : `Too many Batters: ${roleCounts.BAT}/${ROLE_META.BAT.max} max`,
    },
    {
      id: 'ar',
      label: `${ROLE_META.AR.min}–${ROLE_META.AR.max} AR`,
      passed: roleCounts.AR >= ROLE_META.AR.min && roleCounts.AR <= ROLE_META.AR.max,
      message:
        roleCounts.AR >= ROLE_META.AR.min && roleCounts.AR <= ROLE_META.AR.max
          ? `${roleCounts.AR} AR selected`
          : roleCounts.AR < ROLE_META.AR.min
          ? `Need at least ${ROLE_META.AR.min} All-Rounder (${roleCounts.AR}/${ROLE_META.AR.min} min)`
          : `Too many All-Rounders: ${roleCounts.AR}/${ROLE_META.AR.max} max`,
    },
    {
      id: 'bowl',
      label: `${ROLE_META.BOWL.min}–${ROLE_META.BOWL.max} BOWL`,
      passed: roleCounts.BOWL >= ROLE_META.BOWL.min && roleCounts.BOWL <= ROLE_META.BOWL.max,
      message:
        roleCounts.BOWL >= ROLE_META.BOWL.min && roleCounts.BOWL <= ROLE_META.BOWL.max
          ? `${roleCounts.BOWL} BOWL selected`
          : roleCounts.BOWL < ROLE_META.BOWL.min
          ? `Need ${ROLE_META.BOWL.min - roleCounts.BOWL} more Bowler(s) (${roleCounts.BOWL}/${ROLE_META.BOWL.min} min)`
          : `Too many Bowlers: ${roleCounts.BOWL}/${ROLE_META.BOWL.max} max`,
    },
    {
      id: 'overseas',
      label: `MAX ${MAX_OVERSEAS} OVERSEAS`,
      passed: overseasCount <= MAX_OVERSEAS,
      message:
        overseasCount <= MAX_OVERSEAS
          ? `${overseasCount}/${MAX_OVERSEAS} overseas used`
          : `Too many overseas players (${overseasCount}/${MAX_OVERSEAS} max)`,
    },
    {
      id: 'captains',
      label: 'C (2X) & VC (1.5X)',
      passed: captainsValid,
      message: captainsValid
        ? 'Captain & Vice-Captain locked'
        : !captainId && !viceCaptainId
        ? 'Assign both Captain (2x) and Vice-Captain (1.5x)'
        : !captainId
        ? 'Assign a Captain (2x)'
        : !viceCaptainId
        ? 'Assign a Vice-Captain (1.5x)'
        : 'Captain and Vice-Captain must be different players',
    },
  ];

  const errors = rules.filter((r) => !r.passed).map((r) => r.message);

  return {
    isValid: errors.length === 0,
    totalPlayers,
    overseasCount,
    roleCounts,
    rules,
    errors,
  };
}

// ============================================================================
// MATCH DATA CENTRE & BULK IMPORTER ZOD SCHEMAS
// ============================================================================

export const matchStatusSchema = z.enum(['Scheduled', 'Live', 'Completed', 'Abandoned']);

export const matchDataSourceSchema = z.enum([
  'manual',
  'cricsheet',
  'csv',
  'excel',
  'cricapi',
  'custom_provider',
  'espncricinfo_authorized',
  'cricbuzz_scraper',
]);

export const matchEditSchema = z.object({
  external_match_id: z.string().trim().max(120).optional().nullable(),
  data_source: z.string().trim().min(1).max(40).default('manual'),
  league_id: z
    .union([z.string().uuid(), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v ? v : null)),
  tournament_id: z
    .union([z.string().uuid(), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v ? v : null)),
  season: z.string().trim().max(30).default(''),
  series_name: z.string().trim().max(120).default(''),
  format: cricketFormatSchema,
  match_number: z.string().trim().max(40).default(''),
  title: z.string().trim().min(2, 'Match title is required').max(160),
  home_team_id: z
    .union([z.string().uuid(), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v ? v : null)),
  away_team_id: z
    .union([z.string().uuid(), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v ? v : null)),
  home_tournament_team_id: z
    .union([z.string().uuid(), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v ? v : null)),
  away_tournament_team_id: z
    .union([z.string().uuid(), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v ? v : null)),
  home_team_name: z.string().trim().min(1, 'Home team is required').max(100),
  away_team_name: z.string().trim().min(1, 'Away team is required').max(100),
  venue: z.string().trim().max(160).default(''),
  match_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Match date must be YYYY-MM-DD'),
  toss_winner: z.string().trim().max(100).default(''),
  toss_decision: z.string().trim().max(40).default(''),
  match_result: z.string().trim().max(240).default(''),
  winning_team: z.string().trim().max(100).default(''),
  player_of_match_player_id: z
    .union([z.string().uuid(), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v ? v : null)),
  player_of_match_name: z.string().trim().max(100).default(''),
  status: matchStatusSchema,
});

export const normalizedBattingSchema = z.object({
  player_name: z.string().trim().min(1).max(100),
  external_player_id: z.string().trim().max(120).optional(),
  batting_position: z.number().int().min(1).max(20),
  dismissal_text: z.string().trim().max(200).default('not out'),
  dismissal_kind: z.string().trim().max(60).default('not out'),
  bowler_name: z.string().trim().max(100).default(''),
  fielder_name: z.string().trim().max(100).default(''),
  runs: nonNegInt,
  balls: nonNegInt,
  fours: nonNegInt,
  sixes: nonNegInt,
  strike_rate: nonNegNum,
  is_not_out: z.boolean(),
  did_not_bat: z.boolean().default(false),
});

export const normalizedBowlingSchema = z.object({
  player_name: z.string().trim().min(1).max(100),
  external_player_id: z.string().trim().max(120).optional(),
  bowling_order: z.number().int().min(1).max(20),
  overs: z.string().trim().max(16).default('0.0'),
  balls_bowled: nonNegInt,
  maidens: nonNegInt,
  runs_conceded: nonNegInt,
  wickets: nonNegInt,
  economy: nonNegNum,
  wides: nonNegInt,
  no_balls: nonNegInt,
  dots: nonNegInt.default(0),
});

export const normalizedDeliverySchema = z.object({
  over_number: nonNegInt,
  ball_number: z.number().int().min(1).max(30),
  batter_name: z.string().trim().min(1).max(100),
  batter_external_id: z.string().trim().max(120).optional(),
  non_striker_name: z.string().trim().max(100).default(''),
  bowler_name: z.string().trim().min(1).max(100),
  bowler_external_id: z.string().trim().max(120).optional(),
  runs_batter: nonNegInt,
  runs_extras: nonNegInt,
  runs_total: nonNegInt,
  extras_type: z.string().trim().max(40).default(''),
  is_wicket: z.boolean().default(false),
  wicket_kind: z.string().trim().max(60).default(''),
  player_out_name: z.string().trim().max(100).default(''),
});

export const normalizedInningsSchema = z.object({
  innings_number: z.number().int().min(1).max(10),
  batting_team_name: z.string().trim().min(1).max(100),
  bowling_team_name: z.string().trim().min(1).max(100),
  total_runs: nonNegInt,
  total_wickets: nonNegInt,
  overs: z.string().trim().max(16).default('0.0'),
  run_rate: nonNegNum,
  target_runs: z.number().int().min(0).nullable(),
  declared: z.boolean().default(false),
  super_over: z.boolean().default(false),
  batting: z.array(normalizedBattingSchema),
  bowling: z.array(normalizedBowlingSchema),
  extras: z.object({
    byes: nonNegInt,
    leg_byes: nonNegInt,
    wides: nonNegInt,
    no_balls: nonNegInt,
    penalty: nonNegInt,
    total_extras: nonNegInt,
  }),
  fall_of_wickets: z.array(
    z.object({
      wicket_number: z.number().int().min(1).max(20),
      score: nonNegInt,
      overs: z.string().trim().max(16),
      out_player_name: z.string().trim().max(100),
    })
  ),
  partnerships: z.array(
    z.object({
      wicket_number: z.number().int().min(1).max(20),
      batter1_name: z.string().trim().max(100),
      batter2_name: z.string().trim().max(100),
      runs: nonNegInt,
      balls: nonNegInt,
      batter1_runs: nonNegInt,
      batter2_runs: nonNegInt,
    })
  ),
  deliveries: z.array(normalizedDeliverySchema).default([]),
});

export const normalizedScorecardSchema = z.object({
  external_match_id: z.string().trim().min(1, 'External match ID is required').max(120),
  data_source: z.string().trim().min(1).max(40),
  league_id: z.string().uuid().nullable().optional(),
  tournament_id: z.string().uuid().nullable().optional(),
  tournament_name: z.string().trim().max(120).optional(),
  season: z.string().trim().max(30).default(''),
  series_name: z.string().trim().max(140).default(''),
  format: cricketFormatSchema,
  match_number: z.string().trim().max(40).default(''),
  title: z.string().trim().min(2).max(160),
  home_team_name: z.string().trim().min(1).max(100),
  away_team_name: z.string().trim().min(1).max(100),
  venue: z.string().trim().max(160).default(''),
  match_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Match date must be YYYY-MM-DD'),
  toss_winner: z.string().trim().max(100).default(''),
  toss_decision: z.string().trim().max(40).default(''),
  match_result: z.string().trim().max(240).default(''),
  winning_team: z.string().trim().max(100).default(''),
  player_of_match_name: z.string().trim().max(100).default(''),
  status: matchStatusSchema.default('Completed'),
  innings: z.array(normalizedInningsSchema),
  player_registry: z.record(z.string(), z.string()).optional(),
  raw_metadata: z.record(z.string(), z.unknown()).optional(),
});

export const providerFetchRequestSchema = z.object({
  provider: z.enum(['cricsheet', 'cricapi', 'custom_provider', 'espncricinfo_authorized', 'cricbuzz_scraper']),
  endpoint: z.string().trim().min(1).max(600),
  query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export const externalPlayerMappingSchema = z.object({
  player_id: z.string().uuid(),
  data_source: z.string().trim().min(1).max(40),
  external_player_id: z.string().trim().min(1).max(120),
  external_name: z.string().trim().min(1).max(120),
});

