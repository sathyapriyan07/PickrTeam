export type PlayerRole = 'WK' | 'BAT' | 'AR' | 'BOWL';
export type UserRole = 'user' | 'admin';
export type CricketFormat = 'T20' | 'T20I' | 'ODI' | 'TEST' | 'T10';
export type LeagueFormat = 'test' | 'odi' | 't20' | 't20i' | 't10' | '100 ball';

export interface FormatCareerStats {
  matches: number;
  innings: number;
  runs: number;
  not_outs: number;
  highest: string;
  avg: number;
  fifties: number;
  hundreds: number;
  strike_rate: number;
  fours: number;
  sixes: number;
  wickets: number;
  economy: number;
  bowling_avg: number;
  best_bowling: string;
}

export type PlayerFormatStatsMap = Partial<Record<CricketFormat, FormatCareerStats>>;

export interface League {
  id: string;
  code: string;
  name: string;
  country: string;
  season: string;
  format: LeagueFormat;
  logo_url: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LeagueWithCounts extends League {
  team_count: number;
  player_count: number;
}

export interface Team {
  id: string;
  league_id: string;
  name: string;
  short_code: string;
  color_hex: string;
  logo_url: string | null;
  jersey_image_url?: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  league?: Pick<League, 'id' | 'code' | 'name'>;
}

export interface PlayerTeamSummary {
  id: string;
  league_id?: string | null;
  name: string;
  short_code: string;
  color_hex: string;
  logo_url: string | null;
  jersey_image_url?: string | null;
  scorecard_image_url?: string | null;
  seasons?: number[];
  league?: Pick<League, 'id' | 'code' | 'name'> | null;
}

export interface TournamentTeam {
  id: string;
  tournament_id: string;
  name: string;
  short_code: string;
  color_hex: string;
  logo_url: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface MatchVenue {
  id: string;
  cricbuzz_venue_id: string | null;
  name: string;
  city: string;
  timezone: string;
  latitude: number | null;
  longitude: number | null;
  raw_metadata?: Record<string, unknown>;
}

export interface Tournament {
  id: string;
  name: string;
  short_code: string;
  format: CricketFormat;
  season: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  teams?: TournamentTeam[];
}

export interface PlayerTournamentPerformance {
  id?: string;
  player_tournament_id?: string;
  tournament_team_id: string;
  batting_figure: string;
  bowling_figure: string;
  display_order?: number;
  team?: TournamentTeam | null;
}

export interface PlayerTournamentStats {
  id?: string;
  player_id?: string;
  tournament_id: string;
  format: CricketFormat;
  stats_source?: 'manual' | 'imported' | 'merged';
  matches?: number;
  innings: number;
  runs: number;
  strike_rate: number;
  avg: number;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  not_outs: number;
  highest: string;
  wickets: number;
  overs?: string;
  maidens?: number;
  runs_conceded?: number;
  bowling_avg: number;
  best_bowling: string;
  economy: number;
  bowling_strike_rate: number;
  three_wickets?: number;
  four_wickets?: number;
  five_wickets?: number;
  catches?: number;
  run_outs?: number;
  stumpings?: number;
  potm_awards?: number;
  display_order?: number;
  tournament?: Pick<Tournament, 'id' | 'name' | 'short_code' | 'format' | 'season'> | null;
  performances: PlayerTournamentPerformance[];
}

export interface PlayerFormatProvenance {
  source: 'manual' | 'imported' | 'merged';
  overs?: string;
  maidens?: number;
  runs_conceded?: number;
  bowling_strike_rate?: number;
  three_wickets?: number;
  four_wickets?: number;
  five_wickets?: number;
  catches?: number;
  run_outs?: number;
  stumpings?: number;
  potm_awards?: number;
  imported_match_count?: number;
  last_aggregated_at?: string;
}

export type PlayerStatsProvenanceMap = Partial<Record<CricketFormat, PlayerFormatProvenance>>;

export interface Player {
  id: string;
  team_id: string | null;
  league_id: string | null;
  team_ids?: string[];
  teams?: PlayerTeamSummary[];
  name: string;
  full_name?: string | null;
  date_of_birth?: string | null;
  bio?: string | null;
  bio_source_title?: string | null;
  bio_source_url?: string | null;
  role: PlayerRole;
  nationality: string;
  is_overseas: boolean;
  credits: number;
  overall_rating: number | null;
  image_url: string | null;
  card_image_url?: string | null;
  banner_image_url?: string | null;
  batting_style: string | null;
  bowling_style: string | null;
  t20_matches: number;
  t20_innings: number;
  t20_runs: number;
  t20_not_outs: number;
  t20_highest: string;
  t20_avg: number;
  t20_50s: number;
  t20_100s: number;
  t20_strike_rate: number;
  t20_4s: number;
  t20_6s: number;
  t20_wickets: number;
  t20_economy: number;
  t20_bowling_avg: number;
  t20_best_bowling: string;
  format_stats?: PlayerFormatStatsMap;
  stats_provenance?: PlayerStatsProvenanceMap;
  manual_stats_baseline?: PlayerFormatStatsMap;
  recent_tournaments?: PlayerTournamentStats[];
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  team?: Pick<
    Team,
    'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url' | 'jersey_image_url'
  > | null;
  league?: Pick<League, 'id' | 'code' | 'name'> | null;
}

export interface Profile {
  id: string;
  email: string | null;
  role: UserRole;
  created_at?: string;
  updated_at?: string;
}

export interface Squad {
  id: string;
  user_id: string;
  league_id: string;
  team_id?: string | null;
  name: string;
  captain_id: string | null;
  vice_captain_id: string | null;
  created_at: string;
  updated_at?: string;
  league?: League;
  team?: Pick<Team, 'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'> | null;
  players?: Player[];
}

export interface SharedSquadPayload {
  id: string;
  name: string;
  league_id: string;
  team_id?: string | null;
  captain_id: string | null;
  vice_captain_id: string | null;
  created_at: string;
  league: League;
  team?: Pick<Team, 'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'> | null;
  players: Player[];
}

export interface NationalityFlag {
  id: string;
  nationality: string;
  flag_url: string;
  created_at?: string;
  updated_at?: string;
}

// ============================================================================
// MATCH DATA CENTRE & BULK IMPORTER TYPES
// ============================================================================

export type MatchStatus = 'Scheduled' | 'Live' | 'Completed' | 'Abandoned';
export type MatchDataSource =
  | 'manual'
  | 'cricsheet'
  | 'csv'
  | 'excel'
  | 'cricapi'
  | 'custom_provider'
  | 'espncricinfo_authorized'
  | 'cricbuzz_scraper';

export type ImportScope =
  | 'individual'
  | 'selected'
  | 'tournament'
  | 'season'
  | 'bilateral_series'
  | 'multi_tournament';

export interface CricketMatch {
  id: string;
  external_match_id: string | null;
  data_source: MatchDataSource | string;
  league_id: string | null;
  tournament_id: string | null;
  venue_id?: string | null;
  season: string;
  series_name: string;
  format: CricketFormat;
  match_number: string;
  title: string;
  home_team_id: string | null;
  away_team_id: string | null;
  home_tournament_team_id: string | null;
  away_tournament_team_id: string | null;
  home_team_name: string;
  away_team_name: string;
  venue: string;
  match_date: string;
  toss_winner: string;
  toss_decision: string;
  match_result: string;
  winning_team: string;
  player_of_match_player_id: string | null;
  player_of_match_name: string;
  status: MatchStatus;
  stats_aggregated: boolean;
  stats_aggregated_at?: string | null;
  raw_metadata?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
  league?: (
    Pick<League, 'id' | 'code' | 'name'> &
    Partial<Pick<League, 'country' | 'season'>>
  ) | null;
  tournament?: Pick<Tournament, 'id' | 'name' | 'short_code' | 'format' | 'season'> | null;
  venue_record?: MatchVenue | null;
  home_team?: Pick<Team, 'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'> | null;
  away_team?: Pick<Team, 'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'> | null;
  home_tournament_team?: Pick<
    TournamentTeam,
    'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'
  > | null;
  away_tournament_team?: Pick<
    TournamentTeam,
    'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'
  > | null;
  innings?: MatchInnings[];
}

export interface MatchInnings {
  id: string;
  match_id: string;
  innings_number: number;
  batting_team_name: string;
  bowling_team_name: string;
  total_runs: number;
  total_wickets: number;
  overs: string;
  run_rate: number;
  target_runs: number | null;
  declared: boolean;
  super_over: boolean;
  batting?: MatchBatting[];
  bowling?: MatchBowling[];
  extras?: MatchExtras | null;
  fall_of_wickets?: MatchFallOfWicket[];
  partnerships?: MatchPartnership[];
}

export interface MatchBatting {
  id: string;
  match_id: string;
  innings_id: string;
  player_id: string | null;
  player_name: string;
  batting_position: number;
  dismissal_text: string;
  dismissal_kind: string;
  bowler_player_id: string | null;
  bowler_name: string;
  fielder_player_id: string | null;
  fielder_name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strike_rate: number;
  is_not_out: boolean;
  did_not_bat: boolean;
}

export interface MatchBowling {
  id: string;
  match_id: string;
  innings_id: string;
  player_id: string | null;
  player_name: string;
  bowling_order: number;
  overs: string;
  balls_bowled: number;
  maidens: number;
  runs_conceded: number;
  wickets: number;
  economy: number;
  wides: number;
  no_balls: number;
  dots: number;
}

export interface MatchExtras {
  id: string;
  match_id: string;
  innings_id: string;
  byes: number;
  leg_byes: number;
  wides: number;
  no_balls: number;
  penalty: number;
  total_extras: number;
}

export interface MatchFallOfWicket {
  id: string;
  match_id: string;
  innings_id: string;
  wicket_number: number;
  score: number;
  overs: string;
  out_player_id: string | null;
  out_player_name: string;
}

export interface MatchPartnership {
  id: string;
  match_id: string;
  innings_id: string;
  wicket_number: number;
  batter1_player_id: string | null;
  batter1_name: string;
  batter2_player_id: string | null;
  batter2_name: string;
  runs: number;
  balls: number;
  batter1_runs: number;
  batter2_runs: number;
}

export interface MatchDelivery {
  id: string;
  match_id: string;
  innings_id: string;
  over_number: number;
  ball_number: number;
  batter_player_id: string | null;
  batter_name: string;
  non_striker_name: string;
  bowler_player_id: string | null;
  bowler_name: string;
  runs_batter: number;
  runs_extras: number;
  runs_total: number;
  extras_type: string;
  is_wicket: boolean;
  wicket_kind: string;
  player_out_name: string;
}

export interface MatchFullScorecard {
  match: CricketMatch;
  innings: MatchInnings[];
  deliveriesCount: number;
  providerData?: MatchProviderData | null;
}

export interface MatchProviderData {
  match_id: string;
  cricbuzz_match_id: string;
  partnerships: unknown;
  ball_by_ball: unknown;
  commentary: unknown;
  full_commentary: unknown;
  overs: unknown;
  graphs: unknown;
  player_performance: unknown;
  updated_at?: string;
}

export interface MatchImportJob {
  id: string;
  job_name: string;
  data_source: string;
  scope: ImportScope | string;
  tournament_id: string | null;
  season: string;
  status: 'pending' | 'running' | 'completed' | 'partial' | 'failed' | 'cancelled';
  total_matches: number;
  processed_matches: number;
  imported_matches: number;
  updated_matches: number;
  skipped_matches: number;
  failed_matches: number;
  missing_player_mappings: number;
  logs: Array<{ timestamp: string; level: 'info' | 'warn' | 'error'; message: string }>;
  errors: Array<{ externalMatchId?: string; title?: string; message: string }>;
  created_by: string | null;
  started_at: string;
  completed_at: string | null;
  created_at: string;
}

export interface PlayerExternalId {
  id: string;
  player_id: string;
  data_source: string;
  external_player_id: string;
  external_name: string;
  created_at?: string;
  updated_at?: string;
}

// Normalized intermediate representation produced by Cricsheet, CSV/Excel & Provider adapters
export interface NormalizedDeliveryInput {
  over_number: number;
  ball_number: number;
  batter_name: string;
  batter_external_id?: string;
  non_striker_name: string;
  bowler_name: string;
  bowler_external_id?: string;
  runs_batter: number;
  runs_extras: number;
  runs_total: number;
  extras_type: string;
  is_wicket: boolean;
  wicket_kind: string;
  player_out_name: string;
}

export interface NormalizedBattingInput {
  player_name: string;
  external_player_id?: string;
  batting_position: number;
  dismissal_text: string;
  dismissal_kind: string;
  bowler_name: string;
  fielder_name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strike_rate: number;
  is_not_out: boolean;
  did_not_bat: boolean;
}

export interface NormalizedBowlingInput {
  player_name: string;
  external_player_id?: string;
  bowling_order: number;
  overs: string;
  balls_bowled: number;
  maidens: number;
  runs_conceded: number;
  wickets: number;
  economy: number;
  wides: number;
  no_balls: number;
  dots: number;
}

export interface NormalizedInningsInput {
  innings_number: number;
  batting_team_name: string;
  bowling_team_name: string;
  total_runs: number;
  total_wickets: number;
  overs: string;
  run_rate: number;
  target_runs: number | null;
  declared: boolean;
  super_over: boolean;
  batting: NormalizedBattingInput[];
  bowling: NormalizedBowlingInput[];
  extras: {
    byes: number;
    leg_byes: number;
    wides: number;
    no_balls: number;
    penalty: number;
    total_extras: number;
  };
  fall_of_wickets: Array<{
    wicket_number: number;
    score: number;
    overs: string;
    out_player_name: string;
  }>;
  partnerships: Array<{
    wicket_number: number;
    batter1_name: string;
    batter2_name: string;
    runs: number;
    balls: number;
    batter1_runs: number;
    batter2_runs: number;
  }>;
  deliveries: NormalizedDeliveryInput[];
}

export interface NormalizedScorecardPayload {
  external_match_id: string;
  data_source: MatchDataSource | string;
  league_id?: string | null;
  tournament_id?: string | null;
  tournament_name?: string;
  season: string;
  series_name: string;
  format: CricketFormat;
  match_number: string;
  title: string;
  home_team_name: string;
  away_team_name: string;
  venue: string;
  match_date: string;
  toss_winner: string;
  toss_decision: string;
  match_result: string;
  winning_team: string;
  player_of_match_name: string;
  status: MatchStatus;
  innings: NormalizedInningsInput[];
  player_registry?: Record<string, string>;
  raw_metadata?: Record<string, unknown>;
}

