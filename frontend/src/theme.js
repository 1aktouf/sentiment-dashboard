import { useCallback, useEffect, useState } from 'react'

// Charts (SVG drawn by Recharts) need real colour values, not CSS variables, so read the current
// theme's tokens and re-read them whenever the light/dark class on <html> changes.
const CHART_TOKENS = ['pos', 'neg', 'unc', 'surface', 'surface-2', 'line', 'ink', 'ink-2', 'ink-3']

function readTokens() {
  const css = getComputedStyle(document.documentElement)
  return Object.fromEntries(CHART_TOKENS.map((t) => [t, css.getPropertyValue(`--${t}`).trim()]))
}

export function useThemeColors() {
  const [colors, setColors] = useState(readTokens)
  useEffect(() => {
    const observer = new MutationObserver(() => setColors(readTokens()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return colors
}

// Light/dark mode. The choice is a harmless preference, so it's kept in localStorage
// (index.html reads it before the page draws, to avoid a flash of the wrong theme).
export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  const toggle = useCallback(() => {
    setDark((was) => {
      const next = !was
      document.documentElement.classList.toggle('dark', next)
      try {
        localStorage.setItem('theme', next ? 'dark' : 'light')
      } catch {
        /* storage blocked: the choice just won't be remembered */
      }
      return next
    })
  }, [])

  return { dark, toggle }
}
