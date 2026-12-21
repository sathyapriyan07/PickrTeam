from __future__ import annotations

import io
import zipfile

import pandas as pd

from models import CsvDatasetKey, ExtractedScorecard
from security import sanitize_csv_value

ALL_DATASETS: list[CsvDatasetKey] = [
    "matches",
    "batting",
    "bowling",
    "innings",
    "extras",
    "fall_of_wickets",
    "partnerships",
]


def _df_to_csv_bytes(rows: list[dict]) -> bytes:
    df = pd.DataFrame(rows)
    for col in df.columns:
        df[col] = df[col].map(sanitize_csv_value)
    return df.to_csv(index=False).encode("utf-8")


def build_csv_dataset(scorecards: list[ExtractedScorecard], dataset: CsvDatasetKey) -> bytes:
    if dataset == "matches":
        rows = [s.match.model_dump() | {"validation_status": s.validation.status} for s in scorecards]
    elif dataset == "innings":
        rows = [i.model_dump() for s in scorecards for i in s.innings]
    elif dataset == "batting":
        rows = [b.model_dump() for s in scorecards for b in s.batting]
    elif dataset == "bowling":
        rows = [bw.model_dump() for s in scorecards for bw in s.bowling]
    elif dataset == "extras":
        rows = [e.model_dump() for s in scorecards for e in s.extras]
    elif dataset == "fall_of_wickets":
        rows = [f.model_dump() for s in scorecards for f in s.fall_of_wickets]
    else:
        rows = [p.model_dump() for s in scorecards for p in s.partnerships]
    return _df_to_csv_bytes(rows)


def build_csv_zip(
    scorecards: list[ExtractedScorecard],
    datasets: list[CsvDatasetKey] | None = None,
) -> bytes:
    selected = datasets or ALL_DATASETS
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for key in selected:
            zf.writestr(f"{key}.csv", build_csv_dataset(scorecards, key))
    return buf.getvalue()
