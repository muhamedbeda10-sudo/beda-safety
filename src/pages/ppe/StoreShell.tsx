import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { t } from '../../i18n/ar'

const TABS = [
  { to: '/store', label: t.storeNav.stock },
  { to: '/store/requests', label: t.storeNav.requests },
  { to: '/store/returns', label: t.storeNav.returns },
  { to: '/store/employees', label: t.storeNav.employees },
  { to: '/store/items', label: t.storeNav.items },
  { to: '/store/report', label: t.storeNav.report },
]

/** The store's own row of tabs. The whole section is administrators only. */
export function StoreShell({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4">
      <nav className="no-print -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="flex w-max min-w-full gap-1.5 rounded-2xl bg-raised/70 p-1 dark:bg-black/30">
          {TABS.map((tab) => (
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
