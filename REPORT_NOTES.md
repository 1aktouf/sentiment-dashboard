# Report notes — CMP-X316 Coursework 2 (Sentiment Dashboard)

Running notes for writing the report. These are facts, numbers and decisions to draw on —
the report itself gets written in Ismail's own words. Keep adding to the relevant section
as work progresses (newest at the bottom of each section, with the date).

---

## A. Introduction (problem definition)
- Project theme: option #8 from the brief, E-Commerce Sentiment Analytics Dashboard.
- ML task: **binary classification**, predicting whether a product review is positive or negative from its text.
- Use case: a business can see how customers feel about its products without reading thousands of reviews by hand.

## B. Experimental setup

### Dataset
- Name: **Amazon Fine Food Reviews**, published by Stanford SNAP (McAuley & Leskovec, 2013).
- Source (original): https://snap.stanford.edu/data/web-FineFoods.html, file `finefoods.txt.gz`
- Size: **568,454 reviews**, 256,059 users, 74,258 products, Oct 1999 to Oct 2012.
- Raw format: plain text, one `key: value` line per field, reviews separated by blank lines. Not a CSV, so it had to be parsed first.
- 8 fields: productId, userId, profileName, helpfulness, score (1–5 stars), time (Unix timestamp), summary, text.
- Why this dataset: real (not synthetic), verifiable source, large, and genuinely messy (duplicates, missing values, HTML in text, unused columns). That matches the brief's requirement for meaningful pre-processing.
- Scraping: not needed. The dataset stands in for scraped reviews (explain this in the report).
- Citation for references: J. McAuley and J. Leskovec. *From amateurs to connoisseurs: modeling the evolution of user expertise through online reviews.* WWW, 2013.

### Labelling
- 1–2 stars = negative, 4–5 stars = positive, 3 stars dropped as neutral/ambiguous.

### Pre-processing log
- 29 Nov: raw file parsed by `src/parse_reviews.py` into `data/processed/reviews_parsed.pkl`. 568,454 rows × 8 columns, all raw strings, no cleaning yet.
  - Count matches the official SNAP figure (568,454), so no reviews were lost in parsing.
  - Decoding: UTF-8, falling back to Latin-1 for lines with invalid bytes.
  - 7 lines didn't start with a known `key:`. They turned out to be profile names with a line break inside (e.g. `MABEL "Tell us about yourself!` / `88 years old. ...`). The parser re-joins them onto the previous field. Review text wasn't affected.
  - No missing values in any column at the parsing stage (empty strings still to be checked during cleaning).
- 29 Nov: cleaning done in `notebooks/01_data_cleaning.ipynb`, output `data/processed/reviews_clean.pkl` (**363,823 rows × 9 columns**).
  - Types fixed: score → int 1–5; Unix time → date (range 8 Oct 1999 to 26 Oct 2012); helpfulness `"3/4"` → two ints (`helpful_yes`, `helpful_total`).
  - Missing/empty: 0 NaNs, 0 empty strings in any column. 7 profile names were just "unknown" (column dropped anyway).
  - Inconsistent: **2 rows** had more "helpful" votes than total votes (3/2 and 3/1). Impossible, so removed.
  - Duplicates, 3 passes (first copy kept each time):
    1. Exact duplicate rows: **281**
    2. Same user + same time + same text: **174,281**. Cause: Amazon shows one review on every variant of a product (sizes/flavours), so it appears under several product IDs.
    3. Remaining identical text: **313**. Removed to prevent data leakage (same text in train and test inflates scores). 21 of these texts had conflicting star ratings.
    - Total: **174,875 duplicates = 30.8%** of the dataset.
  - Text normalisation (after dedup): **102,885** reviews had HTML tags (`<br />`, `<a href>`), **1,345** had HTML entities (`&quot;`), **8,164** had URLs. Steps: decode entities → strip tags → strip URLs → lowercase → collapse whitespace. 0 reviews were empty afterwards. Applied to both review text and summary.
  - Decision: **stop words and punctuation NOT removed**. Standard stop-word lists include *not/no/but*, which flip sentiment ("not good"). Tokenising/weighting left to TF-IDF.
  - Columns dropped: `user_id`, `profile_name` (irrelevant to sentiment + privacy; only needed for dedup), raw `text`/`summary` (replaced by cleaned versions). Kept: `product_id` and `date` (for dashboard), helpfulness counts, score, cleaned text/summary.
  - Label encoding: 1–2★ → 0 (negative), 4–5★ → 1 (positive). **29,754** 3★ reviews dropped (after dedup).
  - Row counts by step: 568,454 → 568,452 (bad helpfulness) → 568,171 (exact dups) → 393,890 (cross-listed dups) → 393,577 (identical text) → 363,823 (3★ dropped).
  - Imbalance not fixed at this stage. Plan for modelling: stratified splits/folds, class weights, judge on negative-class F1/recall and ROC-AUC rather than accuracy.

### Algorithms (planned)
- TF-IDF text features, then three classifiers:
  - Logistic Regression
  - Multinomial Naive Bayes
  - Linear SVM
- Tuning plus **k-fold cross-validation** for each model.
- Model justification: (fill in as we go; why each suits sparse text features)

