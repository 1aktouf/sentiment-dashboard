"""Reset the demo data, e.g. before taking screenshots or handing the app over.

Usage (from the project folder):
    .venv\\Scripts\\python.exe backend\\reset_demo.py          clear the demo account's predictions and uploads
    .venv\\Scripts\\python.exe backend\\reset_demo.py --all    delete the whole database (every account)
Add --yes to skip the confirmation question.

The demo account itself is kept (default) or recreated automatically the next time the server starts (--all).
Safe to run while the server is running.
"""

import argparse
import sqlite3
import sys
from contextlib import closing
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app.config import DB_PATH, DEMO_USERNAME  # noqa: E402  (same database and demo name as the app)


def counts(conn, user_id=None):
    where, params = ("WHERE user_id = ?", (user_id,)) if user_id is not None else ("", ())
    preds = conn.execute(f"SELECT COUNT(*) FROM predictions {where}", params).fetchone()[0]
    batches = conn.execute(f"SELECT COUNT(*) FROM batches {where}", params).fetchone()[0]
    return preds, batches


def confirm(question: str, assume_yes: bool) -> bool:
    if assume_yes:
        return True
    return input(f"{question} [y/N] ").strip().lower() in ("y", "yes")


def main():
    parser = argparse.ArgumentParser(description="Reset demo data in the Sentiment Dashboard database.")
    parser.add_argument("--all", action="store_true", help="delete the whole database (all accounts and data)")
    parser.add_argument("--yes", action="store_true", help="don't ask for confirmation")
    args = parser.parse_args()

    if not DB_PATH.exists():
        print(f"No database at {DB_PATH}: nothing to reset (it's created when the server starts).")
        return

    if args.all:
        with closing(sqlite3.connect(DB_PATH)) as conn:
            users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            preds, batches = counts(conn)
        print(f"Database {DB_PATH}: {users} accounts, {batches} uploads, {preds} predictions.")
        if not confirm("Delete the WHOLE database?", args.yes):
            print("Cancelled.")
            return
        DB_PATH.unlink()
        print("Deleted. Restart the backend to recreate it with an empty demo account.")
        return

    with closing(sqlite3.connect(DB_PATH)) as conn:
        row = conn.execute("SELECT id FROM users WHERE username = ?", (DEMO_USERNAME,)).fetchone()
        if row is None:
            print(f"No '{DEMO_USERNAME}' account yet: nothing to reset.")
            return
        demo_id = row[0]
        preds, batches = counts(conn, demo_id)
        print(f"Demo account '{DEMO_USERNAME}': {batches} uploads, {preds} predictions.")
        if preds == 0 and batches == 0:
            print("Already empty.")
            return
        if not confirm("Delete all of them? (the account itself is kept)", args.yes):
            print("Cancelled.")
            return
        with conn:  # one transaction: both deletes happen, or neither
            conn.execute("DELETE FROM predictions WHERE user_id = ?", (demo_id,))
            conn.execute("DELETE FROM batches WHERE user_id = ?", (demo_id,))
        print("Done: " + "{} uploads, {} predictions left.".format(*reversed(counts(conn, demo_id))))


if __name__ == "__main__":
    main()
