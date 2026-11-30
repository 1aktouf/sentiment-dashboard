import { Navigate, Route, Routes } from 'react-router'
import AppShell from './components/AppShell.jsx'
import RequireAuth from './components/RequireAuth.jsx'
import About from './pages/About.jsx'
import Analyse from './pages/Analyse.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Login from './pages/Login.jsx'
import Upload from './pages/Upload.jsx'

// Which page shows for which address. Everything except /login needs a logged-in user.
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/analyse" element={<Analyse />} />
          <Route path="/upload" element={<Upload />} />
          <Route path="/about" element={<About />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
