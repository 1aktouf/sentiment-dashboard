import { CircleHelp, ThumbsDown, ThumbsUp } from 'lucide-react'

// How each label looks everywhere in the app (always an icon + word, never colour alone)
export const SENTIMENT = {
  positive: { label: 'Positive', icon: ThumbsUp, text: 'text-pos', bg: 'bg-pos', soft: 'bg-pos-soft' },
  negative: { label: 'Negative', icon: ThumbsDown, text: 'text-neg', bg: 'bg-neg', soft: 'bg-neg-soft' },
  uncertain: { label: 'Uncertain', icon: CircleHelp, text: 'text-unc', bg: 'bg-unc', soft: 'bg-unc-soft' },
}

export const pct = (x, digits = 0) => `${(x * 100).toFixed(digits)}%`

// Never claim certainty: 0.99998 would round to "100%", which no model can honestly be.
export function confidenceText(c, { short = false } = {}) {
  if (c >= 0.999) return short ? '>99.9%' : 'over 99.9%'
  return pct(c, 1)
}

// A probability on the 0–100% scale, with the same rule at both ends
export function probabilityText(p) {
  if (p >= 0.999) return '>99.9%'
  if (p <= 0.001) return '<0.1%'
  return pct(p, p > 0.99 || p < 0.01 ? 1 : 0)
}

// Roughly the backend's word count: ignore HTML tags and links (they are removed before the model sees the text)
export function countWords(text) {
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+|www\.\S+/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length
}

// One plain-English sentence explaining a result
export function explain({ sentiment, confidence, prob_positive, uncertain_threshold }) {
  if (sentiment === 'uncertain') {
    const lean = prob_positive >= 0.5 ? 'positive' : 'negative'
    return `The model leans ${lean} (${pct(confidence)}), but that's below the ${pct(uncertain_threshold)} confidence it needs to give a label. Mixed or lukewarm reviews often land here.`
  }
  return `The model is ${confidenceText(confidence)} sure this review is ${sentiment}.`
}
