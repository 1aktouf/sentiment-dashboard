"""Export the cleaned dataset (output of notebooks/01_data_cleaning.ipynb) as a compressed CSV for sharing.

The .pkl file is Python-only; a CSV can be opened anywhere. gzip keeps it small enough to upload.
After writing, the file is read back and compared with the original to make sure nothing was lost.

Usage (from the project folder):
    .venv\\Scripts\\python.exe src\\export_clean_csv.py
"""

from pathlib import Path

import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CLEAN_PATH = PROJECT_ROOT / "data" / "processed" / "reviews_clean.pkl"
OUT_PATH = PROJECT_ROOT / "data" / "processed" / "reviews_clean.csv.gz"

df = pd.read_pickle(CLEAN_PATH)
df.to_csv(OUT_PATH, index=False, encoding="utf-8", date_format="%Y-%m-%d", compression="gzip")

# Read it back and check it matches the original
back = pd.read_csv(OUT_PATH, keep_default_na=False, dtype={"product_id": str, "text_clean": str, "summary_clean": str})
back["date"] = pd.to_datetime(back["date"])
same_shape = back.shape == df.shape
same_columns = list(back.columns) == list(df.columns)
same_values = same_shape and all(
    (back[c].astype(str).to_numpy() == df[c].astype(str).to_numpy()).all()
    for c in df.columns if c != "date"
) and (back["date"].dt.date.to_numpy() == df["date"].dt.date.to_numpy()).all()

size_mb = OUT_PATH.stat().st_size / 1024 / 1024
print(f"Wrote {OUT_PATH.relative_to(PROJECT_ROOT)}: {len(df):,} rows x {df.shape[1]} columns, {size_mb:.1f} MB")
print("Columns:", ", ".join(df.columns))
print(f"Read-back check: shape {same_shape}, columns {same_columns}, values {same_values}")
