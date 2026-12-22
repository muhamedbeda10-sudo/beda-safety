import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Logo } from './Logo'
import { UserMenu } from './UserMenu'
import { WhatsNewDialog } from './WhatsNewDialog'
import { t } from '../i18n/ar'

interface NavItem {
  to: string
  label: string
  /** The bottom bar is narrow (up to eight slots) — some labels need a shorter form. */
  short?: string
  icon: ReactNode
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

const icons = {
  dashboard: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-[22px] w-[22px]">
      <path d="M4 13h6V4H4v9Zm0 7h6v-4H4v4Zm10 0h6v-9h-6v9Zm0-16v4h6V4h-6Z" />
    </svg>
  ),
  scan: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-[22px] w-[22px]">
      <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M3 12h18" />
    </svg>
  ),
  equipment: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-[22px] w-[22px]">
      <path d="M3 8l9-5 9 5v8l-9 5-9-5V8Zm9 5 9-5M12 13 3 8m9 5v8" />
    </svg>
  ),
  reports: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-[22px] w-[22px]">
      <path d="M4 19V5m0 14h16M8 15V9m4 6V6m4 9v-4" />
    </svg>
  ),
  store: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-[22px] w-[22px]">
      <path d="M3 9V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3M3 9h18M3 9l1.2 10a1 1 0 0 0 1 .9h13.6a1 1 0 0 0 1-.9L21 9M9 13h6" />
    </svg>
  ),
  risk: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-[22px] w-[22px]">
      <path d="M10.3 4.3 2.6 17.6A1.5 1.5 0 0 0 3.9 20h16.2a1.5 1.5 0 0 0 1.3-2.4L13.7 4.3a1.5 1.5 0 0 0-2.6 0ZM12 9v4m0 3h.01" />
    </svg>
  ),
  observations: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-[22px] w-[22px]">
      <path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" />
      <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
    </svg>
  ),
  permits: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-[22px] w-[22px]">
      <path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1ZM8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2M9 12l2 2 4-4M9 17h6" />
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-[22px] w-[22px]">
      <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 0 1-4 0v-.1A1.7 1.7 0 0 0 7.7 19.4l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1A1.7 1.7 0 0 0 3.6 13.6H3.4a2 2 0 0 1 0-4h.1A1.7 1.7 0 0 0 4.6 7.7l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.8.3H9.4a1.7 1.7 0 0 0 1-1.6V3.4a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.6 1h.2a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1Z" />
    </svg>
  ),
}

export function AppShell({ children }: { children: ReactNode }) {
  const { can, isAdmin } = useAuth()
  const location = useLocation()

  // Each tab is here because this person can do something on it, not because of
  // what they are called.
  const items: NavItem[] = [
    { to: '/', label: t.nav.home, short: t.nav.homeShort, icon: icons.dashboard },
  ]
  if (can('inspections.submit')) items.push({ to: '/scan', label: t.nav.scan, icon: icons.scan })
  if (can('inspections.view') || can('reports.view')) {
    items.push({ to: '/equipment', label: t.nav.equipment, icon: icons.equipment })
  }
  if (can('reports.view')) items.push({ to: '/report', label: t.nav.reports, icon: icons.reports })
  if (can('risk.view')) items.push({ to: '/risk', label: t.nav.risk, icon: icons.risk })
  if (can('observations.view')) {
    items.push({
      to: '/observations',
      label: t.nav.observations,
      short: t.nav.observationsShort,
      icon: icons.observations,
    })
  }
  if (can('permits.view')) {
    items.push({ to: '/permits', label: t.nav.permits, short: t.nav.permitsShort, icon: icons.permits })
  }
  if (can('store.view')) items.push({ to: '/store', label: t.nav.stock, icon: icons.store })

  // settings sit apart from the main tabs — a gear pinned to the far right
  const canSettings = isAdmin || can('holidays.manage') || can('updates.manage')
  const settingsItem: NavItem = { to: '/more', label: t.nav.settings, icon: icons.settings }
  const mobileItems = canSettings ? [...items, settingsItem] : items

  // full-screen pages (scanner) manage their own chrome
  const fullScreen = location.pathname === '/scan'

  return (
    <div className="flex min-h-dvh flex-col bg-sunken">
      {!fullScreen && (
        <header className="no-print sticky top-0 z-40 border-b border-teal-900/40 bg-teal-800 text-white dark:border-black/40 dark:bg-teal-900">
          <div className="grid h-16 grid-cols-[auto_1fr_auto] items-center gap-4 px-4 md:px-8">
            <Logo onDark className="text-lg" />

            {/* Desktop / tablet: centred segmented navigation */}
            <nav className="hidden justify-center md:flex">
              <div className="flex items-center gap-1 rounded-2xl bg-white/10 p-1 ring-1 ring-inset ring-white/10">
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    title={item.label}
                    aria-label={item.label}
                    className={({ isActive }) =>
                      `flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition 2xl:px-4 ${
                        isActive
                          ? 'bg-white text-teal-800 shadow-sm'
                          : 'text-white/75 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    {item.icon}
                    {/* with every tab granted the labels only fit on a wide screen */}
                    <span className="hidden xl:inline">{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </nav>
            <span className="md:hidden" />

            <div className="flex items-center gap-1.5 justify-self-end sm:gap-3">
              {canSettings && (
                <NavLink
                  to="/more"
                  title={t.nav.settings}
                  aria-label={t.nav.settings}
                  className={({ isActive }) =>
                    `hidden h-9 w-9 items-center justify-center rounded-full transition md:flex ${
                      isActive
                        ? 'bg-white text-teal-800'
                        : 'text-white/75 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  {icons.settings}
                </NavLink>
              )}
              <UserMenu />
            </div>
          </div>
        </header>
      )}

      <main
        className={
          fullScreen ? 'flex-1' : 'w-full flex-1 px-4 py-5 pb-28 md:px-8 md:py-8 md:pb-12'
        }
      >
        {children}
      </main>

      <WhatsNewDialog />

      {/* Mobile: bottom tab bar */}
      <nav
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-edge/80 bg-surface/95 backdrop-blur md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex max-w-lg items-stretch justify-center px-1 py-1.5">
          {mobileItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className="flex flex-1 flex-col items-center gap-1 rounded-xl py-1"
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-8 w-full max-w-[56px] items-center justify-center rounded-full transition ${
                      isActive ? 'bg-teal-700 text-white dark:bg-teal-600' : 'text-faint'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span
                    className={`w-full truncate px-0.5 text-center text-[10px] font-bold leading-none tracking-tight transition ${
                      isActive ? 'text-accent' : 'text-faint'
                    }`}
                  >
                    {item.short ?? item.label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
