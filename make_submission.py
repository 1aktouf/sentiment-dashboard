"""Build the Moodle submission ZIP from an ALLOWLIST of files. Nothing in the project is moved or deleted.

Only files matching INCLUDE go in; anything matching NEVER is refused even if an INCLUDE pattern
would match it (a safety net). After building, the ZIP is checked: no forbidden files, all required
files present, notebooks still have their outputs, and the real secret key from backend/.env
doesn't appear anywhere.

Usage (from the project folder):
    .venv\\Scripts\\python.exe make_submission.py --dry-run   list what would go in, build nothing
    .venv\\Scripts\\python.exe make_submission.py --draft     build even though the report/README is missing
    .venv\\Scripts\\python.exe make_submission.py             build the final ZIP (needs the report PDF)
"""

import argparse
import fnmatch
import json
import py_compile
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / "submission"
ZIP_NAME = "CMP-X316_CW2_sentiment_dashboard.zip"
TOP_FOLDER = "sentiment-dashboard"  # everything sits inside this folder in the ZIP

# ---- What goes in (glob patterns relative to the project folder) ----
INCLUDE = [
    # The report and the project README
    "*.pdf", "report/*.pdf",
    "README.md",
    "requirements.txt",
    # Data preparation and modelling code
    "src/*.py",
    "notebooks/*.ipynb",
    # The trained model the app serves (NB and SVM aren't needed to run anything)
    "models/logistic_regression.joblib",
    # Outputs the notebooks produce: result tables and charts
    "reports/*.csv", "reports/*.md",
    "reports/figures/*.png",
    # Backend (FastAPI)
    "backend/README.md", "backend/.env.example", "backend/sample_reviews.csv", "backend/reset_demo.py",
    "backend/app/*.py",
    # Frontend (React + Vite); node_modules is recreated with `npm install`
    "frontend/README.md", "frontend/index.html", "frontend/package.json", "frontend/package-lock.json",
    "frontend/vite.config.js", "frontend/.oxlintrc.json",
    "frontend/public/*",
    "frontend/src/*", "frontend/src/**/*",
]

# ---- Never allowed in, whatever INCLUDE says ----
NEVER = [
    ".venv/*", "*/node_modules/*", "node_modules/*", "*__pycache__*", "*.pyc", "*.ipynb_checkpoints*",
    "data/*",                      # raw + processed dataset (link to the source instead)
    "backend/.env", "*/.env", ".env",
    "*.db", "*.sqlite",            # local database with accounts
    "frontend/dist/*", "submission/*",
    "CLAUDE.md", "REPORT_NOTES.md",
    "make_submission.py",          # this tool itself
    "reports/cv_checkpoints/*", "reports/screenshots/*",
    "*.gitignore",
]

# ---- Must be in the final ZIP ----
REQUIRED = [
    "README.md", "requirements.txt",
    "src/parse_reviews.py", "src/modelling.py",
    "notebooks/01_data_cleaning.ipynb", "notebooks/02_modelling.ipynb", "notebooks/03_threshold_calibration.ipynb",
    "models/logistic_regression.joblib",
    "backend/app/main.py", "backend/.env.example", "backend/README.md",
    "frontend/package.json", "frontend/package-lock.json", "frontend/src/main.jsx",
]


def matches(rel: str, patterns) -> bool:
    return any(fnmatch.fnmatch(rel, p) for p in patterns)


def collect() -> list[Path]:
    files = []
    for path in ROOT.rglob("*"):
        if not path.is_file():
            continue
        rel = path.relative_to(ROOT).as_posix()
        # skip the big folders early (fast), then apply the allowlist and the safety net
        if rel.startswith((".venv/", "frontend/node_modules/", "data/")):
            continue
        if matches(rel, INCLUDE) and not matches(rel, NEVER):
            files.append(path)
    return sorted(files)


def size(n: int) -> str:
    return f"{n / 1024:,.0f} KB" if n < 1024 * 1024 else f"{n / 1024 / 1024:,.1f} MB"


def read_secret() -> str | None:
    env = ROOT / "backend" / ".env"
    if not env.exists():
        return None
    for line in env.read_text(encoding="utf-8").splitlines():
        if line.startswith("JWT_SECRET_KEY="):
            value = line.split("=", 1)[1].strip()
            return value if len(value) >= 16 and value != "change-me" else None
    return None


