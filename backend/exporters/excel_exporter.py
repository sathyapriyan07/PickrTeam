from __future__ import annotations

import io
import zipfile

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from models import ExtractedScorecard
from security import sanitize_filename, sanitize_sheet_name

HEADER_FILL = PatternFill(start_color="14281D", end_color="14281D", fill_type="solid")
HEADER_FONT = Font(bold=True, color="E7F8EE", size=10)
HEADER_BORDER = Border(bottom=Side(style="thin", color="16A34A"))


def _style_sheet(ws: openpyxl.worksheet.worksheet.Worksheet) -> None:
    if ws.max_row == 0:
        return
    for cell in ws[1]:
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.border = HEADER_BORDER
        cell.alignment = Alignment(vertical="center", horizontal="left")
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(ws.max_column)}{ws.max_row}"
    for col_idx in range(1, ws.max_column + 1):
        col_letter = get_column_letter(col_idx)
        max_len = 10
        for row_idx in range(1, ws.max_row + 1):
            val = ws.cell(row=row_idx, column=col_idx).value
            if val is not None:
                max_len = max(max_len, len(str(val)))
        ws.column_dimensions[col_letter].width = min(48, max_len + 3)


def _add_sheet(
    wb: openpyxl.Workbook,
    raw_name: str,
    used: set[str],
    headers: list[str],
    rows: list[list[object]],
) -> None:
    ws = wb.create_sheet(title=sanitize_sheet_name(raw_name, used))
    ws.append(headers)
    for row in rows:
        ws.append(row)
    _style_sheet(ws)


