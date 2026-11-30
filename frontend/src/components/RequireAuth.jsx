import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth.jsx'
import { Spinner } from './ui.jsx'

// Wraps the logged-in pages. Not logged in → go to the login page, remembering where the user wanted to go.
// (This only controls what the browser shows; the real protection is the backend checking the token.)
export default function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'checking') {
    return (
      <div className="min-h-dvh grid place-items-center">
        <Spinner label="Checking your session…" />
      </div>
    )
  }
  if (status === 'out') return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}
