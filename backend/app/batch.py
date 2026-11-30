"""Reading and checking an uploaded CSV of reviews for /predict/batch.

Whole-file problems (not a CSV, too big, no `text` column, too many rows) reject the upload.
Problems with single rows (empty or too-short text) only skip that row, and the response
says which rows were skipped and why, so one bad row doesn't spoil a 5,000-row upload.
"""

import io
from dataclasses import dataclass, field
from datetime import date, datetime, timezone

import pandas as pd

from .rules import BATCH_MAX_PRODUCT_ID_CHARS, BATCH_MAX_ROWS, MAX_SUMMARY_CHARS, review_text_problem


class BatchError(ValueError):
    """The whole upload is rejected. The message is shown to the user."""


@dataclass
class ParsedBatch:
    rows_total: int
    valid: list[dict] = field(default_factory=list)     # {row, text, summary, product_id, review_date}
    skipped: list[dict] = field(default_factory=list)   # {row, reason}  - row not scored
    warnings: list[dict] = field(default_factory=list)  # {row, reason}  - row scored, but a value was ignored


def parse_review_date(value: str) -> tuple[str | None, str | None]:
    """Return (YYYY-MM-DD or None, warning or None). Accepts 2011-04-27 or UK-style 27/04/2011."""
    value = value.strip()
    if not value:
        return None, None
    try:
        d = date.fromisoformat(value[:10])
    except ValueError:
        try:
            d = datetime.strptime(value, "%d/%m/%Y").date()
        except ValueError:
            return None, f"date '{value[:20]}' not understood (use YYYY-MM-DD or DD/MM/YYYY), so it was ignored"
    if d > datetime.now(timezone.utc).date():
        return None, f"date {d} is in the future, so it was ignored"
    return d.isoformat(), None


def parse_csv(raw: bytes) -> ParsedBatch:
    try:
        content = raw.decode("utf-8-sig")  # utf-8-sig also handles the BOM Excel adds
    except UnicodeDecodeError:
        raise BatchError("File must be UTF-8 encoded text (in Excel: Save As → 'CSV UTF-8')")

    try:
        # Read everything as text and keep empty cells as "", not NaN
        df = pd.read_csv(io.StringIO(content), dtype=str, keep_default_na=False)
    except (pd.errors.ParserError, pd.errors.EmptyDataError):
        raise BatchError("Could not read the file as a CSV")

    df.columns = [str(c).strip().lower() for c in df.columns]
    if "text" not in df.columns:
        raise BatchError(f"CSV needs a 'text' column (found: {', '.join(df.columns) or 'none'})")
    if len(df) == 0:
        raise BatchError("CSV has no rows")
    if len(df) > BATCH_MAX_ROWS:
        raise BatchError(f"Too many rows ({len(df):,}, max {BATCH_MAX_ROWS:,})")

    batch = ParsedBatch(rows_total=len(df))
    for i, rec in enumerate(df.to_dict("records")):
        row = i + 2  # matches the row number in Excel (row 1 is the header)
        text = rec["text"]
        summary = rec.get("summary", "")[:MAX_SUMMARY_CHARS]
        product_id = rec.get("product_id", "").strip()[:BATCH_MAX_PRODUCT_ID_CHARS] or None
        problem = "text is empty" if not text.strip() else review_text_problem(text)
        if problem:
            batch.skipped.append({"row": row, "reason": problem})
            continue
        review_date, warning = parse_review_date(rec.get("date", ""))
        if warning:
            batch.warnings.append({"row": row, "reason": warning})
        batch.valid.append({"row": row, "text": text, "summary": summary, "product_id": product_id,
                            "review_date": review_date})
    return batch
