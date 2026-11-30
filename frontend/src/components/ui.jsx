// Small building blocks used on every page, so buttons, inputs and cards look the same everywhere.
import { AlertCircle, CheckCircle2, Info, LoaderCircle } from 'lucide-react'
import { cx } from '../utils.js'

export function Button({ variant = 'primary', size = 'md', loading = false, className, children, disabled, ...props }) {
  const variants = {
    primary: 'bg-accent text-accent-ink hover:opacity-90 shadow-card',
    secondary: 'bg-surface text-ink border border-line hover:bg-surface-2 shadow-card',
    ghost: 'text-ink-2 hover:text-ink hover:bg-surface-2',
  }
  const sizes = { sm: 'h-8 px-3 text-sm gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-11 px-5 text-[15px] gap-2' }
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center rounded-lg font-medium transition',
        'disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
        variants[variant], sizes[size], className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

export function Field({ label, hint, error, htmlFor, children }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">{label}</label>
      {children}
      {error ? (
        <p className="text-[13px] text-danger">{error}</p>
      ) : hint ? (
        <p className="text-[13px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  )
}

export function Input({ className, invalid, ...props }) {
  return (
    <input
      className={cx(
        'block w-full h-10 rounded-lg border bg-surface px-3 text-[15px] text-ink placeholder:text-ink-3',
        'transition focus:outline-none focus:ring-2 focus:ring-focus/30 focus:border-focus',
        invalid ? 'border-danger' : 'border-line-strong',
        className,
      )}
      aria-invalid={invalid || undefined}
      {...props}
    />
  )
}

export function Alert({ tone = 'info', children, className }) {
  const tones = {
    info: ['bg-surface-2 text-ink-2 border-line', Info],
    error: ['bg-danger-soft text-danger border-danger/20', AlertCircle],
    success: ['bg-ok-soft text-ok border-ok/20', CheckCircle2],
  }
  const [style, Icon] = tones[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('flex gap-2.5 rounded-lg border px-3.5 py-3 text-sm', style, className)}>
      <Icon className="size-4 mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function Card({ as: Tag = 'div', className, children, ...props }) {
  return (
    <Tag className={cx('rounded-xl border border-line bg-surface shadow-card', className)} {...props}>
      {children}
    </Tag>
  )
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {description && <p className="text-ink-2 max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-3" role="status">
      <LoaderCircle className="size-4 animate-spin" aria-hidden />
      {label}
    </div>
  )
}
