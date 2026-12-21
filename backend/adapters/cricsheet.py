from __future__ import annotations

import json
import re
from typing import Any

from adapters.base import BaseSourceAdapter, get_hostname
from normalizer import clean_text
from security import safe_fetch_text


def _balls_to_overs(balls: int) -> str:
    return f"{balls // 6}.{balls % 6}"


class CricsheetAdapter(BaseSourceAdapter):
    id = "cricsheet"
    label = "Cricsheet"
    domains = ["cricsheet.org"]
    description = "Open ball-by-ball JSON match files with batting, bowling, extras, FOW, and partnerships."
    notes = "Supports direct .json URLs and uploaded Cricsheet JSON files with no API keys required."

    def can_handle(self, url: str) -> bool:
        return "cricsheet.org" in get_hostname(url) or url.lower().endswith(".json")

    async def extract_from_url(self, url: str) -> dict[str, Any]:
        text, final_url = await safe_fetch_text(url, accept="application/json,text/plain;q=0.9")
        return self.extract_from_content(text, final_url)

    def extract_from_content(self, content: str, source_url: str) -> dict[str, Any]:
        payload = json.loads(content)
        if not isinstance(payload, dict) or not isinstance(payload.get("innings"), list):
            raise ValueError("Invalid Cricsheet JSON file: missing 'innings' list.")

        info = payload.get("info", {})
        teams = info.get("teams", [])
        team_1 = teams[0] if len(teams) > 0 else None
        team_2 = teams[1] if len(teams) > 1 else None
        event = info.get("event", {})
        outcome = info.get("outcome", {})
        officials = info.get("officials", {})

        result_desc = None
        if outcome.get("winner"):
            by = outcome.get("by", {})
            if by.get("runs"):
                result_desc = f"{outcome['winner']} won by {by['runs']} runs"
            elif by.get("wickets"):
                result_desc = f"{outcome['winner']} won by {by['wickets']} wickets"
            else:
                result_desc = f"{outcome['winner']} won"
        elif outcome.get("result"):
            result_desc = outcome["result"]

        non_bowler_wickets = {
            "run out", "retired hurt", "retired out", "obstructing the field", "timed out"
        }
        built_innings: list[dict[str, Any]] = []

        for idx, inn in enumerate(payload["innings"]):
            bat_team = clean_text(inn.get("team"))
            bowl_team = team_2 if bat_team == team_1 else (team_1 if bat_team == team_2 else None)
            total_runs = total_wickets = legal_balls = 0
            byes = leg_byes = wides = no_balls = penalty = 0
            batters: dict[str, dict[str, Any]] = {}
            bowlers: dict[str, dict[str, Any]] = {}
            fow: list[dict[str, Any]] = []
            parts: list[dict[str, Any]] = []
            p_runs = p_balls = 0
            p_b1 = p_b2 = None
            p_idx = 1

            def ensure_bat(name: str) -> dict[str, Any]:
                if name not in batters:
                    batters[name] = {
                        "batting_position": len(batters) + 1,
                        "batter_name": name,
                        "runs": 0,
                        "balls_faced": 0,
                        "fours": 0,
                        "sixes": 0,
                        "dismissal_description": None,
                        "is_not_out": True,
                    }
                return batters[name]

            def ensure_bowl(name: str) -> dict[str, Any]:
                if name not in bowlers:
                    bowlers[name] = {
                        "bowling_order": len(bowlers) + 1,
                        "bowler_name": name,
                        "legal_balls": 0,
                        "runs_conceded": 0,
                        "wickets": 0,
                        "maidens": 0,
                        "wides": 0,
                        "no_balls": 0,
                    }
                return bowlers[name]

            for ov in inn.get("overs", []):
                ov_num = ov.get("over", 0)
                ov_legal = 0
                ov_tracker: dict[str, list[int]] = {}
                for d in ov.get("deliveries", []):
                    batter = clean_text(d.get("batter"))
                    ns = clean_text(d.get("non_striker"))
                    bowler = clean_text(d.get("bowler"))
                    runs_obj = d.get("runs", {})
                    r_bat = int(runs_obj.get("batter", 0))
                    r_ext = int(runs_obj.get("extras", 0))
                    r_tot = int(runs_obj.get("total", r_bat + r_ext))
                    ex = d.get("extras", {})
                    dw, dnb = int(ex.get("wides", 0)), int(ex.get("noballs", 0))
                    db, dlb, dp = int(ex.get("byes", 0)), int(ex.get("legbyes", 0)), int(ex.get("penalty", 0))
                    is_legal = dw == 0 and dnb == 0

                    total_runs += r_tot
                    byes += db
                    leg_byes += dlb
                    wides += dw
                    no_balls += dnb
                    penalty += dp
                    if is_legal:
                        legal_balls += 1
                        ov_legal += 1

                    if batter:
                        b = ensure_bat(batter)
                        if ns:
                            ensure_bat(ns)
                        b["runs"] += r_bat
                        if dw == 0:
                            b["balls_faced"] += 1
                            p_balls += 1
                        if r_bat == 4:
                            b["fours"] += 1
                        if r_bat == 6:
                            b["sixes"] += 1
                        if not p_b1:
                            p_b1 = batter
                        elif not p_b2 and batter != p_b1:
                            p_b2 = batter
                        if not p_b2 and ns and ns != p_b1:
                            p_b2 = ns
                    p_runs += r_tot

                    if bowler:
                        bw = ensure_bowl(bowler)
                        conceded = r_bat + dw + dnb
                        bw["runs_conceded"] += conceded
                        bw["wides"] += dw
                        bw["no_balls"] += dnb
                        if is_legal:
                            bw["legal_balls"] += 1
                        tr = ov_tracker.setdefault(bowler, [0, 0])
                        tr[0] += conceded
                        if is_legal:
                            tr[1] += 1

                    for wk in d.get("wickets", []):
                        out_name = clean_text(wk.get("player_out")) or batter
                        kind = (clean_text(wk.get("kind")) or "out").lower()
                        fielders = wk.get("fielders") or []
                        fielder = clean_text(fielders[0].get("name")) if fielders else None
                        if kind != "retired hurt":
                            total_wickets += 1
                        if out_name:
                            ob = ensure_bat(out_name)
                            ob["is_not_out"] = kind == "retired hurt"
                            if kind == "caught" and fielder and bowler:
                                ob["dismissal_description"] = f"c {fielder} b {bowler}"
                            elif kind == "bowled" and bowler:
                                ob["dismissal_description"] = f"b {bowler}"
                            elif kind == "lbw" and bowler:
                                ob["dismissal_description"] = f"lbw b {bowler}"
                            elif kind == "run out":
                                ob["dismissal_description"] = f"run out ({fielder})" if fielder else "run out"
                            else:
                                ob["dismissal_description"] = kind
                        if bowler and kind not in non_bowler_wickets:
                            ensure_bowl(bowler)["wickets"] += 1
                        if kind != "retired hurt":
                            fow.append({
                                "wicket_number": total_wickets,
                                "batter_name": out_name,
                                "score_at_dismissal": f"{total_runs}-{total_wickets}",
                                "over_of_dismissal": f"{ov_num}.{ov_legal}",
                            })
                            parts.append({
                                "wicket_number": p_idx,
                                "batter_1": p_b1,
                                "batter_2": p_b2,
                                "runs": p_runs,
                                "balls": p_balls,
                            })
                            p_idx += 1
                            p_runs = p_balls = 0
                            p_b1 = p_b2 if out_name == p_b1 else p_b1
                            p_b2 = None

                for bw_name, (r_sum, l_sum) in ov_tracker.items():
                    if l_sum == 6 and r_sum == 0:
                        ensure_bowl(bw_name)["maidens"] += 1

            if p_b1 and (p_runs > 0 or p_balls > 0):
                parts.append({
                    "wicket_number": p_idx, "batter_1": p_b1, "batter_2": p_b2,
                    "runs": p_runs, "balls": p_balls
                })

            for b in batters.values():
                if not b["dismissal_description"] and b["is_not_out"]:
                    b["dismissal_description"] = "not out"
                b["strike_rate"] = (
                    round((b["runs"] / b["balls_faced"]) * 100, 2) if b["balls_faced"] > 0 else None
                )
            bowler_rows = []
            for bw in bowlers.values():
                lb = bw.pop("legal_balls")
                bw["overs"] = _balls_to_overs(lb)
                bw["economy"] = round((bw["runs_conceded"] / lb) * 6, 2) if lb > 0 else None
                bowler_rows.append(bw)

            built_innings.append({
                "innings_number": idx + 1,
                "team_name": bat_team,
                "bowling_team": bowl_team,
                "total_runs": total_runs,
                "wickets": total_wickets,
                "overs": _balls_to_overs(legal_balls),
                "run_rate": round((total_runs / legal_balls) * 6, 2) if legal_balls > 0 else None,
                "target": (inn.get("target") or {}).get("runs"),
                "declared": bool(inn.get("declared")),
                "super_over": bool(inn.get("super_over")),
                "batting": list(batters.values()),
                "bowling": bowler_rows,
                "extras": {
                    "total_extras": byes + leg_byes + wides + no_balls + penalty,
                    "byes": byes,
                    "leg_byes": leg_byes,
                    "wides": wides,
                    "no_balls": no_balls,
                    "penalty_runs": penalty,
                    "raw_text": f"b {byes}, lb {leg_byes}, w {wides}, nb {no_balls}, p {penalty}",
                },
                "fall_of_wickets": fow,
                "partnerships": parts,
            })

        raw_id_match = re.search(r"(\d{4,})\.json", source_url)
        dates = info.get("dates") or []
        return {
            "match": {
                "match_id": raw_id_match.group(1) if raw_id_match else None,
                "source_url": source_url,
                "source_name": "cricsheet",
                "match_title": f"{team_1} vs {team_2}" if team_1 and team_2 else event.get("name"),
                "competition": event.get("name"),
                "match_format": info.get("match_type"),
                "season": str(info["season"]) if info.get("season") is not None else None,
                "match_date": dates[0] if dates else None,
                "venue": info.get("venue"),
                "city": info.get("city"),
                "toss_winner": (info.get("toss") or {}).get("winner"),
                "toss_decision": (info.get("toss") or {}).get("decision"),
                "team_1": team_1,
                "team_2": team_2,
                "match_winner": outcome.get("winner"),
                "result_description": result_desc,
                "player_of_match": ", ".join(info.get("player_of_match") or []) or None,
                "umpires": ", ".join(officials.get("umpires") or []) or None,
                "match_referee": ", ".join(officials.get("match_referees") or []) or None,
            },
            "innings": built_innings,
        }
