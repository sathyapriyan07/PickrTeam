export type SourceType = 'espncricinfo' | 'cricbuzz' | 'cricsheet' | 'generic_html';
export type ExtractionStatus = 'complete' | 'partial' | 'failed';
export type QueueStatus =
  | 'pending'
  | 'detecting'
  | 'extracting'
  | 'processing'
  | 'completed'
  | 'failed';

export type CsvDatasetKey =
  | 'matches'
  | 'batting'
  | 'bowling'
  | 'innings'
  | 'extras'
  | 'fall_of_wickets'
  | 'partnerships';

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
  teams: Array<{ team_id: string; match_id: string; name: string; short_name: string | null }>;
  players: Array<{ player_id: string; match_id: string; name: string; team_name: string | null }>;
  innings: InningsRecord[];
  batting: BattingRecord[];
  bowling: BowlingRecord[];
  extras: ExtraRecord[];
  fall_of_wickets: FallOfWicketRecord[];
  partnerships: PartnershipRecord[];
  validation: ExtractionValidation;
  extracted_at: string;
}

export interface SourceAdapterInfo {
  id: SourceType;
  label: string;
  domains: string[];
  description: string;
  notes: string;
}

export interface UrlDetectionResult {
  url: string;
  rawUrl: string;
  valid: boolean;
  duplicate: boolean;
  source: SourceType | null;
  sourceLabel: string | null;
  error: string | null;
}

export interface QueueItem {
  id: string;
  url: string;
  source: SourceType | null;
  sourceLabel: string;
  detectedMatch: string | null;
  status: QueueStatus;
  progress: number;
  error: string | null;
  isDuplicate: boolean;
  scorecard?: ExtractedScorecard;
}

export interface HistoryEntry {
  id: string;
  matchId: string;
  title: string;
  source: SourceType;
  sourceUrl: string;
  format: string | null;
  matchDate: string | null;
  validationStatus: ExtractionStatus;
  inningsCount: number;
  processedAt: string;
  scorecard?: ExtractedScorecard;
}

export interface DownloaderSettings {
  defaultExportFormat: 'xlsx' | 'csv_zip';
  excelBulkMode: 'combined' | 'separate_sheets' | 'per_match_zip';
  csvDatasets: CsvDatasetKey[];
  concurrency: number;
}

export interface DownloaderStats {
  totalProcessed: number;
  successful: number;
  failed: number;
  totalDownloaded: number;
}
