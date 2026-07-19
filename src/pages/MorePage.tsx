import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Card, btnDanger } from '../components/ui'
import { t } from '../i18n/ar'

interface MoreLink {
  to: string
  label: string
}

export function MorePage() {
  const { role, profile, signOut } = useAuth()

  const links: MoreLink[] = []
  if (role === 'inspector' || role === 'admin') {
    links.push({ to: '/equipment', label: t.nav.equipment })
  }
  if (role === 'admin') {
    links.push({ to: '/admin/users', label: t.nav.users })
  }

  return (
    <div className="space-y-4">
      <Card>
        <p className="font-bold text-slate-800">{profile?.name}</p>
        <p className="text-sm text-slate-500">{t.roles[role ?? ''] ?? ''}</p>
      </Card>

      <Card className="divide-y divide-slate-100 p-0">
        {links.map((l) => (
          <Link
            key={l.to}
            to={l.to}
            className="flex items-center justify-between px-4 py-3.5 font-semibold text-slate-700 hover:bg-slate-50"
          >
            {l.label}
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-5 w-5 rotate-180 text-slate-400"
            >
              <path
                fillRule="evenodd"
                d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.168 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z"
                clipRule="evenodd"
              />
            </svg>
          </Link>
        ))}
      </Card>

      <button type="button" onClick={() => void signOut()} className={`${btnDanger} w-full`}>
        {t.common.logout}
      </button>
    </div>
  )
}
