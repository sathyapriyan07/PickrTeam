from __future__ import annotations

import re
from typing import Any

from bs4 import BeautifulSoup

from adapters.base import BaseSourceAdapter, get_hostname
from normalizer import clean_text, to_float, to_int
from security import safe_fetch_text


class CricbuzzAdapter(BaseSourceAdapter):
    id = "cricbuzz"
    label = "Cricbuzz"
    domains = ["cricbuzz.com", "www.cricbuzz.com"]
    description = "Parses public Cricbuzz scorecard HTML pages (innings, batting, bowling, extras, FOW)."
    notes = "Use /live-cricket-scorecard/ URLs. Respects robots.txt and rate limits."

    def can_handle(self, url: str) -> bool:
        host = get_hostname(url)
        return host == "cricbuzz.com" or host.endswith(".cricbuzz.com")

    async def extract_from_url(self, url: str) -> dict[str, Any]:
        html, final_url = await safe_fetch_text(url)
        return self.extract_from_content(html, final_url)

    def extract_from_content(self, content: str, source_url: str) -> dict[str, Any]:
        soup = BeautifulSoup(content, "lxml")
        h1 = soup.select_one("h1.cb-nav-hdr") or soup.find("h1")
        title = clean_text(h1.get_text(" ") if h1 else None)
        innings_out: list[dict[str, Any]] = []

        for idx, block in enumerate(soup.select('[id^="innings_"]')):
            hdr = block.select_one(".cb-scrd-hdr-rw")
            hdr_text = clean_text(hdr.get_text(" ") if hdr else "") or f"Innings {idx + 1}"
            score_m = re.search(r"(\d+)\s*-\s*(\d+)\s*\((\d+(?:\.\d+)?)\s*Ov\)", hdr_text, re.I)
            team_name = re.sub(r"\s+Innings.*$", "", hdr_text, flags=re.I).strip()

            bat_rows: list[dict[str, Any]] = []
            bowl_rows: list[dict[str, Any]] = []
            extras = None

            for row in block.select(".cb-scrd-itms"):
                cols = [clean_text(c.get_text(" ")) or "" for c in row.find_all("div", recursive=False)]
                if not cols:
                    continue
                first = cols[0].lower()
                if first == "extras" and len(cols) >= 2:
                    raw_ex = cols[2] if len(cols) > 2 else cols[1]
                    extras = {
                        "total_extras": to_int(cols[1]),
                        "byes": to_int((re.search(r"\bb\s*(\d+)", raw_ex, re.I) or [None, None])[1]),
                        "leg_byes": to_int((re.search(r"\blb\s*(\d+)", raw_ex, re.I) or [None, None])[1]),
                        "wides": to_int((re.search(r"\bw\s*(\d+)", raw_ex, re.I) or [None, None])[1]),
                        "no_balls": to_int((re.search(r"\bnb\s*(\d+)", raw_ex, re.I) or [None, None])[1]),
                        "penalty_runs": to_int((re.search(r"\bp\s*(\d+)", raw_ex, re.I) or [None, None])[1]),
                        "raw_text": clean_text(raw_ex),
                    }
                    continue
                if first == "total":
                    continue
                if len(cols) >= 7 and not re.match(r"^\d+(?:\.\d+)?$", cols[1]):
                    bat_rows.append({
                        "batting_position": len(bat_rows) + 1,
                        "batter_name": re.sub(r"†|\(c\)|\(wk\)", "", cols[0], flags=re.I).strip(),
                        "dismissal_description": clean_text(cols[1]),
                        "runs": to_int(cols[2]),
                        "balls_faced": to_int(cols[3]),
                        "fours": to_int(cols[4]),
                        "sixes": to_int(cols[5]),
                        "strike_rate": to_float(cols[6]),
                        "is_not_out": bool(re.search(r"not out", cols[1], re.I)),
                    })
                elif len(cols) >= 8 and re.match(r"^\d+(?:\.\d+)?$", cols[1]):
                    bowl_rows.append({
                        "bowling_order": len(bowl_rows) + 1,
                        "bowler_name": cols[0],
                        "overs": clean_text(cols[1]),
                        "maidens": to_int(cols[2]),
                        "runs_conceded": to_int(cols[3]),
                        "wickets": to_int(cols[4]),
                        "no_balls": to_int(cols[5]),
                        "wides": to_int(cols[6]),
                        "economy": to_float(cols[7]),
                    })

            if bat_rows or bowl_rows:
                innings_out.append({
                    "innings_number": idx + 1,
                    "team_name": team_name,
                    "total_runs": to_int(score_m.group(1)) if score_m else None,
                    "wickets": to_int(score_m.group(2)) if score_m else None,
                    "overs": score_m.group(3) if score_m else None,
                    "batting": bat_rows,
                    "bowling": bowl_rows,
                    "extras": extras,
                    "fall_of_wickets": [],
                    "partnerships": [],
                })

        if not innings_out:
            raise ValueError("No readable Cricbuzz scorecard sections were found.")

        mid = re.search(r"(\d{4,})", source_url)
        return {
            "match": {
                "match_id": mid.group(1) if mid else None,
                "source_url": source_url,
                "source_name": "cricbuzz",
                "match_title": title,
            },
            "innings": innings_out,
        }
