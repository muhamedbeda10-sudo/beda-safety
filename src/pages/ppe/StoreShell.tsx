import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import type { Permission } from '../../lib/domain'
import { t } from '../../i18n/ar'

const TABS: { to: string; label: string; needs: Permission }[] = [
  { to: '/store', label: t.storeNav.stock, needs: 'store.view' },
  { to: '/store/requests', label: t.storeNav.requests, needs: 'store.view' },
  { to: '/store/returns', label: t.storeNav.returns, needs: 'store.returns' },
  { to: '/store/employees', label: t.storeNav.employees, needs: 'store.employees' },
  { to: '/store/items', label: t.storeNav.items, needs: 'store.catalogue' },
  { to: '/store/report', label: t.storeNav.report, needs: 'store.view' },
]

/** The store's own row of tabs — only the ones this person can open. */
export function StoreShell({ children }: { children: ReactNode }) {
  const { can } = useAuth()
  const tabs = TABS.filter((tab) => can(tab.needs))

  return (
    <div className="space-y-4">
      <nav className="hd-tabs no-print bg-transparent px-0">
        {tabs.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.to === '/store'}>
            {tab.label}
          </NavLink>
        ))}
      </nav>
      {children}
    </div>
  )
}
