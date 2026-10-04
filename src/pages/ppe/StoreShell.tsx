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
      <nav className="no-print -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="flex w-max min-w-full gap-1.5 rounded-2xl bg-raised/70 p-1 dark:bg-black/30">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.to === '/store'}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                  isActive ? 'bg-surface text-accent shadow-sm dark:bg-raised' : 'text-mute hover:text-body'
                }`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </div>
      </nav>
      {children}
    </div>
  )
}
