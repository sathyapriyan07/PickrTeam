export type SourceType = 'espncricinfo' | 'cricbuzz' | 'cricsheet' | 'generic_html';

export type ExtractionStatus = 'complete' | 'partial' | 'failed';

export interface TeamRecord {
  team_id: string;
  match_id: string;
  name: string;
  short_name: string | null;
}

export interface PlayerRecord {
  player_id: string;
  match_id: string;
  name: string;
  team_name: string | null;
}

export interface MatchRecord {
  match_id: string;
  source_url: string;
  source_name: SourceType;
  match_title: string | null;
  competition: string | null;
  match_format: string | null;
  season: string | null;
  match_date: string | null;
  venue: string | null;
  city: string | null;
  country: string | null;
  toss_winner: string | null;
  toss_decision: string | null;
  team_1: string | null;
  team_2: string | null;
  match_winner: string | null;
  result_description: string | null;
  player_of_match: string | null;
  umpires: string | null;
  match_referee: string | null;
}

export interface InningsRecord {
  innings_id: string;
  match_id: string;
  innings_number: number;
  team_name: string | null;
  bowling_team: string | null;
  total_runs: number | null;
  wickets: number | null;
  overs: string | null;
  run_rate: number | null;
  target: number | null;
  required_run_rate: number | null;
  declared: boolean;
  super_over: boolean;
}

export interface BattingRecord {
  match_id: string;
  innings_id: string;
  innings_number: number;
  batting_position: number;
  batter_name: string;
  dismissal_description: string | null;
  runs: number | null;
  balls_faced: number | null;
  fours: number | null;
  sixes: number | null;
  strike_rate: number | null;
  is_not_out: boolean | null;
}

export interface BowlingRecord {
  match_id: string;
  innings_id: string;
  innings_number: number;
  bowling_order: number;
  bowler_name: string;
  overs: string | null;
  maidens: number | null;
  runs_conceded: number | null;
  wickets: number | null;
  economy: number | null;
  wides: number | null;
  no_balls: number | null;
}

export interface ExtraRecord {
  match_id: string;
  innings_id: string;
  innings_number: number;
  total_extras: number | null;
  byes: number | null;
  leg_byes: number | null;
  wides: number | null;
  no_balls: number | null;
  penalty_runs: number | null;
  raw_text: string | null;
}

export interface FallOfWicketRecord {
  match_id: string;
  innings_id: string;
  innings_number: number;
  wicket_number: number | null;
  batter_name: string | null;
  score_at_dismissal: string | null;
  over_of_dismissal: string | null;
}

export interface PartnershipRecord {
  match_id: string;
  innings_id: string;
  innings_number: number;
  wicket_number: number | null;
  batter_1: string | null;
  batter_2: string | null;
  runs: number | null;
  balls: number | null;
}

export interface ExtractionValidation {
  status: ExtractionStatus;
  extracted_fields: string[];
  missing_fields: string[];
  warnings: string[];
  innings_count: number;
  batting_rows: number;
  bowling_rows: number;
}

export interface ExtractedScorecard {
  match: MatchRecord;
  teams: TeamRecord[];
  players: PlayerRecord[];
  innings: InningsRecord[];
  batting: BattingRecord[];
  bowling: BowlingRecord[];
  extras: ExtraRecord[];
  fall_of_wickets: FallOfWicketRecord[];
  partnerships: PartnershipRecord[];
  validation: ExtractionValidation;
  extracted_at: string;
}

export interface RawAdapterResult {
  match: Partial<MatchRecord> & { source_url: string; source_name: SourceType };
  innings: Array<{
    innings_number: number;
    team_name: string | null;
    bowling_team: string | null;
    total_runs: number | null;
    wickets: number | null;
    overs: string | null;
    run_rate: number | null;
    target: number | null;
    required_run_rate: number | null;
    declared?: boolean;
    super_over?: boolean;
    batting: Array<{
      batting_position: number;
      batter_name: string;
      dismissal_description: string | null;
      runs: number | null;
      balls_faced: number | null;
      fours: number | null;
      sixes: number | null;
      strike_rate: number | null;
      is_not_out: boolean | null;
    }>;
    bowling: Array<{
      bowling_order: number;
      bowler_name: string;
      overs: string | null;
      maidens: number | null;
      runs_conceded: number | null;
      wickets: number | null;
      economy: number | null;
      wides: number | null;
      no_balls: number | null;
    }>;
    extras: {
      total_extras: number | null;
      byes: number | null;
      leg_byes: number | null;
      wides: number | null;
      no_balls: number | null;
      penalty_runs: number | null;
      raw_text: string | null;
    } | null;
    fall_of_wickets: Array<{
      wicket_number: number | null;
      batter_name: string | null;
      score_at_dismissal: string | null;
      over_of_dismissal: string | null;
    }>;
    partnerships: Array<{
      wicket_number: number | null;
      batter_1: string | null;
      batter_2: string | null;
      runs: number | null;
      balls: number | null;
    }>;
  }>;
  warnings?: string[];
}

export interface SourceAdapterInfo {
  id: SourceType;
  label: string;
  domains: string[];
  description: string;
  notes: string;
}

export interface SourceAdapter {
  readonly id: SourceType;
  readonly info: SourceAdapterInfo;
  canHandle(url: URL): boolean;
  extractFromUrl(url: URL): Promise<RawAdapterResult>;
  extractFromContent?(content: string, sourceUrl: string): Promise<RawAdapterResult>;
}
