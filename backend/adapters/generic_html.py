from __future__ import annotations

import re
from typing import Any

from bs4 import BeautifulSoup

from adapters.base import BaseSourceAdapter
from normalizer import clean_text, to_float, to_int
from security import safe_fetch_text


class GenericHtmlAdapter(BaseSourceAdapter):
    id = "generic_html"
    label = "Generic HTML"
    domains = ["*"]
    description = "Heuristic HTML table extractor for compatible public cricket scorecard pages."
    notes = "Matches Batting (R/B/4s/6s/SR) and Bowling (O/M/R/W/Econ) header signatures."

    def can_handle(self, url: str) -> bool:
        return True

    async def extract_from_url(self, url: str) -> dict[str, Any]:
        html, final_url = await safe_fetch_text(url)
        return self.extract_from_content(html, final_url)

    def extract_from_content(self, content: str, source_url: str) -> dict[str, Any]:
        soup = BeautifulSoup(content, "lxml")
        h1 = soup.find("h1")
        title_tag = soup.find("title")
        title = clean_text(h1.get_text(" ") if h1 else (title_tag.get_text(" ") if title_tag else None))

        innings_out: list[dict[str, Any]] = []
        active: dict[str, Any] | None = None

        for table in soup.find_all("table"):
            ths = [clean_text(th.get_text(" ")) or "" for th in table.select("thead th, tr:first-child th")]
            headers = [h.lower() for h in ths]
            if len(headers) < 4:
                continue

            def find_col(patterns: list[str]) -> int:
                for i, h in enumerate(headers):
                    if any(re.search(p, h) for p in patterns):
                        return i
                return -1

            bat_idx = find_col([r"^batter$", r"^batsman$", r"^batting$", r"^player$", r"^name$"])
            runs_idx = find_col([r"^r$", r"^runs$"])
            balls_idx = find_col([r"^b$", r"^bf$", r"^balls$"])
            fours_idx = find_col([r"^4s$", r"^fours$"])
            sixes_idx = find_col([r"^6s$", r"^sixes$"])
            sr_idx = find_col([r"^sr$", r"strike\s*rate"])
            dis_idx = find_col([r"dismissal", r"how out", r"^status$"])

            bowl_idx = find_col([r"^bowler$", r"^bowling$"])
            ov_idx = find_col([r"^o$", r"^ov$", r"^overs$"])
            md_idx = find_col([r"^m$", r"^mdns$", r"^maidens$"])
            wk_idx = find_col([r"^w$", r"^wkts$", r"^wickets$"])
            eco_idx = find_col([r"^econ$", r"^eco$", r"economy"])

            if bat_idx != -1 and runs_idx != -1 and balls_idx != -1:
                active = {
                    "innings_number": len(innings_out) + 1,
                    "team_name": f"Innings {len(innings_out) + 1}",
                    "batting": [],
                    "bowling": [],
                    "extras": None,
                    "fall_of_wickets": [],
                    "partnerships": [],
                }
                innings_out.append(active)
                for tr in table.select("tbody tr"):
                    cells = [clean_text(td.get_text(" ")) or "" for td in tr.find_all("td")]
                    if len(cells) < 3 or not cells[bat_idx]:
                        continue
                    low = cells[bat_idx].lower()
                    if low.startswith(("extras", "total", "did not bat")):
                        continue
                    active["batting"].append({
                        "batting_position": len(active["batting"]) + 1,
                        "batter_name": cells[bat_idx],
                        "dismissal_description": cells[dis_idx] if dis_idx != -1 and dis_idx < len(cells) else None,
                        "runs": to_int(cells[runs_idx]) if runs_idx < len(cells) else None,
                        "balls_faced": to_int(cells[balls_idx]) if balls_idx < len(cells) else None,
                        "fours": to_int(cells[fours_idx]) if fours_idx != -1 and fours_idx < len(cells) else None,
                        "sixes": to_int(cells[sixes_idx]) if sixes_idx != -1 and sixes_idx < len(cells) else None,
                        "strike_rate": to_float(cells[sr_idx]) if sr_idx != -1 and sr_idx < len(cells) else None,
                    })
            elif bowl_idx != -1 and ov_idx != -1 and wk_idx != -1:
                if active is None:
                    active = {
                        "innings_number": len(innings_out) + 1,
                        "team_name": f"Innings {len(innings_out) + 1}",
                        "batting": [],
                        "bowling": [],
                        "extras": None,
                        "fall_of_wickets": [],
                        "partnerships": [],
                    }
                    innings_out.append(active)
                for tr in table.select("tbody tr"):
                    cells = [clean_text(td.get_text(" ")) or "" for td in tr.find_all("td")]
                    if len(cells) < 4 or not cells[bowl_idx]:
                        continue
                    active["bowling"].append({
                        "bowling_order": len(active["bowling"]) + 1,
                        "bowler_name": cells[bowl_idx],
                        "overs": clean_text(cells[ov_idx]) if ov_idx < len(cells) else None,
                        "maidens": to_int(cells[md_idx]) if md_idx != -1 and md_idx < len(cells) else None,
                        "runs_conceded": to_int(cells[runs_idx]) if runs_idx != -1 and runs_idx < len(cells) else None,
                        "wickets": to_int(cells[wk_idx]) if wk_idx < len(cells) else None,
                        "economy": to_float(cells[eco_idx]) if eco_idx != -1 and eco_idx < len(cells) else None,
                    })

        if not innings_out:
            raise ValueError("No compatible cricket batting or bowling HTML tables were found.")

        return {
            "match": {
                "source_url": source_url,
                "source_name": "generic_html",
                "match_title": title,
            },
            "innings": innings_out,
            "warnings": ["Extracted via Generic HTML adapter; verify optional metadata fields."],
        }
