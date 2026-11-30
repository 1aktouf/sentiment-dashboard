import { BarChart3, FileUp, Info, LogOut, MessageSquareText } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'
import Logo from './Logo.jsx'
import ThemeToggle from './ThemeToggle.jsx'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: BarChart3 },
  { to: '/analyse', label: 'Analyse', icon: MessageSquareText },
  { to: '/upload', label: 'Upload', icon: FileUp },
  { to: '/about', label: 'About the model', short: 'About', icon: Info },
]

// The frame around every logged-in page: header with navigation, theme toggle and the user menu
export default function AppShell() {
  const { user, logout } = useAuth()
  const location = useLocation()
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/85 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          {/*
            Header widths: phones show the logo name with the nav in its own row below. From 768px the nav
            joins this row, so labels shrink step by step to fit: the logo name, "Sign out" text and full
            username only come back when there's room (880px / 1024px / 1280px).
          */}
          <div className="flex h-16 items-center gap-4 lg:gap-6">
            <Link to="/dashboard" className="shrink-0 rounded-md" aria-label="Sentiment Dashboard, go to dashboard">
              <Logo nameClassName="md:hidden nav:inline" />
            </Link>
            <nav aria-label="Main" className="hidden md:flex items-center gap-1">
              {NAV.map((item) => <NavItem key={item.to} {...item} />)}
            </nav>
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <ThemeToggle />
              <div className="mx-1.5 h-6 w-px bg-line" aria-hidden />
              <span className="hidden sm:flex items-center gap-2 pr-1 text-sm text-ink-2" title={`Signed in as ${user?.username}`}>
                <span className="grid size-7 place-items-center rounded-full bg-surface-2 border border-line text-xs font-semibold uppercase text-ink">
                  {user?.username?.[0]}
                </span>
                <span className="whitespace-nowrap md:hidden xl:inline">{user?.username}</span>
              </span>
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-ink-2 hover:text-ink hover:bg-surface-2 transition cursor-pointer"
              >
                <LogOut className="size-4" aria-hidden />
                <span className="hidden whitespace-nowrap sm:inline md:hidden lg:inline">Sign out</span>
              </button>
            </div>
          </div>
          {/* On small screens the navigation becomes a row of four equal tabs */}
          <nav aria-label="Main" className="md:hidden grid grid-cols-4 gap-1 pb-2">
            {NAV.map(({ to, label, short, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 rounded-lg py-1.5 text-xs font-medium transition ${
                    isActive ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:text-ink'
                  }`
                }
              >
                <Icon className="size-4" aria-hidden />
                {short ?? label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 sm:py-10">
        {/* key: a crash on one page is cleared when the user navigates to another */}
        <ErrorBoundary key={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 text-[13px] text-ink-3 flex flex-wrap gap-x-4 gap-y-1 justify-between">
          <span>Predictions can be wrong. Use them alongside, not instead of, reading reviews.</span>
          <span>Model: TF-IDF + Logistic Regression · trained on Amazon Fine Food Reviews</span>
        </div>
      </footer>
    </div>
  )
}

function NavItem({ to, label, short, icon: Icon }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 lg:px-3 h-9 text-sm font-medium transition ${
          isActive ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:text-ink hover:bg-surface-2/70'
        }`
      }
    >
      <Icon className="size-4" aria-hidden />
      {short ? (
        <>
          <span className="xl:hidden">{short}</span>
          <span className="hidden xl:inline">{label}</span>
        </>
      ) : label}
    </NavLink>
  )
}
