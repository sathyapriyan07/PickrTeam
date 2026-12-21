from __future__ import annotations

import hashlib
import re
from datetime import datetime, timezone
from typing import Any, Optional

from models import (
    BattingRecord,
    BowlingRecord,
    ExtractedScorecard,
    ExtractionValidation,
    ExtraRecord,
    FallOfWicketRecord,
    InningsRecord,
    MatchRecord,
    PartnershipRecord,
    PlayerRecord,
    TeamRecord,
)


def clean_text(value: Any) -> Optional[str]:
    if value is None:
        return None
    s = re.sub(r"\s+", " ", str(value)).strip()
    if not s or s in ("-", "—", "N/A", "null"):
        return None
    return s


def to_int(value: Any) -> Optional[int]:
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return int(value)
    cleaned = re.sub(r"[^0-9-]", "", str(value))
    return int(cleaned) if cleaned else None


def to_float(value: Any) -> Optional[float]:
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return round(float(value), 2)
    cleaned = re.sub(r"[^0-9.-]", "", str(value))
    return round(float(cleaned), 2) if cleaned else None


def slug_id(val: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", val.lower()).strip("_")[:48] or "unknown"


def make_match_id(source_name: str, source_url: str, raw_id: Optional[str] = None) -> str:
    if raw_id and clean_text(raw_id):
        safe = re.sub(r"[^a-zA-Z0-9_-]+", "_", str(raw_id))[:64]
        return f"{source_name}_{safe}"
    digest = hashlib.sha256(source_url.encode("utf-8")).hexdigest()[:12]
    return f"{source_name}_{digest}"


def normalize_scorecard(raw: dict[str, Any]) -> ExtractedScorecard:
    raw_match = raw.get("match", {})
    source_name = raw_match["source_name"]
    source_url = raw_match["source_url"]
    match_id = make_match_id(source_name, source_url, raw_match.get("match_id"))

    match = MatchRecord(
        match_id=match_id,
        source_url=source_url,
        source_name=source_name,
        match_title=clean_text(raw_match.get("match_title")),
        competition=clean_text(raw_match.get("competition")),
        match_format=clean_text(raw_match.get("match_format")),
        season=clean_text(raw_match.get("season")),
        match_date=clean_text(raw_match.get("match_date")),
        venue=clean_text(raw_match.get("venue")),
        city=clean_text(raw_match.get("city")),
        country=clean_text(raw_match.get("country")),
        toss_winner=clean_text(raw_match.get("toss_winner")),
        toss_decision=clean_text(raw_match.get("toss_decision")),
        team_1=clean_text(raw_match.get("team_1")),
        team_2=clean_text(raw_match.get("team_2")),
        match_winner=clean_text(raw_match.get("match_winner")),
        result_description=clean_text(raw_match.get("result_description")),
        player_of_match=clean_text(raw_match.get("player_of_match")),
        umpires=clean_text(raw_match.get("umpires")),
        match_referee=clean_text(raw_match.get("match_referee")),
    )

    teams: dict[str, TeamRecord] = {}
    players: dict[str, PlayerRecord] = {}
    innings: list[InningsRecord] = []
    batting: list[BattingRecord] = []
    bowling: list[BowlingRecord] = []
    extras: list[ExtraRecord] = []
    fow: list[FallOfWicketRecord] = []
    partnerships: list[PartnershipRecord] = []

    def reg_team(name: Optional[str]) -> None:
        if name and name.lower() not in teams:
            teams[name.lower()] = TeamRecord(
                team_id=f"{match_id}_team_{slug_id(name)}", match_id=match_id, name=name
            )

    def reg_player(name: Optional[str], team: Optional[str]) -> None:
        if not name:
            return
        k = f"{(team or '').lower()}::{name.lower()}"
        if k not in players:
            players[k] = PlayerRecord(
                player_id=f"{match_id}_player_{slug_id(name)}",
                match_id=match_id,
                name=name,
                team_name=team,
            )

    reg_team(match.team_1)
    reg_team(match.team_2)

    for inn in sorted(raw.get("innings", []), key=lambda x: x["innings_number"]):
        inn_num = int(inn["innings_number"])
        inn_id = f"{match_id}_inn_{inn_num}"
        t_name = clean_text(inn.get("team_name"))
        b_team = clean_text(inn.get("bowling_team"))
        reg_team(t_name)
        reg_team(b_team)

        innings.append(
            InningsRecord(
                innings_id=inn_id,
                match_id=match_id,
                innings_number=inn_num,
                team_name=t_name,
                bowling_team=b_team,
                total_runs=to_int(inn.get("total_runs")),
                wickets=to_int(inn.get("wickets")),
                overs=clean_text(inn.get("overs")),
                run_rate=to_float(inn.get("run_rate")),
                target=to_int(inn.get("target")),
                required_run_rate=to_float(inn.get("required_run_rate")),
                declared=bool(inn.get("declared", False)),
                super_over=bool(inn.get("super_over", False)),
            )
        )

        seen_bat: set[str] = set()
        for b in inn.get("batting", []):
            name = clean_text(b.get("batter_name"))
            if not name:
                continue
            dk = f"{b['batting_position']}:{name.lower()}"
            if dk in seen_bat:
                continue
            seen_bat.add(dk)
            reg_player(name, t_name)
            dismissal = clean_text(b.get("dismissal_description"))
            not_out = b.get("is_not_out")
            if not_out is None and dismissal:
                not_out = bool(re.search(r"not out|retired hurt", dismissal, re.I))
            runs = to_int(b.get("runs"))
            balls = to_int(b.get("balls_faced"))
            sr = to_float(b.get("strike_rate"))
            if sr is None and runs is not None and balls and balls > 0:
                sr = round((runs / balls) * 100, 2)
            batting.append(
                BattingRecord(
                    match_id=match_id,
                    innings_id=inn_id,
                    innings_number=inn_num,
                    batting_position=int(b["batting_position"]),
                    batter_name=name,
                    dismissal_description=dismissal,
                    runs=runs,
                    balls_faced=balls,
                    fours=to_int(b.get("fours")),
                    sixes=to_int(b.get("sixes")),
                    strike_rate=sr,
                    is_not_out=not_out,
                )
            )

        seen_bowl: set[str] = set()
        for bw in inn.get("bowling", []):
            name = clean_text(bw.get("bowler_name"))
            if not name:
                continue
            dk = f"{bw['bowling_order']}:{name.lower()}"
            if dk in seen_bowl:
                continue
            seen_bowl.add(dk)
            reg_player(name, b_team)
            bowling.append(
                BowlingRecord(
                    match_id=match_id,
                    innings_id=inn_id,
                    innings_number=inn_num,
                    bowling_order=int(bw["bowling_order"]),
                    bowler_name=name,
                    overs=clean_text(bw.get("overs")),
                    maidens=to_int(bw.get("maidens")),
                    runs_conceded=to_int(bw.get("runs_conceded")),
                    wickets=to_int(bw.get("wickets")),
                    economy=to_float(bw.get("economy")),
                    wides=to_int(bw.get("wides")),
                    no_balls=to_int(bw.get("no_balls")),
                )
            )

        if inn.get("extras"):
            ex = inn["extras"]
            extras.append(
                ExtraRecord(
                    match_id=match_id,
                    innings_id=inn_id,
                    innings_number=inn_num,
                    total_extras=to_int(ex.get("total_extras")),
                    byes=to_int(ex.get("byes")),
                    leg_byes=to_int(ex.get("leg_byes")),
                    wides=to_int(ex.get("wides")),
                    no_balls=to_int(ex.get("no_balls")),
                    penalty_runs=to_int(ex.get("penalty_runs")),
                    raw_text=clean_text(ex.get("raw_text")),
                )
            )

        for f in inn.get("fall_of_wickets", []):
            fow.append(
                FallOfWicketRecord(
                    match_id=match_id,
                    innings_id=inn_id,
                    innings_number=inn_num,
                    wicket_number=to_int(f.get("wicket_number")),
                    batter_name=clean_text(f.get("batter_name")),
                    score_at_dismissal=clean_text(f.get("score_at_dismissal")),
                    over_of_dismissal=clean_text(f.get("over_of_dismissal")),
                )
            )

        for p in inn.get("partnerships", []):
            partnerships.append(
                PartnershipRecord(
                    match_id=match_id,
                    innings_id=inn_id,
                    innings_number=inn_num,
                    wicket_number=to_int(p.get("wicket_number")),
                    batter_1=clean_text(p.get("batter_1")),
                    batter_2=clean_text(p.get("batter_2")),
                    runs=to_int(p.get("runs")),
                    balls=to_int(p.get("balls")),
                )
            )

    if not match.team_1 and innings and innings[0].team_name:
        match.team_1 = innings[0].team_name
    if not match.team_2 and len(innings) > 1 and innings[1].team_name:
        match.team_2 = innings[1].team_name
    if not match.match_title and match.team_1 and match.team_2:
        match.match_title = f"{match.team_1} vs {match.team_2}"

    checks = [
        ("match_title", bool(match.match_title)),
        ("competition", bool(match.competition)),
        ("match_format", bool(match.match_format)),
        ("match_date", bool(match.match_date)),
        ("venue", bool(match.venue)),
        ("city", bool(match.city)),
        ("country", bool(match.country)),
        ("toss_winner", bool(match.toss_winner)),
        ("toss_decision", bool(match.toss_decision)),
        ("team_1", bool(match.team_1)),
        ("team_2", bool(match.team_2)),
        ("match_winner", bool(match.match_winner)),
        ("result_description", bool(match.result_description)),
        ("player_of_match", bool(match.player_of_match)),
        ("umpires", bool(match.umpires)),
        ("match_referee", bool(match.match_referee)),
        ("batting_scorecard", len(batting) > 0),
        ("bowling_scorecard", len(bowling) > 0),
        ("extras", len(extras) > 0),
        ("fall_of_wickets", len(fow) > 0),
        ("partnerships", len(partnerships) > 0),
    ]
    extracted_fields = [k for k, ok in checks if ok]
    missing_fields = [k for k, ok in checks if not ok]
    warnings = list(raw.get("warnings", []))

    if not innings or (not batting and not bowling):
        status = "failed"
        warnings.append("No batting or bowling scorecard rows could be extracted.")
    elif not batting or not bowling or len(missing_fields) > 8:
        status = "partial"
    else:
        status = "complete"

    return ExtractedScorecard(
        match=match,
        teams=list(teams.values()),
        players=list(players.values()),
        innings=innings,
        batting=batting,
        bowling=bowling,
        extras=extras,
        fall_of_wickets=fow,
        partnerships=partnerships,
        validation=ExtractionValidation(
            status=status,
            extracted_fields=extracted_fields,
            missing_fields=missing_fields,
            warnings=warnings,
            innings_count=len(innings),
            batting_rows=len(batting),
            bowling_rows=len(bowling),
        ),
        extracted_at=datetime.now(timezone.utc).isoformat(),
    )
