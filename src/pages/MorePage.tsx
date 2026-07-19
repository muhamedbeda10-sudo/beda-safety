import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import {
  Card,
  Modal,
  Field,
  inputCls,
  btnPrimary,
  btnSecondary,
  btnDanger,
} from '../components/ui'
import { t } from '../i18n/ar'

interface MoreLink {
  to: string
  label: string
}

export function MorePage() {
  const { role, profile, signOut } = useAuth()
  const [showPassword, setShowPassword] = useState(false)

  const links: MoreLink[] = []
  if (role === 'inspector' || role === 'admin') {
    links.push({ to: '/equipment', label: t.nav.equipment })
    links.push({ to: '/report', label: t.nav.dailyReport })
  }
  if (role === 'admin') {
    links.push({ to: '/admin/users', label: t.nav.users })
  }

  return (
    <div className="space-y-4">
      <Card>
        <p className="font-bold text-slate-800">{profile?.name}</p>
        <p className="text-sm text-slate-500">{t.roles[role ?? ''] ?? ''}</p>
      </Card>

      {links.length > 0 && (
        <Card className="divide-y divide-slate-100 p-0">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="flex items-center justify-between px-4 py-3.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              {l.label}
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-5 w-5 rotate-180 text-slate-400"
              >
                <path
                  fillRule="evenodd"
                  d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.168 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z"
                  clipRule="evenodd"
                />
              </svg>
            </Link>
          ))}
        </Card>
      )}

      <button
        type="button"
        onClick={() => setShowPassword(true)}
        className={`${btnSecondary} w-full`}
      >
        {t.account.changePassword}
      </button>

      <button type="button" onClick={() => void signOut()} className={`${btnDanger} w-full`}>
        {t.common.logout}
      </button>

      {showPassword && <ChangePasswordModal onClose={() => setShowPassword(false)} />}
    </div>
  )
}

function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    if (password.length < 6) {
      setErr(t.errors.weakPassword)
      return
    }
    if (password !== confirm) {
      setErr(t.account.mismatch)
      return
    }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) {
      setErr(error.message || t.errors.generic)
      return
    }
    setDone(true)
  }

  return (
    <Modal title={t.account.changePassword} onClose={onClose}>
      {done ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
            {t.account.changed}
          </p>
          <button type="button" className={`${btnPrimary} w-full`} onClick={onClose}>
            {t.common.close}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label={t.account.newPassword} hint={t.users.passwordHint}>
            <input
              type="password"
              required
              dir="ltr"
              autoComplete="new-password"
              className={inputCls}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label={t.account.confirmPassword}>
            <input
              type="password"
              required
              dir="ltr"
              autoComplete="new-password"
              className={inputCls}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
          {err && (
            <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{err}</p>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={`${btnPrimary} flex-1`}>
              {busy ? t.common.saving : t.account.save}
            </button>
            <button type="button" onClick={onClose} className={btnSecondary}>
              {t.common.cancel}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
