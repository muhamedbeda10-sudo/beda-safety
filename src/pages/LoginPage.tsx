import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Field, inputCls, btnPrimary } from '../components/ui'
import { Logo } from '../components/Logo'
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
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-slate-50 to-slate-100 p-4">
      <div className="w-full max-w-sm rounded-3xl border border-slate-100 bg-white p-7 shadow-card">
        <div className="mb-7 flex flex-col items-center text-center">
          <Logo showTagline className="items-center text-4xl" />
          <p className="mt-4 text-sm font-semibold text-slate-500">{t.appTagline}</p>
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
