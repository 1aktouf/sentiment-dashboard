import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, tokenStore } from './api.js'

// Keeps track of who is logged in and shares it with every page.
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  // status: 'checking' (validating a saved token on page load) | 'in' | 'out'
  const [state, setState] = useState(() => ({ status: tokenStore.get() ? 'checking' : 'out', user: null }))
  const [notice, setNotice] = useState(null) // e.g. "session expired" shown on the login page

  // On page load: if a token was saved, ask the backend who it belongs to (and whether it's still valid)
  useEffect(() => {
    if (state.status !== 'checking') return
    api.me()
      .then((user) => setState({ status: 'in', user }))
      .catch(() => setState({ status: 'out', user: null }))
  }, [state.status])

  // api.js fires this when the backend says the token is no longer valid (401)
  useEffect(() => {
    const onExpired = () => {
      setState({ status: 'out', user: null })
      setNotice('Your session has expired. Please sign in again.')
    }
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [])

  const login = useCallback(async (username, password) => {
    const { access_token, expires_in } = await api.login(username.trim().toLowerCase(), password)
    tokenStore.set(access_token, expires_in)
    const user = await api.me()
    setNotice(null)
    setState({ status: 'in', user })
  }, [])

  const register = useCallback(async (username, password) => {
    await api.register(username.trim().toLowerCase(), password)
    await login(username, password) // sign straight in after creating the account
  }, [login])

  const logout = useCallback(() => {
    tokenStore.clear()
    setNotice(null)
    setState({ status: 'out', user: null })
  }, [])

  return (
    <AuthContext.Provider value={{ ...state, notice, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
