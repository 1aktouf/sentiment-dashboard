"""Shapes of the JSON going in and out of the API.

FastAPI checks every request against these automatically and replies with a 422 error
explaining what is wrong if it doesn't fit, before our code runs.
"""

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from .rules import MAX_SUMMARY_CHARS, review_text_problem


class PredictRequest(BaseModel):
    text: str = Field(description="The review text", examples=["Arrived stale and broken, would not buy again."])
    summary: str = Field(default="", max_length=MAX_SUMMARY_CHARS,
                         description="Optional review title", examples=["Very disappointed"])

    @field_validator("text")
    @classmethod
    def check_text(cls, v: str) -> str:
        problem = review_text_problem(v)
        if problem:
            raise ValueError(problem)
        return v


class PredictResponse(BaseModel):
    sentiment: Literal["positive", "negative", "uncertain"]
    confidence: float = Field(description="Probability of the predicted class (0.5–1)")
    prob_positive: float = Field(description="Model's probability that the review is positive (0–1)")
    uncertain_threshold: float = Field(description="Below this confidence the label is 'uncertain'")


class BatchRowResult(BaseModel):
    row: int = Field(description="Row number in the CSV, as in Excel (header is row 1)")
    product_id: str | None
    review_date: str | None = Field(description="From the optional 'date' column (YYYY-MM-DD)")
    text_preview: str = Field(description="First 120 characters, for display only (not stored)")
    sentiment: Literal["positive", "negative", "uncertain"]
    confidence: float
    prob_positive: float


class SkippedRow(BaseModel):
    row: int
    reason: str


class BatchSummary(BaseModel):
    positive: int
    negative: int
    uncertain: int
    pct_positive: float = Field(description="% of scored rows labelled positive")
    pct_negative: float
    pct_uncertain: float
    avg_confidence: float


class BatchResponse(BaseModel):
    batch_id: str
    filename: str
    rows_total: int
    rows_scored: int
    rows_skipped: int
    summary: BatchSummary | None = Field(description="Counts for the dashboard (null if no row could be scored)")
    results: list[BatchRowResult]
    skipped: list[SkippedRow] = Field(description="Rows that were not scored, and why")
    warnings: list[SkippedRow] = Field(description="Rows that were scored, but a value (e.g. a bad date) was ignored")


class LabelCounts(BaseModel):
    total: int
    positive: int
    negative: int
    uncertain: int


class TrendCounts(LabelCounts):
    period: str = Field(description="YYYY-MM-DD (day, or the Monday starting the week), YYYY-MM (month) or YYYY (year)")


class ProductStats(LabelCounts):
    product_id: str
    pct_negative: float
    avg_confidence: float


class DashboardSummary(BaseModel):
    days: int | None = Field(description="Only predictions from the last N days (null = all time)")
    batch_id: str | None = Field(description="Only predictions from this upload (null = all)")
    totals: LabelCounts
    pct_positive: float
    pct_negative: float
    pct_uncertain: float
    avg_confidence: float | None
    period: Literal["day", "week", "month", "year"]
    trend: list[TrendCounts] = Field(description="Counts per period by review date "
                                     "(predictions without a review date use the date they were made)")
    products: list[ProductStats] = Field(description="Products with at least 3 predictions, most reviewed first (max 10)")


class BatchInfo(BaseModel):
    id: str
    created_at: str
    filename: str
    rows_total: int
    rows_scored: int
    rows_skipped: int


class LoggedPrediction(BaseModel):
    id: int
    created_at: str
    source: Literal["single", "batch"]
    batch_id: str | None
    product_id: str | None
    sentiment: Literal["positive", "negative", "uncertain"]
    confidence: float
    prob_positive: float
    review_date: str | None


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=30, pattern=r"^[a-z0-9_]+$",
                          description="3–30 characters: letters, digits or _ (stored in lower case)",
                          examples=["ismail"])
    password: str = Field(min_length=8, max_length=128, examples=["a-long-password"])

    @field_validator("username", mode="before")
    @classmethod
    def normalise_username(cls, v):
        # "Ismail" and "ismail" are the same account
        return v.strip().lower() if isinstance(v, str) else v


class UserResponse(BaseModel):
    username: str
    created_at: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = Field(description="Seconds until the token expires")


class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
