import { SENTIMENT } from '../sentiment.js'
import { cx } from '../utils.js'

// A small pill: coloured icon + label, e.g. [👍 Positive]. The word stays in normal text colour
// (small coloured text on a tinted background isn't readable enough); the icon and tint carry the colour.
export default function SentimentBadge({ sentiment, size = 'sm' }) {
  const s = SENTIMENT[sentiment]
  const Icon = s.icon
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap text-ink',
        s.soft,
        size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs',
      )}
    >
      <Icon className={cx(s.text, size === 'lg' ? 'size-4' : 'size-3.5')} aria-hidden />
      {s.label}
    </span>
  )
}
