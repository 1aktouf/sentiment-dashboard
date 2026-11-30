"""Business rules: what counts as a valid review, and how a probability becomes a label.

Kept in one file so the limits are easy to find, explain and change.
"""

from .model_service import clean_text

MIN_WORDS = 3                # shorter than this gives the model almost nothing to go on
MAX_CHARS = 5_000            # longer than nearly all real reviews; stops huge payloads
MAX_SUMMARY_CHARS = 500
# Below this confidence the label is "uncertain". Chosen in notebooks/03_threshold_calibration.ipynb
# (originally 0.65): on the test set 0.75 flags 5.4% of reviews but catches 50% of the model's mistakes.
UNCERTAIN_THRESHOLD = 0.75

# Batch upload limits: keep one request fast and stop the server being flooded
BATCH_MAX_BYTES = 2 * 1024 * 1024   # 2 MB
BATCH_MAX_ROWS = 5_000
BATCH_MAX_PRODUCT_ID_CHARS = 50

# Dashboard: a product needs at least this many predictions before it is shown in the product
# breakdown, so one bad review can't make a product look "100% negative"
MIN_PREDICTIONS_PER_PRODUCT = 3
DASHBOARD_TOP_PRODUCTS = 10


def review_text_problem(text: str) -> str | None:
    """Return why a review text is not acceptable, or None if it is fine.

    Used by the /predict validation and (later) to skip bad rows in batch uploads.
    """
    if len(text) > MAX_CHARS:
        return f"review is too long ({len(text):,} characters, max {MAX_CHARS:,})"
    # Count words after cleaning, so text that is only HTML tags or links doesn't count as words
    n_words = len(clean_text(text).split())
    if n_words < MIN_WORDS:
        return f"review is too short ({n_words} word{'' if n_words == 1 else 's'}, min {MIN_WORDS})"
    return None


def label_from_probability(prob_positive: float) -> tuple[str, float]:
    """Turn P(positive) into (sentiment, confidence).

    Confidence is the probability of the predicted class, so it is always between 0.5 and 1.
    The model never saw 3-star reviews, so when it is not confident enough we say "uncertain"
    instead of forcing a mixed review into positive or negative.
    """
    sentiment = "positive" if prob_positive >= 0.5 else "negative"
    confidence = max(prob_positive, 1 - prob_positive)
    if confidence < UNCERTAIN_THRESHOLD:
        sentiment = "uncertain"
    return sentiment, confidence
