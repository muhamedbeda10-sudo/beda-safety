import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Logo } from './Logo'
import { UserMenu } from './UserMenu'
import { WhatsNewDialog } from './WhatsNewDialog'
import { settingsIcon, useNavItems } from './nav'
import { t } from '../i18n/ar'

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation()

  const { items, canSettings, phone, inMore } = useNavItems()
  // a page reached through "More" lights that entry, not none
  const underMore = inMore.some((x) => location.pathname.startsWith(x.to))

  // full-screen pages (scanner) manage their own chrome
  const fullScreen = location.pathname === '/scan'

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      {!fullScreen && (
        <header className="no-print sticky top-0 z-40 border-b border-hair bg-surface text-ink">
          <div className="grid h-14 grid-cols-[auto_1fr_auto] items-center gap-4 px-4 md:px-6">
            <Logo className="text-lg" />

            {/* Desktop / tablet: the menu, the open page underlined */}
            <nav className="hidden self-stretch md:block">
              <div className="flex h-full items-stretch justify-center gap-1">
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    title={item.label}
                    aria-label={item.label}
                    className={({ isActive }) =>
                      `flex items-center gap-1.5 px-2.5 text-sm transition-colors 2xl:px-3.5 ${
                        isActive
                          ? 'font-extrabold text-ink shadow-[inset_0_-3px_0_var(--hd-brand)]'
                          : 'font-medium text-mute hover:bg-sunken hover:text-ink'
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
                    `hidden h-9 w-9 items-center justify-center rounded-lg transition-colors md:flex ${
                      isActive
                        ? 'bg-brand-tint text-accent'
                        : 'text-mute hover:bg-sunken hover:text-ink'
                    }`
                  }
                >
                  {settingsIcon}
                </NavLink>
              )}
              <UserMenu />
            </div>
          </div>
        </header>
      )}

      <main
        className={
          fullScreen ? 'flex-1' : 'w-full flex-1 px-4 py-4 pb-28 md:px-6 md:py-6 md:pb-10'
        }
      >
        {children}
      </main>

      <WhatsNewDialog />

      {/* Mobile: bottom tab bar */}
      <nav
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-hair bg-surface md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex max-w-lg items-stretch justify-center px-1">
          {phone.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex min-w-0 flex-1 flex-col items-center gap-1 pb-2 pt-2 ${
                  isActive || (underMore && item.to === '/more')
                    ? 'shadow-[inset_0_3px_0_var(--hd-brand)]'
                    : ''
                }`
              }
            >
              {({ isActive: open }) => {
                const isActive = open || (underMore && item.to === '/more')
                return (
                <>
                  <span
                    className={`flex h-6 items-center justify-center ${
                      isActive ? 'text-accent' : 'text-mute'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span
                    className={`w-full truncate px-0.5 text-center text-[10px] leading-tight tracking-tight ${
                      isActive ? 'font-extrabold text-ink' : 'text-mute'
                    }`}
                  >
                    {item.short ?? item.label}
                  </span>
                </>
                )
              }}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
