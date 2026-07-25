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

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.75 } as const

const icons = {
  home: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-6 w-6">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5" />
    </svg>
  ),
  scan: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-6 w-6">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M3 12h18"
      />
    </svg>
  ),
  equipment: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-6 w-6">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 3v2m6-2v2M7 7h10a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm2 5h6m-6 4h4"
      />
    </svg>
  ),
  more: (
    <svg viewBox="0 0 24 24" {...stroke} className="h-6 w-6">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  ),
}

function initials(name?: string | null): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  return (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')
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
    <div className="flex min-h-dvh flex-col">
      {!fullScreen && (
        <header className="no-print sticky top-0 z-40 bg-gradient-to-l from-teal-800 to-teal-700 text-white shadow-soft">
          <div className="mx-auto max-w-6xl">
            <div className="flex items-center justify-between px-4 py-3 md:px-6">
              <div className="flex items-center gap-8">
                <Logo onDark className="text-lg" />
                {/* Desktop / tablet: navigation lives beside the logo */}
                <nav className="hidden md:block">
                  <div className="flex gap-1">
                    {items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        className={({ isActive }) =>
                          `flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                            isActive
                              ? 'bg-white/15 text-white'
                              : 'text-white/70 hover:bg-white/10 hover:text-white'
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
              <div className="flex items-center gap-2.5">
                <div className="text-end leading-tight">
                  <p className="text-sm font-bold">{profile?.name}</p>
                  <p className="text-[11px] text-white/70">{t.roles[role ?? ''] ?? ''}</p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-sm font-extrabold ring-1 ring-white/20">
                  {initials(profile?.name)}
                </div>
              </div>
            </div>
          </div>
        </header>
      )}

      <main
        className={
          fullScreen
            ? 'flex-1'
            : 'mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-28 md:px-6 md:py-8 md:pb-12'
        }
      >
        {children}
      </main>

      {/* Mobile: bottom tab bar */}
      <nav
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-100 bg-white/95 backdrop-blur md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex max-w-3xl px-2 py-1.5">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className="flex flex-1 flex-col items-center gap-1 py-1.5"
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-9 w-14 items-center justify-center rounded-full transition ${
                      isActive ? 'bg-teal-50 text-teal-700' : 'text-slate-400'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span
                    className={`text-[11px] font-bold transition ${
                      isActive ? 'text-teal-700' : 'text-slate-400'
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
