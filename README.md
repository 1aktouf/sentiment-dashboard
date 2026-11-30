# Sentiment Dashboard

**CMP-X316 AI Implementation and Impact in Software Engineering, Coursework 2** (University of Roehampton)
Project option 8: E-Commerce Sentiment Analytics Dashboard.

A web app that reads customer reviews and labels them **positive**, **negative** or **uncertain**, for a single
review or a whole CSV file, and shows the results on a dashboard per product and over time. The model is a
TF-IDF + Logistic Regression classifier trained on 291,058 real Amazon food reviews (96.0% accuracy on 72,765
held-out reviews). Three models were compared; see the report and `notebooks/02_modelling.ipynb`.

The report (PDF) is in this folder.

---

## Run the app

You need **Python 3.12 or newer** and **Node.js 22.22 or newer** (check with `python --version` and
`node --version`). Tested from a clean copy on Python 3.12, 3.13 and 3.15, and Node.js 22.23 and 26.13, all on
Windows 11. These minimums come from the libraries: numpy and scipy need Python 3.12+, React Router needs
Node.js 22.22+. Use two terminals, both opened in this folder.

### 1. Backend (API), first terminal

Windows (PowerShell):
```
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn backend.app.main:app
```

macOS / Linux:
```
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn backend.app.main:app
```

Wait for `Application startup complete`. The API runs at http://127.0.0.1:8000 (interactive docs at
http://127.0.0.1:8000/docs). A warning about `JWT_SECRET_KEY` is expected: without a `backend/.env` the server
makes a temporary secret key. To set a permanent one, copy `backend/.env.example` to `backend/.env` and follow
the instructions inside.

### 2. Frontend (web app), second terminal

```
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**.

### 3. Sign in

| Username | Password |
|---|---|
| `demo` | `demo-password` |

(or click **Fill in demo login**, or create your own account). To see the dashboard with data, go to
**Upload**, click **Sample file** to download `sample_reviews.csv`, then drop it back in and click **Analyse file**.

---

## What's in this folder

| Path | What it is |
|---|---|
| `src/parse_reviews.py` | Parses the raw dataset (`key: value` text blocks) into a table |
| `notebooks/01_data_cleaning.ipynb` | Data preparation: types, missing/inconsistent values, duplicates, text cleaning, labels, charts |
| `src/modelling.py` | Train/test split, pipelines, parameter grids, cross-validated tuning (run one model at a time) |
| `notebooks/02_modelling.ipynb` | Evaluation and comparison of the 3 models: metrics, confusion matrices, ROC/AUC, over/underfitting |
| `notebooks/03_threshold_calibration.ipynb` | Calibration check and choice of the 0.75 "uncertain" threshold |
| `src/export_clean_csv.py` | Exports the cleaned dataset as `reviews_clean.csv.gz` for sharing |
| `src/make_sample_csv.py` | Builds the demo upload file from reviews the model never trained on |
| `models/logistic_regression.joblib` | The trained model the app uses |
| `reports/` | Result tables (CSV/Markdown) and the charts the notebooks produce |
| `backend/` | FastAPI app: model loading, login (Argon2 + JWT), business rules, predictions, dashboard API. See `backend/README.md` |
| `frontend/` | React (Vite) web app: login, analyse, upload, dashboard, about the model. See `frontend/README.md` |
| `requirements.txt` | Exact Python package versions |

The notebooks are saved with their outputs, so results can be read without running anything.

## Dataset

- **Original dataset**: Amazon Fine Food Reviews, Stanford SNAP: https://snap.stanford.edu/data/web-FineFoods.html
  (568,454 reviews, October 1999 to October 2012). J. McAuley and J. Leskovec, *From amateurs to connoisseurs:
  modeling the evolution of user expertise through online reviews*, WWW 2013.
- **Processed dataset**: `reviews_clean.csv.gz` (59.3 MB): https://drive.google.com/file/d/1BJd07kMJEbIJxfHCu17LV3ZKW55kEI6T/view?usp=sharing
  363,823 cleaned, de-duplicated reviews with sentiment labels (3★ reviews removed). Columns: `product_id`,
  `score` (1–5), `date`, `helpful_yes`, `helpful_total`, `text_clean`, `summary_clean`, `label` (0 = negative,
  1 = positive), `sentiment`. Produced by `notebooks/01_data_cleaning.ipynb`, exported with `src/export_clean_csv.py`.

Neither file is included in this folder (they're too large). The app doesn't need them. To re-run the
data preparation and modelling:

1. Download `finefoods.txt.gz` from the link above into `data/raw/`.
2. Run `python src/parse_reviews.py` (writes `data/processed/reviews_parsed.pkl`).
3. Run `notebooks/01_data_cleaning.ipynb` (writes `data/processed/reviews_clean.pkl`).
4. Tune each model with `python src/modelling.py "Logistic Regression"` (also `"Naive Bayes"`, `"Linear SVM"`;
   add `--n-jobs 1` on machines with little free memory), then run `notebooks/02_modelling.ipynb` and `03`.

Use the Python inside `.venv` for these commands (`.venv\Scripts\python.exe` on Windows).
