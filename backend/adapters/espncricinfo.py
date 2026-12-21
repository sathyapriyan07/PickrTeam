from __future__ import annotations

import json
import re
from typing import Any

from bs4 import BeautifulSoup

from adapters.base import BaseSourceAdapter, get_hostname
from normalizer import clean_text, to_float, to_int
from security import safe_fetch_text


class EspnCricinfoAdapter(BaseSourceAdapter):
    id = "espncricinfo"
    label = "ESPNcricinfo"
    domains = ["espncricinfo.com", "www.espncricinfo.com", "cricinfo.com", "www.cricinfo.com"]
    description = "Extracts structured __NEXT_DATA__ JSON or scorecard tables from publicly accessible ESPNcricinfo pages."
    notes = "Respects robots.txt and access restrictions. If blocked (HTTP 403), save the HTML in your browser and upload it, or use Cricsheet JSON."

    def can_handle(self, url: str) -> bool:
        host = get_hostname(url)
        return (
            host == "espncricinfo.com"
            or host.endswith(".espncricinfo.com")
            or host == "cricinfo.com"
            or host.endswith(".cricinfo.com")
        )

    async def extract_from_url(self, url: str) -> dict[str, Any]:
        html, final_url = await safe_fetch_text(url)
        return self.extract_from_content(html, final_url)

    def extract_from_content(self, content: str, source_url: str) -> dict[str, Any]:
        soup = BeautifulSoup(content, "lxml")
        next_tag = soup.find("script", id="__NEXT_DATA__")
        if next_tag and next_tag.string:
            try:
                data = json.loads(next_tag.string)
                props = data.get("props", {})
                node = (props.get("appPageProps") or props.get("pageProps") or {}).get("data", {})
                match_obj = node.get("match") or (node.get("data") or {}).get("match") or {}
                content_obj = node.get("content") or (node.get("data") or {}).get("content") or {}
                sc_innings = (content_obj.get("scorecard") or {}).get("innings") or []
                if sc_innings:
                    teams = match_obj.get("teams") or []
                    t1 = clean_text((teams[0].get("team") or {}).get("longName")) if len(teams) > 0 else None
                    t2 = clean_text((teams[1].get("team") or {}).get("longName")) if len(teams) > 1 else None
                    innings_out = []
                    for idx, inn in enumerate(sc_innings):
                        team_name = clean_text((inn.get("team") or {}).get("longName"))
                        bowl_team = t2 if team_name == t1 else (t1 if team_name == t2 else None)
                        bat_rows = [
                            {
                                "batting_position": bi + 1,
                                "batter_name": clean_text((b.get("player") or {}).get("longName")) or "Unknown",
                                "dismissal_description": clean_text((b.get("dismissalText") or {}).get("long")),
                                "runs": to_int(b.get("runs")),
                                "balls_faced": to_int(b.get("balls")),
                                "fours": to_int(b.get("fours")),
                                "sixes": to_int(b.get("sixes")),
                                "strike_rate": to_float(b.get("strikerate")),
                                "is_not_out": not b.get("isOut") if isinstance(b.get("isOut"), bool) else None,
                            }
                            for bi, b in enumerate(inn.get("inningBatsmen") or [])
                            if b.get("battedType") == "yes" or isinstance(b.get("runs"), (int, float))
                        ]
                        bowl_rows = [
                            {
                                "bowling_order": wi + 1,
                                "bowler_name": clean_text((bw.get("player") or {}).get("longName")) or "Unknown",
                                "overs": clean_text(bw.get("overs")),
                                "maidens": to_int(bw.get("maidens")),
                                "runs_conceded": to_int(bw.get("conceded")),
                                "wickets": to_int(bw.get("wickets")),
                                "economy": to_float(bw.get("economy")),
                                "wides": to_int(bw.get("wides")),
                                "no_balls": to_int(bw.get("noballs")),
                            }
                            for wi, bw in enumerate(inn.get("inningBowlers") or [])
                        ]
                        innings_out.append({
                            "innings_number": inn.get("inningNumber") or (idx + 1),
                            "team_name": team_name,
                            "bowling_team": bowl_team,
                            "total_runs": to_int(inn.get("runs")),
                            "wickets": to_int(inn.get("wickets")),
                            "overs": clean_text(inn.get("overs")),
                            "run_rate": to_float(inn.get("runRate")),
                            "target": to_int(inn.get("target")),
                            "declared": bool(inn.get("isDeclared")),
                            "super_over": bool(inn.get("isSuperOver")),
                            "batting": bat_rows,
                            "bowling": bowl_rows,
                            "extras": {
                                "total_extras": to_int(inn.get("extras")),
                                "byes": to_int(inn.get("byes")),
                                "leg_byes": to_int(inn.get("legbyes")),
                                "wides": to_int(inn.get("wides")),
                                "no_balls": to_int(inn.get("noballs")),
                                "penalty_runs": to_int(inn.get("penalties")),
                            },
                            "fall_of_wickets": [],
                            "partnerships": [],
                        })
                    mid = re.search(r"(\d{6,})", source_url)
                    ground = match_obj.get("ground") or {}
                    series = match_obj.get("series") or {}
                    return {
                        "match": {
                            "match_id": mid.group(1) if mid else None,
                            "source_url": source_url,
                            "source_name": "espncricinfo",
                            "match_title": clean_text(match_obj.get("title")),
                            "competition": clean_text(series.get("longName")),
                            "match_format": clean_text(match_obj.get("format")),
                            "season": clean_text(series.get("season")),
                            "match_date": (clean_text(match_obj.get("startDate")) or "")[:10] or None,
                            "venue": clean_text(ground.get("longName")),
                            "city": clean_text((ground.get("town") or {}).get("name")),
                            "country": clean_text((ground.get("country") or {}).get("name")),
                            "team_1": t1,
                            "team_2": t2,
                            "result_description": clean_text(match_obj.get("statusText")),
                        },
                        "innings": innings_out,
                    }
            except Exception:
                pass

        raise ValueError(
            "ESPNcricinfo did not expose readable scorecard data on this page. Use Cricsheet JSON or upload a saved HTML scorecard."
        )
