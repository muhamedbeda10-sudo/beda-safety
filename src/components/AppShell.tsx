import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Logo } from './Logo'
import { t } from '../i18n/ar'

interface NavItem {
  to: string
  label: string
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
  more: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-[22px] w-[22px]">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  ),
}

function initials(name?: string | null): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase()
}

export function AppShell({ children }: { children: ReactNode }) {
  const { role, profile } = useAuth()
  const location = useLocation()

  const canInspect = role === 'inspector' || role === 'supervisor' || role === 'admin'
  const canReport = role === 'supervisor' || role === 'admin'

  const items: NavItem[] = [{ to: '/', label: t.nav.home, icon: icons.dashboard }]
  if (canInspect) {
    items.push({ to: '/scan', label: t.nav.scan, icon: icons.scan })
    items.push({ to: '/equipment', label: t.nav.equipment, icon: icons.equipment })
  }
  if (canReport) items.push({ to: '/report', label: t.nav.reports, icon: icons.reports })
  items.push({ to: '/more', label: t.nav.more, icon: icons.more })

  // full-screen pages (scanner) manage their own chrome
  const fullScreen = location.pathname === '/scan'

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      {!fullScreen && (
        <header className="no-print sticky top-0 z-40 border-b border-teal-900/40 bg-teal-800 text-white">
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
                    className={({ isActive }) =>
                      `flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                        isActive
                          ? 'bg-white text-teal-800 shadow-sm'
                          : 'text-white/75 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    {item.icon}
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </nav>
            <span className="md:hidden" />

            <div className="flex items-center gap-2.5 justify-self-end">
              <div className="hidden text-end leading-tight sm:block">
                <p className="text-sm font-bold">{profile?.name}</p>
                <p className="text-[11px] text-white/70">{t.roles[role ?? ''] ?? ''}</p>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-xs font-extrabold ring-1 ring-white/25">
                {initials(profile?.name)}
              </div>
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

      {/* Mobile: bottom tab bar */}
      <nav
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 backdrop-blur md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex max-w-lg items-stretch justify-center px-1 py-1.5">
          {items.map((item) => (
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
                      isActive ? 'bg-teal-700 text-white' : 'text-slate-400'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span
                    className={`text-[10.5px] font-bold leading-none transition ${
                      isActive ? 'text-teal-800' : 'text-slate-400'
                    }`}
                  >
                    {item.label}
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