def build_single_match_xlsx(sc: ExtractedScorecard) -> bytes:
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    used: set[str] = set()
    m = sc.match

    _add_sheet(
        wb,
        "Match Info",
        used,
        ["Field", "Value"],
        [
            ["Match ID", m.match_id],
            ["Match Title", m.match_title],
            ["Source", m.source_name],
            ["Source URL", m.source_url],
            ["Competition", m.competition],
            ["Format", m.match_format],
            ["Season", m.season],
            ["Date", m.match_date],
            ["Venue", m.venue],
            ["City", m.city],
            ["Country", m.country],
            ["Team 1", m.team_1],
            ["Team 2", m.team_2],
            ["Toss Winner", m.toss_winner],
            ["Toss Decision", m.toss_decision],
            ["Winner", m.match_winner],
            ["Result", m.result_description],
            ["Player of Match", m.player_of_match],
            ["Umpires", m.umpires],
            ["Match Referee", m.match_referee],
            ["Validation Status", sc.validation.status],
            ["Extracted Fields", ", ".join(sc.validation.extracted_fields)],
            ["Missing Fields", ", ".join(sc.validation.missing_fields)],
        ],
    )

    for inn in sc.innings:
        _add_sheet(
            wb,
            f"Innings {inn.innings_number} Batting",
            used,
            ["Match ID", "Innings", "Pos", "Batter", "Dismissal", "Runs", "Balls", "4s", "6s", "SR", "Not Out"],
            [
                [
                    b.match_id, b.innings_number, b.batting_position, b.batter_name,
                    b.dismissal_description, b.runs, b.balls_faced, b.fours, b.sixes,
                    b.strike_rate, b.is_not_out,
                ]
                for b in sc.batting if b.innings_id == inn.innings_id
            ],
        )
        _add_sheet(
            wb,
            f"Innings {inn.innings_number} Bowling",
            used,
            ["Match ID", "Innings", "Order", "Bowler", "Overs", "Maidens", "Runs", "Wickets", "Economy", "Wides", "No-Balls"],
            [
                [
                    bw.match_id, bw.innings_number, bw.bowling_order, bw.bowler_name,
                    bw.overs, bw.maidens, bw.runs_conceded, bw.wickets, bw.economy,
                    bw.wides, bw.no_balls,
                ]
                for bw in sc.bowling if bw.innings_id == inn.innings_id
            ],
        )

    _add_sheet(
        wb, "Extras", used,
        ["Match ID", "Innings", "Total", "Byes", "Leg Byes", "Wides", "No-Balls", "Penalty", "Details"],
        [[e.match_id, e.innings_number, e.total_extras, e.byes, e.leg_byes, e.wides, e.no_balls, e.penalty_runs, e.raw_text] for e in sc.extras],
    )
    _add_sheet(
        wb, "Fall of Wickets", used,
        ["Match ID", "Innings", "Wicket", "Batter", "Score", "Over"],
        [[f.match_id, f.innings_number, f.wicket_number, f.batter_name, f.score_at_dismissal, f.over_of_dismissal] for f in sc.fall_of_wickets],
    )
    _add_sheet(
        wb, "Partnerships", used,
        ["Match ID", "Innings", "Wicket", "Batter 1", "Batter 2", "Runs", "Balls"],
        [[p.match_id, p.innings_number, p.wicket_number, p.batter_1, p.batter_2, p.runs, p.balls] for p in sc.partnerships],
    )
    _add_sheet(
        wb, "Match Summary", used,
        ["Match ID", "Innings", "Batting Team", "Bowling Team", "Runs", "Wickets", "Overs", "Run Rate", "Target", "Declared"],
        [[i.match_id, i.innings_number, i.team_name, i.bowling_team, i.total_runs, i.wickets, i.overs, i.run_rate, i.target, i.declared] for i in sc.innings],
    )

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def build_combined_xlsx(scorecards: list[ExtractedScorecard]) -> bytes:
    if len(scorecards) == 1:
        return build_single_match_xlsx(scorecards[0])

    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    used: set[str] = set()

    _add_sheet(
        wb, "Match Index", used,
        ["Match ID", "Title", "Source", "Format", "Competition", "Date", "Team 1", "Team 2", "Winner", "Result", "Venue", "Status"],
        [
            [
                s.match.match_id, s.match.match_title, s.match.source_name, s.match.match_format,
                s.match.competition, s.match.match_date, s.match.team_1, s.match.team_2,
                s.match.match_winner, s.match.result_description, s.match.venue, s.validation.status,
            ]
            for s in scorecards
        ],
    )
    _add_sheet(
        wb, "Batting", used,
        ["Match ID", "Innings", "Pos", "Batter", "Dismissal", "Runs", "Balls", "4s", "6s", "SR", "Not Out"],
        [
            [b.match_id, b.innings_number, b.batting_position, b.batter_name, b.dismissal_description, b.runs, b.balls_faced, b.fours, b.sixes, b.strike_rate, b.is_not_out]
            for s in scorecards for b in s.batting
        ],
    )
    _add_sheet(
        wb, "Bowling", used,
        ["Match ID", "Innings", "Order", "Bowler", "Overs", "Maidens", "Runs", "Wickets", "Economy", "Wides", "No-Balls"],
        [
            [bw.match_id, bw.innings_number, bw.bowling_order, bw.bowler_name, bw.overs, bw.maidens, bw.runs_conceded, bw.wickets, bw.economy, bw.wides, bw.no_balls]
            for s in scorecards for bw in s.bowling
        ],
    )
    _add_sheet(
        wb, "Extras", used,
        ["Match ID", "Innings", "Total", "Byes", "Leg Byes", "Wides", "No-Balls", "Penalty"],
        [[e.match_id, e.innings_number, e.total_extras, e.byes, e.leg_byes, e.wides, e.no_balls, e.penalty_runs] for s in scorecards for e in s.extras],
    )
    _add_sheet(
        wb, "Fall of Wickets", used,
        ["Match ID", "Innings", "Wicket", "Batter", "Score", "Over"],
        [[f.match_id, f.innings_number, f.wicket_number, f.batter_name, f.score_at_dismissal, f.over_of_dismissal] for s in scorecards for f in s.fall_of_wickets],
    )
    _add_sheet(
        wb, "Partnerships", used,
        ["Match ID", "Innings", "Wicket", "Batter 1", "Batter 2", "Runs", "Balls"],
        [[p.match_id, p.innings_number, p.wicket_number, p.batter_1, p.batter_2, p.runs, p.balls] for s in scorecards for p in s.partnerships],
    )

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def build_xlsx_zip(scorecards: list[ExtractedScorecard]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for sc in scorecards:
            name = sanitize_filename(f"{sc.match.match_date or 'match'}_{sc.match.match_title or sc.match.match_id}")
            zf.writestr(f"{name}.xlsx", build_single_match_xlsx(sc))
    return buf.getvalue()
