import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { RiskAssessment, RiskAssessmentRow } from '../../lib/domain'
import { RISK_LIKELIHOOD, RISK_SEVERITY } from '../../lib/domain'
import { useAuth } from '../../auth/AuthProvider'
import { formatDateOnly } from '../../lib/format'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  Badge,
  EmptyState,
  SectionTitle,
  Modal,
  Field,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../../components/ui'
import { RiskMatrix, RatingCell } from './RiskMatrix'
import { t, dbErrorMessage } from '../../i18n/ar'

async function fetchAssessment(id: string) {
  const { data, error } = await supabase.from('risk_assessments').select('*').eq('id', id).single()
  if (error) throw error
  return data as RiskAssessment
}

async function fetchRows(id: string) {
  const { data, error } = await supabase
    .from('risk_assessment_rows')
    .select('*')
    .eq('assessment_id', id)
    .order('sort_order')
  if (error) throw error
  return (data ?? []) as RiskAssessmentRow[]
}

/** A 1-5 picker that shows what the number means, not just the number. */
function ScorePicker({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly string[]
  value: number
  onChange: (v: number) => void
}) {
  return (
    <Field label={label}>
      <select
        className={inputCls}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {options.map((o, i) => (
          <option key={o} value={i + 1}>
            {i + 1} — {o}
          </option>
        ))}
      </select>
    </Field>
  )
}

function RowFormModal({
  assessmentId,
  existing,
  nextOrder,
  onSaved,
  onClose,
}: {
  assessmentId: string
  existing?: RiskAssessmentRow
  nextOrder: number
  onSaved: () => Promise<unknown>
  onClose: () => void
}) {
  const [f, setF] = useState({
    ref_no: existing?.ref_no ?? '',
    task: existing?.task ?? '',
    task_ar: existing?.task_ar ?? '',
    hazard: existing?.hazard ?? '',
    hazard_ar: existing?.hazard_ar ?? '',
    risk: existing?.risk ?? '',
    risk_ar: existing?.risk_ar ?? '',
    effect: existing?.effect ?? '',
    effect_ar: existing?.effect_ar ?? '',
    initial_l: existing?.initial_l ?? 3,
    initial_s: existing?.initial_s ?? 3,
    residual_l: existing?.residual_l ?? 1,
    residual_s: existing?.residual_s ?? 3,
  })
  const [controls, setControls] = useState((existing?.controls ?? []).join('\n'))
  const [controlsAr, setControlsAr] = useState((existing?.controls_ar ?? []).join('\n'))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function set<K extends keyof typeof f>(key: K, value: (typeof f)[K]) {
    setF((prev) => ({ ...prev, [key]: value }))
  }

  const lines = (text: string) =>
    text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const payload = {
      ...f,
      ref_no: f.ref_no.trim(),
      controls: lines(controls),
      controls_ar: lines(controlsAr),
    }
    const result = existing
      ? await supabase.from('risk_assessment_rows').update(payload).eq('id', existing.id)
      : await supabase
          .from('risk_assessment_rows')
          .insert({ ...payload, assessment_id: assessmentId, sort_order: nextOrder })
    setBusy(false)
    if (result.error) {
      setError(dbErrorMessage(result.error))
      return
    }
    await onSaved()
    onClose()
  }

  return (
    <Modal title={existing ? t.risk.editRow : t.risk.addRow} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.risk.refNo}>
          <input
            dir="auto"
            className={inputCls}
            value={f.ref_no}
            onChange={(e) => set('ref_no', e.target.value)}
          />
        </Field>

        {(
          [
            ['task', 'task_ar', t.risk.task, t.risk.taskAr],
            ['hazard', 'hazard_ar', t.risk.hazard, t.risk.hazardAr],
            ['risk', 'risk_ar', t.risk.riskCol, t.risk.riskAr],
            ['effect', 'effect_ar', t.risk.effect, t.risk.effectAr],
          ] as const
        ).map(([key, keyAr, label, labelAr]) => (
          <div key={key} className="space-y-3">
            <Field label={label}>
              <textarea
                rows={2}
                dir="auto"
                className={`${inputCls} h-auto py-2.5`}
                value={f[key]}
                onChange={(e) => set(key, e.target.value)}
              />
            </Field>
            <Field label={labelAr}>
              <textarea
                rows={2}
                dir="rtl"
                className={`${inputCls} h-auto py-2.5`}
                value={f[keyAr]}
                onChange={(e) => set(keyAr, e.target.value)}
              />
            </Field>
          </div>
        ))}

        <div className="rounded-xl bg-slate-50 p-3">
          <SectionTitle>{t.risk.initial}</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <ScorePicker
              label={t.risk.likelihood}
              options={RISK_LIKELIHOOD}
              value={f.initial_l}
              onChange={(v) => set('initial_l', v)}
            />
            <ScorePicker
              label={t.risk.severity}
              options={RISK_SEVERITY}
              value={f.initial_s}
              onChange={(v) => set('initial_s', v)}
            />
          </div>
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-500">
            {t.risk.rating} <RatingCell rating={f.initial_l * f.initial_s} />
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 p-3">
          <SectionTitle>{t.risk.residual}</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <ScorePicker
              label={t.risk.likelihood}
              options={RISK_LIKELIHOOD}
              value={f.residual_l}
              onChange={(v) => set('residual_l', v)}
            />
            <ScorePicker
              label={t.risk.severity}
              options={RISK_SEVERITY}
              value={f.residual_s}
              onChange={(v) => set('residual_s', v)}
            />
          </div>
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-500">
            {t.risk.rating} <RatingCell rating={f.residual_l * f.residual_s} />
          </p>
        </div>

        <Field label={t.risk.controls} hint={t.risk.controlsHint}>
          <textarea
            rows={6}
            dir="auto"
            className={`${inputCls} h-auto py-2.5 leading-relaxed`}
            value={controls}
            onChange={(e) => setControls(e.target.value)}
          />
        </Field>
        <Field label={t.risk.controlsAr} hint={t.risk.controlsHint}>
          <textarea
            rows={6}
            dir="rtl"
            className={`${inputCls} h-auto py-2.5 leading-relaxed`}
            value={controlsAr}
            onChange={(e) => setControlsAr(e.target.value)}
          />
        </Field>

        {error && <ErrorBox message={error} />}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
          {busy ? t.common.saving : t.common.save}
        </button>
      </form>
    </Modal>
  )
}

