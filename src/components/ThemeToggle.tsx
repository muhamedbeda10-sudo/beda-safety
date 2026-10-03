import { useEffect, useState } from 'react'
import { applyTheme, currentTheme, setTheme, watchSystemTheme, type Theme } from '../lib/theme'
import { t } from '../i18n/ar'

const s = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

/** The switch in the account menu. A row, so it reads like the items above it. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, setLocal] = useState<Theme>(() => currentTheme())

  // while nobody has chosen, the phone still decides
  useEffect(() => watchSystemTheme((next) => {
    applyTheme(next)
    setLocal(next)
  }), [])

  const dark = theme === 'dark'

  function toggle() {
    const next: Theme = dark ? 'light' : 'dark'
    setTheme(next)
    setLocal(next)
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      onClick={toggle}
      className={className}
    >
      {dark ? (
        <svg viewBox="0 0 24 24" {...s} className="h-4.5 w-4.5 text-faint">
          <path d="M12 3v2m0 14v2M5.6 5.6l1.4 1.4m10 10 1.4 1.4M3 12h2m14 0h2M5.6 18.4 7 17m10-10 1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" {...s} className="h-4.5 w-4.5 text-faint">
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
        </svg>
      )}
      <span className="flex-1 text-start">{dark ? t.account.lightMode : t.account.darkMode}</span>
    </button>
  )
}
