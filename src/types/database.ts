export type PlayerRole = 'WK' | 'BAT' | 'AR' | 'BOWL';
export type UserRole = 'user' | 'admin';
export type CricketFormat = 'T20' | 'T20I' | 'ODI' | 'TEST' | 'T10';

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
  bowling_avg: number;
  best_bowling: string;
  economy: number;
  bowling_strike_rate: number;
  display_order?: number;
  tournament?: Pick<Tournament, 'id' | 'name' | 'short_code' | 'format' | 'season'> | null;
  performances: PlayerTournamentPerformance[];
}

export interface Player {
  id: string;
  team_id: string | null;
  league_id: string | null;
  team_ids?: string[];
  teams?: PlayerTeamSummary[];
  name: string;
  role: PlayerRole;
  nationality: string;
  is_overseas: boolean;
  credits: number;
  overall_rating: number | null;
  image_url: string | null;
  card_image_url?: string | null;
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
  recent_tournaments?: PlayerTournamentStats[];
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  team?: Pick<Team, 'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'> | null;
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
