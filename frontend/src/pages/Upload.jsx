import { ArrowRight, ChevronDown, Download, FileSpreadsheet, FileUp, TriangleAlert, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { SAMPLE_CSV_URL, api } from '../api.js'
import SentimentBadge from '../components/SentimentBadge.jsx'
import { Alert, Button, Card, PageHeader } from '../components/ui.jsx'
import { SENTIMENT, confidenceText } from '../sentiment.js'
import { cx } from '../utils.js'

// Same limit as the backend (backend/app/rules.py); checked here too so a big file isn't sent for nothing
const MAX_BYTES = 2 * 1024 * 1024
const PAGE_SIZE = 50

const formatBytes = (n) =>
  n < 1024 ? `${n} bytes` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`

export default function Upload() {
  const [file, setFile] = useState(null)
  const [fileError, setFileError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)

  const choose = (f) => {
    setError(null)
    setResult(null)
    if (!f) return
    if (!f.name.toLowerCase().endsWith('.csv')) {
      setFile(null)
      setFileError(`“${f.name}” isn't a CSV file. In Excel, use File → Save As → CSV UTF-8.`)
    } else if (f.size > MAX_BYTES) {
      setFile(null)
      setFileError(`“${f.name}” is ${formatBytes(f.size)}. The limit is 2 MB (about 5,000 reviews).`)
    } else {
      setFile(f)
      setFileError(null)
    }
  }

  const submit = async () => {
    if (!file || busy) return
    setBusy(true)
    setError(null)
    try {
      setResult(await api.predictBatch(file))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    setFile(null)
    setResult(null)
    setError(null)
    setFileError(null)
  }

  return (
    <>
      <PageHeader
        title="Upload reviews"
        description="Score a whole spreadsheet of reviews at once. Results go straight into your dashboard."
        actions={
          <a href={SAMPLE_CSV_URL} download
             className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-ink shadow-card hover:bg-surface-2 transition">
            <Download className="size-4" aria-hidden /> Sample file
          </a>
        }
      />

      {!result && (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-7 space-y-4">
            <DropZone file={file} onChoose={choose} onClear={reset} disabled={busy} />
            {fileError && <Alert tone="error">{fileError}</Alert>}
            {error && <Alert tone="error">{error}</Alert>}
            <Button size="lg" onClick={submit} disabled={!file} loading={busy}>
              {busy ? 'Scoring reviews…' : 'Analyse file'}
            </Button>
          </div>
          <FormatHelp className="lg:col-span-5" />
        </div>
      )}

      {result && <Results result={result} onAnother={reset} />}
    </>
  )
}

function DropZone({ file, onChoose, onClear, disabled }) {
  const input = useRef(null)
  const [over, setOver] = useState(false)

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) onChoose(e.dataTransfer.files[0]) }}
      className={cx(
        'relative rounded-xl border-2 border-dashed bg-surface transition',
        over ? 'border-focus bg-pos-soft/40' : 'border-line-strong',
      )}
    >
      <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1}
             onChange={(e) => { onChoose(e.target.files[0]); e.target.value = '' }} />

      {file ? (
        <div className="flex items-center gap-4 p-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-surface-2 text-ink">
            <FileSpreadsheet className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-ink">{file.name}</p>
            <p className="text-sm text-ink-3">{formatBytes(file.size)} · ready to analyse</p>
          </div>
          {!disabled && (
            <button type="button" onClick={onClear} aria-label="Remove file"
                    className="grid size-9 place-items-center rounded-lg text-ink-3 hover:text-ink hover:bg-surface-2 cursor-pointer">
              <X className="size-4" />
            </button>
          )}
        </div>
      ) : (
        <button type="button" onClick={() => input.current?.click()} disabled={disabled}
                className="flex w-full flex-col items-center px-6 py-14 text-center cursor-pointer rounded-xl">
          <span className="grid size-12 place-items-center rounded-xl bg-surface-2 text-ink">
            <FileUp className="size-6" aria-hidden />
          </span>
          <span className="mt-4 font-medium text-ink">Drop a CSV file here, or click to choose</span>
          <span className="mt-1 text-sm text-ink-3">Up to 2 MB · about 5,000 reviews</span>
        </button>
      )}
    </div>
  )
}

