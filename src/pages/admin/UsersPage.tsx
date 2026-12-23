import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Permission, Profile, ProfileMember, Role } from '../../lib/domain'
import {
  ASSIGNABLE_ROLES,
  ALL_PERMISSIONS,
  PERMISSION_GROUPS,
  PERMISSION_REQUIRES,
} from '../../lib/domain'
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
  selectCls,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'
import { callAdminUsers } from '../../lib/adminUsers'

/**
 * What a person may be given. 'owner' is not on the list: there is one, it is
 * set in the database, and no screen hands it out.
 */
const roles: Role[] = ASSIGNABLE_ROLES

/** Ticking a permission implies the one it is useless without. */
function withPrerequisites(picked: Set<string>): Set<string> {
  const out = new Set(picked)
  for (const p of picked) {
    let need = PERMISSION_REQUIRES[p as Permission]
    while (need) {
      out.add(need)
      need = PERMISSION_REQUIRES[need]
    }
  }
  return out
}

/**
 * What one ordinary person may do. Administrators never appear here — they can
 * do everything, and the list would be a wall of ticks nobody could change.
 */
function PermissionsModal({ user, onClose }: { user: Profile; onClose: () => void }) {
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const { data, isPending, error } = useQuery({
    queryKey: ['user-permissions', user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profile_permissions')
        .select('permission')
        .eq('profile_id', user.id)
      if (error) throw error
      return (data ?? []).map((r) => r.permission)
    },
  })

  const current = picked ?? new Set(data ?? [])

  function toggle(permission: Permission, on: boolean) {
    const next = new Set(current)
    if (on) {
      next.add(permission)
      // tick what this one is useless without
      for (const p of withPrerequisites(new Set([permission]))) next.add(p)
    } else {
      next.delete(permission)
      // and drop whatever has just been left dangling
      for (const p of ALL_PERMISSIONS) {
        if (next.has(p) && withPrerequisites(new Set([p])).has(permission)) next.delete(p)
      }
    }
    setPicked(next)
  }

  async function save() {
    setErr(null)
    setBusy(true)
    const before = new Set(data ?? [])
    const added = [...current].filter((p) => !before.has(p))
    const removed = [...before].filter((p) => !current.has(p))

    if (added.length > 0) {
      const { error: e } = await supabase
        .from('profile_permissions')
        .insert(added.map((permission) => ({ profile_id: user.id, permission })))
      if (e) {
        setBusy(false)
        setErr(dbErrorMessage(e))
        return
      }
    }
    if (removed.length > 0) {
      const { error: e } = await supabase
        .from('profile_permissions')
        .delete()
        .eq('profile_id', user.id)
        .in('permission', removed)
      if (e) {
        setBusy(false)
        setErr(dbErrorMessage(e))
        return
      }
    }
    setBusy(false)
    onClose()
  }

  return (
    <Modal title={`${t.users.permissions} — ${user.name}`} onClose={onClose}>
      {isPending ? (
        <Spinner />
      ) : error ? (
        <ErrorBox message={dbErrorMessage(error)} />
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-mute">{t.users.permissionsHint}</p>
          {PERMISSION_GROUPS.map((group) => (
            <div key={group.key}>
              <p className="mb-2 text-sm font-bold text-ink">
                {t.permissionGroups[group.key]}
              </p>
              <div className="divide-y divide-hair rounded-xl border border-hair">
                {group.permissions.map((permission) => (
                  <label
                    key={permission}
                    className="flex cursor-pointer items-start gap-3 p-3"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
                      checked={current.has(permission)}
                      onChange={(e) => toggle(permission, e.target.checked)}
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold text-body">
                        {t.permissions[permission]}
                      </span>
                      <span className="block text-xs text-faint">
                        {t.permissionHints[permission]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
          {err && <ErrorBox message={err} />}
          <button type="button" disabled={busy} className={`${btnPrimary} w-full`} onClick={() => void save()}>
            {busy ? t.common.saving : t.common.save}
          </button>
        </div>
      )}
    </Modal>
  )
}

export function UsersPage() {
  const queryClient = useQueryClient()
  const { profile: me, isOwner } = useAuth()
  const [showAdd, setShowAdd] = useState(false)
  const [permissionsFor, setPermissionsFor] = useState<Profile | null>(null)
  const [resetFor, setResetFor] = useState<Profile | null>(null)
  const [membersFor, setMembersFor] = useState<Profile | null>(null)
  const [renameFor, setRenameFor] = useState<Profile | null>(null)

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

  async function removeUser(user: Profile) {
    if (!window.confirm(`${t.users.deleteUserConfirm}\n\n${user.name}`)) return
    try {
      await callAdminUsers({ action: 'delete_user', user_id: user.id })
      await reload()
    } catch (e) {
      window.alert((e as Error).message)
    }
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

  // An administrator may only act on ordinary people. The owner's row, and
  // every other administrator's, is the owner's business — which is the whole
  // reason the owner exists.
  const mayManage = (user: Profile) => isOwner || user.role === 'user'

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
      <p className="rounded-xl bg-info-tint p-3 text-sm text-info">{t.users.hint}</p>

      {data.map((user) => {
        const isSelf = user.id === me?.id
        return (
          <Card key={user.id}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="font-bold text-ink">{user.name}</p>
                  {mayManage(user) && (
                    <button
                      type="button"
                      className="text-sm font-bold text-accent"
                      onClick={() => setRenameFor(user)}
                    >
                      {t.users.editName}
                    </button>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Badge tone={user.is_active ? 'green' : 'slate'}>
                    {user.is_active ? t.common.active : t.common.inactive}
                  </Badge>
                  <Badge tone={user.role === 'user' ? 'slate' : 'teal'}>
                    {t.roles[user.role]}
                  </Badge>
                </div>
                {/* a personal password is a way into this account, so it
                    follows the same rule as everything else on the card */}
                {mayManage(user) && (
                <button
                  type="button"
                  className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-accent"
                  onClick={() => setMembersFor(user)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  {t.users.manageMembers}
                </button>
                )}
              </div>

              {!isSelf && mayManage(user) && (
                <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                  {isOwner && user.role !== 'owner' && (
                    <select
                      aria-label={`${t.users.role}: ${user.name}`}
                      className={`${selectCls} sm:w-44`}
                      value={user.role}
                      onChange={(e) => void setRole(user, e.target.value)}
                    >
                      {roles.map((r) => (
                        <option key={r} value={r}>
                          {t.roles[r]}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:justify-end">
                    {user.role === 'user' && (
                      <button
                        type="button"
                        className="text-sm font-bold text-accent"
                        onClick={() => setPermissionsFor(user)}
                      >
                        {t.users.permissions}
                      </button>
                    )}
                    <button
                      type="button"
                      className="text-sm font-bold text-accent"
                      onClick={() => setResetFor(user)}
                    >
                      {t.users.resetPassword}
                    </button>
                    <button
                      type="button"
                      className={`text-sm font-bold ${user.is_active ? 'text-warn' : 'text-good'}`}
                      onClick={() => void toggleActive(user)}
                    >
                      {user.is_active ? t.common.deactivate : t.common.activate}
                    </button>
                    <button
                      type="button"
                      className="text-sm font-bold text-danger"
                      onClick={() => void removeUser(user)}
                    >
                      {t.users.deleteUser}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </Card>
        )
      })}

      {showAdd && <AddUserModal onClose={() => setShowAdd(false)} onCreated={reload} />}
      {permissionsFor && (
        <PermissionsModal user={permissionsFor} onClose={() => setPermissionsFor(null)} />
      )}
      {resetFor && <ResetPasswordModal user={resetFor} onClose={() => setResetFor(null)} />}
      {membersFor && <MembersModal user={membersFor} onClose={() => setMembersFor(null)} />}
      {renameFor && (
        <RenameUserModal user={renameFor} onClose={() => setRenameFor(null)} onSaved={reload} />
      )}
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
  const [role, setRole] = useState<Role>('user')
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
          <p className="rounded-lg bg-good-tint p-3 text-sm font-semibold text-good">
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
              className={selectCls}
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
            <p className="rounded-lg bg-danger-tint p-3 text-sm font-semibold text-danger">{err}</p>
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
          <p className="rounded-lg bg-good-tint p-3 text-sm font-semibold text-good">
            {t.users.passwordChanged}
          </p>
          <button type="button" className={`${btnPrimary} w-full`} onClick={onClose}>
            {t.common.close}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="font-bold text-ink">{user.name}</p>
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
            <p className="rounded-lg bg-danger-tint p-3 text-sm font-semibold text-danger">{err}</p>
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

/** Shared logins (e.g. hse1@) are used by several inspectors — list them here so
 *  each person picks their name before inspecting and it lands on the record. */
function MembersModal({ user, onClose }: { user: Profile; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [passwordFor, setPasswordFor] = useState<ProfileMember | null>(null)
  const [renameMember, setRenameMember] = useState<ProfileMember | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['profile-members-admin', user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profile_members')
        .select('*')
        .eq('profile_id', user.id)
        .order('sort_order')
      if (error) throw error
      return (data ?? []) as ProfileMember[]
    },
  })
  const members = data ?? []

  function reload() {
    return queryClient.invalidateQueries({ queryKey: ['profile-members-admin', user.id] })
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    const value = name.trim()
    // no password means no way in: a listed person must be able to sign in
    if (!value || password.length < 6) return
    setErr(null)
    setBusy(true)
    const nextOrder = members.reduce((max, m) => Math.max(max, m.sort_order), 0) + 1
    const { data: created, error: insErr } = await supabase
      .from('profile_members')
      .insert({ profile_id: user.id, name: value, sort_order: nextOrder })
      .select('id')
      .single()
    if (insErr) {
      setErr(dbErrorMessage(insErr))
      setBusy(false)
      return
    }
    const { error: pwErr } = await supabase.rpc('fn_set_member_password', {
      p_member_id: created.id,
      p_password: password,
    })
    if (pwErr) setErr(dbErrorMessage(pwErr))
    setName('')
    setPassword('')
    await reload()
    setBusy(false)
  }

  async function saveMemberName(member: ProfileMember, value: string) {
    const { error: nameErr } = await supabase
      .from('profile_members')
      .update({ name: value })
      .eq('id', member.id)
    if (nameErr) {
      setErr(dbErrorMessage(nameErr))
      return false
    }
    await reload()
    return true
  }

  async function savePassword(member: ProfileMember, value: string) {
    const { error: pwErr } = await supabase.rpc('fn_set_member_password', {
      p_member_id: member.id,
      p_password: value,
    })
    if (pwErr) {
      setErr(dbErrorMessage(pwErr))
      return false
    }
    await reload()
    return true
  }

  async function remove(member: ProfileMember) {
    if (!window.confirm(`${t.users.memberDeleteConfirm}\n\n${member.name}`)) return
    setErr(null)
    const { error: delErr } = await supabase.from('profile_members').delete().eq('id', member.id)
    if (delErr) setErr(dbErrorMessage(delErr))
    else await reload()
  }

  return (
    <Modal title={`${t.users.members} — ${user.name}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="rounded-lg bg-info-tint p-3 text-sm text-info">{t.users.membersHint}</p>

        {isPending ? (
          <Spinner />
        ) : error ? (
          <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
        ) : members.length === 0 ? (
          <p className="rounded-lg bg-sunken p-3 text-sm text-body">{t.users.noMembers}</p>
        ) : (
          <ul className="divide-y divide-hair rounded-xl border border-edge">
            {members.map((m) => (
              <li key={m.id} className="px-3 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 flex-1 truncate font-semibold text-ink">{m.name}</p>
                  <button
                    type="button"
                    className="shrink-0 text-sm font-bold text-danger"
                    onClick={() => void remove(m)}
                  >
                    {t.common.delete}
                  </button>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-3">
                  <span
                    className={`text-xs font-semibold ${m.has_password ? 'text-good' : 'text-faint'}`}
                  >
                    {m.has_password ? t.users.hasPassword : t.users.noPassword}
                  </span>
                  <div className="flex shrink-0 items-center gap-3">
                    <button
                      type="button"
                      className="text-sm font-bold text-accent"
                      onClick={() => setRenameMember(m)}
                    >
                      {t.users.renameMember}
                    </button>
                    <button
                      type="button"
                      className="text-sm font-bold text-accent"
                      onClick={() => setPasswordFor(m)}
                    >
                      {m.has_password ? t.users.changePassword : t.users.setPassword}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={add} className="space-y-3">
          <Field label={t.users.memberName}>
            <input
              type="text"
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label={t.users.memberPassword} hint={t.users.memberPasswordHint}>
            <input
              type="text"
              required
              minLength={6}
              dir="ltr"
              autoComplete="off"
              className={inputCls}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {err && (
            <p className="rounded-lg bg-danger-tint p-3 text-sm font-semibold text-danger">{err}</p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy || !name.trim() || password.length < 6}
              className={`${btnPrimary} flex-1`}
            >
              {busy ? t.common.saving : t.users.addMember}
            </button>
            <button type="button" onClick={onClose} className={btnSecondary}>
              {t.common.close}
            </button>
          </div>
        </form>
      </div>

      {passwordFor && (
        <MemberPasswordModal
          member={passwordFor}
          onClose={() => setPasswordFor(null)}
          onSave={savePassword}
        />
      )}
      {renameMember && (
        <RenameMemberModal
          member={renameMember}
          onClose={() => setRenameMember(null)}
          onSave={saveMemberName}
        />
      )}
    </Modal>
  )
}

/** Sets or removes one person's own sign-in password. */
function MemberPasswordModal({
  member,
  onClose,
  onSave,
}: {
  member: ProfileMember
  onClose: () => void
  onSave: (member: ProfileMember, value: string) => Promise<boolean>
}) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    const ok = await onSave(member, password)
    setBusy(false)
    if (ok) onClose()
    else setErr(t.errors.generic)
  }

  return (
    <Modal title={`${t.users.memberPassword} — ${member.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t.users.memberPassword} hint={t.users.memberPasswordHint}>
          <input
            type="text"
            required
            minLength={6}
            dir="ltr"
            autoComplete="off"
            className={inputCls}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {err && <p className="rounded-lg bg-danger-tint p-3 text-sm font-semibold text-danger">{err}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className={`${btnPrimary} flex-1`}>
            {busy ? t.common.saving : t.common.save}
          </button>
          <button type="button" onClick={onClose} className={btnSecondary}>
            {t.common.cancel}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** Admins may correct anyone's display name, their own included. */
function RenameUserModal({
  user,
  onClose,
  onSaved,
}: {
  user: Profile
  onClose: () => void
  onSaved: () => Promise<unknown>
}) {
  const [name, setName] = useState(user.name)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = name.trim()
    if (!value) return
    setErr(null)
    setBusy(true)
    const { error } = await supabase.from('profiles').update({ name: value }).eq('id', user.id)
    setBusy(false)
    if (error) setErr(dbErrorMessage(error))
    else {
      await onSaved()
      onClose()
    }
  }

  return (
    <Modal title={t.users.editNameTitle} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t.users.userName}>
          <input
            type="text"
            required
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        {err && <p className="rounded-lg bg-danger-tint p-3 text-sm font-semibold text-danger">{err}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={busy || !name.trim()} className={`${btnPrimary} flex-1`}>
            {busy ? t.common.saving : t.common.save}
          </button>
          <button type="button" onClick={onClose} className={btnSecondary}>
            {t.common.cancel}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** Corrects a person's name. Past inspections keep the name they were signed
 *  with — that is the record of who did the work at the time. */
function RenameMemberModal({
  member,
  onClose,
  onSave,
}: {
  member: ProfileMember
  onClose: () => void
  onSave: (member: ProfileMember, value: string) => Promise<boolean>
}) {
  const [name, setName] = useState(member.name)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = name.trim()
    if (!value) return
    setBusy(true)
    const ok = await onSave(member, value)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Modal title={t.users.renameMemberTitle} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t.users.memberName}>
          <input
            type="text"
            required
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <div className="flex gap-2">
          <button type="submit" disabled={busy || !name.trim()} className={`${btnPrimary} flex-1`}>
            {busy ? t.common.saving : t.common.save}
          </button>
          <button type="button" onClick={onClose} className={btnSecondary}>
            {t.common.cancel}
          </button>
        </div>
      </form>
    </Modal>
  )
}
