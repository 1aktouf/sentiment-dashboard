"""Parse the raw SNAP Amazon Fine Food Reviews file into a pandas DataFrame.

Source: https://snap.stanford.edu/data/web-FineFoods.html
The raw file is a sequence of blocks of "key: value" lines, one block per
review, separated by blank lines. This script only turns that into a table;
all values are kept as raw strings so the cleaning can be done (and shown)
in the data-prep notebook.

Usage (from the project folder):
    .venv\\Scripts\\python.exe src\\parse_reviews.py
"""

import gzip
from pathlib import Path

import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parent.parent
RAW_PATH = PROJECT_ROOT / "data" / "raw" / "finefoods.txt.gz"
OUT_PATH = PROJECT_ROOT / "data" / "processed" / "reviews_parsed.pkl"

# Raw key -> short column name
FIELDS = {
    "product/productId": "product_id",
    "review/userId": "user_id",
    "review/profileName": "profile_name",
    "review/helpfulness": "helpfulness",
    "review/score": "score",
    "review/time": "time",
    "review/summary": "summary",
    "review/text": "text",
}


def decode(line: bytes) -> str:
    """Decode a line as UTF-8, falling back to Latin-1 for the odd bad byte."""
    try:
        return line.decode("utf-8")
    except UnicodeDecodeError:
        return line.decode("latin-1")


def parse_reviews(path: Path = RAW_PATH) -> pd.DataFrame:
    records = []
    current = {}
    last_col = None
    continuation_lines = 0

    with gzip.open(path, "rb") as f:
        for raw_line in f:
            line = decode(raw_line).rstrip("\r\n")

            if not line.strip():  # blank line = end of a review block
                if current:
                    records.append(current)
                    current = {}
                continue

            key, sep, value = line.partition(": ")
            if sep and key in FIELDS:
                last_col = FIELDS[key]
                current[last_col] = value
            elif last_col is not None:
                # A few profile names contain a line break, so the rest of
                # the value spills onto its own line. Glue it back on.
                current[last_col] += " " + line
                continuation_lines += 1

    if current:  # last block if the file doesn't end with a blank line
        records.append(current)

    df = pd.DataFrame(records, columns=list(FIELDS.values()))
    print(f"Parsed {len(df):,} reviews ({continuation_lines} wrapped lines re-joined)")
    return df


if __name__ == "__main__":
    df = parse_reviews()
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    df.to_pickle(OUT_PATH)
    print(f"Saved to {OUT_PATH.relative_to(PROJECT_ROOT)}")
    print(df.head())
    print("\nMissing values per column:")
    print(df.isna().sum())
