import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Profile, Role } from '../../lib/domain'
import { useAuth } from '../../auth/AuthProvider'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  Badge,
  Modal,
  Field,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'
import { callAdminUsers } from '../../lib/adminUsers'

const roles: Role[] = ['inspector', 'supervisor', 'storekeeper', 'admin']

export function UsersPage() {
  const queryClient = useQueryClient()
  const { profile: me } = useAuth()
  const [showAdd, setShowAdd] = useState(false)
  const [resetFor, setResetFor] = useState<Profile | null>(null)

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['users-admin'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').order('name')
      if (error) throw error
      return (data ?? []) as Profile[]
    },
  })

  function reload() {
    return queryClient.invalidateQueries({ queryKey: ['users-admin'] })
  }

  async function setRole(user: Profile, role: string) {
    const { error: err } = await supabase.from('profiles').update({ role }).eq('id', user.id)
    if (err) window.alert(dbErrorMessage(err))
    await reload()
  }

  async function toggleActive(user: Profile) {
    if (user.is_active && !window.confirm(t.users.deactivateConfirm)) return
    const { error: err } = await supabase
      .from('profiles')
      .update({ is_active: !user.is_active })
      .eq('id', user.id)
    if (err) window.alert(dbErrorMessage(err))
    await reload()
  }

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.users.title}
        action={
          <button type="button" className={btnPrimary} onClick={() => setShowAdd(true)}>
            + {t.users.addUser}
          </button>
        }
      />
      <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">{t.users.hint}</p>

      {data.map((user) => {
        const isSelf = user.id === me?.id
        return (
          <Card key={user.id}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-800">{user.name}</p>
                <div className="mt-1 flex items-center gap-2">
                  <Badge tone={user.is_active ? 'green' : 'slate'}>
                    {user.is_active ? t.common.active : t.common.inactive}
                  </Badge>
                  {isSelf && <Badge tone="teal">{t.roles[user.role]}</Badge>}
                </div>
              </div>
              {!isSelf && (
                <div className="flex flex-col items-end gap-2">
                  <select
                    className={`${inputCls} w-36 py-1.5 text-sm`}
                    value={user.role}
                    onChange={(e) => void setRole(user, e.target.value)}
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>
                        {t.roles[r]}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="text-sm font-bold text-teal-700"
                      onClick={() => setResetFor(user)}
                    >
                      {t.users.resetPassword}
                    </button>
                    <button
                      type="button"
                      className={`text-sm font-bold ${user.is_active ? 'text-red-600' : 'text-emerald-600'}`}
                      onClick={() => void toggleActive(user)}
                    >
                      {user.is_active ? t.common.deactivate : t.common.activate}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </Card>
        )
      })}

      {showAdd && <AddUserModal onClose={() => setShowAdd(false)} onCreated={reload} />}
      {resetFor && <ResetPasswordModal user={resetFor} onClose={() => setResetFor(null)} />}
    </div>
  )
}

function AddUserModal({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: () => Promise<unknown>
}) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('inspector')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    try {
      await callAdminUsers({
        action: 'create_user',
        email: email.trim(),
        name: name.trim(),
        password,
        role,
      })
      await onCreated()
      setDone(true)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={t.users.addUserTitle} onClose={onClose}>
      {done ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
            {t.users.created}
          </p>
          <button type="button" className={`${btnPrimary} w-full`} onClick={onClose}>
            {t.common.close}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label={t.users.email}>
            <input
              type="email"
              required
              dir="ltr"
              autoComplete="off"
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label={t.users.userName}>
            <input
              type="text"
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label={t.users.password} hint={t.users.passwordHint}>
            <input
              type="text"
              required
              dir="ltr"
              autoComplete="off"
              className={inputCls}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label={t.users.role}>
            <select
              className={inputCls}
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {t.roles[r]}
                </option>
              ))}
            </select>
          </Field>
          {err && (
            <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{err}</p>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={`${btnPrimary} flex-1`}>
              {busy ? t.common.saving : t.users.create}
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

function ResetPasswordModal({ user, onClose }: { user: Profile; onClose: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    try {
      await callAdminUsers({ action: 'set_password', user_id: user.id, password })
      setDone(true)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={t.users.resetPasswordTitle} onClose={onClose}>
      {done ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
            {t.users.passwordChanged}
          </p>
          <button type="button" className={`${btnPrimary} w-full`} onClick={onClose}>
            {t.common.close}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="font-bold text-slate-800">{user.name}</p>
          <Field label={t.account.newPassword} hint={t.users.passwordHint}>
            <input
              type="text"
              required
              dir="ltr"
              autoComplete="off"
              className={inputCls}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
