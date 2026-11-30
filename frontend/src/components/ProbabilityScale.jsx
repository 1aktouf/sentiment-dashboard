import { SENTIMENT, probabilityText } from '../sentiment.js'

/*
  A horizontal scale from "certainly negative" (0%) to "certainly positive" (100%), showing where
  this review landed. The grey middle band is the "uncertain" zone: if the model's probability of
  positive falls between (1 − threshold) and threshold, it gives no label. This makes the
  threshold rule visible instead of hidden.
*/
export default function ProbabilityScale({ probPositive, threshold, sentiment }) {
  const low = (1 - threshold) * 100
  const high = threshold * 100
  const x = Math.min(100, Math.max(0, probPositive * 100))
  const marker = SENTIMENT[sentiment]

  return (
    <figure className="select-none">
      <figcaption className="sr-only">
        Probability the review is positive: {x.toFixed(1)}%. Below {low.toFixed(0)}% is labelled negative,
        above {high.toFixed(0)}% positive, in between uncertain.
      </figcaption>

      {/* Value label above the marker (kept inside the card at the ends) */}
      <div className="relative h-6" aria-hidden>
        <span
          className="absolute -translate-x-1/2 text-xs font-semibold tabular text-ink"
          style={{ left: `clamp(1.5rem, ${x}%, calc(100% - 1.5rem))` }}
        >
          {probabilityText(probPositive)}
        </span>
      </div>

      {/* The track: negative zone | uncertain zone | positive zone, with 2px gaps between */}
      <div className="relative" aria-hidden>
        <div className="flex h-2.5 gap-0.5">
          <div className="rounded-l-full bg-neg/35" style={{ width: `${low}%` }} />
          <div className="bg-unc/30" style={{ width: `${high - low}%` }} />
          <div className="flex-1 rounded-r-full bg-pos/35" />
        </div>
        <div
          className={`absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-[3px] ring-surface ${marker.bg}`}
          style={{ left: `${x}%` }}
        />
      </div>

      {/* Zone labels under the track */}
      <div className="relative mt-2 h-4 text-[11px] text-ink-3" aria-hidden>
        <span className="absolute left-0">Negative</span>
        <span className="absolute -translate-x-1/2" style={{ left: '50%' }}>Uncertain</span>
        <span className="absolute right-0">Positive</span>
      </div>
      <div className="relative mt-1 h-4 text-[11px] tabular text-ink-3" aria-hidden>
        <span className="absolute -translate-x-1/2" style={{ left: `${low}%` }}>{low.toFixed(0)}%</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${high}%` }}>{high.toFixed(0)}%</span>
      </div>
    </figure>
  )
}
