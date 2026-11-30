"""Settings, read from backend/.env (kept out of the code and out of version control).

If there is no .env (e.g. a fresh copy of the project), the app still starts: it makes a random
secret key for this run only, so everyone simply has to log in again after a restart.
"""

import os
import secrets
import warnings
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")

SECRET_KEY = os.getenv("JWT_SECRET_KEY")
if not SECRET_KEY:
    SECRET_KEY = secrets.token_urlsafe(48)
    warnings.warn("JWT_SECRET_KEY not set in backend/.env, using a random key for this run "
                  "(tokens stop working when the server restarts). See backend/.env.example.")

JWT_ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = int(os.getenv("TOKEN_EXPIRE_MINUTES", "60"))

DB_PATH = Path(os.getenv("DB_PATH", BACKEND_DIR / "app.db"))

# Frontend addresses allowed to call the API from a browser (comma-separated). Default: the Vite dev server.
CORS_ORIGINS = [o.strip() for o in os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]

# Demo account for the marker. Not secret: the login is written in the README on purpose.
DEMO_USERNAME = os.getenv("DEMO_USERNAME", "demo")
DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "demo-password")
