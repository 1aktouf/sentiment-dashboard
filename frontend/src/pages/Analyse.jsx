import { History, Lock, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import ProbabilityScale from '../components/ProbabilityScale.jsx'
import SentimentBadge from '../components/SentimentBadge.jsx'
import { Alert, Button, Card, Field, Input, PageHeader } from '../components/ui.jsx'
import { SENTIMENT, confidenceText, countWords, explain } from '../sentiment.js'
import { cx } from '../utils.js'

// Same limits as the backend (backend/app/rules.py)
const MIN_WORDS = 3
const MAX_CHARS = 5000
const MAX_SUMMARY = 500

// Checked against the model: the first two are confident, the third really does come out "uncertain"
const EXAMPLES = [
  { name: 'Happy customer', summary: 'Delicious!', text: 'These cookies are amazing. Soft in the middle, crunchy at the edges, and my kids ask for them every day. Will definitely buy again.' },
  { name: 'Disappointed', summary: 'Stale and broken', text: 'Arrived stale and half the bars were broken. Total waste of money, I would not recommend these.' },
  { name: 'Lukewarm', summary: '', text: 'Not bad, not great. Fine for the price I suppose.' },
]

export default function Analyse() {
  const [summary, setSummary] = useState('')
  const [text, setText] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null) // { ...API response, text, summary }
  const [history, setHistory] = useState([]) // this visit only; never saved anywhere
  const resultRef = useRef(null)

  const words = countWords(text)
  const problem =
    text.length > MAX_CHARS ? `Too long: ${text.length.toLocaleString()} of ${MAX_CHARS.toLocaleString()} characters`
    : words < MIN_WORDS ? `Write at least ${MIN_WORDS} words` : null

  const submit = async (e) => {
    e?.preventDefault()
    setTouched(true)
    if (problem || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await api.predict(text, summary)
      const entry = { ...res, text, summary, at: Date.now() }
      setResult(entry)
      setHistory((h) => [entry, ...h].slice(0, 5))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // On narrow screens the result appears below the form, so scroll to it
  useEffect(() => {
    if (result && window.innerWidth < 1024) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [result])

  const load = (ex) => {
    setSummary(ex.summary)
    setText(ex.text)
    setTouched(false)
    setError(null)
  }

  const clear = () => {
    load({ summary: '', text: '' })
    setResult(null)
  }

  return (
    <>
      <PageHeader title="Analyse a review" description="Paste a customer review to see whether it reads as positive or negative, and how sure the model is." />

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* ---- Input ---- */}
        <Card className="lg:col-span-7 p-5 sm:p-6">
          <form onSubmit={submit} noValidate className="space-y-5">
            <Field label={<>Title <span className="font-normal text-ink-3">(optional)</span></>} htmlFor="summary"
                   hint="The review's headline, if it has one. It often says a lot.">
              <Input id="summary" value={summary} maxLength={MAX_SUMMARY} placeholder="e.g. Great value"
                     onChange={(e) => setSummary(e.target.value)} />
            </Field>

            <Field label="Review" htmlFor="text" error={touched ? problem : null}>
              <textarea
                id="text"
                rows={8}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e) }}
                placeholder="Paste or type a product review…"
                aria-invalid={(touched && !!problem) || undefined}
                className={cx(
                  'block w-full resize-y rounded-lg border bg-surface px-3 py-2.5 text-[15px] leading-relaxed text-ink placeholder:text-ink-3',
                  'transition focus:outline-none focus:ring-2 focus:ring-focus/30 focus:border-focus',
                  touched && problem ? 'border-danger' : 'border-line-strong',
                )}
              />
            </Field>

            <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-ink-3 -mt-2">
              <span className="tabular">{words.toLocaleString()} {words === 1 ? 'word' : 'words'} · {text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters</span>
              <span className="hidden sm:inline">Ctrl + Enter to analyse</span>
            </div>

            {error && <Alert tone="error">{error}</Alert>}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button type="submit" size="lg" loading={busy}>Analyse review</Button>
              {(text || summary || result) && <Button type="button" variant="ghost" size="lg" onClick={clear}>Clear</Button>}
            </div>

            <div className="border-t border-line pt-4">
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2">
                <Sparkles className="size-3.5" aria-hidden /> Try an example
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {EXAMPLES.map((ex) => (
                  <button key={ex.name} type="button" onClick={() => load(ex)}
                          className="rounded-full border border-line bg-surface px-3 py-1 text-[13px] text-ink-2 hover:text-ink hover:border-line-strong transition cursor-pointer">
                    {ex.name}
                  </button>
                ))}
              </div>
            </div>
          </form>
        </Card>

        {/* ---- Result ---- */}
        <div ref={resultRef} className="lg:col-span-5 space-y-6 lg:sticky lg:top-24 scroll-mt-24">
          <Card className="p-5 sm:p-6" aria-live="polite">
            {result ? <Result result={result} /> : <EmptyResult />}
          </Card>

          {history.length > 1 && (
            <Card className="p-5">
              <h2 className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <History className="size-4 text-ink-3" aria-hidden /> Earlier on this page
              </h2>
              <ul className="mt-3 divide-y divide-line">
                {history.slice(1).map((h) => (
                  <li key={h.at}>
                    <button type="button" onClick={() => { load(h); setResult(h) }}
                            className="flex w-full items-center gap-3 py-2.5 text-left cursor-pointer group">
                      <SentimentBadge sentiment={h.sentiment} />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink-2 group-hover:text-ink">{h.summary || h.text}</span>
                      <span className="text-xs tabular text-ink-3">{confidenceText(h.confidence, { short: true })}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink-3">Only kept until you leave this page.</p>
            </Card>
          )}
        </div>
      </div>
    </>
  )
}

function Result({ result }) {
  const s = SENTIMENT[result.sentiment]
  const Icon = s.icon
  return (
    <div>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-ink-2">Result</h2>
        <span className="text-xs text-ink-3">Logistic Regression</span>
      </div>

      <div className="mt-4 flex items-center gap-4">
        <span className={`grid size-14 shrink-0 place-items-center rounded-2xl ${s.soft} ${s.text}`}>
          <Icon className="size-7" aria-hidden />
        </span>
        <div>
          <p className={`text-3xl font-semibold tracking-tight ${s.text}`}>{s.label}</p>
          <p className="text-sm text-ink-2 tabular">{confidenceText(result.confidence)} confidence</p>
        </div>
      </div>

      <p className="mt-4 text-[15px] leading-relaxed text-ink">{explain(result)}</p>
      <p className="mt-1.5 text-[13px] text-ink-3">
        Confidence is how sure the model is about the label, not how strongly the customer feels.
      </p>

      <div className="mt-6">
        <ProbabilityScale probPositive={result.prob_positive} threshold={result.uncertain_threshold} sentiment={result.sentiment} />
      </div>

      <p className="mt-6 flex items-start gap-2 border-t border-line pt-4 text-xs text-ink-3">
        <Lock className="size-3.5 mt-px shrink-0" aria-hidden />
        Added to your dashboard as a result only. The review text itself is not stored.
      </p>
    </div>
  )
}

function EmptyResult() {
  return (
    <div className="py-6 text-center">
      <div className="mx-auto flex w-fit gap-1.5" aria-hidden>
        {['positive', 'uncertain', 'negative'].map((k) => (
          <span key={k} className={`size-2.5 rounded-full ${SENTIMENT[k].bg}`} />
        ))}
      </div>
      <p className="mt-4 font-medium text-ink">No review analysed yet</p>
      <p className="mx-auto mt-1 max-w-xs text-sm text-ink-3">
        The result shows here: positive, negative, or uncertain when the model isn’t confident enough to say.
      </p>
    </div>
  )
}
