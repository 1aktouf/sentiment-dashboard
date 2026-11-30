import { Eye, EyeOff, KeyRound, ShieldCheck, Sparkles, Target } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth.jsx'
import Logo from '../components/Logo.jsx'
import ThemeToggle from '../components/ThemeToggle.jsx'
import { Alert, Button, Field, Input } from '../components/ui.jsx'
import { cx } from '../utils.js'

const DEMO = { username: 'demo', password: 'demo-password' }

// Same rules as the backend (schemas.py), checked here first so the user gets instant feedback
function validate(mode, username, password) {
  const errors = {}
  const u = username.trim().toLowerCase()
  if (!u) errors.username = 'Enter a username'
  else if (mode === 'register' && !/^[a-z0-9_]{3,30}$/.test(u))
    errors.username = '3–30 characters: letters, numbers or _'
  if (!password) errors.password = 'Enter a password'
  else if (mode === 'register' && password.length < 8) errors.password = 'At least 8 characters'
  else if (password.length > 128) errors.password = 'At most 128 characters'
  return errors
}

export default function Login() {
  const { status, notice, login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState(null)
  const [busy, setBusy] = useState(false)

  if (status === 'in') return <Navigate to={location.state?.from ?? '/dashboard'} replace />

  const switchMode = (next) => {
    setMode(next)
    setErrors({})
    setServerError(null)
  }

  const submit = async (e) => {
    e.preventDefault()
    const found = validate(mode, username, password)
    setErrors(found)
    setServerError(null)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      await (mode === 'login' ? login(username, password) : register(username, password))
      navigate(location.state?.from ?? '/dashboard', { replace: true })
    } catch (err) {
      setServerError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const fillDemo = () => {
    switchMode('login')
    setUsername(DEMO.username)
    setPassword(DEMO.password)
    setErrors({})
  }

  return (
    <div className="min-h-dvh grid grid-cols-1 lg:grid-cols-[1.05fr_1fr]">
      <Pitch />

      <div className="relative flex min-w-0 flex-col">
        <div className="flex items-center justify-between p-4 sm:p-6">
          <Logo className="lg:invisible" />
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center justify-center px-4 pb-12 sm:px-6">
          <div className="w-full max-w-sm">
            <h1 className="text-2xl font-semibold tracking-tight">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="mt-1.5 text-ink-2">
              {mode === 'login' ? 'Sign in to analyse reviews and see your dashboard.' : 'It takes ten seconds. No email needed.'}
            </p>

            <div role="tablist" aria-label="Sign in or create account" className="mt-6 grid grid-cols-2 rounded-lg bg-surface-2 p-1 border border-line">
              {[['login', 'Sign in'], ['register', 'Create account']].map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  type="button"
                  aria-selected={mode === key}
                  onClick={() => switchMode(key)}
                  className={cx(
                    'h-8 rounded-md text-sm font-medium transition cursor-pointer',
                    mode === key ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {notice && mode === 'login' && <Alert className="mt-5">{notice}</Alert>}
            {serverError && <Alert tone="error" className="mt-5">{serverError}</Alert>}

            <form onSubmit={submit} noValidate className="mt-5 space-y-4">
              <Field label="Username" htmlFor="username" error={errors.username}
                     hint={mode === 'register' ? '3–30 characters: letters, numbers or _' : undefined}>
                <Input
                  id="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  invalid={!!errors.username}
                />
              </Field>
              <Field label="Password" htmlFor="password" error={errors.password}
                     hint={mode === 'register' ? 'At least 8 characters' : undefined}>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    invalid={!!errors.password}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 grid w-10 place-items-center text-ink-3 hover:text-ink cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
              <Button type="submit" size="lg" loading={busy} className="w-full">
                {mode === 'login' ? 'Sign in' : 'Create account'}
              </Button>
            </form>

            <div className="mt-6 rounded-xl border border-dashed border-line-strong p-4">
              <div className="flex items-start gap-3">
                <KeyRound className="size-4 mt-0.5 text-ink-3 shrink-0" aria-hidden />
                <div className="text-sm">
                  <p className="font-medium text-ink">Just looking around?</p>
                  <p className="mt-0.5 text-ink-2">
                    Use the demo account: <code className="font-mono text-[13px] text-ink">demo</code> /{' '}
                    <code className="font-mono text-[13px] text-ink">demo-password</code>
                  </p>
                  <button type="button" onClick={fillDemo}
                          className="mt-2 font-medium text-ink underline underline-offset-4 decoration-line-strong hover:decoration-ink cursor-pointer">
                    Fill in demo login
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// Left-hand panel: what the product does. Every number here is real (see REPORT_NOTES).
function Pitch() {
  const split = [
    { label: 'Positive', pct: 74.6, color: 'bg-pos' },
    { label: 'Negative', pct: 15.0, color: 'bg-neg' },
    { label: 'Uncertain', pct: 10.4, color: 'bg-unc' },
  ]
  return (
    <aside className="hidden lg:flex flex-col justify-between bg-surface-2 border-r border-line p-10 xl:p-14">
      <Logo />

      <div className="max-w-md">
        <h2 className="text-4xl font-semibold leading-[1.1] tracking-tight text-ink">
          Know how customers feel, without reading every review.
        </h2>
        <p className="mt-4 text-lg text-ink-2">
          Paste a review or upload thousands. Get positive, negative or an honest “not sure”, per product and over time.
        </p>

        <figure className="mt-10 rounded-xl border border-line bg-surface p-5 shadow-card">
          <figcaption className="flex items-baseline justify-between text-sm">
            <span className="font-medium text-ink">Sample upload</span>
            <span className="text-ink-3 tabular">240 reviews · 8 products</span>
          </figcaption>
          <div className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {split.map((s) => <div key={s.label} className={s.color} style={{ width: `${s.pct}%` }} />)}
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-2">
            {split.map((s) => (
              <div key={s.label}>
                <dt className="flex items-center gap-1.5 text-[13px] text-ink-2">
                  <span className={`size-2 rounded-full ${s.color}`} aria-hidden />
                  {s.label}
                </dt>
                <dd className="mt-0.5 text-xl font-semibold tabular text-ink">{s.pct.toFixed(1)}%</dd>
              </div>
            ))}
          </dl>
        </figure>
      </div>

      <ul className="grid gap-4 text-sm text-ink-2 max-w-md">
        <li className="flex gap-3">
          <Target className="size-4 mt-0.5 shrink-0 text-ink" aria-hidden />
          <span><strong className="font-medium text-ink">96.0% accurate</strong> on 72,765 reviews it had never seen, after training on 291,058 real Amazon reviews.</span>
        </li>
        <li className="flex gap-3">
          <Sparkles className="size-4 mt-0.5 shrink-0 text-ink" aria-hidden />
          <span><strong className="font-medium text-ink">Says when it isn’t sure</strong> instead of guessing, which flags about half of its own mistakes.</span>
        </li>
        <li className="flex gap-3">
          <ShieldCheck className="size-4 mt-0.5 shrink-0 text-ink" aria-hidden />
          <span><strong className="font-medium text-ink">Review text is never stored.</strong> Only the result is kept for your dashboard.</span>
        </li>
      </ul>
    </aside>
  )
}
