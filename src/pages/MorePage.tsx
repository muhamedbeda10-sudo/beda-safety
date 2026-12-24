import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import type { Permission } from '../lib/domain'
import { useNavItems } from '../components/nav'
import { Card, EmptyState, PageHeader, SectionTitle } from '../components/ui'
import { t } from '../i18n/ar'

const s = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

interface SettingsLink {
  to: string
  label: string
  hint: string
  /** What it takes to open it; 'admin' means being one, which is not a grant. */
  needs: Permission | 'admin'
  icon: ReactNode
}

const links: SettingsLink[] = [
  {
    to: '/admin/users',
    label: t.nav.users,
    hint: t.settings.usersHint,
    needs: 'admin',
    icon: (
      <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
        <path d="M16 19a4 4 0 0 0-8 0M20 19a4 4 0 0 0-3-3.9M4 19a4 4 0 0 1 3-3.9M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6-1a2.5 2.5 0 1 0 0-5M6 10a2.5 2.5 0 1 1 0-5" />
      </svg>
    ),
  },
  {
    to: '/admin/updates',
    label: t.nav.updates,
    hint: t.settings.updatesHint,
    needs: 'updates.manage',
    icon: (
      <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
        <path d="M12 3a9 9 0 1 0 9 9M12 7v5l3 2M20 3v5h-5" />
      </svg>
    ),
  },
  {
    to: '/admin/holidays',
    label: t.nav.holidays,
    hint: t.settings.holidaysHint,
    needs: 'holidays.manage',
    icon: (
      <svg viewBox="0 0 24 24" {...s} className="h-5 w-5">
        <path d="M8 3v3m8-3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 8 2 2 4-4" />
      </svg>
    ),
  },
]

/** Settings a person can actually use, and on a phone the sections its bar has no
 *  room for. Account actions live in the header's user menu, where everyone can
 *  reach them. */
export function MorePage() {
  const { can, isAdmin } = useAuth()
  const { inMore } = useNavItems()
  const visible = links.filter((l) => (l.needs === 'admin' ? isAdmin : can(l.needs)))

  return (
    <div className="space-y-5">
      {inMore.length > 0 && (
        <section className="md:hidden">
          <PageHeader title={t.nav.more} />
          <Card className="divide-y divide-hair p-0">
            {inMore.map((x) => (
              <Link
                key={x.to}
                to={x.to}
                className="flex min-h-14 items-center gap-3.5 px-4 py-3 transition first:rounded-t-2xl last:rounded-b-2xl hover:bg-sunken"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-accent">
                  {x.icon}
                </span>
                <span className="min-w-0 flex-1 font-bold text-ink">{x.label}</span>
                <svg viewBox="0 0 24 24" {...s} className="h-5 w-5 shrink-0 text-faint rtl:rotate-180">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </Link>
            ))}
          </Card>
        </section>
      )}

      {visible.length === 0 ? (
        <div className={inMore.length > 0 ? 'hidden md:block' : ''}>
          <EmptyState message={t.settings.none} />
        </div>
      ) : (
      <section>
        <div className={inMore.length > 0 ? 'hidden md:block' : ''}>
          <PageHeader title={t.nav.settings} subtitle={t.settings.subtitle} />
        </div>
        {inMore.length > 0 && (
          <div className="md:hidden">
            <SectionTitle>{t.nav.settings}</SectionTitle>
          </div>
        )}
      <Card className="divide-y divide-hair p-0">
        {visible.map((l) => (
          <Link
            key={l.to}
            to={l.to}
            className="flex items-center gap-3.5 px-4 py-4 transition first:rounded-t-2xl last:rounded-b-2xl hover:bg-sunken"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-accent">
              {l.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-ink">{l.label}</span>
              <span className="block text-sm text-mute">{l.hint}</span>
            </span>
            <svg viewBox="0 0 24 24" {...s} className="h-5 w-5 shrink-0 text-faint rtl:rotate-180">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </Link>
        ))}
      </Card>
      </section>
      )}
    </div>
  )
}