def check(files: list[Path], draft: bool) -> list[str]:
    """Return a list of problems (empty = all good)."""
    problems = []
    rels = {f.relative_to(ROOT).as_posix() for f in files}

    for r in REQUIRED:
        if r not in rels and not (draft and r == "README.md"):
            problems.append(f"missing required file: {r}")
    if not any(r.endswith(".pdf") for r in rels) and not draft:
        problems.append("no report PDF found (put it in the project folder, or use --draft)")
    for r in rels:
        if matches(r, NEVER):
            problems.append(f"forbidden file included: {r}")

    # Notebooks should be submitted with their outputs (results visible without re-running)
    for f in files:
        if f.suffix == ".ipynb":
            nb = json.loads(f.read_text(encoding="utf-8"))
            code = [c for c in nb["cells"] if c["cell_type"] == "code"]
            empty = sum(1 for c in code if not c.get("outputs"))
            if code and empty == len(code):
                problems.append(f"{f.name} has no outputs (run it before submitting)")

    # Python files must at least compile
    for f in files:
        if f.suffix == ".py":
            try:
                py_compile.compile(str(f), cfile=str(Path(tempfile.gettempdir()) / "submission_check.pyc"), doraise=True)
            except py_compile.PyCompileError as e:
                problems.append(f"syntax error in {f.relative_to(ROOT)}: {e.msg}")

    # The real secret key must not leak into any submitted text file
    secret = read_secret()
    if secret:
        for f in files:
            if f.suffix in (".py", ".js", ".jsx", ".json", ".md", ".txt", ".csv", ".html", ".ipynb", ".example", ".css"):
                if secret in f.read_text(encoding="utf-8", errors="ignore"):
                    problems.append(f"SECRET KEY found in {f.relative_to(ROOT)}")
    return problems


def main():
    parser = argparse.ArgumentParser(description="Build the submission ZIP from an allowlist.")
    parser.add_argument("--dry-run", action="store_true", help="only list what would be included")
    parser.add_argument("--draft", action="store_true", help="allow a missing report PDF / README (for testing)")
    args = parser.parse_args()

    files = collect()
    total = sum(f.stat().st_size for f in files)

    # Summary by folder
    groups = {}
    for f in files:
        rel = f.relative_to(ROOT).as_posix()
        top = rel.split("/")[0] if "/" in rel else "(project folder)"
        groups.setdefault(top, []).append(f)
    print(f"Files to include: {len(files)}, {size(total)} before compression\n")
    for top, fs in sorted(groups.items()):
        print(f"  {top:<18} {len(fs):>3} files  {size(sum(f.stat().st_size for f in fs)):>9}")
        if args.dry_run:
            for f in fs:
                print(f"      {f.relative_to(ROOT).as_posix()}")

    problems = check(files, args.draft)
    print()
    if problems:
        print("Problems:")
        for p in problems:
            print(f"  - {p}")
    else:
        print("Checks passed: required files present, nothing forbidden, notebooks have outputs, "
              "Python compiles, no secret key in any file.")

    if args.dry_run:
        print("\nDry run: no ZIP built.")
        return
    if problems:
        print("\nNot building the ZIP until these are fixed.")
        sys.exit(1)

    OUT_DIR.mkdir(exist_ok=True)
    out = OUT_DIR / (ZIP_NAME.replace(".zip", "_DRAFT.zip") if args.draft else ZIP_NAME)
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in files:
            z.write(f, f"{TOP_FOLDER}/{f.relative_to(ROOT).as_posix()}")

    # Re-open the finished ZIP and check it again, from what's actually inside
    with zipfile.ZipFile(out) as z:
        bad = z.testzip()
        names = [n.split("/", 1)[1] for n in z.namelist()]
    leaked = [n for n in names if matches(n, NEVER)]
    if bad or leaked:
        print(f"\nZIP check FAILED: corrupt entry {bad!r} / forbidden {leaked}")
        sys.exit(1)
    print(f"\nBuilt {out.relative_to(ROOT)}: {len(names)} files, {size(out.stat().st_size)} (verified).")


if __name__ == "__main__":
    main()
