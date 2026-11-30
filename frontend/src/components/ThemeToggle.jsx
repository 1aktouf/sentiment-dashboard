import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../theme.js'

export default function ThemeToggle() {
  const { dark, toggle } = useTheme()
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button
      type="button"
      onClick={toggle}
      title={label}
      aria-label={label}
      className="grid size-9 place-items-center rounded-lg text-ink-2 hover:text-ink hover:bg-surface-2 transition cursor-pointer"
    >
      {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  )
}