/** One hazard, as the people doing the job read it: both languages side by side. */
function HazardCard({
  row,
  canEdit,
  onEdit,
  onDelete,
}: {
  row: RiskAssessmentRow
  canEdit: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {row.sort_order}
            {row.ref_no ? ` · ${t.risk.refNo} ${row.ref_no}` : ''}
          </p>
          <p className="mt-0.5 font-bold text-slate-800" dir="auto">
            {row.task}
          </p>
          {row.task_ar && (
            <p className="text-sm font-semibold text-slate-500" dir="rtl">
              {row.task_ar}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-center">
            <span className="block text-[10px] font-bold uppercase text-slate-400">
              {t.risk.initial}
            </span>
            <RatingCell rating={row.initial_r ?? 0} />
          </span>
          <span className="text-slate-300 rtl:rotate-180">→</span>
          <span className="text-center">
            <span className="block text-[10px] font-bold uppercase text-slate-400">
              {t.risk.residual}
            </span>
            <RatingCell rating={row.residual_r ?? 0} />
          </span>
        </div>
      </div>

      <dl className="mt-3 grid gap-2 border-t border-slate-100 pt-3 text-sm sm:grid-cols-3">
        {(
          [
            [t.risk.hazard, row.hazard, row.hazard_ar],
            [t.risk.riskCol, row.risk, row.risk_ar],
            [t.risk.effect, row.effect, row.effect_ar],
          ] as const
        ).map(([label, en, ar]) => (
          <div key={label}>
            <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {label}
            </dt>
            <dd className="whitespace-pre-line text-slate-700" dir="auto">
              {en || '—'}
            </dd>
            {ar && (
              <dd className="whitespace-pre-line text-slate-500" dir="rtl">
                {ar}
              </dd>
            )}
          </div>
        ))}
      </dl>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          className="text-sm font-bold text-teal-700 hover:underline"
          onClick={() => setOpen((v) => !v)}
        >
          {t.risk.controls} ({row.controls.length}) {open ? '▲' : '▼'}
        </button>
        {canEdit && (
          <span className="flex gap-2">
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-sm font-bold text-teal-700 hover:bg-teal-50"
              onClick={onEdit}
            >
              {t.common.edit}
            </button>
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-sm font-bold text-red-600 hover:bg-red-50"
              onClick={onDelete}
            >
              {t.common.delete}
            </button>
          </span>
        )}
      </div>

      {open && (
        <div className="mt-3 grid gap-4 border-t border-slate-100 pt-3 sm:grid-cols-2">
          <ol className="list-decimal space-y-1 ps-5 text-sm text-slate-700" dir="auto">
            {row.controls.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ol>
          <ol className="list-decimal space-y-1 ps-5 text-sm text-slate-700" dir="rtl">
            {row.controls_ar.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ol>
        </div>
      )}
    </Card>
  )
}

/**
 * One assessment in full. Rows can be read in document order — the order the
 * job runs in — or worst first, which is how you decide what to fix before the
 * crew goes anywhere near it.
 */
export function RiskAssessmentPage() {
  const { id } = useParams<{ id: string }>()
  const { role, profile } = useAuth()
  const canEdit = role === 'supervisor' || role === 'admin'
  const [showAdd, setShowAdd] = useState(false)
  const [editTarget, setEditTarget] = useState<RiskAssessmentRow | null>(null)
  const [worstFirst, setWorstFirst] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const head = useQuery({
    queryKey: ['risk-assessment', id],
    queryFn: () => fetchAssessment(id!),
    enabled: !!id,
  })
  const rows = useQuery({
    queryKey: ['risk-assessment-rows', id],
    queryFn: () => fetchRows(id!),
    enabled: !!id,
  })

  if (head.isPending || rows.isPending) return <Spinner />
  if (head.error) {
    return <ErrorBox message={dbErrorMessage(head.error)} onRetry={() => void head.refetch()} />
  }
  if (rows.error) {
    return <ErrorBox message={dbErrorMessage(rows.error)} onRetry={() => void rows.refetch()} />
  }

  async function approve() {
    if (!window.confirm(t.risk.approveConfirm)) return
    setActionError(null)
    const { error: err } = await supabase
      .from('risk_assessments')
      .update({ approved_by: profile?.id ?? null, approved_at: new Date().toISOString() })
      .eq('id', id!)
    if (err) {
      setActionError(dbErrorMessage(err))
      return
    }
    await head.refetch()
  }

  async function removeRow(row: RiskAssessmentRow) {
    if (!window.confirm(t.risk.deleteRowConfirm)) return
    setActionError(null)
    const { error: err } = await supabase.from('risk_assessment_rows').delete().eq('id', row.id)
    if (err) {
      setActionError(dbErrorMessage(err))
      return
    }
    await rows.refetch()
  }

  const a = head.data
  const list = worstFirst
    ? [...rows.data].sort((x, y) => (y.initial_r ?? 0) - (x.initial_r ?? 0))
    : rows.data
  const nextOrder = rows.data.reduce((m, r) => Math.max(m, r.sort_order), 0) + 1
  const worst = rows.data.reduce((m, r) => Math.max(m, r.initial_r ?? 0), 0)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/risk" className={btnSecondary}>
          {t.common.back}
        </Link>
        <Link to={`/risk/${a.id}/print`} className={btnPrimary}>
          {t.risk.print}
        </Link>
      </div>

      <PageHeader
        title={a.title}
        subtitle={[a.project_name, a.location].filter(Boolean).join(' · ') || undefined}
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          {a.is_template && <Badge tone="teal">{t.risk.template}</Badge>}
          <Badge tone="slate">
            {t.risk.docNo} {a.doc_no}
          </Badge>
          <Badge tone="slate">{formatDateOnly(a.assessed_on)}</Badge>
          {a.approved_at ? (
            <Badge tone="green">{t.risk.approved}</Badge>
          ) : (
            <Badge tone="amber">{t.risk.notApproved}</Badge>
          )}
          {worst > 0 && (
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-500">
              {t.risk.worst} <RatingCell rating={worst} />
            </span>
          )}
          {canEdit && !a.approved_at && (
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-sm font-bold text-teal-700 hover:bg-teal-50"
              onClick={() => void approve()}
            >
              {t.risk.approve}
            </button>
          )}
        </div>
        {a.title_ar && (
          <p className="mt-3 border-t border-slate-100 pt-3 font-bold text-slate-700" dir="rtl">
            {a.title_ar}
          </p>
        )}
      </Card>

      <details className="rounded-2xl border border-slate-100 bg-white p-5 shadow-soft">
        <summary className="cursor-pointer text-xs font-bold uppercase tracking-wider text-slate-400">
          {t.risk.matrixTitle}
        </summary>
        <div className="mt-4">
          <RiskMatrix />
        </div>
      </details>

      {actionError && <ErrorBox message={actionError} />}

      <div>
        <SectionTitle
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="text-xs font-bold text-teal-700 hover:underline"
                onClick={() => setWorstFirst((v) => !v)}
              >
                {worstFirst ? t.risk.inOrder : t.risk.highestFirst}
              </button>
              {canEdit && (
                <button
                  type="button"
                  className="text-xs font-bold text-teal-700 hover:underline"
                  onClick={() => setShowAdd(true)}
                >
                  {t.risk.addRow}
                </button>
              )}
            </div>
          }
        >
          {t.risk.rowsTitle} · {rows.data.length}
        </SectionTitle>

        {list.length === 0 ? (
          <EmptyState message={t.risk.noRows} />
        ) : (
          <div className="space-y-2">
            {list.map((row) => (
              <HazardCard
                key={row.id}
                row={row}
                canEdit={canEdit}
                onEdit={() => setEditTarget(row)}
                onDelete={() => void removeRow(row)}
              />
            ))}
          </div>
        )}
      </div>

      {showAdd && id && (
        <RowFormModal
          assessmentId={id}
          nextOrder={nextOrder}
          onSaved={() => rows.refetch()}
          onClose={() => setShowAdd(false)}
        />
      )}
      {editTarget && id && (
        <RowFormModal
          assessmentId={id}
          existing={editTarget}
          nextOrder={nextOrder}
          onSaved={() => rows.refetch()}
          onClose={() => setEditTarget(null)}
        />
      )}
    </div>
  )
}
