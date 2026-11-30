// Join CSS class names, skipping empty/false ones: cx('a', isOn && 'b') → 'a b'
export const cx = (...classes) => classes.filter(Boolean).join(' ')

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Trend periods from the API ("2008" | "2008-07" | "2008-07-14") → readable labels
export function periodLabel(p, period, { long = false } = {}) {
  const [y, m, d] = p.split('-')
  if (period === 'year' || !m) return y
  const month = MONTHS[Number(m) - 1]
  const year = long ? y : `’${y.slice(2)}`
  if (period === 'month') return `${month} ${year}`
  const label = `${Number(d)} ${month} ${year}`
  return period === 'week' && long ? `Week of ${label}` : label
}

// "2026-11-30T15:59:46+00:00" → "30 Nov 2026, 15:59" in the viewer's time zone
export const dateTime = (iso) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

// "3 min ago", "2 h ago", or the date for anything older than a week
export function timeAgo(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
