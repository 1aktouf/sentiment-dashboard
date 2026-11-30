"""SQLite database (one file, built into Python, no server to install).

Each call opens its own short-lived connection, which keeps things safe when FastAPI
handles several requests at once.
"""

import sqlite3
from contextlib import closing
from datetime import datetime, timezone

from .config import DB_PATH


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row  # rows behave like dicts: row["username"]
    return conn


def init_db() -> None:
    """Create the tables if they don't exist yet (safe to run on every startup)."""
    with closing(connect()) as conn, conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                username      TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at    TEXT NOT NULL
            )
        """)
        # Prediction log for the dashboard. On purpose there is NO review text column:
        # we keep what the model said, not what the customer wrote (privacy / data minimisation).
        conn.execute("""
            CREATE TABLE IF NOT EXISTS predictions (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id       INTEGER NOT NULL REFERENCES users(id),
                created_at    TEXT NOT NULL,
                source        TEXT NOT NULL CHECK (source IN ('single', 'batch')),
                batch_id      TEXT,
                product_id    TEXT,
                sentiment     TEXT NOT NULL CHECK (sentiment IN ('positive', 'negative', 'uncertain')),
                confidence    REAL NOT NULL,
                prob_positive REAL NOT NULL,
                review_date   TEXT  -- when the customer wrote the review (YYYY-MM-DD), if the upload had dates
            )
        """)
        # Databases created before review_date existed get the column added (a tiny migration)
        columns = [r["name"] for r in conn.execute("PRAGMA table_info(predictions)")]
        if "review_date" not in columns:
            conn.execute("ALTER TABLE predictions ADD COLUMN review_date TEXT")
        # One row per CSV upload, for the dashboard's upload history
        conn.execute("""
            CREATE TABLE IF NOT EXISTS batches (
                id            TEXT PRIMARY KEY,
                user_id       INTEGER NOT NULL REFERENCES users(id),
                created_at    TEXT NOT NULL,
                filename      TEXT NOT NULL,
                rows_total    INTEGER NOT NULL,
                rows_scored   INTEGER NOT NULL,
                rows_skipped  INTEGER NOT NULL
            )
        """)
        conn.execute("CREATE INDEX IF NOT EXISTS idx_predictions_user ON predictions (user_id, created_at)")


def get_user(username: str) -> sqlite3.Row | None:
    with closing(connect()) as conn:
        return conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _insert_predictions(conn, user_id, created_at, source, rows, batch_id=None) -> None:
    conn.executemany(
        """INSERT INTO predictions
           (user_id, created_at, source, batch_id, product_id, sentiment, confidence, prob_positive, review_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [(user_id, created_at, source, batch_id, r.get("product_id"), r["sentiment"], r["confidence"],
          r["prob_positive"], r.get("review_date")) for r in rows],
    )


def log_prediction(user_id: int, row: dict) -> None:
    """Save a single /predict result: sentiment, confidence, prob_positive."""
    with closing(connect()) as conn, conn:
        _insert_predictions(conn, user_id, _now(), "single", [row])


def save_batch(user_id: int, batch_id: str, filename: str, rows_total: int, rows_skipped: int,
               rows: list[dict]) -> None:
    """Save an upload and all its predictions in one transaction (all or nothing)."""
    now = _now()
    with closing(connect()) as conn, conn:
        conn.execute("INSERT INTO batches VALUES (?, ?, ?, ?, ?, ?, ?)",
                     (batch_id, user_id, now, filename, rows_total, len(rows), rows_skipped))
        _insert_predictions(conn, user_id, now, "batch", rows, batch_id)


# ---------- Dashboard queries (always limited to one user's own data) ----------

def _filters(user_id: int, since: str | None, batch_id: str | None) -> tuple[str, list]:
    where, params = ["user_id = ?"], [user_id]
    if since:
        where.append("created_at >= ?")
        params.append(since)
    if batch_id:
        where.append("batch_id = ?")
        params.append(batch_id)
    return " AND ".join(where), params


LABEL_COUNTS = """COUNT(*) AS total,
                  SUM(sentiment = 'positive') AS positive,
                  SUM(sentiment = 'negative') AS negative,
                  SUM(sentiment = 'uncertain') AS uncertain"""


def stats_totals(user_id, since=None, batch_id=None) -> dict:
    where, params = _filters(user_id, since, batch_id)
    with closing(connect()) as conn:
        row = conn.execute(f"SELECT {LABEL_COUNTS}, AVG(confidence) AS avg_confidence "
                           f"FROM predictions WHERE {where}", params).fetchone()
    return dict(row)


# How to turn a date into a trend bucket. Fixed strings only (never user input) go into the SQL.
_PERIOD_SQL = {
    "day": "{d}",
    "week": "date({d}, '-6 days', 'weekday 1')",  # the Monday that starts the week
    "month": "substr({d}, 1, 7)",                   # YYYY-MM
    "year": "substr({d}, 1, 4)",                    # YYYY
}


def stats_trend(user_id, since=None, batch_id=None, period="month") -> list[dict]:
    """Counts per period by REVIEW date; predictions without one use the date they were made."""
    where, params = _filters(user_id, since, batch_id)
    bucket = _PERIOD_SQL[period].format(d="COALESCE(review_date, substr(created_at, 1, 10))")
    with closing(connect()) as conn:
        rows = conn.execute(f"SELECT {bucket} AS period, {LABEL_COUNTS} "
                            f"FROM predictions WHERE {where} GROUP BY period ORDER BY period", params).fetchall()
    return [dict(r) for r in rows]


def stats_products(user_id, since=None, batch_id=None, min_count=3, limit=10) -> list[dict]:
    where, params = _filters(user_id, since, batch_id)
    with closing(connect()) as conn:
        rows = conn.execute(
            f"""SELECT product_id, {LABEL_COUNTS}, AVG(confidence) AS avg_confidence
                FROM predictions WHERE {where} AND product_id IS NOT NULL
                GROUP BY product_id HAVING COUNT(*) >= ?
                ORDER BY total DESC, product_id LIMIT ?""", params + [min_count, limit]).fetchall()
    return [dict(r) for r in rows]


def list_batches(user_id: int, limit: int = 50) -> list[dict]:
    with closing(connect()) as conn:
        rows = conn.execute("SELECT * FROM batches WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?",
                            (user_id, limit)).fetchall()
    return [dict(r) for r in rows]


def get_batch(user_id: int, batch_id: str) -> dict | None:
    """None if the batch doesn't exist OR belongs to someone else (the caller can't tell which)."""
    with closing(connect()) as conn:
        row = conn.execute("SELECT * FROM batches WHERE id = ? AND user_id = ?", (batch_id, user_id)).fetchone()
    return dict(row) if row else None


def recent_predictions(user_id: int, limit: int = 20) -> list[dict]:
    with closing(connect()) as conn:
        rows = conn.execute(
            """SELECT id, created_at, source, batch_id, product_id, sentiment, confidence, prob_positive, review_date
               FROM predictions WHERE user_id = ? ORDER BY id DESC LIMIT ?""", (user_id, limit)).fetchall()
    return [dict(r) for r in rows]


def create_user(username: str, password_hash: str) -> sqlite3.Row:
    """Insert a user. Raises sqlite3.IntegrityError if the username is taken."""
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with closing(connect()) as conn, conn:
        conn.execute("INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)",
                     (username, password_hash, now))
    return get_user(username)
