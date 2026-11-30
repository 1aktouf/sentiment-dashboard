# Sentiment Dashboard — backend (FastAPI)

Serves the trained Logistic Regression model (`models/logistic_regression.joblib`) over an API with login.

## Demo account

| Username | Password |
|---|---|
| `demo` | `demo-password` |

It is created automatically the first time the server starts. You can also register your own account.

## Run it

From the project folder (Windows PowerShell):

```
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
copy backend\.env.example backend\.env      # then put a random value in JWT_SECRET_KEY (see the file)
.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload
```

Open http://127.0.0.1:8000/docs, click **Authorize**, log in with the demo account, then try `POST /predict`.
(The `.env` step is optional: without it the server makes a temporary secret key and logs a warning.)

## Endpoints

| Method | Path | Login | Purpose |
|---|---|---|---|
| GET | `/health` | no | Server and model status |
| GET | `/sample-reviews.csv` | no | Download the sample upload file |
| POST | `/auth/register` | no | Create an account (`{"username", "password"}`) |
| POST | `/auth/login` | no | Form fields `username`, `password` → bearer token (valid 60 min) |
| GET | `/auth/me` | yes | The logged-in user |
| POST | `/predict` | yes | `{"text", "summary"?}` → sentiment, confidence |
| POST | `/predict/batch` | yes | Upload a CSV → per-row results + summary counts |
| GET | `/dashboard/summary` | yes | Totals, % per label, trend over time, per-product breakdown. Optional `?days=N`, `?batch_id=…`, `?period=day\|week\|month\|year` (trend grouping by review date, default month) |
| GET | `/dashboard/batches` | yes | Upload history |
| GET | `/dashboard/recent` | yes | Latest predictions (`?limit=`, max 100) |

Each user only ever sees their own predictions and uploads.

### Resetting the demo data

```
.venv\Scripts\python.exe backend\reset_demo.py          # clear the demo account's predictions and uploads
.venv\Scripts\python.exe backend\reset_demo.py --all    # delete the whole database (recreated on next start)
```

It asks for confirmation first (add `--yes` to skip).

### Sample file

`backend/sample_reviews.csv` is ready to upload: 240 real reviews of 8 products (written 2006–2012, with their real dates), none of which the model was trained on (held-out test reviews plus 3★ reviews), and 2 deliberately invalid rows at the end to show skipping. The `stars` column is the real rating, for comparison only; the API ignores it. Rebuild it with `.venv\Scripts\python.exe src\make_sample_csv.py`.

### Batch CSV format

UTF-8 CSV (in Excel: *Save As → CSV UTF-8*), max 2 MB and 5,000 rows. Column names are not case-sensitive.

| Column | Required | Notes |
|---|---|---|
| `text` | yes | The review. Rows with fewer than 3 words are skipped (the response lists them with the reason). |
| `summary` | no | Review title |
| `product_id` | no | Lets the dashboard group results by product |
| `date` | no | When the review was written: `YYYY-MM-DD` or UK-style `DD/MM/YYYY`. Used for the dashboard trend. A date that can't be read, or is in the future, is ignored (the row is still scored, and listed under `warnings`). |

### Business rules

- A review must have at least 3 words and at most 5,000 characters.
- If the model's confidence is below **0.75**, the label is `uncertain` instead of positive/negative (chosen in `notebooks/03_threshold_calibration.ipynb`).
- Predictions are logged (user, time, product ID, label, confidence) **without the review text**.
- The product breakdown only includes products with at least 3 predictions (top 10 by volume).
- Only the frontend addresses in `CORS_ORIGINS` (default: the Vite dev server on port 5173) may call the API from a browser.
