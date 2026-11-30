"""Shared modelling code: data split, pipelines, parameter grids and checkpointed tuning.

Each model is tuned separately and its results are saved to disk as soon as it finishes,
so a crash part-way through only loses the model that was running.

Usage (from the project folder), one model per run:
    .venv\\Scripts\\python.exe src\\modelling.py "Logistic Regression"
    .venv\\Scripts\\python.exe src\\modelling.py "Naive Bayes"
    .venv\\Scripts\\python.exe src\\modelling.py "Linear SVM"
Models that already have a saved checkpoint are skipped (use --force to re-run).

The notebook 02_modelling.ipynb imports this module and loads the checkpoints for evaluation.
"""

import argparse
import shutil
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, make_scorer
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CLEAN_PATH = PROJECT_ROOT / "data" / "processed" / "reviews_clean.pkl"
MODEL_DIR = PROJECT_ROOT / "models"
CHECKPOINT_DIR = PROJECT_ROOT / "reports" / "cv_checkpoints"
CACHE_DIR = Path(tempfile.gettempdir()) / "sentiment_tfidf_cache"

RANDOM_STATE = 42     # fixed so the split and folds are reproducible
N_JOBS = 2            # parallel fits; each bigram TF-IDF fit peaks at ~1.5 GB of RAM
MAX_FEATURES = 100_000  # cap on vocabulary size (only binds for word pairs; single words are ~31k)
TEST_SIZE = 0.2
N_FOLDS = 5

NGRAMS = [(1, 1), (1, 2)]
MODEL_NAMES = ["Logistic Regression", "Naive Bayes", "Linear SVM"]


def load_split():
    """Load cleaned data, build model input (summary + text), stratified 80/20 split."""
    df = pd.read_pickle(CLEAN_PATH)
    X = (df["summary_clean"] + " . " + df["text_clean"]).to_numpy()
    y = df["label"].to_numpy()
    return train_test_split(X, y, test_size=TEST_SIZE, stratify=y, random_state=RANDOM_STATE)


def make_pipeline(clf, cache=True):
    """TF-IDF features followed by a classifier.

    With cache=True the fitted TF-IDF step is cached on disk, so each vectoriser setting is
    fitted once per fold and reused for every classifier setting (same results, much faster).
    """
    return Pipeline([
        ("tfidf", TfidfVectorizer(min_df=5, sublinear_tf=True, max_features=MAX_FEATURES,
                                  dtype=np.float32)),
        ("clf", clf),
    ], memory=str(CACHE_DIR) if cache else None)


def model_specs():
    """Pipeline and parameter grid for each model."""
    return {
        "Logistic Regression": (
            # tol=1e-6: with the default tol=1e-4 the lbfgs solver stops early without a warning
            # (e.g. 43 instead of ~260 iterations at C=10), which acts as hidden extra regularisation.
            make_pipeline(LogisticRegression(tol=1e-6, max_iter=3000, random_state=RANDOM_STATE)),
            {"tfidf__ngram_range": NGRAMS, "clf__C": [0.1, 1, 10, 100], "clf__class_weight": [None, "balanced"]},
        ),
        "Naive Bayes": (
            make_pipeline(MultinomialNB()),
            {"tfidf__ngram_range": NGRAMS, "clf__alpha": [0.01, 0.1, 1.0], "clf__fit_prior": [True, False]},
        ),
        "Linear SVM": (
            make_pipeline(LinearSVC(max_iter=5000, random_state=RANDOM_STATE)),
            {"tfidf__ngram_range": NGRAMS, "clf__C": [0.01, 0.1, 1], "clf__class_weight": [None, "balanced"]},
        ),
    }


CV = StratifiedKFold(n_splits=N_FOLDS, shuffle=True, random_state=RANDOM_STATE)
SCORING = {
    "f1_macro": "f1_macro",
    "accuracy": "accuracy",
    "f1_negative": make_scorer(f1_score, pos_label=0),  # F1 for the negative (minority) class
    "roc_auc": "roc_auc",
}


@dataclass
class TunedModel:
    """What we keep from a finished GridSearchCV (same attribute names as GridSearchCV)."""
    name: str
    best_estimator_: Pipeline
    best_params_: dict
    best_index_: int
    best_score_: float
    cv_results_: dict
    tuning_minutes: float


def slug(name):
    return name.lower().replace(" ", "_")


def checkpoint_path(name):
    return CHECKPOINT_DIR / f"{slug(name)}.joblib"


def tune(name, X_train, y_train, force=False, verbose=1, n_jobs=None):
    """Grid search one model with stratified k-fold CV and save the result straight away."""
    path = checkpoint_path(name)
    if path.exists() and not force:
        print(f"{name}: checkpoint found, loading {path.relative_to(PROJECT_ROOT)}")
        return joblib.load(path)

    pipe, grid = model_specs()[name]
    n = int(np.prod([len(v) for v in grid.values()]))
    print(f"{name}: {n} parameter combinations × {N_FOLDS} folds = {n * N_FOLDS} fits", flush=True)

    start = time.time()
    search = GridSearchCV(pipe, grid, scoring=SCORING, refit="f1_macro", cv=CV,
                          n_jobs=n_jobs or N_JOBS, return_train_score=True, verbose=verbose)
    search.fit(X_train, y_train)
    minutes = (time.time() - start) / 60

    best = search.best_estimator_
    best.set_params(memory=None)  # don't tie the saved model to the temporary cache folder
    result = TunedModel(name, best, search.best_params_, int(search.best_index_),
                        float(search.best_score_), search.cv_results_, minutes)

    CHECKPOINT_DIR.mkdir(parents=True, exist_ok=True)
    MODEL_DIR.mkdir(exist_ok=True)
    joblib.dump(result, path, compress=3)
    joblib.dump(best, MODEL_DIR / f"{slug(name)}.joblib", compress=3)
    print(f"{name}: done in {minutes:.1f} min. Best CV macro-F1 = {search.best_score_:.4f} "
          f"with {search.best_params_}. Saved to {path.relative_to(PROJECT_ROOT)}", flush=True)
    return result


def clear_cache():
    shutil.rmtree(CACHE_DIR, ignore_errors=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("model", choices=MODEL_NAMES)
    parser.add_argument("--force", action="store_true", help="re-run even if a checkpoint exists")
    parser.add_argument("--clear-cache", action="store_true", help="delete the TF-IDF cache afterwards")
    parser.add_argument("--n-jobs", type=int, default=None,
                        help=f"parallel fits (default {N_JOBS}; use 1 if memory is tight)")
    args = parser.parse_args()

    # Use the importable module (not __main__) so saved checkpoints can be loaded from the notebook
    import modelling

    X_train, X_test, y_train, y_test = modelling.load_split()
    modelling.tune(args.model, X_train, y_train, force=args.force, n_jobs=args.n_jobs)
    if args.clear_cache:
        modelling.clear_cache()
