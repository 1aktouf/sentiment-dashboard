"""FastAPI app: creates the server and defines the endpoints.

Run from the project folder:
    .venv\\Scripts\\python.exe -m uvicorn backend.app.main:app --reload
Then open http://127.0.0.1:8000/docs to try the endpoints in the browser.
"""

import sqlite3
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import Depends, FastAPI, File, HTTPException, Query, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.security import OAuth2PasswordRequestForm

from . import auth, db
from .batch import BatchError, parse_csv
from .config import BACKEND_DIR, CORS_ORIGINS, TOKEN_EXPIRE_MINUTES
from .model_service import SentimentModel
from .rules import (BATCH_MAX_BYTES, DASHBOARD_TOP_PRODUCTS, MIN_PREDICTIONS_PER_PRODUCT,
                    UNCERTAIN_THRESHOLD, label_from_probability)
from .schemas import (BatchInfo, BatchResponse, BatchRowResult, BatchSummary, DashboardSummary,
                      HealthResponse, LabelCounts, LoggedPrediction, PredictRequest, PredictResponse,
                      ProductStats, RegisterRequest, SkippedRow, TokenResponse, TrendCounts, UserResponse)


SAMPLE_CSV = BACKEND_DIR / "sample_reviews.csv"


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Runs once at startup: set up the database, make sure the demo account exists,
    # and load the model (takes a moment) so it isn't reloaded on every request
    db.init_db()
    auth.ensure_demo_user()
    app.state.model = SentimentModel()
    yield


app = FastAPI(
    title="Sentiment Dashboard API",
    description="Predicts whether an Amazon food review is positive or negative (TF-IDF + Logistic Regression).",
    version="0.4.0",
    lifespan=lifespan,
)

# CORS: browsers block a web page from calling an API on a different address (the React dev server
# runs on port 5173, the API on 8000) unless the API says that address is allowed. Only the
# listed frontend addresses are allowed, not every website.
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
    allow_credentials=False,  # login uses a token header, not cookies
)


@app.get("/health", response_model=HealthResponse)
def health(request: Request):
    return HealthResponse(status="ok", model_loaded=hasattr(request.app.state, "model"))


@app.get("/sample-reviews.csv", response_class=FileResponse)
def sample_reviews():
    """The demo upload file (public: real reviews from a public dataset, none used for training)."""
    return FileResponse(SAMPLE_CSV, media_type="text/csv", filename="sample_reviews.csv")


# ---------- Authentication ----------

@app.post("/auth/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest):
    try:
        user = db.create_user(body.username, auth.hash_password(body.password))
    except sqlite3.IntegrityError:
        raise HTTPException(status.HTTP_409_CONFLICT, "That username is already taken")
    return UserResponse(username=user["username"], created_at=user["created_at"])


@app.post("/auth/login", response_model=TokenResponse)
def login(form: OAuth2PasswordRequestForm = Depends()):
    # Login uses form fields (username, password), the OAuth2 standard, so the
    # "Authorize" button on /docs works too
    user = auth.authenticate(form.username.strip().lower(), form.password)
    if user is None:
        # Same message whether the username or the password is wrong, so it doesn't reveal which usernames exist
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect username or password",
                            headers={"WWW-Authenticate": "Bearer"})
    return TokenResponse(access_token=auth.create_access_token(user["username"]),
                         expires_in=TOKEN_EXPIRE_MINUTES * 60)


@app.get("/auth/me", response_model=UserResponse)
def me(user=Depends(auth.get_current_user)):
    return UserResponse(username=user["username"], created_at=user["created_at"])


# ---------- Predictions (login required) ----------

@app.post("/predict", response_model=PredictResponse)
def predict(body: PredictRequest, request: Request, user=Depends(auth.get_current_user)):
    # By this point: the token was checked (401 if bad) and the body was validated (422 if invalid)
    p = request.app.state.model.prob_positive([body.text], [body.summary])[0]
    sentiment, confidence = label_from_probability(p)
    result = {"sentiment": sentiment, "confidence": round(confidence, 4), "prob_positive": round(p, 4)}
    db.log_prediction(user["id"], result)  # logs the result, not the review text
    return PredictResponse(**result, uncertain_threshold=UNCERTAIN_THRESHOLD)


