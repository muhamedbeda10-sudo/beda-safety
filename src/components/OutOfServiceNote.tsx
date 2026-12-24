import type { Equipment } from '../lib/domain'
import { formatDateTime } from '../lib/format'
import { t } from '../i18n/ar'

/** A rejected wire says so before anything else: do not use it, and why. */
export function OutOfServiceNote({
  unit,
  canReturn,
}: {
  unit: Pick<Equipment, 'out_of_service_at' | 'out_of_service_reason'>
  /** this person's passing check would bring it back */
  canReturn: boolean
}) {
  if (!unit.out_of_service_at) return null
  return (
    <div role="alert" className="rounded-2xl border border-danger-fill bg-danger-tint p-4">
      <p className="text-lg font-extrabold text-danger">{t.outOfService.title}</p>
      {unit.out_of_service_reason && (
        <p className="mt-1 whitespace-pre-line font-semibold text-ink" dir="auto">
          {unit.out_of_service_reason}
        </p>
      )}
      <p className="mt-1 text-sm text-body">
        {t.outOfService.since} {formatDateTime(unit.out_of_service_at)}
      </p>
      <p className="mt-1 text-sm text-body">
        {canReturn ? t.outOfService.managerHint : t.outOfService.returnHint}
      </p>
    </div>
  )
}
