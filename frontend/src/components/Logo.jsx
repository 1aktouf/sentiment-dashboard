// The app mark: three bars in the report colours (same design as the favicon)
export default function Logo({ withName = true, className = '', nameClassName = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-ink" />
        <rect x="7" y="17" width="4" height="8" rx="1.5" className="fill-bg" />
        <rect x="14" y="11" width="4" height="14" rx="1.5" className="fill-bg" />
        <rect x="21" y="7" width="4" height="18" rx="1.5" fill="#f47230" />
      </svg>
      {withName && <span className={`whitespace-nowrap font-semibold tracking-tight text-ink ${nameClassName}`}>Sentiment Dashboard</span>}
    </span>
  )
}
