from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

SourceType = Literal["espncricinfo", "cricbuzz", "cricsheet", "generic_html"]
ExtractionStatus = Literal["complete", "partial", "failed"]
CsvDatasetKey = Literal[
    "matches",
    "batting",
    "bowling",
    "innings",
    "extras",
    "fall_of_wickets",
    "partnerships",
]


class TeamRecord(BaseModel):
    team_id: str
    match_id: str
    name: str
    short_name: Optional[str] = None


class PlayerRecord(BaseModel):
    player_id: str
    match_id: str
    name: str
    team_name: Optional[str] = None


class MatchRecord(BaseModel):
    match_id: str
    source_url: str
    source_name: SourceType
    match_title: Optional[str] = None
    competition: Optional[str] = None
    match_format: Optional[str] = None
    season: Optional[str] = None
    match_date: Optional[str] = None
    venue: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None
    toss_winner: Optional[str] = None
    toss_decision: Optional[str] = None
    team_1: Optional[str] = None
    team_2: Optional[str] = None
    match_winner: Optional[str] = None
    result_description: Optional[str] = None
    player_of_match: Optional[str] = None
    umpires: Optional[str] = None
    match_referee: Optional[str] = None


class InningsRecord(BaseModel):
    innings_id: str
    match_id: str
    innings_number: int
    team_name: Optional[str] = None
    bowling_team: Optional[str] = None
    total_runs: Optional[int] = None
    wickets: Optional[int] = None
    overs: Optional[str] = None
    run_rate: Optional[float] = None
    target: Optional[int] = None
    required_run_rate: Optional[float] = None
    declared: bool = False
    super_over: bool = False


class BattingRecord(BaseModel):
    match_id: str
    innings_id: str
    innings_number: int
    batting_position: int
    batter_name: str
    dismissal_description: Optional[str] = None
    runs: Optional[int] = None
    balls_faced: Optional[int] = None
    fours: Optional[int] = None
    sixes: Optional[int] = None
    strike_rate: Optional[float] = None
    is_not_out: Optional[bool] = None


class BowlingRecord(BaseModel):
    match_id: str
    innings_id: str
    innings_number: int
    bowling_order: int
    bowler_name: str
    overs: Optional[str] = None
    maidens: Optional[int] = None
    runs_conceded: Optional[int] = None
    wickets: Optional[int] = None
    economy: Optional[float] = None
    wides: Optional[int] = None
    no_balls: Optional[int] = None


class ExtraRecord(BaseModel):
    match_id: str
    innings_id: str
    innings_number: int
    total_extras: Optional[int] = None
    byes: Optional[int] = None
    leg_byes: Optional[int] = None
    wides: Optional[int] = None
    no_balls: Optional[int] = None
    penalty_runs: Optional[int] = None
    raw_text: Optional[str] = None


class FallOfWicketRecord(BaseModel):
    match_id: str
    innings_id: str
    innings_number: int
    wicket_number: Optional[int] = None
    batter_name: Optional[str] = None
    score_at_dismissal: Optional[str] = None
    over_of_dismissal: Optional[str] = None


class PartnershipRecord(BaseModel):
    match_id: str
    innings_id: str
    innings_number: int
    wicket_number: Optional[int] = None
    batter_1: Optional[str] = None
    batter_2: Optional[str] = None
    runs: Optional[int] = None
    balls: Optional[int] = None


class ExtractionValidation(BaseModel):
    status: ExtractionStatus
    extracted_fields: list[str] = Field(default_factory=list)
    missing_fields: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    innings_count: int = 0
    batting_rows: int = 0
    bowling_rows: int = 0


class ExtractedScorecard(BaseModel):
    match: MatchRecord
    teams: list[TeamRecord] = Field(default_factory=list)
    players: list[PlayerRecord] = Field(default_factory=list)
    innings: list[InningsRecord] = Field(default_factory=list)
    batting: list[BattingRecord] = Field(default_factory=list)
    bowling: list[BowlingRecord] = Field(default_factory=list)
    extras: list[ExtraRecord] = Field(default_factory=list)
    fall_of_wickets: list[FallOfWicketRecord] = Field(default_factory=list)
    partnerships: list[PartnershipRecord] = Field(default_factory=list)
    validation: ExtractionValidation
    extracted_at: str
