import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SENTIMENT } from '../sentiment.js'
import { useThemeColors } from '../theme.js'
import { periodLabel } from '../utils.js'

// Stack order, bottom to top. Negative sits on the baseline because it's the share a business
// watches most, and a series anchored to the baseline is the easiest to compare between bars.
const STACK = ['negative', 'uncertain', 'positive']

export default function TrendChart({ data, period, mode }) {
  const c = useThemeColors()
  const rows = data.map((r) => {
    const base = { period: r.period, total: r.total, counts: r }
    for (const k of STACK) base[k] = mode === 'share' ? (r.total ? (100 * r[k]) / r.total : 0) : r[k]
    return base
  })

  return (
    <div className="h-72 w-full" role="img" aria-label={`Bar chart of reviews per ${period} by sentiment. A table view is available.`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={c.line} />
          <XAxis
            dataKey="period"
            tickFormatter={(p) => periodLabel(p, period)}
            tick={{ fill: c['ink-3'], fontSize: 12 }}
            axisLine={{ stroke: c.line }}
            tickLine={false}
            minTickGap={16}
          />
          <YAxis
            tick={{ fill: c['ink-3'], fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            domain={mode === 'share' ? [0, 100] : [0, 'auto']}
            ticks={mode === 'share' ? [0, 25, 50, 75, 100] : undefined}
            tickFormatter={(v) => (mode === 'share' ? `${v}%` : v.toLocaleString())}
            width={48}
          />
          <Tooltip cursor={{ fill: c['surface-2'] }} content={<TrendTooltip period={period} />} />
          {STACK.map((k, i) => (
            <Bar
              key={k}
              dataKey={k}
              stackId="s"
              fill={c[{ positive: 'pos', negative: 'neg', uncertain: 'unc' }[k]]}
              stroke={c.surface}   // a thin surface-coloured outline = a visible gap between stacked segments
              strokeWidth={1}
              radius={i === STACK.length - 1 ? [4, 4, 0, 0] : 0}
              maxBarSize={56}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function TrendTooltip({ active, payload, period }) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="min-w-44 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm shadow-card">
      <p className="font-medium text-ink">{periodLabel(row.period, period, { long: true })}</p>
      <p className="mb-1.5 text-xs text-ink-3 tabular">{row.total.toLocaleString()} {row.total === 1 ? 'review' : 'reviews'}</p>
      {[...STACK].reverse().map((k) => (
        <div key={k} className="flex items-center gap-2 py-0.5">
          <span className={`size-2 rounded-full ${SENTIMENT[k].bg}`} aria-hidden />
          <span className="text-ink-2">{SENTIMENT[k].label}</span>
          <span className="ml-auto pl-4 tabular text-ink">
            {row.counts[k].toLocaleString()}
            <span className="ml-1.5 text-ink-3">{row.total ? Math.round((100 * row.counts[k]) / row.total) : 0}%</span>
          </span>
        </div>
      ))}
    </div>
  )
}
