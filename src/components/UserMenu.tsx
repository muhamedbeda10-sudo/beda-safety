import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { Modal, Field, inputCls, btnPrimary, btnSecondary } from './ui'
import { ThemeToggle } from './ThemeToggle'
import { t } from '../i18n/ar'

const s = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

function initials(name?: string | null): string {
  if (!name) return '?'
  const p = name.trim().split(/\s+/)
  return ((p[0]?.[0] ?? '') + (p[1]?.[0] ?? '')).toUpperCase()
}

/**
 * Avatar button with the account menu. Account actions live here — reachable
 * by every role — so the admin-only settings tab can stay admin-only.
 */
export function UserMenu() {
  const { role, profile, isAdmin, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showName, setShowName] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const itemCls =
    'flex w-full items-center gap-2.5 px-3 py-2.5 text-sm font-semibold text-body transition hover:bg-sunken'

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-full py-1 pe-1 ps-2 transition hover:bg-white/10"
      >
        <span className="hidden text-end leading-tight sm:block">
          <span className="block text-sm font-bold">{profile?.name}</span>
          <span className="block text-[11px] text-white/70">{t.roles[role ?? ''] ?? ''}</span>
        </span>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-xs font-extrabold ring-1 ring-white/25">
          {initials(profile?.name)}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          className="animate-sheet absolute end-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-hair bg-surface shadow-pop"
        >
          <div className="border-b border-hair px-3 py-3">
            <p className="truncate text-sm font-extrabold text-ink">{profile?.name}</p>
            <p className="text-xs text-mute">{t.roles[role ?? ''] ?? ''}</p>
          </div>

          {isAdmin && (
            <button
              type="button"
              className={itemCls}
              onClick={() => {
                setOpen(false)
                setShowName(true)
              }}
            >
              <svg viewBox="0 0 24 24" {...s} className="h-4.5 w-4.5 text-faint">
                <path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4L16.5 4.5Z" />
              </svg>
              {t.account.editName}
            </button>
          )}

          <ThemeToggle className={itemCls} />

          <button
            type="button"
            className={itemCls}
            onClick={() => {
              setOpen(false)
              setShowPassword(true)
            }}
          >
            <svg viewBox="0 0 24 24" {...s} className="h-4.5 w-4.5 text-faint">
              <path d="M15 7a4 4 0 1 1-3.9 5H7v3H4v-3H2.1A4 4 0 1 1 15 7Zm0 0v.01" />
            </svg>
            {t.account.changePassword}
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            className="flex w-full items-center gap-2.5 border-t border-hair px-3 py-2.5 text-sm font-bold text-danger transition hover:bg-danger/10"
          >
            <svg viewBox="0 0 24 24" {...s} className="h-4.5 w-4.5">
              <path d="M15 12H3m0 0 4-4m-4 4 4 4M11 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" />
            </svg>
            {t.common.logout}
          </button>
        </div>
      )}

      {showPassword && <ChangePasswordModal onClose={() => setShowPassword(false)} />}
      {showName && <EditNameModal current={profile?.name ?? ''} onClose={() => setShowName(false)} />}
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
    // the profile lives in AuthProvider state — a reload picks up the new name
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
        {err && <p className="rounded-xl bg-danger/10 p-3 text-sm font-semibold text-danger">{err}</p>}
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
          <p className="rounded-xl bg-good/10 p-3 text-sm font-semibold text-good">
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
          {err && <p className="rounded-xl bg-danger/10 p-3 text-sm font-semibold text-danger">{err}</p>}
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
