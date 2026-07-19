import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Field, inputCls, btnPrimary } from '../components/ui'
import { t } from '../i18n/ar'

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

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-700 text-white">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-9 w-9">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3Zm-3 9 2 2 4-4"
              />
            </svg>
          </div>
          <h1 className="text-xl font-extrabold text-slate-800">{t.appName}</h1>
          <p className="text-sm text-slate-500">{t.appTagline}</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <Field label={t.login.email}>
            <input
              type="email"
              required
              autoComplete="email"
              dir="ltr"
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label={t.login.password}>
            <input
              type="password"
              required
              autoComplete="current-password"
              dir="ltr"
              className={inputCls}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && (
            <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>
          )}
          <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
            {busy ? t.common.loading : t.login.submit}
          </button>
        </form>
      </div>
    </div>
  )
}
