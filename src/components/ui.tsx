import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { t } from '../i18n/ar'

/* ------------------------------------------------------------------ *
 * LinkMisr Safety — enterprise design system primitives.
 * Navy (#153D7A) primary, red danger, orange due-today, green safe.
 * 8pt spacing, 16–20px radii, soft elevation, large touch targets.
 * ------------------------------------------------------------------ */

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-500">
      <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-teal-600 border-t-transparent" />
      <span className="text-sm font-semibold">{label ?? t.common.loading}</span>
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-xl ${className}`} />
}

/** A list of card-shaped skeletons for loading states. */
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-soft">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-2xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-red-800 shadow-soft">
      <div className="flex items-start gap-3">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="mt-0.5 h-5 w-5 shrink-0">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.3 4.3 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" />
        </svg>
        <div className="flex-1">
          <p className="font-semibold">{message}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 rounded-lg bg-red-600 px-4 py-1.5 text-sm font-bold text-white active:scale-[0.98]"
            >
              {t.common.retry}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function EmptyState({ message, icon }: { message?: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white/60 px-6 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        {icon ?? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-7 w-7">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h10" />
          </svg>
        )}
      </div>
      <p className="text-sm font-semibold text-slate-500">{message ?? t.common.noData}</p>
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">{children}</h2>
      {action}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-slate-100 bg-white p-5 shadow-soft ${className}`}>
      {children}
    </div>
  )
}

type Tone = 'navy' | 'red' | 'orange' | 'green' | 'slate'

const kpiTones: Record<Tone, { chip: string; value: string }> = {
  navy: { chip: 'bg-teal-50 text-teal-700', value: 'text-slate-900' },
  red: { chip: 'bg-red-50 text-red-600', value: 'text-red-700' },
  orange: { chip: 'bg-orange-50 text-orange-600', value: 'text-orange-600' },
  green: { chip: 'bg-emerald-50 text-emerald-600', value: 'text-emerald-700' },
  slate: { chip: 'bg-slate-100 text-slate-500', value: 'text-slate-900' },
}

export function KpiCard({
  icon,
  value,
  label,
  tone = 'navy',
  hint,
  to,
}: {
  icon: ReactNode
  value: ReactNode
  label: string
  tone?: Tone
  hint?: ReactNode
  to?: string
}) {
  const s = kpiTones[tone]
  const body = (
    <div className="h-full rounded-2xl border border-slate-100 bg-white p-4 shadow-soft transition active:scale-[0.99]">
      <div className="flex items-start justify-between">
        <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${s.chip}`}>{icon}</div>
        {hint != null && <span className="text-xs font-bold text-slate-400">{hint}</span>}
      </div>
      <p className={`mt-3 text-3xl font-extrabold tabular-nums ${s.value}`}>{value}</p>
      <p className="mt-0.5 min-h-[2.6em] text-sm font-semibold leading-tight text-slate-500">{label}</p>
    </div>
  )
  return to ? (
    <Link to={to} className="block">
      {body}
    </Link>
  ) : (
    body
  )
}

type BadgeTone = 'green' | 'red' | 'amber' | 'orange' | 'slate' | 'teal'

const badgeTones: Record<BadgeTone, string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/10',
  red: 'bg-red-50 text-red-700 ring-red-600/10',
  amber: 'bg-amber-50 text-amber-700 ring-amber-600/10',
  orange: 'bg-orange-50 text-orange-700 ring-orange-600/10',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/10',
  teal: 'bg-teal-50 text-teal-700 ring-teal-600/10',
}

export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${badgeTones[tone]}`}
    >
      {children}
    </span>
  )
}

/** Removable filter chip. */
export function Chip({ children, onRemove }: { children: ReactNode; onRemove?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-700 px-3 py-1.5 text-xs font-bold text-white">
      {children}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={t.common.close} className="-me-1 rounded-full p-0.5 hover:bg-white/20">
          <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
          </svg>
        </button>
      )}
    </span>
  )
}

export function Field({
  label,
  children,
  hint,
  error,
}: {
  label: string
  children: ReactNode
  hint?: string
  error?: string
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span>
      {children}
      {error ? (
        <span className="mt-1.5 block text-xs font-semibold text-red-600">{error}</span>
      ) : (
        hint && <span className="mt-1.5 block text-xs text-slate-400">{hint}</span>
      )}
    </label>
  )
}

export const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-4 h-12 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/10 disabled:bg-slate-100'

export const btnPrimary =
  'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 font-bold text-white shadow-soft transition hover:bg-teal-800 active:scale-[0.98] disabled:opacity-50 disabled:shadow-none'

export const btnSecondary =
  'inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 font-bold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50'

export const btnDanger =
  'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-red px-5 font-bold text-white shadow-soft transition hover:bg-brand-red-dark active:scale-[0.98] disabled:opacity-50'

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-8 shadow-pop sm:max-w-lg sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