function FormatHelp({ className }) {
  const cols = [
    ['text', 'Required', 'The review itself (at least 3 words)'],
    ['summary', 'Optional', 'The review title'],
    ['product_id', 'Optional', 'Groups results by product on the dashboard'],
    ['date', 'Optional', 'When it was written: 2011-04-27 or 27/04/2011'],
  ]
  return (
    <Card className={cx('p-5', className)}>
      <h2 className="text-sm font-medium text-ink">What the file needs</h2>
      <p className="mt-1 text-sm text-ink-2">A CSV with a header row. Column names aren’t case-sensitive, and other columns are ignored.</p>
      <dl className="mt-4 divide-y divide-line">
        {cols.map(([name, req, desc]) => (
          <div key={name} className="flex gap-3 py-2.5">
            <dt className="w-24 shrink-0">
              <code className="font-mono text-[13px] text-ink">{name}</code>
              <span className={cx('block text-[11px]', req === 'Required' ? 'text-ink-2 font-medium' : 'text-ink-3')}>{req}</span>
            </dt>
            <dd className="text-sm text-ink-2">{desc}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[13px] text-ink-3">
        Not sure? Download the sample file: 240 real reviews of 8 products, plus two broken rows to show what happens to them.
      </p>
    </Card>
  )
}

function Results({ result, onAnother }) {
  const { summary } = result
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('row')
  const [shown, setShown] = useState(PAGE_SIZE)

  const rows = useMemo(() => {
    const list = filter === 'all' ? result.results : result.results.filter((r) => r.sentiment === filter)
    const sorted = [...list]
    if (sort === 'least') sorted.sort((a, b) => a.confidence - b.confidence)
    if (sort === 'most') sorted.sort((a, b) => b.confidence - a.confidence)
    return sorted
  }, [result, filter, sort])

  const counts = { all: result.rows_scored, ...(summary ?? { positive: 0, negative: 0, uncertain: 0 }) }
  const issues = [...result.skipped.map((s) => ({ ...s, kind: 'Skipped' })), ...result.warnings.map((w) => ({ ...w, kind: 'Warning' }))]
    .sort((a, b) => a.row - b.row)

  return (
    <div className="space-y-6">
      {/* ---- Summary ---- */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm text-ink-2">
              <FileSpreadsheet className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{result.filename}</span>
            </p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-ink tabular">
              {result.rows_scored.toLocaleString()} reviews scored
            </p>
            <p className="mt-0.5 text-sm text-ink-3 tabular">
              {result.rows_total.toLocaleString()} rows in the file
              {result.rows_skipped > 0 && ` · ${result.rows_skipped} skipped`}
              {result.warnings.length > 0 && ` · ${result.warnings.length} with warnings`}
              {summary && ` · average confidence ${confidenceText(summary.avg_confidence)}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onAnother}>Upload another</Button>
            {summary && (
              <Link to={`/dashboard?batch=${result.batch_id}`}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink shadow-card hover:opacity-90 transition">
                View on dashboard <ArrowRight className="size-4" aria-hidden />
              </Link>
            )}
          </div>
        </div>

        {summary ? (
          <>
            <div className="mt-6 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
              {['positive', 'negative', 'uncertain'].map((k) => summary[k] > 0 && (
                <div key={k} className={SENTIMENT[k].bg} style={{ width: `${summary[`pct_${k}`]}%` }} />
              ))}
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-4">
              {['positive', 'negative', 'uncertain'].map((k) => (
                <div key={k}>
                  <dt className="flex items-center gap-1.5 text-sm text-ink-2">
                    <span className={`size-2 rounded-full ${SENTIMENT[k].bg}`} aria-hidden />
                    {SENTIMENT[k].label}
                  </dt>
                  <dd className="mt-0.5 text-xl font-semibold text-ink tabular">
                    {summary[`pct_${k}`].toFixed(1)}%
                    <span className="ml-1.5 text-sm font-normal text-ink-3">{summary[k].toLocaleString()}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <Alert tone="error" className="mt-5">No rows could be scored. See the reasons below.</Alert>
        )}
      </Card>

      {/* ---- Skipped rows and warnings ---- */}
      {issues.length > 0 && <Issues issues={issues} />}

      {/* ---- Per-review table ---- */}
      {result.results.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
            <div role="tablist" aria-label="Filter by sentiment" className="flex flex-wrap gap-1">
              {['all', 'positive', 'negative', 'uncertain'].map((k) => (
                <button key={k} role="tab" type="button" aria-selected={filter === k}
                        onClick={() => { setFilter(k); setShown(PAGE_SIZE) }}
                        className={cx(
                          'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition cursor-pointer',
                          filter === k ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:text-ink',
                        )}>
                  {k !== 'all' && <span className={`size-2 rounded-full ${SENTIMENT[k].bg}`} aria-hidden />}
                  {k === 'all' ? 'All' : SENTIMENT[k].label}
                  <span className="text-xs text-ink-3 tabular">{counts[k]}</span>
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm text-ink-2">
              Sort
              <select value={sort} onChange={(e) => setSort(e.target.value)}
                      className="h-8 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-focus/30">
                <option value="row">File order</option>
                <option value="least">Least confident first</option>
                <option value="most">Most confident first</option>
              </select>
            </label>
          </div>

          {/* Phones: a stacked list (a 6-column table doesn't fit) */}
          <ul className="divide-y divide-line sm:hidden">
            {rows.slice(0, shown).map((r) => (
              <li key={r.row} className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <SentimentBadge sentiment={r.sentiment} />
                  <span className="text-xs tabular text-ink-2">{confidenceText(r.confidence, { short: true })}</span>
                  <span className="ml-auto text-xs tabular text-ink-3">Row {r.row}</span>
                </div>
                <p className="mt-1.5 line-clamp-3 text-sm text-ink">{r.text_preview}{r.text_preview.length >= 120 && '…'}</p>
                {(r.product_id || r.review_date) && (
                  <p className="mt-1 text-xs text-ink-3">
                    {r.product_id && <span className="font-mono">{r.product_id}</span>}
                    {r.product_id && r.review_date && ' · '}
                    {r.review_date && <span className="tabular">{r.review_date}</span>}
                  </p>
                )}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-medium text-ink-3">
                  <th scope="col" className="py-2.5 pl-4 pr-2 font-medium">Row</th>
                  <th scope="col" className="hidden md:table-cell px-2 font-medium">Product</th>
                  <th scope="col" className="hidden lg:table-cell px-2 font-medium">Date</th>
                  <th scope="col" className="px-2 font-medium">Review</th>
                  <th scope="col" className="px-2 font-medium">Sentiment</th>
                  <th scope="col" className="py-2.5 pl-2 pr-4 text-right font-medium">Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.slice(0, shown).map((r) => (
                  <tr key={r.row} className="align-top hover:bg-surface-2/60">
                    <td className="py-3 pl-4 pr-2 tabular text-ink-3">{r.row}</td>
                    <td className="hidden md:table-cell px-2 py-3 font-mono text-xs text-ink-2 whitespace-nowrap">{r.product_id ?? '—'}</td>
                    <td className="hidden lg:table-cell px-2 py-3 tabular text-ink-2 whitespace-nowrap">{r.review_date ?? '—'}</td>
                    <td className="px-2 py-3 text-ink min-w-56">
                      <span className="line-clamp-2">{r.text_preview}{r.text_preview.length >= 120 && '…'}</span>
                    </td>
                    <td className="px-2 py-3"><SentimentBadge sentiment={r.sentiment} /></td>
                    <td className="py-3 pl-2 pr-4 text-right tabular text-ink-2 whitespace-nowrap">{confidenceText(r.confidence, { short: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-ink-3">
            <span className="tabular">Showing {Math.min(shown, rows.length)} of {rows.length}</span>
            {shown < rows.length && (
              <Button variant="secondary" size="sm" onClick={() => setShown((s) => s + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, rows.length - shown)} more</Button>
            )}
          </div>
        </Card>
      )}
      <p className="text-xs text-ink-3">
        The review text shown here stays in your browser. Only the results (label, confidence, product, date) are saved.
      </p>
    </div>
  )
}

function Issues({ issues }) {
  const [open, setOpen] = useState(issues.length <= 5)
  return (
    <Card className="p-4">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
              className="flex w-full items-center gap-2 text-left text-sm font-medium text-ink cursor-pointer">
        <TriangleAlert className="size-4 text-neg" aria-hidden />
        {issues.length} {issues.length === 1 ? 'row needs' : 'rows need'} attention
        <ChevronDown className={cx('ml-auto size-4 text-ink-3 transition', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ul className="mt-3 divide-y divide-line text-sm">
          {issues.map((i) => (
            <li key={`${i.kind}-${i.row}`} className="flex gap-3 py-2">
              <span className="w-16 shrink-0 tabular text-ink-3">Row {i.row}</span>
              <span className={cx('w-16 shrink-0 text-xs font-medium leading-5', i.kind === 'Skipped' ? 'text-danger' : 'text-ink-2')}>{i.kind}</span>
              <span className="text-ink-2">{i.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
