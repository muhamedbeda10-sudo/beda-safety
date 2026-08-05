import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { Card, Modal, Field, inputCls, btnPrimary, btnSecondary } from '../components/ui'
import { t } from '../i18n/ar'

const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const menuIcons: Record<string, ReactNode> = {
  equipment: (
    <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
      <path d="M3 8l9-5 9 5v8l-9 5-9-5V8Zm9 5 9-5M12 13 3 8m9 5v8" />
    </svg>
  ),
  report: (
    <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
      <path d="M4 19V5m0 14h16M8 15v-4m4 4V8m4 7v-2" />
    </svg>
  ),
  users: (
    <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
      <path d="M16 19a4 4 0 0 0-8 0M20 19a4 4 0 0 0-3-3.9M4 19a4 4 0 0 1 3-3.9M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6-1a2.5 2.5 0 1 0 0-5M6 10a2.5 2.5 0 1 1 0-5" />
    </svg>
  ),
  holidays: (
    <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
      <path d="M8 3v3m8-3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 8 2 2 4-4" />
    </svg>
  ),
}

interface MoreLink {
  to: string
  label: string
  icon: ReactNode
}

function initials(name?: string | null): string {
  if (!name) return '?'
  const p = name.trim().split(/\s+/)
  return (p[0]?.[0] ?? '') + (p[1]?.[0] ?? '')
}

export function MorePage() {
  const { role, profile, signOut } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [showName, setShowName] = useState(false)

  const links: MoreLink[] = []
  if (role === 'inspector' || role === 'supervisor' || role === 'admin') {
    links.push({ to: '/equipment', label: t.nav.equipment, icon: menuIcons.equipment })
  }
  if (role === 'supervisor' || role === 'admin') {
    links.push({ to: '/report', label: t.nav.dailyReport, icon: menuIcons.report })
  }
  if (role === 'admin') {
    links.push({ to: '/admin/users', label: t.nav.users, icon: menuIcons.users })
    links.push({ to: '/admin/holidays', label: t.nav.holidays, icon: menuIcons.holidays })
  }

  return (
    <div className="space-y-5">
      {/* profile header */}
      <div className="flex items-center gap-4 rounded-3xl bg-gradient-to-l from-teal-800 to-teal-600 p-5 text-white shadow-card">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 text-xl font-extrabold ring-1 ring-white/20">
          {initials(profile?.name)}
        </div>
        <div>
          <p className="text-lg font-extrabold">{profile?.name}</p>
          <p className="text-sm text-white/75">{t.roles[role ?? ''] ?? ''}</p>
        </div>
      </div>

      {links.length > 0 && (
        <Card className="divide-y divide-slate-50 p-0">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="flex items-center gap-3 px-4 py-4 font-semibold text-slate-700 transition first:rounded-t-2xl last:rounded-b-2xl hover:bg-slate-50"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                {l.icon}
              </span>
              <span className="flex-1">{l.label}</span>
              <svg viewBox="0 0 24 24" {...s} className="h-5 w-5 text-slate-300 rtl:rotate-180">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </Link>
          ))}
        </Card>
      )}

      {role === 'admin' && (
      <button
        type="button"
        onClick={() => setShowName(true)}
        className="flex w-full items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-4 font-semibold text-slate-700 shadow-soft transition hover:bg-slate-50"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
          <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
            <path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4L16.5 4.5Z" />
          </svg>
        </span>
        <span className="flex-1 text-start">{t.account.editName}</span>
        <svg viewBox="0 0 24 24" {...s} className="h-5 w-5 text-slate-300 rtl:rotate-180">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
      )}

      <button
        type="button"
        onClick={() => setShowPassword(true)}
        className="flex w-full items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-4 font-semibold text-slate-700 shadow-soft transition hover:bg-slate-50"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
          <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
            <path d="M15 7a4 4 0 1 1-3.9 5H7v3H4v-3H2.1A4 4 0 1 1 15 7Zm0 0v.01" />
          </svg>
        </span>
        <span className="flex-1 text-start">{t.account.changePassword}</span>
        <svg viewBox="0 0 24 24" {...s} className="h-5 w-5 text-slate-300 rtl:rotate-180">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>

      <button
        type="button"
        onClick={() => void signOut()}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-100 bg-red-50 py-3.5 font-bold text-red-600 transition active:scale-[0.98]"
      >
        <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
          <path d="M15 12H3m0 0 4-4m-4 4 4 4M11 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" />
        </svg>
        {t.common.logout}
      </button>

      {showPassword && <ChangePasswordModal onClose={() => setShowPassword(false)} />}
      {showName && (
        <EditNameModal current={profile?.name ?? ''} onClose={() => setShowName(false)} />
      )}
    </div>
  )
}

function EditNameModal({ current, onClose }: { current: string; onClose: () => void }) {
  const [name, setName] = useState(current)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    const { error } = await supabase.rpc('fn_update_my_name', { p_name: name.trim() })
    setBusy(false)
    if (error) {
      setErr(error.message || t.errors.generic)
      return
    }
    // the profile lives in AuthProvider state — a reload picks up the new name everywhere
    window.location.reload()
  }

  return (
    <Modal title={t.account.editName} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t.account.yourName}>
          <input
            required
            minLength={2}
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        {err && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{err}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className={`${btnPrimary} flex-1`}>
            {busy ? t.common.saving : t.account.save}
          </button>
          <button type="button" onClick={onClose} className={btnSecondary}>
            {t.common.cancel}
          </button>
        </div>
      </form>
    </Modal>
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
          <p className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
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
          {err && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{err}</p>}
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