@app.post("/predict/batch", response_model=BatchResponse)
def predict_batch(request: Request, file: UploadFile = File(description="CSV with a 'text' column; "
                  "optional 'summary', 'product_id' and 'date' (YYYY-MM-DD or DD/MM/YYYY) columns. "
                  "Max 2 MB / 5,000 rows."),
                  user=Depends(auth.get_current_user)):
    # 1. Whole-file checks
    filename = file.filename or "upload.csv"
    if not filename.lower().endswith(".csv"):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Please upload a .csv file")
    raw = file.file.read(BATCH_MAX_BYTES + 1)  # read one byte past the limit to detect oversize files
    if len(raw) > BATCH_MAX_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE,
                            f"File is larger than {BATCH_MAX_BYTES // (1024 * 1024)} MB")
    try:
        batch = parse_csv(raw)
    except BatchError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e))

    # 2. Score every valid row in one call to the model (much faster than one at a time)
    rows = batch.valid
    probs = request.app.state.model.prob_positive([r["text"] for r in rows], [r["summary"] for r in rows]) if rows else []
    results = []
    for r, p in zip(rows, probs):
        sentiment, confidence = label_from_probability(p)
        results.append(BatchRowResult(row=r["row"], product_id=r["product_id"], review_date=r["review_date"],
                                      text_preview=r["text"][:120], sentiment=sentiment,
                                      confidence=round(confidence, 4), prob_positive=round(p, 4)))

    # 3. Log the results (no review text) and build the dashboard summary
    batch_id = uuid.uuid4().hex[:12]
    db.save_batch(user["id"], batch_id, filename, batch.rows_total, len(batch.skipped),
                  [r.model_dump(exclude={"row", "text_preview"}) for r in results])
    return BatchResponse(
        batch_id=batch_id,
        filename=filename,
        rows_total=batch.rows_total,
        rows_scored=len(results),
        rows_skipped=len(batch.skipped),
        summary=summarise(results),
        results=results,
        skipped=[SkippedRow(**s) for s in batch.skipped],
        warnings=[SkippedRow(**w) for w in batch.warnings],
    )


# ---------- Dashboard (login required; each user only ever sees their own data) ----------

@app.get("/dashboard/summary", response_model=DashboardSummary)
def dashboard_summary(days: int | None = Query(None, ge=1, le=3650, description="Last N days only"),
                      batch_id: str | None = Query(None, description="One upload only"),
                      period: Literal["day", "week", "month", "year"] = Query("month", description="Trend grouping"),
                      user=Depends(auth.get_current_user)):
    if batch_id and db.get_batch(user["id"], batch_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Upload not found")
    since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat(timespec="seconds") if days else None

    totals = db.stats_totals(user["id"], since, batch_id)
    n = totals["total"]
    counts = {k: totals[k] or 0 for k in ("total", "positive", "negative", "uncertain")}  # SUM is NULL when empty
    products = [ProductStats(**{**p, "avg_confidence": round(p["avg_confidence"], 4)},
                             pct_negative=round(100 * p["negative"] / p["total"], 1))
                for p in db.stats_products(user["id"], since, batch_id,
                                           MIN_PREDICTIONS_PER_PRODUCT, DASHBOARD_TOP_PRODUCTS)]
    return DashboardSummary(
        days=days, batch_id=batch_id,
        totals=LabelCounts(**counts),
        **{f"pct_{k}": round(100 * counts[k] / n, 1) if n else 0.0 for k in ("positive", "negative", "uncertain")},
        avg_confidence=round(totals["avg_confidence"], 4) if n else None,
        period=period,
        trend=[TrendCounts(**t) for t in db.stats_trend(user["id"], since, batch_id, period)],
        products=products,
    )


@app.get("/dashboard/batches", response_model=list[BatchInfo])
def dashboard_batches(user=Depends(auth.get_current_user)):
    return db.list_batches(user["id"])


@app.get("/dashboard/recent", response_model=list[LoggedPrediction])
def dashboard_recent(limit: int = Query(20, ge=1, le=100), user=Depends(auth.get_current_user)):
    return db.recent_predictions(user["id"], limit)


def summarise(results: list[BatchRowResult]) -> BatchSummary | None:
    if not results:
        return None
    n = len(results)
    counts = {label: sum(r.sentiment == label for r in results) for label in ("positive", "negative", "uncertain")}
    return BatchSummary(
        **counts,
        **{f"pct_{label}": round(100 * c / n, 1) for label, c in counts.items()},
        avg_confidence=round(sum(r.confidence for r in results) / n, 4),
    )
