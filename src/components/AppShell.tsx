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

const icons = {
  home: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5" />
    </svg>
  ),
  scan: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
      <path
        strokeLinecap="round"
        d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M3 12h18"
      />
    </svg>
  ),
  equipment: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 3v2m6-2v2M7 7h10a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm2 5h6m-6 4h4"
      />
    </svg>
  ),
  stock: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 8l9-5 9 5v8l-9 5-9-5V8Zm9 5 9-5M12 13 3 8m9 5v8"
      />
    </svg>
  ),
  more: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6">
      <path
        strokeLinecap="round"
        d="M4 6h16M4 12h16M4 18h16"
      />
    </svg>
  ),
}

export function AppShell({ children }: { children: ReactNode }) {
  const { role, profile } = useAuth()
  const location = useLocation()

  const items: NavItem[] = [{ to: '/', label: t.nav.home, icon: icons.home }]
  if (role === 'inspector' || role === 'admin') {
    items.push({ to: '/scan', label: t.nav.scan, icon: icons.scan })
    items.push({ to: '/equipment', label: t.nav.equipment, icon: icons.equipment })
  }
  items.push({ to: '/more', label: t.nav.more, icon: icons.more })

  // full-screen pages (scanner) manage their own chrome
  const fullScreen = location.pathname === '/scan'

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col">
      {!fullScreen && (
        <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-teal-800 text-white shadow">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-baseline gap-2">
              <Logo onDark className="text-lg" />
              <span className="text-sm font-semibold text-white/75">Safety</span>
            </div>
            <span className="text-xs opacity-90">
              {profile?.name} · {t.roles[role ?? ''] ?? ''}
            </span>
          </div>
          {/* Desktop / tablet: navigation lives in the top bar */}
          <nav className="hidden border-t border-teal-700/60 md:block">
            <div className="flex">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-2 px-4 py-2.5 text-sm font-bold transition ${
                      isActive
                        ? 'bg-teal-900 text-white'
                        : 'text-teal-100/80 hover:bg-teal-700/60 hover:text-white'
                    }`
                  }
                >
                  {item.icon}
                  {item.label}
                </NavLink>
              ))}
            </div>
          </nav>
        </header>
      )}

      <main className={fullScreen ? 'flex-1' : 'flex-1 px-4 py-4 pb-24 md:pb-8'}>{children}</main>

      {/* Mobile: bottom tab bar */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white shadow-[0_-2px_8px_rgba(0,0,0,0.06)] md:hidden">
        <div className="mx-auto flex max-w-3xl">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-bold transition ${
                  isActive ? 'text-teal-700' : 'text-slate-400'
                }`
              }
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
