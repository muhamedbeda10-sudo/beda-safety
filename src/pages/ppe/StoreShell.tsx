import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { t } from '../../i18n/ar'

interface Tab {
  to: string
  label: string
  /** roles that may open it; everyone who reaches the store can see the rest */
  writeOnly?: boolean
}

const TABS: Tab[] = [
  { to: '/store', label: t.storeNav.stock },
  { to: '/store/issue', label: t.storeNav.issue, writeOnly: true },
  { to: '/store/returns', label: t.storeNav.returns, writeOnly: true },
  { to: '/store/employees', label: t.storeNav.employees },
  { to: '/store/items', label: t.storeNav.items },
  { to: '/store/report', label: t.storeNav.report },
]

/**
 * The store's own row of tabs. Supervisors read the stock and the report but
 * never issue, so the two writing tabs are simply not drawn for them.
 */
export function StoreShell({ children }: { children: ReactNode }) {
  const { role } = useAuth()
  const canWrite = role === 'storekeeper' || role === 'admin'

  return (
    <div className="space-y-4">
      <nav className="no-print -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="flex w-max min-w-full gap-1.5 rounded-2xl bg-slate-200/70 p-1">
          {TABS.filter((tab) => canWrite || !tab.writeOnly).map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.to === '/store'}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                  isActive ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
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
