import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { inputCls, btnPrimary } from '../components/ui'
import { Logo } from '../components/Logo'
import { t } from '../i18n/ar'

/** Full-screen navy background with a tiled LINKMISR watermark (ATC-style). */
function Watermark() {
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">
      <defs>
        {/* Both lines are forced to the same 230px width so the wordmark and
            its tagline align edge-to-edge, exactly like the official lockup. */}
        <pattern
          id="lm-watermark"
          width="380"
          height="150"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-16)"
        >
          <text
            x="0"
            y="42"
            fill="#ffffff"
            fillOpacity="0.07"
            fontSize="34"
            fontWeight="800"
            fontFamily="'Montserrat','IBM Plex Sans Arabic',sans-serif"
            textLength="230"
            lengthAdjust="spacingAndGlyphs"
          >
            LINKMISR
          </text>
          <text
            x="0"
            y="60"
            fill="#ffffff"
            fillOpacity="0.05"
            fontSize="9"
            fontWeight="700"
            textLength="230"
            lengthAdjust="spacing"
          >
            ADVANCED STORAGE SOLUTIONS
          </text>
          <text
            x="195"
            y="117"
            fill="#ffffff"
            fillOpacity="0.07"
            fontSize="34"
            fontWeight="800"
            fontFamily="'Montserrat','IBM Plex Sans Arabic',sans-serif"
            textLength="230"
            lengthAdjust="spacingAndGlyphs"
          >
            LINKMISR
          </text>
          <text
            x="195"
            y="135"
            fill="#ffffff"
            fillOpacity="0.05"
            fontSize="9"
            fontWeight="700"
            textLength="230"
            lengthAdjust="spacing"
          >
            ADVANCED STORAGE SOLUTIONS
          </text>
          {/* wrap-around copy of the offset lockup so the tile edge never cuts it */}
          <text
            x="-185"
            y="117"
            fill="#ffffff"
            fillOpacity="0.07"
            fontSize="34"
            fontWeight="800"
            fontFamily="'Montserrat','IBM Plex Sans Arabic',sans-serif"
            textLength="230"
            lengthAdjust="spacingAndGlyphs"
          >
            LINKMISR
          </text>
          <text
            x="-185"
            y="135"
            fill="#ffffff"
            fillOpacity="0.05"
            fontSize="9"
            fontWeight="700"
            textLength="230"
            lengthAdjust="spacing"
          >
            ADVANCED STORAGE SOLUTIONS
          </text>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#lm-watermark)" />
    </svg>
  )
}

export function LoginPage() {
  const { session, profile, loading, signIn } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!loading && session && profile) {
    const from = (location.state as { from?: string } | null)?.from ?? '/'
    return <Navigate to={from} replace />
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const err = await signIn(email.trim(), password)
    setBusy(false)
    if (err) setError(err)
  }

  const label = 'hd-label mb-1 block text-ink'

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-gradient-to-br from-navy to-navy-deep p-4">
      <Watermark />

      <div className="relative w-full max-w-sm rounded-3xl bg-surface p-7 shadow-pop">
        <div className="flex flex-col items-center text-center">
          <Logo showTagline className="items-center text-4xl sm:text-5xl" />
        </div>

        <div className="mt-6 mb-6 text-center">
          <h1 className="text-lg font-extrabold text-ink">{t.appTagline}</h1>
          <p className="mt-1 text-sm text-mute">{t.login.subtitle}</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className={label}>{t.login.email}</label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              dir="ltr"
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="login-password" className={label}>{t.login.password}</label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              dir="ltr"
              className={inputCls}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && (
            <p className="rounded-xl bg-danger-tint p-3 text-sm font-semibold text-danger">{error}</p>
          )}
          <button type="submit" disabled={busy} className={`${btnPrimary} mt-2 w-full`}>
            {busy ? t.common.loading : t.login.submit}
          </button>
        </form>
      </div>
    </div>
  )
}
