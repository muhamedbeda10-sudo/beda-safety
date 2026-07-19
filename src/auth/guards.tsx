import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'
import type { Role } from '../lib/domain'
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
 * Requires one of the given roles. The database enforces authorization
 * regardless — this only keeps the UI honest.
 */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { role } = useAuth()
  if (!role || !roles.includes(role)) {
    return (
      <div className="p-6 text-center font-bold text-red-700">{t.errors.forbidden}</div>
    )
  }
  return <>{children}</>
}
