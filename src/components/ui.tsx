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
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-mute">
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
        <div key={i} className="rounded-2xl border border-hair bg-surface p-4 shadow-soft">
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
    <div className="rounded-2xl border border-danger/20 bg-danger/10 p-4 text-danger shadow-soft">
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
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-edge bg-surface/60 px-6 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-raised text-faint">
        {icon ?? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-7 w-7">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h10" />
          </svg>
        )}
      </div>
      <p className="text-sm font-semibold text-mute">{message ?? t.common.noData}</p>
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
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-mute">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 className="text-xs font-bold uppercase tracking-wider text-faint">{children}</h2>
      {action}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-hair bg-surface p-5 shadow-soft ${className}`}>
      {children}
    </div>
  )
}

type Tone = 'navy' | 'red' | 'orange' | 'green' | 'slate'

const kpiTones: Record<Tone, { chip: string; value: string }> = {
  navy: { chip: 'bg-accent/10 text-accent', value: 'text-ink' },
  red: { chip: 'bg-danger/10 text-danger', value: 'text-danger' },
  orange: { chip: 'bg-caution/10 text-caution', value: 'text-caution' },
  green: { chip: 'bg-good/10 text-good', value: 'text-good' },
  slate: { chip: 'bg-raised text-mute', value: 'text-ink' },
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
    <div className="h-full rounded-2xl border border-hair bg-surface p-4 shadow-soft transition active:scale-[0.99]">
      <div className="flex items-start justify-between">
        <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${s.chip}`}>{icon}</div>
        {hint != null && <span className="text-xs font-bold text-faint">{hint}</span>}
      </div>
      <p className={`mt-3 text-3xl font-extrabold tabular-nums ${s.value}`}>{value}</p>
      <p className="mt-0.5 min-h-[2.6em] text-sm font-semibold leading-tight text-mute">{label}</p>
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
  green: 'bg-good/10 text-good ring-emerald-600/10',
  red: 'bg-danger/10 text-danger ring-red-600/10',
  amber: 'bg-warn/10 text-warn ring-amber-600/10',
  orange: 'bg-caution/10 text-caution ring-orange-600/10',
  slate: 'bg-raised text-body ring-slate-500/10',
  teal: 'bg-accent/10 text-accent ring-teal-600/10',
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
      <span className="mb-1.5 block text-sm font-semibold text-body">{label}</span>
      {children}
      {error ? (
        <span className="mt-1.5 block text-xs font-semibold text-danger">{error}</span>
      ) : (
        hint && <span className="mt-1.5 block text-xs text-faint">{hint}</span>
      )}
    </label>
  )
}

export const inputCls =
  'w-full rounded-xl border border-edge bg-surface px-4 h-12 text-base text-ink placeholder:text-faint focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20 disabled:bg-raised'

export const btnPrimary =
  'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 font-bold text-white shadow-soft transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 active:scale-[0.98] disabled:opacity-50 disabled:shadow-none'

export const btnSecondary =
  'inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-edge bg-surface px-5 font-bold text-body transition hover:bg-sunken active:scale-[0.98] disabled:opacity-50'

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm dark:bg-black/70 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-surface p-5 pb-8 shadow-pop sm:max-w-lg sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-raised sm:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded-full p-2 text-faint hover:bg-raised"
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
