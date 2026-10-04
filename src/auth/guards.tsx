import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'
import type { Permission } from '../lib/domain'
import { Spinner } from '../components/ui'
import { t } from '../i18n/ar'

/** Requires a signed-in user with an active profile. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, session, profile } = useAuth()
  const location = useLocation()

  if (loading) return <Spinner />
  if (!session || !profile) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }
  return <>{children}</>
}

/**
 * Requires one of the given permissions. The database enforces authorization
 * regardless — this only keeps the UI honest.
 */
export function RequirePermission({
  any,
  children,
}: {
  any: Permission[]
  children: ReactNode
}) {
  const { can } = useAuth()
  if (!any.some(can)) {
    return (
      <div className="p-6 text-center font-bold text-danger">{t.errors.forbidden}</div>
    )
  }
  return <>{children}</>
}

/** The people-and-permissions screen. Being an administrator is not a grant. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth()
  if (!isAdmin) {
    return <div className="p-6 text-center font-bold text-danger">{t.errors.forbidden}</div>
  }
  return <>{children}</>
}
