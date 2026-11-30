import { Component } from 'react'
import { TriangleAlert } from 'lucide-react'

// If a page crashes while drawing, show a friendly message instead of a blank white screen.
// (React only supports this as a class component.)
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="mx-auto max-w-md py-16 text-center">
        <TriangleAlert className="mx-auto size-6 text-danger" aria-hidden />
        <h1 className="mt-3 text-lg font-semibold text-ink">Something went wrong on this page</h1>
        <p className="mt-1 text-sm text-ink-2">Your data is safe. Reloading usually fixes it.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 h-10 rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:opacity-90 cursor-pointer"
        >
          Reload page
        </button>
      </div>
    )
  }
}
