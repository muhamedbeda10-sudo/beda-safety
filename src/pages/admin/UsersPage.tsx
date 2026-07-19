import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Profile, Role } from '../../lib/domain'
import { useAuth } from '../../auth/AuthProvider'
import { Card, Spinner, ErrorBox, PageHeader, Badge, inputCls } from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

const roles: Role[] = ['inspector', 'storekeeper', 'admin']

export function UsersPage() {
  const queryClient = useQueryClient()
  const { profile: me } = useAuth()

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['users-admin'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').order('name')
      if (error) throw error
      return (data ?? []) as Profile[]
    },
  })

  async function setRole(user: Profile, role: string) {
    const { error: err } = await supabase.from('profiles').update({ role }).eq('id', user.id)
    if (err) window.alert(dbErrorMessage(err))
    await queryClient.invalidateQueries({ queryKey: ['users-admin'] })
  }

  async function toggleActive(user: Profile) {
    if (user.is_active && !window.confirm(t.users.deactivateConfirm)) return
    const { error: err } = await supabase
      .from('profiles')
      .update({ is_active: !user.is_active })
      .eq('id', user.id)
    if (err) window.alert(dbErrorMessage(err))
    await queryClient.invalidateQueries({ queryKey: ['users-admin'] })
  }

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  return (
    <div className="space-y-4">
      <PageHeader title={t.users.title} />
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
                  <button
                    type="button"
                    className={`text-sm font-bold ${user.is_active ? 'text-red-600' : 'text-emerald-600'}`}
                    onClick={() => void toggleActive(user)}
                  >
                    {user.is_active ? t.common.deactivate : t.common.activate}
                  </button>
                </div>
              )}
            </div>
          </Card>
        )
      })}
    </div>
  )
}
