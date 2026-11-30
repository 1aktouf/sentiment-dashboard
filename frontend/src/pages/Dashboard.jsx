import { BarChart3, FileSpreadsheet, FileUp, MessageSquareText, Table2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api.js'
import SentimentBadge from '../components/SentimentBadge.jsx'
import TrendChart from '../components/TrendChart.jsx'
import { Alert, Card, PageHeader } from '../components/ui.jsx'
import { SENTIMENT, confidenceText } from '../sentiment.js'
import { cx, dateTime, periodLabel, timeAgo } from '../utils.js'

const LABELS = ['positive', 'negative', 'uncertain']
const DAY_OPTIONS = [['', 'All time'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days']]
const PERIODS = [['year', 'Year'], ['month', 'Month'], ['week', 'Week'], ['day', 'Day']]

// Filters live in the address bar (?batch=…&days=…&period=…), so "View on dashboard" from the
// Upload page can link straight to one upload, and a refresh keeps the view.
export default function Dashboard() {
  const [params, setParams] = useSearchParams()
  const batch = params.get('batch') ?? ''
  const days = params.get('days') ?? ''
  const period = params.get('period') ?? 'year'

  // The summary remembers which filters it was fetched for. While new filters are loading, the old
  // numbers stay on screen (dimmed) instead of the page jumping to a spinner.
  const filterKey = `${batch}|${days}|${period}`
  const [fetched, setFetched] = useState({ key: null, summary: null, error: null })
  const [batches, setBatches] = useState(null)
  const [recent, setRecent] = useState(null)
  const loading = fetched.key !== filterKey
  const summary = fetched.summary
  const error = loading ? null : fetched.error

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  useEffect(() => {
    let cancelled = false // ignore answers to filters the user has already changed
    api.summary({ batch_id: batch, days, period })
      .then((s) => { if (!cancelled) setFetched({ key: filterKey, summary: s, error: null }) })
      .catch((e) => { if (!cancelled) setFetched((f) => ({ key: filterKey, summary: f.summary, error: e })) })
    return () => { cancelled = true }
  }, [batch, days, period, filterKey])

  useEffect(() => {
    api.batches().then(setBatches).catch(() => setBatches([]))
    api.recent(10).then(setRecent).catch(() => setRecent([]))
  }, [])

  const activeBatch = batches?.find((b) => b.id === batch)
  const hasFilters = !!(batch || days)
  const isEmpty = summary && summary.totals.total === 0

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="How customers feel across your products and over time. Everything here comes from your own uploads and analysed reviews."
      />

      {/* ---- Filters ---- */}
      <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Segmented label="Analysed" value={days} options={DAY_OPTIONS} onChange={(v) => setFilter('days', v)} />
        <label className="flex items-center gap-2 text-sm text-ink-2">
          Upload
          <select
            value={batch}
            onChange={(e) => setFilter('batch', e.target.value)}
            className="h-9 max-w-64 rounded-lg border border-line-strong bg-surface px-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-focus/30"
          >
            <option value="">All uploads and reviews</option>
            {batches?.map((b) => (
              <option key={b.id} value={b.id}>{b.filename} · {dateTime(b.created_at)}</option>
            ))}
          </select>
        </label>
        {hasFilters && (
          <button type="button" onClick={() => setParams({ period }, { replace: true })}
                  className="inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink cursor-pointer">
            <X className="size-3.5" aria-hidden /> Clear filters
          </button>
        )}
      </div>

      {error ? (
        <Alert tone="error">
          {error.status === 404 ? 'That upload could not be found. It may belong to a different account.' : error.message}{' '}
          {error.status === 404 && (
            <button type="button" className="underline cursor-pointer" onClick={() => setFilter('batch', '')}>Show everything</button>
          )}
        </Alert>
      ) : !summary ? (
        <Skeleton />
      ) : isEmpty && !hasFilters ? (
        <EmptyDashboard />
      ) : (
        <div className={cx('space-y-6 transition-opacity', loading && 'opacity-60')}>
          {activeBatch && (
            <p className="flex items-center gap-2 text-sm text-ink-2">
              <FileSpreadsheet className="size-4" aria-hidden />
              Showing one upload: <span className="font-medium text-ink">{activeBatch.filename}</span>
              <span className="text-ink-3">({activeBatch.rows_scored} reviews, {dateTime(activeBatch.created_at)})</span>
            </p>
          )}

          {isEmpty ? (
            <Card className="p-8 text-center text-sm text-ink-2">No predictions match these filters.</Card>
          ) : (
            <>
              <KpiTiles summary={summary} />
              <TrendCard summary={summary} period={period} onPeriod={(v) => setFilter('period', v === 'year' ? '' : v)} />
            </>
          )}

          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            <ProductsCard products={summary.products} className="lg:col-span-7" />
            <UploadsCard batches={batches} active={batch} onPick={(id) => setFilter('batch', id === batch ? '' : id)} className="lg:col-span-5" />
          </div>

          <RecentCard recent={recent} />
        </div>
      )}
    </>
  )
}

function Segmented({ label, value, options, onChange }) {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-2">
      {label}
      <div role="radiogroup" aria-label={label} className="flex rounded-lg border border-line bg-surface-2 p-0.5">
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
                  className={cx(
                    'h-7 rounded-md px-2.5 text-[13px] font-medium whitespace-nowrap transition cursor-pointer',
                    value === v ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink',
                  )}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

function KpiTiles({ summary }) {
  const { totals } = summary
  return (
    // Phones: the total on its own row, then positive / negative / uncertain side by side
    <div className="grid grid-cols-3 gap-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
      <Tile label="Reviews analysed" value={totals.total.toLocaleString()}
            sub={`Average confidence ${summary.avg_confidence != null ? confidenceText(summary.avg_confidence) : '—'}`}
            className="col-span-3 md:col-span-1" />
      {LABELS.map((k) => (
        <Tile key={k} dot={SENTIMENT[k].bg} label={SENTIMENT[k].label}
              value={`${summary[`pct_${k}`].toFixed(1)}%`} sub={`${totals[k].toLocaleString()} reviews`} />
      ))}
      <Tile label="Split" className="hidden lg:block">
        <div className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {LABELS.map((k) => totals[k] > 0 && (
            <div key={k} className={SENTIMENT[k].bg} style={{ width: `${summary[`pct_${k}`]}%` }} />
          ))}
        </div>
        <p className="mt-2.5 text-xs text-ink-3">Positive · negative · uncertain</p>
      </Tile>
    </div>
  )
}

function Tile({ label, value, sub, dot, className, children }) {
  return (
    <Card className={cx('p-3 sm:p-4', className)}>
      <p className="flex items-center gap-1.5 text-sm text-ink-2">
        {dot && <span className={`size-2 shrink-0 rounded-full ${dot}`} aria-hidden />}
        {label}
      </p>
      {value && <p className="mt-1.5 text-xl sm:text-2xl font-semibold tracking-tight text-ink tabular">{value}</p>}
      {sub && <p className="mt-0.5 text-xs text-ink-3 tabular">{sub}</p>}
      {children}
    </Card>
  )
}

function TrendCard({ summary, period, onPeriod }) {
  const [mode, setMode] = useState('share') // 'share' (100% bars) | 'count'
  const [view, setView] = useState('chart') // 'chart' | 'table'
  const trend = summary.trend

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-medium text-ink">Sentiment over time</h2>
          <p className="mt-0.5 text-sm text-ink-3">By when the review was written (or when it was analysed, if the upload had no dates)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label={<span className="sr-only">Group by</span>} value={period} options={PERIODS} onChange={onPeriod} />
          <Segmented label={<span className="sr-only">Show as</span>} value={mode} options={[['share', '%'], ['count', 'Count']]} onChange={setMode} />
          <button type="button" onClick={() => setView((v) => (v === 'chart' ? 'table' : 'chart'))}
                  aria-label={view === 'chart' ? 'Show as table' : 'Show as chart'} title={view === 'chart' ? 'Show as table' : 'Show as chart'}
                  className="grid size-8 place-items-center rounded-lg border border-line text-ink-2 hover:text-ink hover:bg-surface-2 cursor-pointer">
            {view === 'chart' ? <Table2 className="size-4" /> : <BarChart3 className="size-4" />}
          </button>
        </div>
      </div>

      {/* Legend, in the same top-to-bottom order as the stacked bars */}
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
        {['positive', 'uncertain', 'negative'].map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-sm ${SENTIMENT[k].bg}`} aria-hidden />{SENTIMENT[k].label}
          </span>
        ))}
        <span className="text-ink-3">· {trend.length} {trend.length === 1 ? PERIODS.find((p) => p[0] === period)[1].toLowerCase() : `${PERIODS.find((p) => p[0] === period)[1].toLowerCase()}s`}</span>
      </div>

      <div className="mt-3">
        {view === 'chart' ? (
          <TrendChart data={trend} period={period} mode={mode} />
        ) : (
          <div className="max-h-72 overflow-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface-2 text-left text-xs text-ink-3">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Period</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Reviews</th>
                  {LABELS.map((k) => <th key={k} scope="col" className="px-3 py-2 text-right font-medium">{SENTIMENT[k].label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular">
                {trend.map((t) => (
                  <tr key={t.period}>
                    <td className="px-3 py-2 text-ink">{periodLabel(t.period, period, { long: true })}</td>
                    <td className="px-3 py-2 text-right text-ink">{t.total}</td>
                    {LABELS.map((k) => (
                      <td key={k} className="px-3 py-2 text-right text-ink-2">
                        {t[k]} <span className="text-ink-3">({Math.round((100 * t[k]) / t.total)}%)</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {mode === 'share' && trend.some((t) => t.total < 10) && (
        <p className="mt-3 text-xs text-ink-3">Periods with few reviews swing a lot in % view. Hover a bar to see how many reviews it’s based on.</p>
      )}
    </Card>
  )
}

function ProductsCard({ products, className }) {
  const [sort, setSort] = useState('volume')
  const rows = useMemo(() => {
    const list = [...products]
    if (sort === 'negative') list.sort((a, b) => b.pct_negative - a.pct_negative || b.total - a.total)
    return list
  }, [products, sort])

  return (
    <Card className={className}>
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
        <div>
          <h2 className="font-medium text-ink">Products</h2>
          <p className="mt-0.5 text-sm text-ink-3">Products with at least 3 reviews (up to 10, most reviewed)</p>
        </div>
        <Segmented label={<span className="sr-only">Sort products</span>} value={sort}
                   options={[['volume', 'Most reviewed'], ['negative', 'Most negative']]} onChange={setSort} />
      </div>
      {rows.length === 0 ? (
        <p className="px-5 pb-6 text-sm text-ink-3">
          No products to show yet. Upload a CSV with a <code className="font-mono text-[13px]">product_id</code> column to compare products.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-line text-left text-xs text-ink-3">
                <th scope="col" className="py-2 pl-5 pr-2 font-medium">Product</th>
                <th scope="col" className="px-2 text-right font-medium">Reviews</th>
                <th scope="col" className="px-2 font-medium">Split</th>
                <th scope="col" className="py-2 pl-2 pr-5 text-right font-medium">Negative</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.product_id}>
                  <td className="py-2.5 pl-5 pr-2 font-mono text-xs text-ink">{p.product_id}</td>
                  <td className="px-2 text-right tabular text-ink-2">{p.total}</td>
                  <td className="px-2">
                    <div className="flex h-2 w-28 gap-px overflow-hidden rounded-full sm:w-40"
                         title={`${p.positive} positive, ${p.negative} negative, ${p.uncertain} uncertain`}>
                      {LABELS.map((k) => p[k] > 0 && (
                        <div key={k} className={SENTIMENT[k].bg} style={{ width: `${(100 * p[k]) / p.total}%` }} />
                      ))}
                    </div>
                  </td>
                  <td className="py-2.5 pl-2 pr-5 text-right tabular text-ink">{p.pct_negative.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

function UploadsCard({ batches, active, onPick, className }) {
  const [showAll, setShowAll] = useState(false)
  const visible = showAll ? batches : batches?.slice(0, 5)
  return (
    <Card className={cx('p-5', className)}>
      <div className="flex items-center justify-between">
        <h2 className="font-medium text-ink">Uploads</h2>
        <Link to="/upload" className="text-sm text-ink-2 hover:text-ink underline-offset-4 hover:underline">New upload</Link>
      </div>
      {!batches ? (
        <p className="mt-4 text-sm text-ink-3">Loading…</p>
      ) : batches.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">No uploads yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {visible.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => onPick(b.id)} aria-pressed={b.id === active}
                      className={cx(
                        'flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition cursor-pointer',
                        b.id === active ? 'bg-surface-2' : 'hover:bg-surface-2/60',
                      )}>
                <FileSpreadsheet className="size-4 shrink-0 text-ink-3" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{b.filename}</span>
                  <span className="block text-xs text-ink-3">{dateTime(b.created_at)}</span>
                </span>
                <span className="text-right text-xs tabular text-ink-2">
                  {b.rows_scored.toLocaleString()} scored
                  {b.rows_skipped > 0 && <span className="block text-ink-3">{b.rows_skipped} skipped</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {batches?.length > 5 && (
        <button type="button" onClick={() => setShowAll((s) => !s)}
                className="mt-1 text-sm text-ink-2 hover:text-ink underline-offset-4 hover:underline cursor-pointer">
          {showAll ? 'Show fewer' : `Show all ${batches.length} uploads`}
        </button>
      )}
      {batches?.length > 0 && <p className="mt-2 text-xs text-ink-3">Click an upload to filter the dashboard to it.</p>}
    </Card>
  )
}

function RecentCard({ recent }) {
  return (
    <Card>
      <div className="p-5 pb-3">
        <h2 className="font-medium text-ink">Latest predictions</h2>
        <p className="mt-0.5 text-sm text-ink-3">The 10 most recent, from all uploads and single reviews. Review text isn’t stored, so only results appear.</p>
      </div>
      {!recent ? (
        <p className="px-5 pb-5 text-sm text-ink-3">Loading…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-line text-left text-xs text-ink-3">
                <th scope="col" className="py-2 pl-5 pr-2 font-medium">When</th>
                <th scope="col" className="hidden sm:table-cell px-2 font-medium">From</th>
                <th scope="col" className="hidden sm:table-cell px-2 font-medium">Product</th>
                <th scope="col" className="px-2 font-medium">Sentiment</th>
                <th scope="col" className="py-2 pl-2 pr-5 text-right font-medium">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {recent.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pl-5 pr-2 whitespace-nowrap text-ink-2" title={dateTime(r.created_at)}>{timeAgo(r.created_at)}</td>
                  <td className="hidden sm:table-cell px-2 text-ink-2">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      {r.source === 'batch' ? <FileUp className="size-3.5" aria-hidden /> : <MessageSquareText className="size-3.5" aria-hidden />}
                      {r.source === 'batch' ? 'Upload' : 'Single review'}
                    </span>
                  </td>
                  <td className="hidden sm:table-cell px-2 font-mono text-xs text-ink-2">{r.product_id ?? '—'}</td>
                  <td className="px-2"><SentimentBadge sentiment={r.sentiment} /></td>
                  <td className="py-2.5 pl-2 pr-5 text-right tabular text-ink-2">{confidenceText(r.confidence, { short: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

function EmptyDashboard() {
  return (
    <Card className="px-6 py-16 text-center">
      <div className="mx-auto flex w-fit gap-1.5" aria-hidden>
        {['positive', 'uncertain', 'negative'].map((k) => <span key={k} className={`size-2.5 rounded-full ${SENTIMENT[k].bg}`} />)}
      </div>
      <h2 className="mt-4 text-lg font-semibold text-ink">Nothing to show yet</h2>
      <p className="mx-auto mt-1 max-w-md text-ink-2">
        Analyse a single review or upload a CSV of reviews, and the results will appear here.
        Not sure where to start? Try the sample file on the Upload page.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link to="/upload" className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink shadow-card hover:opacity-90">
          <FileUp className="size-4" aria-hidden /> Upload reviews
        </Link>
        <Link to="/analyse" className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink shadow-card hover:bg-surface-2">
          <MessageSquareText className="size-4" aria-hidden /> Analyse a review
        </Link>
      </div>
    </Card>
  )
}

function Skeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-24 rounded-xl bg-surface-2" />)}
      </div>
      <div className="h-96 rounded-xl bg-surface-2" />
    </div>
  )
}
