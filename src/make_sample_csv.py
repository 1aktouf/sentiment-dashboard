"""Build backend/sample_reviews.csv, a realistic batch upload for demonstrating the dashboard.

Only reviews the model has NEVER trained on are used:
  - 1-2 and 4-5 star reviews from the held-out TEST split (same split as src/modelling.py), and
  - 3-star reviews (dropped before modelling, so never seen in training or testing).
They are taken from a handful of products with many reviews, so the dashboard's per-product
breakdown has something to show. The original wording is kept (HTML removed, case kept) because the
API does its own cleaning. Two invalid rows are added at the end to show how bad rows get skipped.

Usage (from the project folder):
    .venv\\Scripts\\python.exe src\\make_sample_csv.py
"""

import html
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / "src"))
import modelling as M                                  # same split settings as the modelling
from backend.app.model_service import clean_text      # same cleaning as training and the app

OUT_PATH = PROJECT_ROOT / "backend" / "sample_reviews.csv"
N_PRODUCTS = 8
PER_PRODUCT = 30
SEED = 7

TAG_RE = re.compile(r"<[^>]+>")
SPACE_RE = re.compile(r"\s+")


def readable(s: str) -> str:
    """Decode HTML and drop tags, but keep the original case and punctuation."""
    return SPACE_RE.sub(" ", TAG_RE.sub(" ", html.unescape(s))).strip()


# 1. Which cleaned reviews are in the test split? Re-run the same split on row positions.
clean = pd.read_pickle(M.CLEAN_PATH)
_, test_pos = train_test_split(np.arange(len(clean)), test_size=M.TEST_SIZE, stratify=clean["label"].to_numpy(),
                               random_state=M.RANDOM_STATE)
test = clean.iloc[test_pos][["product_id", "text_clean", "score"]]
del clean

# 2. Rebuild the de-duplicated raw reviews (same passes as notebook 01) to get the original wording back
raw = pd.read_pickle(PROJECT_ROOT / "data" / "processed" / "reviews_parsed.pkl")
raw = raw.drop_duplicates().drop_duplicates(["user_id", "time", "text"]).drop_duplicates("text")
raw = raw[["product_id", "score", "summary", "text", "time"]].copy()
raw["score"] = raw["score"].astype(float).astype(int)
raw["text_clean"] = raw["text"].map(clean_text)

unseen = pd.concat([
    raw.merge(test[["product_id", "text_clean"]], on=["product_id", "text_clean"]),  # test-split reviews
    # 3-star reviews: all are unseen, but only take the same 20% share as the test split, so the
    # star mix stays realistic instead of over-representing 3-star reviews
    raw[raw["score"] == 3].sample(frac=M.TEST_SIZE, random_state=SEED),
])
del raw

# 3. Pick products with plenty of unseen reviews and sample from each
counts = unseen.groupby("product_id").size()
products = counts[counts >= PER_PRODUCT].sample(N_PRODUCTS, random_state=SEED).index
sample = (unseen[unseen["product_id"].isin(products)]
          .groupby("product_id").sample(PER_PRODUCT, random_state=SEED)
          .sample(frac=1, random_state=SEED))  # shuffle the row order

out = pd.DataFrame({
    "product_id": sample["product_id"],
    "date": pd.to_datetime(sample["time"].astype(int), unit="s").dt.strftime("%Y-%m-%d"),  # when it was written
    "summary": sample["summary"].map(readable),
    "text": sample["text"].map(readable),
    "stars": sample["score"],  # the real rating, NOT used by the API; there so you can compare
})
bad_rows = pd.DataFrame({"product_id": [products[0], products[1]], "date": ["", ""], "summary": ["", "ok"],
                         "text": ["", "ok"], "stars": [None, None]})
out = pd.concat([out, bad_rows], ignore_index=True)
out["stars"] = out["stars"].astype("Int64")

out.to_csv(OUT_PATH, index=False, encoding="utf-8")
print(f"Wrote {len(out)} rows ({len(out) - len(bad_rows)} reviews from {N_PRODUCTS} products + "
      f"{len(bad_rows)} invalid rows) to {OUT_PATH.relative_to(PROJECT_ROOT)}, "
      f"{OUT_PATH.stat().st_size / 1024:.0f} KB")
print("Stars:", out["stars"].value_counts().sort_index().to_dict())
