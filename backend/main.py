from __future__ import annotations

import os
from typing import Literal, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from adapters import detect_adapter, list_adapters
from exporters.csv_exporter import ALL_DATASETS, build_csv_dataset, build_csv_zip
from exporters.excel_exporter import (
    build_combined_xlsx,
    build_single_match_xlsx,
    build_xlsx_zip,
)
from models import CsvDatasetKey, ExtractedScorecard
from normalizer import normalize_scorecard
from security import sanitize_filename, validate_public_url

load_dotenv()

app = FastAPI(title="Cricket Scorecard Downloader API", version="1.0.0")

allowed_origins = [
    o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",") if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class DetectRequest(BaseModel):
    urls: list[str] = Field(min_length=1, max_length=100)


class ExtractUrlRequest(BaseModel):
    url: str


class ExtractContentRequest(BaseModel):
    filename: str
    content: str


class ExportRequest(BaseModel):
    scorecards: list[ExtractedScorecard] = Field(min_length=1, max_length=100)
    mode: Literal["single", "combined"] = "combined"
    dataset: Optional[CsvDatasetKey] = "batting"
    datasets: Optional[list[CsvDatasetKey]] = None
    filename: Optional[str] = None


@app.get("/api/downloader/sources")
def get_sources() -> dict:
    return {"sources": list_adapters()}


@app.post("/api/downloader/detect")
def detect_urls(req: DetectRequest) -> dict:
    seen: set[str] = set()
    results = []
    for raw in req.urls:
        key = raw.strip().rstrip("/").lower()
        dup = key in seen
        seen.add(key)
        try:
            url = validate_public_url(raw)
            adapter = detect_adapter(url)
            results.append({
                "url": url,
                "rawUrl": raw,
                "valid": True,
                "duplicate": dup,
                "source": adapter.id,
                "sourceLabel": adapter.label,
                "error": None,
            })
        except Exception as exc:
            results.append({
                "url": raw,
                "rawUrl": raw,
                "valid": False,
                "duplicate": dup,
                "source": None,
                "sourceLabel": None,
                "error": str(exc),
            })
    return {"results": results}


@app.post("/api/downloader/extract")
async def extract_url(req: ExtractUrlRequest) -> dict:
    try:
        safe_url = validate_public_url(req.url)
        adapter = detect_adapter(safe_url)
        raw = await adapter.extract_from_url(safe_url)
        return {"scorecard": normalize_scorecard(raw)}
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/downloader/extract-content")
def extract_content(req: ExtractContentRequest) -> dict:
    try:
        adapter = detect_adapter(req.filename)
        raw = adapter.extract_from_content(req.content, f"upload://{req.filename}")
        return {"scorecard": normalize_scorecard(raw)}
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/downloader/export/xlsx")
def export_xlsx(req: ExportRequest) -> Response:
    data = (
        build_single_match_xlsx(req.scorecards[0])
        if req.mode == "single" and len(req.scorecards) == 1
        else build_combined_xlsx(req.scorecards)
    )
    name = sanitize_filename(req.filename or "cricket_scorecards") + ".xlsx"
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )


@app.post("/api/downloader/export/xlsx-zip")
def export_xlsx_zip(req: ExportRequest) -> Response:
    data = build_xlsx_zip(req.scorecards)
    name = sanitize_filename(req.filename or "cricket_scorecards_xlsx") + ".zip"
    return Response(
        content=data,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )


@app.post("/api/downloader/export/csv")
def export_csv(req: ExportRequest) -> Response:
    ds: CsvDatasetKey = req.dataset or "batting"
    data = build_csv_dataset(req.scorecards, ds)
    name = sanitize_filename(req.filename or ds) + ".csv"
    return Response(
        content=data,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )


@app.post("/api/downloader/export/csv-zip")
def export_csv_zip(req: ExportRequest) -> Response:
    data = build_csv_zip(req.scorecards, req.datasets or ALL_DATASETS)
    name = sanitize_filename(req.filename or "cricket_scorecards_csv") + ".zip"
    return Response(
        content=data,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )
