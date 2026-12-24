import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { PageHeader } from '../../components/ui'
import { t } from '../../i18n/ar'

/** The waste section's title and its row of tabs. */
export function WasteShell({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4">
      <PageHeader title={t.waste.title} subtitle={t.waste.subtitle} />
      <nav className="hd-tabs no-print bg-transparent px-0">
        <NavLink to="/waste" end>
          {t.waste.tabs.pickups}
        </NavLink>
        <NavLink to="/waste/monthly">{t.waste.tabs.monthly}</NavLink>
        <NavLink to="/waste/companies">{t.waste.tabs.companies}</NavLink>
      </nav>
      {children}
    </div>
  )
}
