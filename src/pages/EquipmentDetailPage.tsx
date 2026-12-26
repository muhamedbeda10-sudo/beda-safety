import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Equipment } from '../lib/domain'
import { answerLabel, dueStatus, scheduleSummary } from '../lib/domain'
import { todayRiyadh, formatDateOnly, formatDateTime } from '../lib/format'
import { useAuth } from '../auth/AuthProvider'
import { EquipmentFormModal } from '../components/EquipmentFormModal'
import { OutOfServiceNote } from '../components/OutOfServiceNote'
import {
  Card,
  Spinner,
  ErrorBox,
  EmptyState,
  Badge,
  Modal,
  Field,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

interface InspectionRow {
  id: string
  inspected_at: string
  overall_result: string
  inspector_name: string
  note: string | null
  photo_url: string | null
  profiles: { name: string } | null
  /** readings only (number / date / text), plus anything Not OK */
  inspection_answers?: { item_text_snapshot: string; result: string; value: string | null }[]
}

async function fetchDetail(id: string) {
  const [eqRes, insRes] = await Promise.all([
    supabase.from('equipment').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('inspections')
      .select(
        'id, inspected_at, overall_result, inspector_name, note, photo_url, profiles(name), inspection_answers(item_text_snapshot, result, value)',
      )
      .eq('equipment_id', id)
      .order('inspected_at', { ascending: false })
      .limit(50),
  ])
  if (eqRes.error) throw eqRes.error
  if (!eqRes.data) throw new Error(t.scan.notFound)
  if (insRes.error) throw insRes.error
  return {
    equipment: eqRes.data as Equipment,
    inspections: (insRes.data ?? []) as unknown as InspectionRow[],
  }
}

export function EquipmentDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const [showEdit, setShowEdit] = useState(false)
  const [editIns, setEditIns] = useState<InspectionRow | null>(null)

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['equipment-detail', id],
    queryFn: () => fetchDetail(id!),
    enabled: !!id,
  })

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const { equipment, inspections } = data
  const status = dueStatus(equipment.next_due_date, todayRiyadh())
  // equipment management and log curation need equipment.manage; the QR value
  // shows only to people who manage units or print their labels
  const canManage = can('equipment.manage')
  // printing labels is its own permission, apart from managing the units
  const canPrint = can('equipment.print_labels')
  // the database asks for the same one
  const canCorrect = can('inspections.edit')

  async function onToggleActive(active: boolean) {
    if (!active && !window.confirm(t.equipment.deactivateConfirm)) return
    const { error: err } = await supabase
      .from('equipment')
      .update({ is_active: active })
      .eq('id', equipment.id)
    if (err) {
      window.alert(dbErrorMessage(err))
      return
    }
    await refetch()
    // every screen that counts or lists working units only
    await Promise.all(
      [
        'equipment-list',
        'dashboard-counts',
        'daily-report',
        'report-factory-counts',
        'reports',
        'equipment-qr-sheet',
      ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    )
  }

  async function onDeleteInspection(id: string) {
    if (!window.confirm(t.equipment.deleteInspectionConfirm)) return
    const { error: err } = await supabase.rpc('fn_delete_inspection', { p_inspection_id: id })
    if (err) {
      window.alert(dbErrorMessage(err))
      return
    }
    await refetch()
    await queryClient.invalidateQueries({ queryKey: ['equipment-list'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard-counts'] })
    await queryClient.invalidateQueries({ queryKey: ['daily-report'] })
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono text-sm font-extrabold text-accent" dir="ltr">
              {equipment.tag_number}
            </p>
            <p className="text-lg font-extrabold text-ink">{equipment.name}</p>
            <p className="text-sm text-mute">
              {t.equipment.factory}: {equipment.location}
              {equipment.area ? ` — ${t.equipment.area}: ${equipment.area}` : ''}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            {!equipment.is_active && <Badge tone="slate">{t.common.inactive}</Badge>}
            {equipment.out_of_service_at && <Badge tone="red">{t.outOfService.badge}</Badge>}
            {equipment.is_active && !equipment.out_of_service_at && (
              <Badge tone={status === 'overdue' ? 'red' : status === 'due_today' ? 'amber' : 'green'}>
                {t.dueStatus[status]}
              </Badge>
            )}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-hair pt-3 text-sm">
          <p className="text-mute">
            {t.equipment.category}:{' '}
            <b className="text-body">
              {t.equipment.categories[equipment.category] ?? t.equipment.categories.other}
            </b>
          </p>
          {(equipment.category === 'extinguisher' || equipment.category === 'hose') && (
            <>
              <p className="text-mute">
                {t.equipment.extType}:{' '}
                <b className="text-body">
                  {equipment.ext_type} {equipment.capacity}
                </b>
              </p>
              {equipment.manufacture_year && (
                <p className="text-mute">
                  {t.equipment.manufactureYear}:{' '}
                  <b className="text-body">{equipment.manufacture_year}</b>
                </p>
              )}
            </>
          )}
          {equipment.category === 'wire' && (
            <>
              <p className="text-mute">
                {t.equipment.wireType}:{' '}
                <b className="text-body">{t.equipment.wireTypes[equipment.ext_type] ?? equipment.ext_type}</b>
              </p>
              <p className="text-mute">
                {t.equipment.swl}: <b className="text-body">{equipment.capacity || '—'}</b>
              </p>
            </>
          )}
          {equipment.category === 'panel' && equipment.model && (
            <p className="text-mute">
              {t.equipment.model}: <b className="text-body">{equipment.model}</b>
            </p>
          )}
          {equipment.serial_no && (
            <p className="text-mute">
              {t.equipment.serialNo}:{' '}
              <b className="font-mono text-body" dir="ltr">
                {equipment.serial_no}
              </b>
            </p>
          )}
          <p className="text-mute">
            {t.equipment.frequencyLabel}:{' '}
            <b className="text-body">
              {scheduleSummary(equipment, { frequency: t.frequency, weekdays: t.weekdays })}
            </b>
          </p>
          <p className="text-mute">
            {t.equipment.inspectionMode}:{' '}
            <b className="text-body">
              {equipment.inspection_mode === 'checklist'
                ? t.equipment.modeChecklist
                : t.equipment.modeSimple}
            </b>
          </p>
          <p className="text-mute">
            {t.equipment.nextDue}:{' '}
            <b className="text-body">{formatDateOnly(equipment.next_due_date)}</b>
          </p>
          {(canManage || canPrint) && (
            <p className="text-mute">
              {t.equipment.qrCode}: <b className="font-mono text-body">{equipment.qr_code}</b>
            </p>
          )}
        </div>
      </Card>

      <OutOfServiceNote unit={equipment} canReturn={canManage && can('inspections.submit')} />

      {equipment.category === 'department' && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Link to={`/equipment/${equipment.id}/bos`} className={`${btnPrimary} w-full`}>
            {t.bos.weeklySheet}
          </Link>
          {can('observations.edit') && (
            <Link to={`/observations/new?equipment=${equipment.id}`} className={`${btnSecondary} w-full`}>
              {t.bos.addObservation}
            </Link>
          )}
        </div>
      )}

      {canPrint && !canManage && (
        <Link to={`/equipment/${equipment.id}/label`} className={`${btnSecondary} w-full`}>
          {t.equipment.printLabel}
        </Link>
      )}

      {canManage && (
        <div className="grid grid-cols-2 gap-2">
          {canPrint && (
            <Link to={`/equipment/${equipment.id}/label`} className={btnSecondary}>
              {t.equipment.printLabel}
            </Link>
          )}
          <button type="button" className={btnSecondary} onClick={() => setShowEdit(true)}>
            {t.common.edit}
          </button>
          {/* a unit is stopped, never deleted: its history has to stay */}
          <button
            type="button"
            className={`${btnSecondary} ${canPrint ? 'col-span-2' : ''}`}
            onClick={() => void onToggleActive(!equipment.is_active)}
          >
            {equipment.is_active ? t.common.deactivate : t.common.activate}
          </button>
        </div>
      )}

      <h2 className="hd-title-2 text-ink">{t.equipment.history}</h2>
      {inspections.length === 0 ? (
        <EmptyState message={t.equipment.noHistory} />
      ) : (
        <div className="space-y-2">
          {inspections.map((ins) => (
            <Card key={ins.id}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <p className="text-sm font-bold text-body">
                    {formatDateTime(ins.inspected_at)}
                  </p>
                  <p className="text-xs text-mute">
                    {t.equipment.inspector}: {ins.inspector_name || ins.profiles?.name || '—'}
                  </p>
                  {ins.note && <p className="mt-1 text-sm text-body">{ins.note}</p>}
                  <AnswerChips answers={ins.inspection_answers} />
                  {ins.photo_url && (
                    <a href={ins.photo_url} target="_blank" rel="noreferrer">
                      <img
                        src={ins.photo_url}
                        alt=""
                        className="mt-2 h-16 w-16 rounded-lg border border-edge object-cover"
                      />
                    </a>
                  )}
                </div>
                <Badge tone={ins.overall_result === 'pass' ? 'green' : 'red'}>
                  {ins.overall_result === 'pass' ? t.inspection.ok : t.inspection.notOk}
                </Badge>
              </div>
              {canCorrect && (
                <div className="mt-2 flex justify-end gap-3 border-t border-hair pt-2">
                  <button
                    type="button"
                    className="text-sm font-bold text-accent"
                    onClick={() => setEditIns(ins)}
                  >
                    {t.common.edit}
                  </button>
                  <button
                    type="button"
                    className="text-sm font-bold text-danger"
                    onClick={() => void onDeleteInspection(ins.id)}
                  >
                    {t.common.delete}
                  </button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {showEdit && (
        <EquipmentFormModal
          existing={equipment}
          onClose={() => setShowEdit(false)}
          onSaved={() => void refetch()}
        />
      )}

      {editIns && (
        <EditInspectionModal
          inspection={editIns}
          simple={equipment.inspection_mode === 'simple'}
          onClose={() => setEditIns(null)}
          onSaved={async () => {
            setEditIns(null)
            await refetch()
            await queryClient.invalidateQueries({ queryKey: ['equipment-list'] })
            await queryClient.invalidateQueries({ queryKey: ['daily-report'] })
          }}
        />
      )}
    </div>
  )
}

function EditInspectionModal({
  inspection,
  simple,
  onClose,
  onSaved,
}: {
  inspection: InspectionRow
  simple: boolean
  onClose: () => void
  onSaved: () => Promise<void> | void
}) {
  const [note, setNote] = useState(inspection.note ?? '')
  const [result, setResult] = useState<'ok' | 'not_ok'>(
    inspection.overall_result === 'pass' ? 'ok' : 'not_ok',
  )
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit() {
    setErr(null)
    setBusy(true)
    const { error } = await supabase.rpc('fn_update_inspection', {
      p_inspection_id: inspection.id,
      p_note: note.trim() || undefined,
      p_result: simple ? result : undefined,
    })
    setBusy(false)
    if (error) {
      setErr(dbErrorMessage(error))
      return
    }
    await onSaved()
  }

  return (
    <Modal title={t.equipment.editInspection} onClose={onClose}>
      <div className="space-y-4">
        {simple && (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setResult('ok')}
              className={`rounded-xl border-2 py-3 font-bold transition ${
                result === 'ok'
                  ? 'border-good bg-good text-surface'
                  : 'border-edge bg-surface text-body'
              }`}
            >
              {t.inspection.ok}
            </button>
            <button
              type="button"
              onClick={() => setResult('not_ok')}
              className={`rounded-xl border-2 py-3 font-bold transition ${
                result === 'not_ok'
                  ? 'border-danger bg-danger text-surface'
                  : 'border-edge bg-surface text-body'
              }`}
            >
              {t.inspection.notOk}
            </button>
          </div>
        )}
        <Field label={t.common.note}>
          <textarea
            className={`${inputCls} min-h-24 py-3`}
            placeholder={t.common.notePlaceholder}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {err && <p className="rounded-xl bg-danger-tint p-3 text-sm font-semibold text-danger">{err}</p>}
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => void submit()} className={`${btnPrimary} flex-1`}>
            {busy ? t.common.saving : t.common.save}
          </button>
          <button type="button" onClick={onClose} className={btnSecondary}>
            {t.common.cancel}
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** Readings and failed items of one inspection, as small chips. */
function AnswerChips({ answers }: { answers?: InspectionRow['inspection_answers'] }) {
  const shown = (answers ?? []).filter((a) => a.value || a.result === 'not_ok')
  if (!shown.length) return null
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {shown.map((a, i) => (
        <span
          key={i}
          dir="auto"
          className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${
            a.result === 'not_ok' ? 'bg-danger-tint text-danger' : 'bg-raised text-body'
          }`}
        >
          {a.result === 'not_ok' ? '✗ ' : ''}
          {answerLabel(a)}
        </span>
      ))}
    </div>
  )
}
