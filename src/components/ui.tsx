import { useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { t } from '../i18n/ar'

/* ------------------------------------------------------------------ *
 * The app's shared pieces, drawn with Hadi (hadi-ui). The hd-* classes and
 * the colours, sizes and corners behind them live in the package: change the
 * look there, not here. LinkMisr navy is the brand colour, set in index.css.
 * ------------------------------------------------------------------ */

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-mute">
      <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand border-t-transparent" />
      <span className="text-sm font-semibold">{label ?? t.common.loading}</span>
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-lg ${className}`} />
}

/** A list of card-shaped skeletons for loading states. */
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="card">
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
    <div role="alert" className="hd-notice text-danger" data-tone="danger">
      <div className="flex flex-1 items-start gap-3">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="mt-0.5 h-5 w-5 shrink-0">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.3 4.3 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" />
        </svg>
        <div className="flex-1">
          <p className="font-semibold">{message}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="hd-btn mt-2"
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
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-edge bg-surface px-6 py-10 text-center">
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
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-mute">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 className="hd-title-2 text-ink">{children}</h2>
      {action}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`card ${className}`}>{children}</div>
  )
}

type Tone = 'navy' | 'red' | 'orange' | 'green' | 'slate'

const kpiTones: Record<Tone, { chip: string; value: string }> = {
  navy: { chip: 'bg-brand-tint text-accent', value: 'text-ink' },
  red: { chip: 'bg-danger-tint text-danger', value: 'text-danger' },
  orange: { chip: 'bg-warn-tint text-warn', value: 'text-warn' },
  green: { chip: 'bg-good-tint text-good', value: 'text-good' },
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
    <div className={`card h-full ${to ? 'transition-colors hover:border-edge' : ''}`}>
      <div className="flex items-start justify-between">
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${s.chip}`}>{icon}</div>
        {hint != null && <span className="text-xs font-bold text-faint">{hint}</span>}
      </div>
      <p className={`hd-figure mt-3 ${s.value}`}>{value}</p>
      <p className="mt-1 text-sm leading-tight text-mute">{label}</p>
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
  green: 'success',
  red: 'danger',
  amber: 'warning',
  orange: 'warning',
  slate: 'neutral',
  teal: 'info',
}

export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return (
    <span className="hd-badge" data-tone={badgeTones[tone]}>
      {children}
    </span>
  )
}

/** Removable filter chip. */
export function Chip({ children, onRemove }: { children: ReactNode; onRemove?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-3 py-1 text-xs font-bold text-accent">
      {children}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={t.common.close} className="-me-1 rounded-full p-1 hover:bg-surface">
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
      <span className="hd-label mb-1 block text-ink">{label}</span>
      {children}
      {error ? (
        <span className="hd-error mt-1 block">{error}</span>
      ) : (
        hint && <span className="hd-note mt-1 block">{hint}</span>
      )}
    </label>
  )
}

export const inputCls = 'hd-input'
/** A <select>: the same box with Hadi's arrow. */
export const selectCls = 'hd-input hd-select'

/** One main button on a page; danger only where something is lost. */
export const btnPrimary = 'hd-btn hd-btn-main'
export const btnSecondary = 'hd-btn'
export const btnDanger = 'hd-btn hd-btn-danger'
/** An action inside a row, without a frame. */
export const btnQuiet = 'hd-btn hd-btn-quiet text-accent'
export const btnQuietDanger = 'hd-btn hd-btn-quiet text-danger'

/** A table that fits its content; put it in a Card with p-0. */
export const tableCls = 'hd-table hd-table-auto [&_:is(th,td)]:[overflow-wrap:normal]'

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const titleId = useId()
  // Drawn on the body: inside the sticky top bar a window would sit under the
  // phone's bottom bar, which hid its Save and Cancel.
  return createPortal(
    <>
      <div className="hd-scrim" data-state="open" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-state="open"
        className="hd-dialog sm:w-[min(540px,calc(100%-32px))]"
      >
        <div className="hd-dialog-head">
          <h2 id={titleId} className="hd-title-2">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="hd-btn hd-btn-quiet hd-btn-icon"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>
        <div className="hd-dialog-body">{children}</div>
      </div>
    </>,
    document.body,
  )
}