### Parameter settings
- 29 Nov: tuning code in `src/modelling.py`, one model per run, results checkpointed to `reports/cv_checkpoints/`.
  - Input = cleaned summary + " . " + cleaned text. Stratified 80/20 train/test split (random_state 42). Test set untouched until final evaluation.
  - `GridSearchCV`, stratified 5-fold CV on the training set, 12 combinations per model (60 fits each), refit on **macro-F1**. TF-IDF inside the pipeline so it's refitted per fold (no leakage).
  - Fixed TF-IDF settings: `min_df=5`, `sublinear_tf=True`, `max_features=100,000`, float32, L2-normalised (default).
  - Number of features compared for every model: unigrams (~31k terms) vs unigrams+bigrams (~400k terms, capped to 100k).
  - Grids: LR `C` ∈ {0.1, 1, 10} × `class_weight` ∈ {None, balanced}; NB `alpha` ∈ {0.01, 0.1, 1} × `fit_prior` ∈ {True, False}; SVM `C` ∈ {0.01, 0.1, 1} × `class_weight` ∈ {None, balanced}.
  - **Logistic Regression best: unigrams+bigrams, C=10, class_weight=None → CV macro-F1 0.9210** (26.0 min to tune). C=10 is the top of the grid, so a larger C might do better (to check).
  - **Naive Bayes best: unigrams+bigrams, alpha=0.01, fit_prior=False → CV macro-F1 0.8769** (22.4 min). alpha=0.01 is the bottom of the grid (to check). fit_prior=False = not assuming 84% positive, NB's way of handling imbalance.
  - **Linear SVM best: unigrams+bigrams, C=1, class_weight=None → CV macro-F1 0.9218** (39.6 min, run with 1 parallel job). C=1 is the top of the grid.
  - Full per-combination results: `reports/02_cv_results_all.csv`; best per model: `reports/02_best_cv.csv`.
  - **Number of features:** unigrams+bigrams won for all 3 models. Best unigram-only vs best with bigrams (CV macro-F1): LR 0.8947 → 0.9210 (+0.026), SVM 0.8939 → 0.9218 (+0.028), NB 0.8325 → 0.8769 (+0.044).
  - **class_weight="balanced"** did *not* help LR/SVM at their best C (LR 0.9166 vs 0.9210; SVM 0.9191 vs 0.9218), but it did help at strong regularisation (e.g. LR C=0.1 unigrams: 0.8542 balanced vs 0.8400 not). For NB, fit_prior=False was in the top 3 combinations and matters a lot with unigrams (0.8325 vs 0.7381).
  - 29 Nov, **LR re-tuned with C extended to {0.1, 1, 10, 100}** (16 combinations, 80 fits, 53.4 min, 1 parallel job). Best is still **C=10, unigrams+bigrams, no class weights, CV macro-F1 0.9210**. C=100: 0.9199 (no weights), 0.9179 (balanced). So the larger C didn't help.
    - Small run-to-run differences vs the first LR run (e.g. C=1 bigrams 0.9073 → 0.9071) are numerical noise from parallel/serial execution, far below the CV std.
    - **Convergence problem found:** at C=100 the *training* score was lower than at C=10 (0.9511 vs 0.9562), which shouldn't happen with less regularisation. Tested on fold 1: with sklearn's default tolerance (`tol=1e-4`) the lbfgs solver stops early (C=10: 43 iterations, C=100: 36) **with no warning**. With `tol=1e-6`: C=10 takes 260 iterations, train 0.9855 / val 0.9213 (vs 0.9561 / 0.9201 at default); C=100 takes 330 iterations, train **1.0000** / val 0.9166, i.e. clear overfitting. So the early stopping was acting as hidden extra regularisation in every LR fit of the grid. C=10 is still the right choice either way.
  - 29 Nov, **LR re-tuned again with `tol=1e-6`** (`max_iter=3000`), same 16-combination grid, 1 parallel job, **72.8 min**. This is the final LR model. Best still **C=10, unigrams+bigrams, class_weight=None → CV macro-F1 0.9221 ± 0.0012** (was 0.9210 with the default tol). Final model fitted on all training data converged in 230 iterations.
    - Now the C curve behaves as theory says: C=1 0.9095 → **C=10 0.9221** → C=100 0.9173 (train 0.9346 → 0.9856 → **0.99996**). C=100 memorises the training data and does worse on validation, so C=10 is a genuine peak, not an edge of the grid anymore.
    - Other LR numbers (final run): C=10 balanced 0.9200; best unigram-only 0.8946 (C=10); C=0.1 bigrams 0.8261 train / 0.8187 val (underfitting).
    - With full convergence LR now has the **highest CV score of the three** (0.9221 vs SVM 0.9218), so the model chosen for the app is also the top CV model.
  - Best values at grid edges: LR C=10 (max), SVM C=1 (max), NB alpha=0.01 (min). [Update: LR's edge resolved by the C=100 run above.] Validation gains were shrinking at the edge (LR +0.014 from C=1→10, SVM +0.007 from C=0.1→1) while the train–validation gap grew, so further gains would likely be small and come with more overfitting. Mention as a limitation (or extend grids if time).

### Evaluation metrics
- Accuracy, precision, recall, F1, confusion matrix, ROC/AUC.
- Because of the class imbalance, accuracy alone is misleading, so lean on F1 / recall for the negative class plus AUC.

### Environment / reproducibility
- Python 3.15.2, in a venv (`.venv`) in the project folder.
- pandas 3.1.1, numpy 2.5.5, scikit-learn 1.9.1, matplotlib 3.11.2, seaborn 0.13.2, jupyter.
- Exact versions pinned in `requirements.txt`.
- 30 Nov, **submission packaging** (`make_submission.py`, project folder): builds the ZIP from an **allowlist** instead of deleting anything. In: report PDF, README, requirements.txt, `src/*.py`, the 3 executed notebooks, `models/logistic_regression.joblib` (the only model the app needs), result CSVs and figures from `reports/`, backend code + README + `.env.example` + sample CSV + reset script, frontend source + config + `package-lock.json`. Out (a "never" list that overrides the allowlist): `.venv`, `node_modules`, `data/` (raw 122 MB + processed 490 MB; the README links the source instead), `app.db`, `.env`, `CLAUDE.md`, `REPORT_NOTES.md`, `__pycache__`, build output, the NB/SVM models and CV checkpoints, and the screenshots (they're in the PDF). After building, it re-opens the ZIP and checks it: required files present, nothing forbidden, notebooks still have their outputs, Python files compile, and the real secret key from `.env` doesn't appear in any file. Draft test on 30 Nov: 66 files, 3.4 MB → 2.8 MB zipped, all checks passed. Missing for the final build: top-level README and the report PDF.
- 30 Nov, **processed dataset for sharing** (the brief asks for links to the original *and* processed data): `src/export_clean_csv.py` writes `data/processed/reviews_clean.csv.gz`: **59.3 MB** (62,186,357 bytes), 363,823 rows × 9 columns (product_id, score, date, helpful_yes, helpful_total, text_clean, summary_clean, label, sentiment). Read back and compared with the original: shape, columns and values identical. Gzipped CSV because the .pkl only opens in Python (and is 184 MB). The README has a "Processed dataset" line with a link placeholder, to be filled in once Ismail uploads the file. **Uploaded by Ismail to Google Drive (30 Nov)**: https://drive.google.com/file/d/1BJd07kMJEbIJxfHCu17LV3ZKW55kEI6T/view?usp=sharing (checked: opens without signing in, page title "reviews_clean.csv.gz - Google Drive"). Added to the README. Use the same link in the report.
- 30 Nov, **older-version compatibility test** (Ismail's point: a marker may not have Python 3.15 / Node 26). Fetched standalone Python 3.12.16 and 3.13.18 (via `uv`) and the Node 22.23.5 LTS portable zip (SHA256 checked) into a temporary folder only, nothing installed system-wide. On clean copies of the submission: `pip install -r requirements.txt` worked on both (`pip check` clean, same pinned versions: scikit-learn 1.9.1, numpy 2.5.5, pandas 3.1.1); all 13 .py files compile; the model loads with no version warnings; identical API results (Lukewarm 0.643 uncertain; sample 240 / 2 skipped / 179 / 36 / 25, average 0.9416; same yearly counts; 401 without token). Node 22: `npm install` (0 vulnerabilities), build and lint OK. Full browser journey on the **oldest combination (Python 3.12 backend + Node 22 frontend)** through the real login form: identical results. **Declared minimums** from the libraries: numpy/scipy need Python ≥ 3.12, React Router needs Node ≥ 22.22.0 (Vite: ≥ 22.12). README now says "Python 3.12 or newer and Node.js 22.22 or newer" instead of 3.15 / 26.
  - Found on the way: in a copy without `.gitignore` (the ZIP leaves it out) `npm run lint` linted all of `node_modules`, because oxlint was relying on `.gitignore` to skip it. Fixed with `ignorePatterns` in `frontend/.oxlintrc.json`.
- 30 Nov, **top-level `README.md`** written: what the app is, how to run the backend and frontend (Windows and macOS/Linux commands), the demo login, a folder map, the dataset link + citation, and how to re-run the data preparation and modelling from the raw file. Its claims were checked against the scripts (paths, that output folders are created, the `--n-jobs` flag).
- 30 Nov, **fresh-install test** (simulating the marker): unpacked the draft ZIP (67 files) into an empty folder outside the project and followed the README: new venv + `pip install -r requirements.txt` (2.0 min, `pip check`: no broken requirements, scikit-learn 1.9.1 = the version the model was saved with), `npm install` (~12 s, 0 vulnerabilities). Started with **no `.env`** (expected warning, temporary key, server started fine) and a brand-new database. Then a full user journey in a browser through the real login form: sign in as demo → empty dashboard → upload the sample file → 240 scored, 74.6 / 15.0 / 10.4% → dashboard 240 reviews, 19 chart bars → Analyse "Lukewarm" → Uncertain 64.3% → About page (6 sections). Identical numbers to the development copy, so the submission is self-contained and reproducible. (Ran on different ports, 8001/5174, set through the `CORS_ORIGINS` and `VITE_API_URL` settings, which also confirmed those settings work.)

### Application interface
- Plan: React (Vite) frontend, Python FastAPI backend serving the saved best model, with login (authentication) and business rules.
- (fill in once built: screenshots, user flow, API endpoints)
- 30 Nov, **backend design decisions** (FastAPI in `backend/`):
  - Endpoints: `GET /health` (public), `POST /auth/register`, `POST /auth/login` (public), `POST /predict` and `POST /predict/batch` (CSV upload), both login-only.
  - Auth: passwords hashed with Argon2, signed JWT tokens that expire after 60 min, users stored in SQLite. Open sign-up plus a demo account created at startup (login details go in the README for the marker).
  - Business rules: review must be ≥3 words and ≤5,000 characters (else 422 error). **"Uncertain" label if confidence < 0.65** (the model never saw 3★ reviews, so mixed reviews would otherwise be forced into positive or negative; threshold to be checked on the test set). **→ Changed to 0.75 on 30 Nov after the calibration/threshold analysis (see C. Results).** Batch: CSV only, ≤2 MB / ≤5,000 rows, needs a `text` column (`summary` optional), invalid rows skipped and counted.
  - Prediction log stores user, time, label and confidence but **no review text** (privacy).
  - Request flow: routing → token check (401 if bad) → input validation (422) → same cleaning as training → TF-IDF + LR `predict_proba` → business rules (positive/negative/uncertain) → JSON response.
- 30 Nov, step 1 done: `backend/app/model_service.py` loads `models/logistic_regression.joblib` once and reuses it for every request. It copies `clean_text()` from the cleaning notebook and builds the input as cleaned summary + " . " + cleaned text, exactly like training (`src/modelling.py`), so serving matches training. Sanity check: clear positive P(pos)=1.000, clear negative 0.000, mixed "it's okay, some nice, some not" 0.311.
- 30 Nov, step 2 done: `rules.py` (limits + probability → label), `schemas.py` (Pydantic request/response shapes), `main.py` with `GET /health` and `POST /predict` (no login yet). The model is loaded once at startup. `/predict` returns `sentiment`, `confidence` (probability of the predicted class, 0.5–1), `prob_positive` and the threshold used. Word count is checked *after* cleaning, so input that is only HTML or links is rejected as too short. Test requests: clear positive → positive (conf 1.0), clear negative → negative (1.0), "it's okay, some nice, others not" → negative (0.689), "not bad, not great, fine for the price" → **uncertain** (0.643); "good" (1 word), HTML-only input, a 6,000-character text and a missing `text` field all → 422 with a readable message.
- 30 Nov, step 3 done (**authentication**): `config.py`, `db.py`, `auth.py` + endpoints `POST /auth/register`, `POST /auth/login`, `GET /auth/me`; `/predict` now needs a login.
  - Passwords: hashed with **Argon2id** (argon2-cffi defaults: 64 MB memory, 3 iterations, 4 lanes, random salt per password). Only the hash is stored in SQLite (`backend/app.db`), never the password. Checked: the stored hash doesn't contain the plain password.
  - Tokens: **JWT signed with HS256**, contains the username (`sub`), issue time and expiry (**60 min**). Sent by the browser as `Authorization: Bearer <token>`. The server checks the signature and expiry on every request, so it doesn't need to keep sessions.
  - **Secret key kept out of the code**: read from `backend/.env` (python-dotenv), which is in `.gitignore`; `backend/.env.example` is the template. If `.env` is missing, the app makes a random key for that run and warns (so the marker can still run it).
  - Rules: username 3–30 characters (letters, digits, `_`), stored in lower case so "Ismail" and "ismail" are the same account; password 8–128 characters; duplicate username → 409.
  - Login gives **the same error for a wrong username and a wrong password**, and checks a dummy hash when the user doesn't exist, so neither the message nor the response time reveals which usernames exist.
  - Login uses the OAuth2 password form standard, so the **Authorize** button on `/docs` works.
  - Demo account `demo` / `demo-password` is created at startup if missing; written in `backend/README.md`.
  - Tests (14 requests against a throwaway DB): no token → 401; register → 201; same username again → 409; too-short username/password → 422; wrong password and unknown user → identical 401; login (in capitals) → 200 + token; `/auth/me` and `/predict` with token → 200; tampered token, expired token and token signed with a wrong key → all 401; demo login → 200.
- 30 Nov, step 4 done (**prediction log + batch upload**):
  - New `predictions` table: user, time, source (single/batch), batch ID, product ID, label, confidence, P(positive). **No review text column** (data minimisation). Checked by searching the whole database dump for words from the test reviews: none found. `/predict` now logs every prediction too.
  - `POST /predict/batch` (login only): upload a CSV with a `text` column (`summary`, `product_id` optional; column names not case-sensitive; Excel's UTF-8 BOM handled). Response: per-row results (row number as in Excel, product ID, 120-character preview, label, confidence), skipped rows with reasons, and a summary for the dashboard (counts and % per label, average confidence).
  - Two levels of business rules: **whole-file problems reject the upload** (not .csv → 415; >2 MB → 413; no `text` column, no rows, >5,000 rows, not UTF-8 → 422), while **bad single rows are only skipped** and reported, so one empty cell doesn't spoil a 5,000-row upload.
  - All valid rows go to the model in **one call** (vectorised), not one by one.
  - Tests: a 6-row CSV (mixed-case headers, Excel BOM) → 4 scored (2 positive, 1 negative, 1 uncertain at 0.643), 2 skipped (row 5 too short, row 6 empty); every rejection case returned the expected code and message; a file where every row is bad → 200 with `summary: null` and the reasons.
- 30 Nov, **uncertain threshold changed 0.65 → 0.75** in `backend/app/rules.py` (see C. Results for the analysis).
- 30 Nov, step 5 done (**dashboard endpoints, CORS, sample file**):
  - `GET /dashboard/summary` (totals, % per label, average confidence, daily counts, per-product breakdown; optional `?days=N` or `?batch_id=`), `GET /dashboard/batches` (upload history; new `batches` table storing filename and row counts), `GET /dashboard/recent` (latest predictions, max 100). All login-only.
  - **Each user only sees their own data**: every query filters on the user's ID. Another user's batch ID gives 404, the same as a batch that doesn't exist, so it doesn't even reveal that the batch exists.
  - Business rule: a product only appears in the breakdown with **≥ 3 predictions** (top 10 by volume), so one review can't make a product look "100% negative".
  - A batch and its predictions are saved in **one database transaction** (all or nothing).
  - SQL queries use parameters (`?`) for every user-supplied value, which protects against SQL injection.
  - **CORS**: only the React dev server's address (`http://localhost:5173`, configurable in `.env`) may call the API from a browser. Tested: a preflight request from localhost:5173 is allowed, one from another website is refused (400).
  - **Sample file** `backend/sample_reviews.csv` (built by `src/make_sample_csv.py`): 240 real reviews of 8 products (30 each) + 2 invalid rows. Only reviews the model never trained on: test-split reviews, plus a 20% sample of 3★ reviews so the star mix stays realistic (the first attempt took all 3★ reviews, which made them 34% of the file). Star mix 1★ 25 · 2★ 15 · 3★ 26 · 4★ 49 · 5★ 125. Original wording kept (HTML removed). Checked: **0 of the sample reviews are in the training set**.
  - Sample upload result: 240 scored, 2 skipped (empty, too short). 74.6% positive, 15.0% negative, 10.4% uncertain, average confidence 0.942. Model label vs real stars: 1★ 24 neg / 1 uncertain; 2★ 10 neg / 5 uncertain; 3★ 14 pos / 2 neg / 10 uncertain; 4★ 44 pos / 5 uncertain; 5★ 121 pos / 4 uncertain. So on this sample, **no 1–2★ or 4–5★ review was confidently labelled the wrong way**: every mistake landed in "uncertain".
  - Products in the sample range from 0% negative (two products) to 30% negative (B000YSS7EO).
- 30 Nov, **frontend decisions (Ismail)**: React + Vite in **JavaScript** (simpler to learn and explain than TypeScript for a project this size), Tailwind CSS with our own design (no ready-made component kit, so it doesn't look like a template), Recharts for charts, light + dark mode with a toggle, app name stays "Sentiment Dashboard". Colours match the report figures (blue = positive, orange = negative, grey = uncertain). Login token stored in **sessionStorage**: cleared when the tab closes, so less exposure than localStorage. Both can be read by JavaScript on the page, so the app must not run untrusted scripts (React escapes text by default). An httpOnly cookie would be safer but needs extra CSRF protection, which is too much for this project.
- 30 Nov, step 6 (**review dates for the trend**): the trend used to group predictions by *upload* date, so all demo data landed on one day. Now an optional CSV `date` column (`YYYY-MM-DD` or UK `DD/MM/YYYY`) stores when the review was written (`review_date`, still no text). The trend groups by review date (falling back to the prediction date), by `day`, `week` (Monday start), `month` (default) or `year`. Business rule: an unreadable or future date doesn't reject the row. It's scored, the date is ignored, and the row is listed under a new `warnings` list (separate from `skipped`). Existing databases get the new column added automatically on startup (tested on a database with the old layout: column added, old row kept). The sample CSV now has the real review dates (2006-08-08 to 2012-10-25). Sample by year: 2006 2 · 2007 9 · 2008 43 · 2009 31 · 2010 42 · 2011 91 · 2012 22. By month it's 65 mostly tiny points, so the dashboard should default to year for this data.
  - Note: `04/05/2011` is read as 4 May (UK style). A US-style date like `04/27/2011` is rejected with a warning rather than guessed.
- 30 Nov, frontend step 1 (**project set up**): `frontend/` created with create-vite 9.4.0 (React template), Node 26.13.0 / npm 11.20.0. Versions: React 19.3.1, Vite 8.4.0, React Router 8.5.3, Recharts 3.11.3, Tailwind CSS 4.3.5 (`@tailwindcss/vite`), oxlint for linting. `npm audit`: 0 vulnerabilities. Demo template files removed; own favicon (bar-chart icon in the report colours). Dev server pinned to port 5173 (`strictPort`) because the backend's CORS only allows that address. The theme (light/dark) choice is remembered in localStorage (harmless preference) and applied before the page draws so it doesn't flash. Placeholder page calls `/health`; checked the running backend answers with `access-control-allow-origin: http://localhost:5173`.
- 30 Nov, frontend step 2 (**design system, layout, login**):
  - **Design tokens** in `src/index.css`: every colour is a CSS variable defined once for light and once for dark, exposed as Tailwind classes. **Colour is reserved for meaning** (blue = positive, orange = negative, grey = uncertain, the report's colours). Buttons and navigation use neutral black/white "ink", so a coloured button never looks like a sentiment. Font: Inter, bundled with the app (works offline, no Google request). Visible keyboard focus outline on everything. Icons: Lucide.
  - **`api.js`**: the single place that talks to the backend. It adds `Authorization: Bearer <token>`, turns FastAPI's error formats into one readable message, and on a 401 clears the token and fires an `auth:expired` event. The token and its expiry time are kept in sessionStorage. An already-expired token is dropped before it is sent.
  - **`auth.jsx`** (React context): who is logged in, shared by every page. On page load a saved token is checked with `GET /auth/me`. Registering signs the user straight in. An expired session sends the user to the login page with "Your session has expired".
  - **`RequireAuth`** guards every page except login and remembers where the user was going. This is only for the user experience: the real protection is the backend checking the token on every request.
  - **Login page**: split layout. Left: pitch with real figures only (96.0% accuracy on 72,765 unseen reviews, trained on 291,058; flags about half its own mistakes; review text never stored; sample upload split 74.6 / 15.0 / 10.4%). Right: sign in / create account tabs, the same username/password rules as the backend checked instantly in the browser (the backend still checks again), show/hide password, and a "Fill in demo login" button for the marker.
  - **App layout**: sticky header (logo, Dashboard / Analyse / Upload / About the model, theme toggle, user, sign out), footer disclaimer "Predictions can be wrong. Use them alongside, not instead of, reading reviews." On phones the navigation becomes a 4-tab bar.
  - Checked by screenshots (headless Edge): login and app layout in light and dark at 1440 px, and at 390 px phone width. Problems found and fixed: the phone navigation didn't fit (cut off), so it became a tab bar; the icon-only sign-out button on phones had no label for screen readers.
- 30 Nov, **header fix (Ismail spotted it)**: at half-screen width (~950 px) "Sentiment Dashboard" and "Sign out" wrapped onto two lines. Now the header steps down as the screen narrows: under 1280 px "About the model" → "About" and the username → just its initial; under 1024 px "Sign out" → icon only; 768–879 px logo icon only. Nothing is allowed to wrap. Checked at 640 / 768 / 880 / 900 / 950 / 1024 / 1150 / 1280 px. (A Tailwind detail: a one-off `min-[880px]` breakpoint was overridden by `md:hidden`, so 880 px had to become a named breakpoint in the theme.)
- 30 Nov, frontend step 3 (**Analyse page**):
  - Optional title + review box, live word and character count, Ctrl + Enter to submit. The same limits as the backend (≥ 3 words, ≤ 5,000 characters, title ≤ 500) are checked in the browser first; the backend checks again anyway.
  - Three "try an example" buttons. **Each was checked against the model first**: my first "mixed" example ("Not bad, not great. Fine for the price I suppose, but I probably won't buy it again.") actually came out *negative* at 88%, so it was replaced by "Not bad, not great. Fine for the price I suppose." (uncertain, 64.3%).
  - **Result card**: label with icon and colour, confidence, a one-sentence plain-English explanation (for uncertain: which way it leans and that it's below the 75% needed), and a **probability scale** from negative to positive with the uncertain zone (25–75%) shaded, so the threshold rule is visible rather than hidden. The threshold comes from the API response, not hard-coded. A note that only the result is stored, not the text.
  - **Honesty rule**: confidence is never shown as "100%". A probability of 0.99998 would round to 100%, which no model can honestly claim, so it shows "over 99.9%" (and ">99.9%" / "<0.1%" on the scale). Links to the transparency point in the ethics section.
  - "Earlier on this page": the last few results of this visit, kept only in memory (gone when you leave the page) so no review text is stored anywhere.
  - Phone layout: the result appears under the form and the page scrolls to it.
  - Tested by driving the real page in headless Edge through its DevTools protocol (typing, clicking, screenshots at 1440 px and a true 390 px phone width; light and dark). Empty state, too-short warning, positive, negative (dark), uncertain + history all checked.
- 30 Nov, frontend step 4 (**Upload page**):
  - Backend: new public `GET /sample-reviews.csv` serves `backend/sample_reviews.csv` as a download, so there is one copy of the sample file, not two.
  - Drag-and-drop area (or click to choose). The browser checks the file first (.csv only, ≤ 2 MB) with a helpful message, e.g. "“reviews.xlsx” isn't a CSV file. In Excel, use File → Save As → CSV UTF-8." The backend still checks everything again and its messages are shown as they are (e.g. "CSV needs a 'text' column (found: review, stars)").
  - "What the file needs" panel (text required; summary, product_id, date optional) and a "Sample file" download button.
  - Results: file name, reviews scored, rows in file, skipped, warnings, average confidence; a stacked bar + % and counts per label; "View on dashboard" (opens the dashboard filtered to this upload) and "Upload another".
  - "N rows need attention": skipped rows (red) and warnings with row numbers and reasons.
  - Results table: filter tabs (All / Positive / Negative / Uncertain with counts), sort (file order / least confident first / most confident first), 50 rows at a time with "Show more". On phones the table becomes a stacked list. "Least confident first" is useful for a human to check the reviews the model is least sure about.
  - Note under the table: the review text shown stays in the browser; only results are saved.
  - Checked by driving the page in headless Edge with a simulated drag-and-drop of the real sample file: 240 scored, 2 skipped (rows 242, 243), 179 / 36 / 25 (74.6 / 15.0 / 10.4%), average confidence 94.2%, matching the backend. Also checked: wrong file type, CSV without a `text` column, filter + sort (Uncertain, least confident first starts at 51.3%), dark mode, 390 px phone. Fixed after checking: the table didn't fit on a phone (Confidence pushed off-screen) → stacked list; tiny files showed "0 KB" → shown in bytes.
- 30 Nov, frontend step 5 (**Dashboard page**):
  - **Colour check with a palette validator** (contrast, colour-blindness separation, lightness) before building charts. Light mode passed apart from the grey "reading as grey", which is intended ("uncertain" = no sentiment, always shown with an icon/label). **Dark mode failed**: the grey and blue were too similar in lightness (colour difference ΔE 12.8, below the minimum of 15, so hard to tell apart even with normal vision), and the orange was slightly too light. Fixed: dark-mode orange `#e9773a`, grey `#68707c` → all checks pass (grey/blue ΔE 18.6). Also: small badge text is now normal text colour with a coloured icon, because small orange-on-white text isn't readable enough.
  - **Filters** (kept in the address bar, so links and refreshes keep the view): "Analysed" all time / 7 / 30 / 90 days, and Upload (all, or one upload). "View on dashboard" from the Upload page opens it filtered to that upload. An upload from another account → "could not be found".
  - **Headline tiles**: reviews analysed + average confidence, % positive / negative / uncertain with counts, and an overall split bar.
  - **Sentiment over time** (stacked bar chart, Recharts): group by year (default) / month / week / day, by review date. Shown as % (default) or counts. **Negative is the bottom segment**, because it's the share a business watches most and a segment on the baseline is the easiest to compare between bars. Hover tooltip with counts and %; legend; a **table view** of the same numbers (accessibility, and exact values); a note that % bars based on few reviews swing a lot. No dual axes.
  - **Products**: products with ≥ 3 reviews (top 10 by volume), split bar, % negative; sort by most reviewed / most negative.
  - **Uploads**: history (file, time, scored/skipped); click to filter the dashboard to it; first 5 + "show all".
  - **Latest predictions**: the 10 most recent (time, single review or upload, product, label, confidence), results only.
  - Empty state for a new account with buttons to Upload / Analyse; loading skeleton; old numbers stay dimmed while new filters load instead of flashing.
  - Checked with screenshots (light, dark, one upload + month + counts + tooltip, table view, new empty account, 390 px phone). Fixed after checking: "100%" axis label clipped; last upload in the list cut off; "1 reviews"; on phones the "Uncertain" tile sat alone (now 3 tiles in a row) and the Latest table pushed Confidence off-screen.
  - **Clean sample upload (30 Nov, 17:09; demo account reset first, checked in the database: 1 upload, 240 predictions, no single reviews)**: 242 rows, 240 scored, 2 skipped; 179 positive / 36 negative / 25 uncertain (74.6 / 15.0 / 10.4%); average confidence 0.9416 (94.2%). By year of the review (reviews: positive / negative / uncertain, % negative):

    | Year | Reviews | Pos | Neg | Unc | % pos | % neg | % unc |
    |---|---|---|---|---|---|---|---|
    | 2006 | 2 | 2 | 0 | 0 | 100.0 | 0.0 | 0.0 |
    | 2007 | 9 | 7 | 1 | 1 | 77.8 | 11.1 | 11.1 |
    | 2008 | 43 | 32 | 5 | 6 | 74.4 | 11.6 | 14.0 |
    | 2009 | 31 | 23 | 6 | 2 | 74.2 | 19.4 | 6.5 |
    | 2010 | 42 | 25 | 9 | 8 | 59.5 | 21.4 | 19.0 |
    | 2011 | 91 | 76 | 8 | 7 | 83.5 | 8.8 | 7.7 |
    | 2012 | 22 | 14 | 7 | 1 | 63.6 | 31.8 | 4.5 |

    Per product (30 reviews each), % negative: B000YSS7EO 30.0, B000FI61OQ 26.7, B002QGK2V8 23.3, B000CQE3HS 16.7, B002NHYQAS 16.7, B001EQ55RW 6.7, B001EQ5JLE 0.0, B004FEN3GK 0.0.
  - **Small samples can mislead in the % view (Ismail's observation)**: 2006 shows a full 100% positive bar, but it's only **2 reviews**, while 2011 has **91**. In % mode every bar is the same height, so a year with 2 reviews looks as solid as one with 91. The **Count** toggle shows the real volumes (2006 is barely visible), the tooltip and table view show the number of reviews per bar, and the chart shows a note when any period has fewer than 10 reviews ("Periods with few reviews swing a lot in % view…"). A possible improvement: grey out or hide periods below a minimum count, the same idea as the "≥ 3 reviews" rule for products.
- 30 Nov, frontend step 6 (**About the model page**), written for both the marker and a business user:
  - Headline figures: 96.0% accuracy on 72,765 unseen reviews, macro-F1 0.922, ROC-AUC 0.986, 291,058 training reviews.
  - "How a review is scored" in 4 steps (clean → TF-IDF words and word pairs → Logistic Regression weights → 75% rule), why stop words were kept, and why LR was chosen over NB and SVM (tied with SVM, but real probabilities and explainable weights).
  - "How well it works": precision / recall / F1 per class (positive 97.0% / 98.3% / 0.976; negative 90.0% / 83.6% / 0.867) with plain explanations ("about 1 in 6 negative reviews is missed"), and the always-positive baseline (84.3% accuracy, finds no complaints).
  - "The uncertain label": the probability scale with the lukewarm example (36% positive), 94.6% labelled / 50% of mistakes caught / 97.9% of shown labels correct, threshold chosen on CV and confirmed on test, calibration ECE 0.006.
  - **Limitations**: confidence ≠ strength (99.7% negative example), mixed reviews not always uncertain (~71% of 3★ still labelled; "flavour nice but texture odd" 92.9% positive without the title), misses ~1 in 6 complaints, old/narrow data (1999–2012, English, 64% from 2011–2012), star ratings as imperfect labels, small numbers swing. Ends with "Use it as a summary, not a verdict".
  - "Your data" (no review text stored, own data only, Argon2 passwords, 60-min sessions) and "Training data" (counts, dedup, source link, citation).
  - Every number checked against `reports/02_test_results.csv`, notebook 03 and the cleaning notes before going on the page. Self-review removed one unmeasured claim (that missed complaints are "often polite or sarcastic").
- 30 Nov, **demo data reset**: `backend/reset_demo.py` clears the demo account's predictions and uploads (keeps the account), or `--all` deletes the whole database; it asks for confirmation (or `--yes`). Run on 30 Nov: deleted 6 uploads and 1,459 predictions left over from testing, plus one empty test account. Note: `backend/app.db` isn't part of the submission (gitignored), so a marker always starts with an empty demo account.
- New packages: fastapi 0.165.0, uvicorn 0.55.0, PyJWT 2.15.1, python-multipart 0.0.34 (pydantic 2.14.4 came with FastAPI). argon2-cffi 25.1.0 was already installed.

## C. Results & visualisations
- 29 Nov: **class imbalance, roughly 5.4 positive reviews to every 1 negative** (after dropping 3-star reviews; before de-duplication, so recheck after cleaning). Key finding to discuss.
  - Raw star counts: 1★ 52,268 · 2★ 29,769 · 3★ 42,640 · 4★ 80,655 · 5★ 363,122.
  - Positive (4–5★) 443,777 vs negative (1–2★) 82,037, out of 525,814 labelled reviews. Negative = 15.6%.
  - 5★ alone is 63.9% of all reviews.
- 29 Nov, **after cleaning**: positive **306,756 (84.3%)** vs negative **57,067 (15.7%)**, ratio **5.38 : 1**. So de-duplication barely changed the imbalance (5.41 before).
- Review length: negative reviews are slightly longer (median **63** words vs **54** for positive; mean 84.7 vs 76.7). Min 3 words; the longest 1% are over 369 words (max 2,423).
- Over time: the data is heavily weighted to recent years. 2011–2012 make up **63.9%** of the cleaned reviews (232,384 of 363,823). Before 2006 there are only **1,592** reviews in total.
- The share of negative reviews rises over time: **10.6% in 2007 → 15.0% in 2010 → 17.5% in 2012** (earlier years have too few reviews to compare).
- Figures (in `reports/figures/`): `01_score_distribution_raw.png`, `01_class_balance_clean.png`, `01_review_length.png`, `01_reviews_per_year.png`.
- 29 Nov, **modelling results** (`notebooks/02_modelling.ipynb`). Train 291,058 / test 72,765 reviews, both 15.7% negative.
  - Baseline "always predict positive": accuracy **0.8432**, macro-F1 0.4575, negative F1 0 (shows why accuracy alone misleads).
  - **Test set results** (`reports/02_test_results.csv`). LR row updated 29 Nov to the final `tol=1e-6` model (old LR: acc 0.9597, P 0.8978, R 0.8387, F1(neg) 0.8672, macro-F1 0.9217, AUC 0.9853):

    | Model | Accuracy | Precision (neg) | Recall (neg) | F1 (neg) | Macro-F1 | ROC-AUC |
    |---|---|---|---|---|---|---|
    | Logistic Regression | **0.9598** | **0.9003** | 0.8361 | 0.8670 | 0.9216 | **0.9856** |
    | Naive Bayes | 0.9246 | 0.6983 | **0.9146** | 0.7920 | 0.8730 | 0.9741 |
    | Linear SVM | 0.9597 | 0.8949 | 0.8420 | **0.8676** | **0.9219** | 0.9848 |

  - **Final comparison table** (test metrics + best params + train/CV scores + fit time) saved as `reports/02_final_comparison.csv` and `reports/02_final_comparison.md`.
  - Positive class: LR P 0.9699 / R 0.9828 / F1 0.9763; NB P 0.9831 / R 0.9265 / F1 0.9540; SVM P 0.9709 / R 0.9816 / F1 0.9762.
  - Confusion matrices (test, rows = actual): LR neg→neg 9,542, neg→pos 1,871, pos→neg 1,057, pos→pos 60,295 (2,928 errors) [final model; old LR was 9,572 / 1,841 / 1,090 / 60,262]. SVM 9,610 / 1,803 / 1,129 / 60,223 (2,932 errors, 4.0%). NB 10,438 / 975 / 4,509 / 56,843 (5,484 errors).
  - NB catches the most negative reviews (recall 91.5%) but at the cost of many false alarms: 4,509 positive reviews flagged negative (precision only 0.70).
  - Top LR terms (final model): negative *not, two stars, disappointing, not good, not worth, worst, disappointed, terrible, awful, yuck, not recommend, not very*; positive *great, delicious, good, excellent, best, yummy, perfect, awesome, not bad, not too, love this*. Many are negation bigrams, which supports keeping stop words and using bigrams.
  - Error analysis: the most confident mistakes are mostly **label noise**: glowing text with a 1–2★ rating (e.g. "love love love these! ... great tasting sugar free candy" labelled negative) or very negative text with 4–5★. The star rating isn't always a reliable label.
  - Figures: `02_validation_curves.png`, `02_confusion_matrices.png`, `02_roc_curves.png`, `02_metrics_comparison.png`, `02_lr_top_terms.png`.
- 30 Nov, **calibration and the "uncertain" threshold** (`notebooks/03_threshold_calibration.ipynb`, final LR model):
  - Method: the threshold was **chosen on out-of-fold predictions on the training set** (5-fold CV, same folds as tuning, 4.3 min) and only **confirmed on the test set**, so the test set stays an unbiased final check. The 29,754 three-star reviews (rebuilt with the same de-duplication as notebook 01; count matches) were scored as a separate check, since the model never saw any.
  - **Calibration is good**: ECE 0.0055 (train OOF) / 0.0062 (test); Brier 0.0297 / 0.0301; log loss 0.1040 / 0.1058. The reliability curve follows the diagonal. 66.6% of test predictions have confidence ≥ 0.99, and those are 99.78% correct, so the extreme probabilities are justified, not over-confident. No extra calibration step needed.
  - Threshold sweep (training OOF): % of normal reviews flagged uncertain / % of the model's mistakes caught / % of 3★ flagged:
    - 0.65: 3.0% / 32.8% / 16.6%
    - 0.75: 5.6% / 51.9% / 28.6%
    - 0.85: 9.2% / 69.7% / 43.1%
    - 0.95: 17.7% / 88.0% / 66.6%
  - Test set confirmation (flagged / mistakes caught / accuracy of shown labels / macro-F1 of shown labels): 0.5 (no band): 0% / 0% / 0.960 / 0.922 (matches notebook 02); **0.65: 2.9% / 31.4% / 0.972 / 0.941**; **0.75: 5.4% / 50.1% / 0.979 / 0.953**; 0.85: 8.8% / 66.7% / 0.985 / 0.965.
  - **Decision (Ismail): threshold raised from 0.65 to 0.75.** It catches about half the mistakes while still labelling 94.6% of reviews. 0.85 would leave nearly 1 in 11 reviews unlabelled.
  - 3★ reviews at 0.75: 45.7% positive, 25.7% negative, 28.6% uncertain. Most "neutral" reviews still lean one way, so the uncertain band only partly replaces a real neutral class.
  - Figures: `03_calibration.png` (reliability diagram + confidence histogram), `03_threshold_tradeoff.png`.

## D. Comparative analysis
- 29 Nov:
  - **LR and Linear SVM are effectively tied**: test macro-F1 0.9217 vs 0.9219, CV 0.9210 vs 0.9218. The difference (≤0.0008) is smaller than the CV standard deviation (~0.0014–0.0020), so it isn't meaningful. NB is clearly behind (0.8730).
  - The notebook auto-selects the best CV score (Linear SVM), chosen on CV not test so the test score stays unbiased.
  - **Over/underfitting** (macro-F1, train folds vs validation folds vs test):
    - LR: 0.9562 / 0.9210 / 0.9217, gap 0.035.
    - SVM: **0.9896** / 0.9218 / 0.9219, gap **0.068**. Fits the training data almost perfectly, the most overfit of the three, but validation still slightly better, so it's not hurting.
    - NB: 0.8968 / 0.8769 / 0.8730, gap 0.020. Least overfit but underfits: the simple independence assumption limits it.
  - Strong regularisation underfits: LR C=0.1 → 0.8260 train / 0.8186 val; SVM C=0.01 → 0.8298 / 0.8214 (both low and close together).
  - CV vs test differences are tiny (−0.0007 to +0.0039), so the CV estimates were reliable and the test set behaves like the training data.
  - Speed: mean fit time NB 1.3 s, LR 5.6 s, SVM 6.4 s (per fold, best setting).
  - Practical trade-off for the app: LR gives real probabilities (useful for showing confidence) and its weights are directly interpretable. SVM only gives a decision score.
- 29 Nov, **update after the final LR re-run (`tol=1e-6`)**. These replace the LR figures above:
  - LR vs SVM still tied: test macro-F1 0.9216 vs 0.9219, CV 0.9221 vs 0.9218 (LR now slightly ahead on CV, SVM slightly ahead on test, both differences well under the CV std of ~0.0012–0.0014). LR has the best AUC (0.9856) and best negative precision (0.9003).
  - Notebook selection (highest CV) and Ismail's choice now agree: **Logistic Regression** is deployed.
  - LR over/underfitting: train **0.9856** / CV 0.9221 / test 0.9216, gap **0.064** (was 0.035 with the under-converged solver). So LR is now nearly as overfit as SVM (gap 0.068). The earlier smaller gap came from the solver stopping early, not from LR being inherently less overfit.
  - Stronger proof of overfitting at high C: LR C=100 reaches train 0.99996 (near-perfect memorisation) but CV drops to 0.9173.
  - CV vs test for LR: −0.0005, still tiny.
  - Speed: mean fit time per fold at the best setting is now LR **17.7 s** (was 5.6 s, the extra iterations), NB 1.3 s, SVM 6.4 s. Prediction is fast for all of them, so this only affects training.

## E. Ethical analysis (ideas to develop)
- Bias: reviewers aren't representative of all customers; Amazon reviews skew positive (see the class imbalance).
- Fake or incentivised reviews could distort sentiment.
- Privacy: dataset has user IDs and profile names, which are dropped as irrelevant and not shown in the app.
- Transparency: show the model's confidence, and make it clear predictions can be wrong.
- Label noise: some reviews' star ratings contradict their text, so the model learns from imperfect labels; ~4% of test reviews are misclassified, and some "errors" are actually the label being wrong.
- Error costs differ: NB flags many positive reviews as negative (4,509 false alarms) while LR/SVM miss ~16% of negative reviews. Which matters more depends on how the business uses it.
- Responsible use: sentiment scores shouldn't be the only basis for business decisions.
- Data age: reviews end in 2012, so language and products have changed.
- Time skew: 63.9% of cleaned reviews are from 2011–2012, so the model mostly learns how people wrote in those two years.
- 30 Nov, "uncertain" band (threshold 0.75): the app admits when it isn't sure instead of forcing a label. It flags about half of its own mistakes, at the cost of not labelling 5.4% of reviews. That's a transparency and harm-reduction measure, but it's limited: 71% of genuinely mixed (3★) reviews still get a positive or negative label.
- 30 Nov, a concrete limitation example: "The flavour is nice but the texture is a bit odd. Some days I like it, some days I don't." (title "Okay I guess"), which a person would call mixed, is labelled **positive at 83%**, above the uncertain threshold. Without the title it's even **92.9% positive** (re-checked 30 Nov; the About page shows this version). The uncertain band doesn't catch every mixed review. Good for the ethics section and the About page.
- 30 Nov, the app never shows "100% confidence" (shows "over 99.9%"): presenting a model as certain would overstate what it can do.
- 30 Nov, **confidence ≠ strength of feeling** (Ismail's finding, screenshot `fig_app_result_negative_overconfident.png`): "It's fine I guess. Not great, not terrible, wouldn't rush to buy it again." came back **Negative at 99.7%** (P(positive) = 0.0030, re-checked; with the title "Meh" it's 99.98%), although a human would call it mildly negative / lukewarm. Confidence reflects how sure the model is about the *label*, not how *strong* the sentiment is: phrases like "not great" and "wouldn't buy again" are strong negative signals in the training data (the 1–2★ reviews). So a mild complaint can get a very confident "Negative". Nuance: the good calibration (ECE 0.006) was measured on 1–2★ and 4–5★ reviews only; lukewarm reviews resemble the 3★ reviews the model never trained on, so its confidence there hasn't been checked and is less trustworthy. Implications: users could read 99.7% as "very negative"; dashboards could over-count negativity for products with many lukewarm reviews. Possible mitigations: train with a neutral class (not built); explain it in the UI (**done 30 Nov**: the Analyse result card now says "Confidence is how sure the model is about the label, not how strongly the customer feels."); cover it on the About page.
- Duplicates: 30.8% of the raw data was duplicated. Left in, it would have over-weighted some reviewers and products and inflated test scores, which is a data-quality issue with ethical weight (misleading claims about accuracy).
- 30 Nov, **misleading visuals from small samples**: in the dashboard's % view, 2006 shows 100% positive from just 2 reviews, looking as solid as 2011's 91 reviews (see C. Results, screenshots `fig_app_dashboard_overview.png` vs `fig_app_dashboard_light_count.png`). A manager could draw a wrong conclusion ("2006 was our best year"). Mitigations in the app: Count toggle, review counts in the tooltip and table view, a small-sample note under the chart, and the ≥ 3 reviews rule for products. Ties in with responsible use: dashboards summarise, they can also mislead.

## F. Reflection: challenges log
- Original Kaggle link for the dataset was dead, so it was sourced from Stanford SNAP directly (the better, original source anyway).
- Raw file isn't a CSV and needed a custom parser. A few profile names contained line breaks, which broke the one-field-per-line assumption (7 lines); fixed by re-joining wrapped lines.
- Environment setup: Mac had an alpha Python build unsuitable for scikit-learn; moved to Windows PC with a stable Python and a venv. Python 3.15.2 worked; every package installed from prebuilt wheels.
- Duplicates were a much bigger problem than expected (30.8% of rows). Had to work out *why* (one review shown on every product variant) to choose the right de-duplication keys, and add a final text-only pass to stop train/test leakage.
- Deciding not to remove stop words: the usual NLP "remove stop words" step would have deleted negations like *not*, which matter for sentiment.
- 29 Nov, **memory limits during tuning** (16 GB PC, only ~5 GB free with other apps open):
  - First attempt (all 3 models in one notebook run, 3 parallel fits, uncapped bigram vocabulary ~400k terms) was killed for running out of memory, losing everything because results were only saved at the end.
  - Measured one bigram TF-IDF fit at ~1.5 GB peak. Fixes: cap vocabulary at 100k features, float32 storage, 2 parallel fits instead of 3, cache TF-IDF fits on disk so each is computed once per fold, and **save each model's results to disk as soon as it finishes** (one model per run).
  - LR and NB then finished and saved fine. The Linear SVM run was killed for low memory again (other apps running at the same time); LR/NB checkpoints were unaffected, which showed the checkpointing was worth it. Re-run option: 1 parallel fit (`--n-jobs 1`).
- Silent under-convergence of Logistic Regression (see Parameter settings): spotted because a *less* regularised model had a *lower* training score, which shouldn't be possible. A good example of checking results for things that don't make sense rather than trusting the best score.
- Re-running SVM with 1 parallel job (after closing other apps, 7.2 GB free) worked.
- Bug found when evaluating: pandas 3 turns `None` into `NaN` in the results table, so filtering for `class_weight=None` matched nothing. Fixed by filtering on the original parameter dictionaries.
- Tuning was slower than expected (~22–26 min per model), mostly because `return_train_score=True` re-scores every fold's training data. Kept because train scores are needed for the over/underfitting analysis.
- 29 Nov: fixing the LR convergence meant re-running the whole LR grid with `tol=1e-6` (72.8 min with 1 parallel job, to stay within RAM while the PC was in use). Trade-off: ~3× slower training for a correctly converged model. It changed the conclusions slightly (LR gap bigger, LR now top on CV), which shows a hidden setting can quietly shift a comparison.
- (add modelling and evaluation challenges as they come up)
- 30 Nov: serving has to repeat the training pre-processing exactly (cleaning + summary/text join), otherwise predictions quietly get worse. The cleaning function was copied into the backend; a shared module would be cleaner but the notebook is already final.
- 30 Nov: LR's probabilities look very extreme (1.000 / 0.000 on clear examples; the mixed example got 0.311, i.e. 0.689 confidence for negative, which is above the 0.65 "uncertain" cut-off). C=10 means weak regularisation, which tends to make probabilities over-confident. To check: calibration and the uncertain threshold on the test set. **→ Checked 30 Nov: this suspicion was wrong.** The model is well calibrated (ECE 0.006), and its ≥0.99 predictions are 99.8% correct. A good lesson: measure instead of assuming.
- 30 Nov, frontend: while testing the Analyse page **the whole page went blank** after a result. The browser console showed `probabilityText is not defined`, although the file on disk was correct: the Vite dev server had missed the second of two edits saved milliseconds apart and was serving the in-between version. Fixed by re-saving the file. Lesson and fix: added an **error boundary**, so if a page ever crashes the user sees "Something went wrong, reload" instead of a white screen.
- 30 Nov: choosing the threshold on the test set would have leaked test information into a design decision (the same problem as tuning on the test set). Used out-of-fold CV predictions on the training set instead, which cost one extra 4.3-minute CV run.

## Screenshots for the report
Cropped screenshots live in `reports/screenshots/` (charts made by code are in `reports/figures/`). Add to this list whenever something is screenshot-worthy.
- `fig_cleaning_steps_table.png`: the cleaning summary table (rows after each step, 568,454 → 363,823). Section B, pre-processing.
- `fig_model_service_test.png`: terminal output of `model_service.py` loading the model and scoring three example reviews (1.000 / 0.000 / 0.311). Section B, application interface.
- `fig_api_server_log.png`: uvicorn starting the API (`Application startup complete`) and serving `/docs`. Section B, application interface.
- `fig_api_docs_page.png`: the auto-generated API docs page (v0.1.0, `/health` and `/predict` only, i.e. before login was added). Section B, application interface.
- `fig_api_endpoints_locked.png`: the full endpoint list on `/docs` (v0.4.0) with padlocks on the login-only endpoints (`/auth/me`, `/predict`, `/predict/batch`, `/dashboard/*`); `/health`, `/auth/register`, `/auth/login` are public. Section B, application interface (authentication).
- `fig_api_login_box.png`: the **Authorize** pop-up on `/docs` (OAuth2 password flow, token URL `/auth/login`). Section B, application interface (authentication).
- `fig_api_logged_in.png`: the same pop-up after logging in as `demo` (password masked). Section B, application interface (authentication).
- `fig_api_batch_upload_result.png`: `/predict/batch` response for `sample_reviews.csv`: 242 rows, 240 scored, 2 skipped; summary 179 positive / 36 negative / 25 uncertain (74.6% / 15% / 10.4%), average confidence 0.9416, plus the first per-row results. The `skipped` list with reasons is below the crop. Section B (application interface) or C (results).
- `fig_app_login_dark.png`: the login page in dark mode (sign in / create account tabs, password show/hide, "Just looking around?" demo-login box). Taken below 1024 px wide, so the left-hand pitch panel is hidden; take a wider one if the pitch is wanted. Section B, application interface (authentication, UI).
- `fig_app_analyse_page.png`: the Analyse page in dark mode at ~950 px wide (header in its compact form), with the lukewarm review typed in, word/character count and the three example buttons. Section B, application interface.
- `fig_app_result_negative_overconfident.png`: the result for "It's fine I guess. Not great, not terrible, wouldn't rush to buy it again.": **Negative, 99.7% confidence**, marker at 0.3% on the probability scale. Sections C/D/E: a limitation example (confident label on a lukewarm review), see E. Ethical analysis.
- `fig_app_upload_page.png`: the Upload page in dark mode with `sample_reviews.csv` (129 KB) chosen and ready, the "Analyse file" button, the "What the file needs" panel (text required; summary, product_id, date optional) and the "Sample file" button. Section B, application interface.
- `fig_app_upload_results.png`: results of the clean sample upload (dark): 240 reviews scored, 242 rows, 2 skipped, average confidence 94.2%; stacked bar 74.6% / 15.0% / 10.4% (179 / 36 / 25); "2 rows need attention" (row 242 text is empty, row 243 too short); filter tabs and the first rows of the table. Sections B (interface, business rules) and C (results).
- `fig_app_dashboard_overview.png`: dashboard (dark, ~950 px so the "Split" tile is hidden) filtered to the clean upload: tiles 240 reviews, 94.2% average confidence, 74.6 / 15.0 / 10.4%; "Sentiment over time" by year in % view (2006–2012, 7 years). Sections B/C. Pair with the next one for the small-sample point.
- `fig_app_dashboard_light_count.png`: the same in light mode with the **Count** view: the real volume per year (2011 = 91 reviews towers over 2006 = 2). Use next to the % view to show how % bars can mislead with small samples (see C. Results).
- `fig_app_dashboard_products_uploads.png`: Products table (8 products × 30 reviews, split bars, % negative from 30.0% for B000YSS7EO down to 0.0%) and the Uploads card (one upload, 240 scored, 2 skipped). Sections B/C.
- `fig_app_dashboard_latest_predictions.png`: the 10 latest predictions (all from the upload): product, label badge, confidence (e.g. >99.9%, 71.3% uncertain), with the note that review text isn't stored; footer disclaimer visible. Sections B and E (privacy, transparency).
- **Still worth taking** (updated 30 Nov; the skipped rows and the dashboard summary are now covered by the app screenshots above):
  - **Recommended**: the Analyse page with the **"Lukewarm" example → Uncertain** result (shows the explanation and the shaded uncertain zone, the counterpart to the over-confident negative one). Note: analysing a single review adds it to the demo dashboard as a "2026" bar, so do it after the dashboard screenshots (already done) or reset afterwards.
  - Optional: the login page at ≥ 1024 px wide so the pitch panel shows; a `/predict` call that gets 401 without logging in; the `predictions` table showing there's no text column; the Uncertain filter with "least confident first"; an upload error message; the Month + Count view with a tooltip; a phone-width view; the About page (step 6).
- Report figures from notebook 03 (not screenshots, in `reports/figures/`): `03_calibration.png`, `03_threshold_tradeoff.png`.

## AI use log (for the AI declaration in the report)
- Claude (claude.ai chat): reading and summarising the brief, choosing the project and dataset, planning, setup help.
- Claude Code: setting up the environment, writing the parsing script, and (ongoing) notebook and app code.
- 29 Nov, Claude Code: explored the data for quality issues, wrote and ran the cleaning notebook (`01_data_cleaning.ipynb`) including the charts.
- 29 Nov, Claude Code: wrote `src/modelling.py` and `02_modelling.ipynb` (grid search, CV, evaluation, charts), diagnosed and worked around the out-of-memory crashes, fixed the pandas `None`/`NaN` bug.
- 29 Nov, Claude Code: extended the LR grid to C=100, spotted and diagnosed the silent lbfgs under-convergence (one-fold test script), re-ran LR with `tol=1e-6`, and added the final comparison table to the notebook.
- 30 Nov, Claude Code: planned the FastAPI backend with Ismail (endpoints, auth, business rules; decisions were Ismail's), installed the packages, wrote `backend/app/model_service.py`, then `rules.py`, `schemas.py` and `main.py` (/health, /predict), and tested them with FastAPI's test client. Step 3: wrote the authentication (`config.py`, `db.py`, `auth.py`, register/login endpoints, `.env` handling, README) and the security tests; Ismail asked for the secret key to be kept in `.env`. Step 4: wrote the prediction log, `batch.py` and `/predict/batch`, and the tests. Also restored REPORT_NOTES.md from Claude Code's file history after an older copy was accidentally saved over it during a claude.ai chat edit.
- 30 Nov, Claude Code: wrote and ran `notebooks/03_threshold_calibration.ipynb` (calibration, threshold sweep on out-of-fold predictions, 3★ check, charts) and suggested 0.75; Ismail made the decision. Then wrote the dashboard endpoints, CORS setup, `src/make_sample_csv.py` and the tests. Planned the React frontend with Ismail (pages, tools; decisions were Ismail's) and added the review-date column + trend grouping to the backend. Set up the `frontend/` project. Frontend step 2: design tokens, `api.js`, auth context, app layout, login/register page, and screenshot checks of the layout (light/dark/phone). Fixed the header wrapping at ~950 px (spotted by Ismail). Frontend step 3: Analyse page, probability scale, error boundary; diagnosed the blank-page dev-server glitch. Added the "confidence ≠ strength" line to the result card after Ismail's finding. Frontend step 4: Upload page + sample-file endpoint, tested with simulated drag-and-drop. Frontend step 5: Dashboard page + trend chart, ran the palette validator and fixed the dark-mode colours, wrote `backend/reset_demo.py` and reset the demo account. Frontend step 6: About the model page (all figures checked against the result files). Wrote `make_submission.py` (allowlist ZIP builder with checks), the top-level README, and ran the fresh-install test from the ZIP.
- (add anything else AI was used for)
