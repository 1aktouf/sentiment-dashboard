import { AlertTriangle, BookOpen, Database, ExternalLink, Gauge, Lock, Scale, Workflow } from 'lucide-react'
import ProbabilityScale from '../components/ProbabilityScale.jsx'
import SentimentBadge from '../components/SentimentBadge.jsx'
import { Card, PageHeader } from '../components/ui.jsx'

/*
  Every number on this page comes from the project's own results (reports/02_test_results.csv,
  notebooks/03_threshold_calibration.ipynb, notebooks/01_data_cleaning.ipynb). If the model is
  retrained, update them here too. The threshold must match backend/app/rules.py.
*/
const THRESHOLD = 0.75

const SECTIONS = [
  ['how', 'How a review is scored', Workflow],
  ['performance', 'How well it works', Gauge],
  ['uncertain', 'The “uncertain” label', Scale],
  ['limits', 'Limitations', AlertTriangle],
  ['privacy', 'Your data', Lock],
  ['data', 'Training data', Database],
]

export default function About() {
  return (
    <>
      <PageHeader
        title="About the model"
        description="What the predictions are based on, how accurate they are, and when not to trust them."
      />

      <div className="grid gap-8 lg:grid-cols-[13rem_1fr]">
        {/* In-page contents (desktop) */}
        <nav aria-label="On this page" className="hidden lg:block">
          <ul className="sticky top-24 space-y-1 text-sm">
            {SECTIONS.map(([id, label, Icon]) => (
              <li key={id}>
                <a href={`#${id}`} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-ink-2 hover:bg-surface-2 hover:text-ink">
                  <Icon className="size-4 text-ink-3" aria-hidden /> {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            <Stat value="96.0%" label="accuracy" note="on 72,765 unseen reviews" />
            <Stat value="0.922" label="macro-F1" note="both classes weighted equally" />
            <Stat value="0.986" label="ROC-AUC" note="1.0 = perfect ranking" />
            <Stat value="291,058" label="training reviews" note="real Amazon food reviews" />
          </div>

          <Section id="how" title="How a review is scored" icon={Workflow}>
            <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {[
                ['Clean', 'HTML tags, links and extra spaces are removed and the text is lower-cased, exactly as for the training data. The title and review are joined.'],
                ['Turn words into numbers', 'TF-IDF gives each word and word pair (like “not good”) a weight: high if it’s frequent in this review but rare overall. Up to 100,000 terms.'],
                ['Weigh the evidence', 'Logistic Regression adds up a learned weight per term (“delicious” pushes towards positive, “not worth” towards negative) and turns the total into a probability.'],
                ['Apply the rules', `If the model is at least ${THRESHOLD * 100}% sure, it gives a label. Otherwise the review is marked uncertain.`],
              ].map(([title, text], i) => (
                <li key={title} className="rounded-xl border border-line bg-surface-2/50 p-4">
                  <span className="grid size-6 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-ink">{i + 1}</span>
                  <p className="mt-3 font-medium text-ink">{title}</p>
                  <p className="mt-1 text-sm text-ink-2">{text}</p>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-ink-2">
              Stop words like “not” are deliberately <em>kept</em>: removing them would turn “not good” into “good”.
              Logistic Regression was chosen over Naive Bayes and a Linear SVM: it tied with the SVM on accuracy, but
              gives real probabilities (needed for the confidence and the uncertain rule) and its weights can be explained.
            </p>
          </Section>

          <Section id="performance" title="How well it works" icon={Gauge}>
            <p className="text-sm text-ink-2">
              Measured once on 72,765 reviews held back from training (20% of the data), after tuning with 5-fold cross-validation.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-ink-3">
                    <th scope="col" className="py-2 pr-3 font-medium">For reviews that are…</th>
                    <th scope="col" className="px-3 text-right font-medium">Precision</th>
                    <th scope="col" className="px-3 text-right font-medium">Recall</th>
                    <th scope="col" className="pl-3 text-right font-medium">F1</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular">
                  <tr>
                    <td className="py-2.5 pr-3"><SentimentBadge sentiment="positive" /></td>
                    <td className="px-3 text-right text-ink">97.0%</td>
                    <td className="px-3 text-right text-ink">98.3%</td>
                    <td className="pl-3 text-right text-ink">0.976</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3"><SentimentBadge sentiment="negative" /></td>
                    <td className="px-3 text-right text-ink">90.0%</td>
                    <td className="px-3 text-right text-ink">83.6%</td>
                    <td className="pl-3 text-right text-ink">0.867</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <Explain term="Precision">When it says “negative”, how often that’s right (90%).</Explain>
              <Explain term="Recall">Of all the truly negative reviews, how many it finds (83.6%, so about 1 in 6 is missed).</Explain>
            </dl>
            <p className="mt-4 text-sm text-ink-2">
              For comparison: always guessing “positive” would already score 84.3% accuracy, because most reviews are
              positive, but would never find a single complaint. That’s why accuracy alone isn’t enough here.
            </p>
          </Section>

          <Section id="uncertain" title="The “uncertain” label" icon={Scale}>
            <p className="text-sm text-ink-2">
              The model was only trained on clearly positive (4–5★) and clearly negative (1–2★) reviews. Rather than force a
              mixed review into one side, it says <strong className="font-medium text-ink">uncertain</strong> when it’s less than {THRESHOLD * 100}% sure either way:
            </p>
            <div className="mt-5 max-w-lg">
              <ProbabilityScale probPositive={0.357} threshold={THRESHOLD} sentiment="uncertain" />
              <p className="mt-2 text-xs text-ink-3">Example: “Not bad, not great. Fine for the price I suppose.” lands at 36% positive, inside the uncertain zone.</p>
            </div>
            <ul className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
              <Fact value="94.6%" text="of reviews still get a positive or negative label" />
              <Fact value="50%" text="of the model’s mistakes are caught as “uncertain” instead" />
              <Fact value="97.9%" text="of the labels it does give are correct" />
            </ul>
            <p className="mt-4 text-sm text-ink-2">
              The {THRESHOLD * 100}% cut-off was chosen on the training data (cross-validation) and then confirmed on the test
              set. The model’s probabilities are well calibrated: when it says 90%, it’s right about 90% of the time
              (expected calibration error 0.006).
            </p>
          </Section>

          <Section id="limits" title="Limitations" icon={AlertTriangle}>
            <ul className="space-y-4">
              <Limit title="Confidence is not strength of feeling">
                It measures how sure the model is about the <em>label</em>, not how strongly the customer feels.
                Phrases like “not great” are strong negative signals, so a mild complaint can get a very confident result:
                <Example text="It’s fine I guess. Not great, not terrible, wouldn’t rush to buy it again." sentiment="negative" conf="99.7%" />
              </Limit>
              <Limit title="Mixed reviews don’t always come out as uncertain">
                The uncertain band catches some mixed reviews, not all. About 71% of 3★ reviews still get a positive or negative label.
                <Example text="The flavour is nice but the texture is a bit odd. Some days I like it, some days I don’t." sentiment="positive" conf="92.9%" />
              </Limit>
              <Limit title="It misses some complaints">
                About 1 in 6 negative reviews is labelled positive (recall 83.6%).
                Don’t treat “no negatives found” as “no problems”.
              </Limit>
              <Limit title="Old, narrow training data">
                Amazon food reviews from 1999–2012, in English, with 64% from 2011–2012. Language, products and
                expectations have changed since, and other product types may behave differently.
              </Limit>
              <Limit title="Star ratings are imperfect labels">
                The model learned from star ratings, and some reviewers give 1★ to glowing text (or 5★ to a complaint).
                Some of its “mistakes” are really the label being wrong.
              </Limit>
              <Limit title="Small numbers swing">
                On the dashboard, a period or product with only a few reviews can show 100% or 0% negative.
                Check the counts before drawing conclusions.
              </Limit>
            </ul>
            <p className="mt-5 rounded-lg border border-line bg-surface-2/50 p-4 text-sm text-ink-2">
              <strong className="font-medium text-ink">Use it as a summary, not a verdict.</strong> It’s good at showing
              where to look (which product, which month), but decisions about products, suppliers or people should be
              made by someone who has read the reviews.
            </p>
          </Section>

          <Section id="privacy" title="Your data" icon={Lock}>
            <ul className="grid gap-3 text-sm text-ink-2 sm:grid-cols-2">
              <li><strong className="font-medium text-ink">Review text is never stored.</strong> Only the result is kept: label, confidence, and the product ID and date if you supplied them.</li>
              <li><strong className="font-medium text-ink">Only you see your data.</strong> Every dashboard query is limited to your own account.</li>
              <li><strong className="font-medium text-ink">Passwords are hashed</strong> (Argon2), never stored as text.</li>
              <li><strong className="font-medium text-ink">Sessions expire</strong> after 60 minutes, and end when you close the tab.</li>
            </ul>
          </Section>

          <Section id="data" title="Training data" icon={Database}>
            <p className="text-sm text-ink-2">
              <strong className="font-medium text-ink">Amazon Fine Food Reviews</strong> (Stanford SNAP): 568,454 reviews written
              between October 1999 and October 2012. After removing 174,875 duplicates (30.8%, mostly the same review shown
              under several product variants) and the 3★ reviews, 363,823 remained: 84.3% positive and 15.7% negative.
              Reviewer names and IDs were dropped.
            </p>
            <p className="mt-3 text-sm">
              <a href="https://snap.stanford.edu/data/web-FineFoods.html" target="_blank" rel="noreferrer"
                 className="inline-flex items-center gap-1.5 font-medium text-ink underline underline-offset-4 decoration-line-strong hover:decoration-ink">
                Dataset source <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </p>
            <p className="mt-3 flex gap-2 text-xs text-ink-3">
              <BookOpen className="size-3.5 shrink-0 mt-px" aria-hidden />
              J. McAuley and J. Leskovec. From amateurs to connoisseurs: modeling the evolution of user expertise through online reviews. WWW, 2013.
            </p>
          </Section>
        </div>
      </div>
    </>
  )
}

function Section({ id, title, icon: Icon, children }) {
  return (
    <Card as="section" id={id} className="scroll-mt-24 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-ink">
        <Icon className="size-5 text-ink-3" aria-hidden /> {title}
      </h2>
      <div className="mt-4">{children}</div>
    </Card>
  )
}

function Stat({ value, label, note }) {
  return (
    <Card className="p-4">
      <p className="text-2xl font-semibold tracking-tight text-ink tabular">{value}</p>
      <p className="text-sm text-ink-2">{label}</p>
      <p className="mt-1 text-xs text-ink-3">{note}</p>
    </Card>
  )
}

function Explain({ term, children }) {
  return (
    <div className="rounded-lg bg-surface-2/60 p-3">
      <dt className="font-medium text-ink">{term}</dt>
      <dd className="mt-0.5 text-ink-2">{children}</dd>
    </div>
  )
}

function Fact({ value, text }) {
  return (
    <li className="rounded-lg border border-line p-3">
      <p className="text-xl font-semibold text-ink tabular">{value}</p>
      <p className="mt-0.5 text-ink-2">{text}</p>
    </li>
  )
}

function Limit({ title, children }) {
  return (
    <li className="border-l-2 border-line-strong pl-4">
      <p className="font-medium text-ink">{title}</p>
      <div className="mt-1 text-sm text-ink-2">{children}</div>
    </li>
  )
}

function Example({ text, sentiment, conf }) {
  return (
    <span className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg bg-surface-2/60 px-3 py-2.5">
      <span className="italic text-ink">“{text}”</span>
      <span className="flex items-center gap-2">
        <SentimentBadge sentiment={sentiment} />
        <span className="text-xs tabular text-ink-3">{conf}</span>
      </span>
    </span>
  )
}
