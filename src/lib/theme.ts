/**
 * Light or dark, remembered per device.
 *
 * Until someone picks a side the app follows the phone, which is what people
 * expect: the inspectors walk the factory at night with the screen at arm's
 * length, and a white page at 2am is the complaint you hear about. Once they
 * pick, the choice sticks and the system setting stops moving it.
 *
 * The same rule runs as an inline script in index.html so the class is on
 * <html> before first paint — React is too late to stop a white flash.
 */
export type Theme = 'light' | 'dark'

const KEY = 'linkmisr.theme'

/** The deliberate choice, or null while the device is still in charge. */
export function storedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

export function systemTheme(): Theme {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

export function currentTheme(): Theme {
  return storedTheme() ?? systemTheme()
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  // the browser chrome around the app should match the header it sits above
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'dark' ? '#151e2e' : '#ffffff')
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    /* private mode — it lasts until the tab closes, which is better than nothing */
  }
  applyTheme(theme)
}

/** Calls back when the device flips, for as long as nobody has chosen. */
export function watchSystemTheme(onChange: (theme: Theme) => void): () => void {
  if (typeof matchMedia !== 'function') return () => {}
  const mq = matchMedia('(prefers-color-scheme: dark)')
  const handler = () => {
    if (storedTheme() === null) onChange(mq.matches ? 'dark' : 'light')
  }
  mq.addEventListener('change', handler)
  return () => mq.removeEventListener('change', handler)
}
