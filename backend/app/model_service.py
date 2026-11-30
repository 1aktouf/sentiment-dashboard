"""Loads the saved Logistic Regression pipeline and turns review text into a prediction.

The text is cleaned exactly as in notebooks/01_data_cleaning.ipynb and combined exactly as in
src/modelling.py (summary + " . " + text). If serving prepared text differently from training,
the model would see input it never learned from and quietly get worse.
"""

import html
import re
from pathlib import Path

import joblib

MODEL_PATH = Path(__file__).resolve().parents[2] / "models" / "logistic_regression.joblib"

# Same regexes as the cleaning notebook
TAG_RE = re.compile(r"<[^>]+>")
URL_RE = re.compile(r"https?://\S+|www\.\S+")
SPACE_RE = re.compile(r"\s+")


def clean_text(s: str) -> str:
    s = html.unescape(s)
    s = TAG_RE.sub(" ", s)
    s = URL_RE.sub(" ", s)
    s = s.lower()
    return SPACE_RE.sub(" ", s).strip()


def build_model_input(text: str, summary: str = "") -> str:
    """Same format the model was trained on: cleaned summary + " . " + cleaned text."""
    return clean_text(summary) + " . " + clean_text(text)


class SentimentModel:
    """Wraps the pipeline (TF-IDF -> Logistic Regression). Loaded once, reused for every request."""

    def __init__(self, path: Path = MODEL_PATH):
        self.pipeline = joblib.load(path)
        # Label 1 = positive. Find which predict_proba column that is rather than assuming.
        self.pos_index = list(self.pipeline.classes_).index(1)

    def prob_positive(self, texts: list[str], summaries: list[str] | None = None) -> list[float]:
        """Probability that each review is positive (0–1). Accepts many reviews at once for batches."""
        summaries = summaries or [""] * len(texts)
        inputs = [build_model_input(t, s) for t, s in zip(texts, summaries)]
        return self.pipeline.predict_proba(inputs)[:, self.pos_index].tolist()


if __name__ == "__main__":
    # Quick check: python backend\app\model_service.py
    model = SentimentModel()
    examples = [
        ("Delicious!", "These cookies are amazing, my kids love them and I will buy again."),
        ("Awful", "Arrived stale and broken. Total waste of money, would not recommend."),
        ("", "It's okay. Some flavours were nice, others not so much."),
    ]
    for summary, text in examples:
        p = model.prob_positive([text], [summary])[0]
        print(f"P(positive)={p:.3f}  |  {summary!r} {text}")
