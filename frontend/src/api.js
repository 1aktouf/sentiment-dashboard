// Every call to the backend goes through this file. It:
//   1. adds the login token ("Authorization: Bearer <token>") to each request,
//   2. turns the backend's error replies into one readable message,
//   3. reports an expired/invalid login (401) so the app can send the user back to the login page.

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'

const TOKEN_KEY = 'sd_token'
const EXPIRES_KEY = 'sd_token_expires'

// The token lives in sessionStorage: it survives a page refresh but is deleted when the tab closes.
export const tokenStore = {
  get() {
    try {
      const expires = Number(sessionStorage.getItem(EXPIRES_KEY))
      if (expires && Date.now() > expires) {
        this.clear() // already expired: don't even try to use it
        return null
      }
      return sessionStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set(token, expiresInSeconds) {
    try {
      sessionStorage.setItem(TOKEN_KEY, token)
      sessionStorage.setItem(EXPIRES_KEY, String(Date.now() + expiresInSeconds * 1000))
    } catch {
      /* storage blocked (e.g. private mode): login lasts until the page reloads */
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(TOKEN_KEY)
      sessionStorage.removeItem(EXPIRES_KEY)
    } catch {
      /* nothing to clear */
    }
  },
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

// FastAPI sends errors as {"detail": "text"} or, for validation errors, {"detail": [{msg, loc}, ...]}
function errorMessage(body, status) {
  const detail = body?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length) {
    return detail
      .map((d) => {
        const field = d.loc?.[d.loc.length - 1]
        const msg = String(d.msg ?? '').replace(/^Value error, /, '')
        return field && typeof field === 'string' ? `${field}: ${msg}` : msg
      })
      .join(' · ')
  }
  if (status === 0) return "Can't reach the server. Is the backend running?"
  return `Something went wrong (error ${status})`
}

async function request(path, { method = 'GET', json, form, file, auth = true } = {}) {
  const headers = {}
  let body
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(json)
  } else if (form) {
    body = new URLSearchParams(form) // the login endpoint expects form fields (OAuth2 standard)
  } else if (file) {
    body = new FormData()
    body.append('file', file)
  }
  const token = auth ? tokenStore.get() : null
  if (token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(`${API_URL}${path}`, { method, headers, body })
  } catch {
    throw new ApiError(errorMessage(null, 0), 0)
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && auth) {
      tokenStore.clear()
      window.dispatchEvent(new Event('auth:expired')) // AuthProvider listens and logs the user out
    }
    throw new ApiError(errorMessage(data, res.status), res.status)
  }
  return data
}

export const SAMPLE_CSV_URL = `${API_URL}/sample-reviews.csv`

export const api = {
  health: () => request('/health', { auth: false }),
  login: (username, password) => request('/auth/login', { method: 'POST', form: { username, password }, auth: false }),
  register: (username, password) => request('/auth/register', { method: 'POST', json: { username, password }, auth: false }),
  me: () => request('/auth/me'),
  predict: (text, summary = '') => request('/predict', { method: 'POST', json: { text, summary } }),
  predictBatch: (file) => request('/predict/batch', { method: 'POST', file }),
  summary: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== ''))
    return request(`/dashboard/summary${qs.size ? `?${qs}` : ''}`)
  },
  batches: () => request('/dashboard/batches'),
  recent: (limit = 20) => request(`/dashboard/recent?limit=${limit}`),
}
