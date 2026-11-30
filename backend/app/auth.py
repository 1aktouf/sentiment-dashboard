"""Authentication: password hashing, login tokens, and finding out who is making a request.

- Passwords are never stored. Only an Argon2 hash is stored (salted and deliberately slow,
  so a stolen database can't easily be turned back into passwords).
- After login the user gets a signed JWT token. The browser sends it with every request in the
  header "Authorization: Bearer <token>". The server checks the signature and expiry time,
  so it doesn't need to store the token or see the password again.
"""

import sqlite3
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

from . import db
from .config import DEMO_PASSWORD, DEMO_USERNAME, JWT_ALGORITHM, SECRET_KEY, TOKEN_EXPIRE_MINUTES

hasher = PasswordHasher()

# Tells FastAPI where tokens come from, and adds the "Authorize" button to the /docs page
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

# Used when the username doesn't exist, so a failed login takes the same time either way
# (otherwise the response time would reveal which usernames exist)
_DUMMY_HASH = hasher.hash("not-a-real-password")


def hash_password(password: str) -> str:
    return hasher.hash(password)


def authenticate(username: str, password: str) -> sqlite3.Row | None:
    """Return the user if the username and password match, else None."""
    user = db.get_user(username)
    try:
        hasher.verify(user["password_hash"] if user else _DUMMY_HASH, password)
    except VerifyMismatchError:
        return None
    return user


def create_access_token(username: str) -> str:
    now = datetime.now(timezone.utc)
    claims = {"sub": username, "iat": now, "exp": now + timedelta(minutes=TOKEN_EXPIRE_MINUTES)}
    return jwt.encode(claims, SECRET_KEY, algorithm=JWT_ALGORITHM)


def get_current_user(token: str = Depends(oauth2_scheme)) -> sqlite3.Row:
    """FastAPI dependency: add it to an endpoint to make that endpoint login-only.

    Missing, tampered-with or expired token, or a user that no longer exists → 401.
    """
    unauthorised = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not logged in, or session expired. Please log in again.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        # Checks the signature (made with our secret key) and the expiry time
        claims = jwt.decode(token, SECRET_KEY, algorithms=[JWT_ALGORITHM])
    except jwt.InvalidTokenError:  # includes ExpiredSignatureError
        raise unauthorised
    user = db.get_user(claims.get("sub", ""))
    if user is None:
        raise unauthorised
    return user


def ensure_demo_user() -> None:
    """Create the demo account on startup if it isn't there yet."""
    if db.get_user(DEMO_USERNAME) is None:
        db.create_user(DEMO_USERNAME, hash_password(DEMO_PASSWORD))
