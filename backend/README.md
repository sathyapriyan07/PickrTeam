# Cricket Scorecard Downloader — Standalone Python FastAPI Backend

This directory provides a standalone Python 3.12+ FastAPI backend mirroring the exact same modular adapter pipeline, URL safety guards, normalization rules, and Excel/CSV/ZIP export engine used by the live web application at `/downloader`.

## Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload --port 8000
```

## Endpoints

- `GET /api/downloader/sources` — List supported source adapters
- `POST /api/downloader/detect` — Validate URLs, detect duplicates and source adapters
- `POST /api/downloader/extract` — Extract normalized scorecard JSON from a single match URL
- `POST /api/downloader/extract-content` — Parse uploaded Cricsheet JSON or saved HTML scorecard files
- `POST /api/downloader/export/xlsx` — Generate styled Excel workbook (`.xlsx`) via OpenPyXL
- `POST /api/downloader/export/xlsx-zip` — Generate ZIP containing one `.xlsx` workbook per match
- `POST /api/downloader/export/csv` — Generate a single CSV dataset via Pandas
- `POST /api/downloader/export/csv-zip` — Generate ZIP containing all 7 linked CSV tables

## Source Adapters

1. `adapters/cricsheet.py` — Open Cricsheet JSON match files (recommended for reliable bulk downloads)
2. `adapters/espncricinfo.py` — Public ESPNcricinfo pages (`__NEXT_DATA__` JSON where accessible)
3. `adapters/cricbuzz.py` — Public Cricbuzz `/live-cricket-scorecard/` HTML pages
4. `adapters/generic_html.py` — Generic HTML scorecard table extractor
