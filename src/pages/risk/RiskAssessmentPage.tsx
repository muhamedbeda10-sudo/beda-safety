import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type {
  RiskAssessment,
  RiskAssessmentRow,
  RiskAssessmentSection,
} from '../../lib/domain'
import {
  CONTROL_TYPES,
  RISK_CATEGORIES,
  RISK_LIKELIHOOD,
  RISK_SEVERITY,
  RISK_STATE_TONE,
  activeRows,
  cleanControlType,
  riskState,
  rowCategories,
  rowEnabled,
  sectionEnabled,
  wroteRisk,
} from '../../lib/domain'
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
  btnQuiet,
  btnQuietDanger,
  selectCls,
} from '../../components/ui'
import { RiskMatrix, RatingCell } from './RiskMatrix'
import { RiskLangToggle } from './RiskLangToggle'
import { RiskApproval } from './RiskApproval'
import { pickLists, pickOne, pickText, useRiskLang, type RiskLang } from '../../lib/riskLang'
import { CONTROL_TYPE_LABEL, RISK_CATEGORY_LABEL, docLabel } from '../../i18n/riskDoc'
import { t, dbErrorMessage } from '../../i18n/ar'

async function fetchAssessment(id: string) {
  const { data, error } = await supabase.from('risk_assessments').select('*').eq('id', id).single()
  if (error) throw error
  return data as RiskAssessment
}

async function fetchSections(id: string) {
  const { data, error } = await supabase
    .from('risk_assessment_sections')
    .select('*')
    .eq('assessment_id', id)
    .order('sort_order')
  if (error) throw error
  return (data ?? []) as RiskAssessmentSection[]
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
        className={selectCls}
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

/** A row of letter switches: the form's codes, each with what it means on hover. */
function LetterPicker({
  letters,
  labels,
  value,
  onChange,
  size = 'md',
}: {
  letters: readonly string[]
  labels: Record<string, { en: string; ar: string }>
  value: string
  onChange: (v: string) => void
  size?: 'sm' | 'md'
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {letters.map((l) => {
        const on = value.includes(l)
        return (
          <button
            key={l}
            type="button"
            aria-pressed={on}
            title={`${labels[l].en} — ${labels[l].ar}`}
            onClick={() =>
              onChange(
                letters.filter((x) => (x === l ? !on : value.includes(x))).join(''),
              )
            }
            className={`rounded-lg border-2 font-bold transition active:scale-95 ${
              size === 'sm' ? 'h-9 min-w-9 px-1.5 text-xs' : 'h-10 px-3 text-sm'
            } ${
              on
                ? 'border-brand bg-brand text-on-brand'
                : 'border-edge bg-surface text-body hover:bg-sunken'
            }`}
          >
            {size === 'sm' ? l : `${l} · ${labels[l].en}`}
          </button>
        )
      })}
    </div>
  )
}

/** Column missing from the API's view of the table — the migration has not run yet. */
function isMissingColumn(err: { code?: string; message?: string }) {
  return (
    err.code === 'PGRST204' ||
    /risk_category|control_types/.test(err.message ?? '')
  )
}

function RowFormModal({
  assessmentId,
  existing,
  sections,
  defaultSectionId,
  nextOrder,
  changedMeanwhile,
  onSaved,
  onClose,
}: {
  assessmentId: string
  existing?: RiskAssessmentRow
  sections: RiskAssessmentSection[]
  defaultSectionId?: string | null
  nextOrder: number
  /** why it cannot be saved now, or null */
  changedMeanwhile: () => Promise<string | null>
  onSaved: () => Promise<unknown>
  onClose: () => void
}) {
  const [sectionId, setSectionId] = useState(
    existing?.section_id ?? defaultSectionId ?? sections[0]?.id ?? '',
  )
  const [f, setF] = useState({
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
  const [category, setCategory] = useState(rowCategories(existing ?? {}).join(''))
  const [types, setTypes] = useState<string[]>(existing?.control_types ?? [])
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

  const enLines = lines(controls)
  const arLines = lines(controlsAr)
  const controlCount = Math.max(enLines.length, arLines.length)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const refused = await changedMeanwhile()
    setError(refused)
    if (refused) {
      setBusy(false)
      return
    }
    const base = {
      ...f,
      section_id: sectionId || null,
      controls: enLines,
      controls_ar: arLines,
    }
    const extra = {
      risk_category: RISK_CATEGORIES.filter((c) => category.includes(c)),
      control_types: Array.from({ length: controlCount }, (_, i) => cleanControlType(types[i])),
    }
    const save = (payload: typeof base & Partial<typeof extra>) =>
      existing
        ? supabase.from('risk_assessment_rows').update(payload).eq('id', existing.id)
        : supabase
            .from('risk_assessment_rows')
            .insert({ ...payload, assessment_id: assessmentId, sort_order: nextOrder })
    let result = await save({ ...base, ...extra })
    // Until the migration runs, keep saving everything else rather than
    // refusing the whole hazard over two columns the database cannot take.
    let dropped = false
    if (result.error && isMissingColumn(result.error)) {
      result = await save(base)
      dropped = !result.error
    }
    setBusy(false)
    if (result.error) {
      setError(dbErrorMessage(result.error))
      return
    }
    if (dropped) window.alert(t.risk.pendingColumns)
    await onSaved()
    onClose()
  }

  return (
    <Modal title={existing ? t.risk.editRow : t.risk.addRow} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.risk.section} hint={t.risk.sectionRowHint}>
          <select
            className={selectCls}
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
          >
            {sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.ref_no ? `${sec.ref_no}. ` : ''}
                {sec.title || t.risk.untitledSection}
              </option>
            ))}
            <option value="">{t.risk.noSection}</option>
          </select>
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

        <Field label={t.risk.category} hint={t.risk.categoryHint}>
          <LetterPicker
            letters={RISK_CATEGORIES}
            labels={RISK_CATEGORY_LABEL}
            value={category}
            onChange={setCategory}
          />
        </Field>

        <div className="rounded-xl bg-sunken p-3">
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
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-mute">
            {t.risk.rating} <RatingCell rating={f.initial_l * f.initial_s} />
          </p>
        </div>

        <div className="rounded-xl bg-sunken p-3">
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
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-mute">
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

        <Field label={t.risk.controlTypes} hint={t.risk.controlTypesHint}>
          {controlCount === 0 ? (
            <p className="text-sm text-faint">{t.risk.noControlsYet}</p>
          ) : (
            <ol className="space-y-2">
              {Array.from({ length: controlCount }, (_, i) => (
                <li
                  key={i}
                  className="flex flex-col gap-2 rounded-xl border border-hair p-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="min-w-0 flex-1 text-sm text-body" dir="auto">
                    <span className="me-1 font-bold text-faint">{i + 1}.</span>
                    {enLines[i] || arLines[i]}
                  </span>
                  <LetterPicker
                    size="sm"
                    letters={CONTROL_TYPES}
                    labels={CONTROL_TYPE_LABEL}
                    value={cleanControlType(types[i])}
                    onChange={(v) =>
                      setTypes((prev) => {
                        const next = [...prev]
                        while (next.length <= i) next.push('')
                        next[i] = v
                        return next
                      })
                    }
                  />
                </li>
              ))}
            </ol>
          )}
        </Field>

        {error && <ErrorBox message={error} />}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
          {busy ? t.common.saving : t.common.save}
        </button>
      </form>
    </Modal>
  )
}

/**
 * A main point: the numbered activity a group of hazards belongs to. Its number
 * is what the toolbox talk and the permit refer to, so it is a field people
 * type rather than a position the list works out for itself.
 */
function SectionFormModal({
  assessmentId,
  existing,
  nextOrder,
  changedMeanwhile,
  onSaved,
  onClose,
}: {
  assessmentId: string
  existing?: RiskAssessmentSection
  nextOrder: number
  /** why it cannot be saved now, or null */
  changedMeanwhile: () => Promise<string | null>
  onSaved: () => Promise<unknown>
  onClose: () => void
}) {
  const [refNo, setRefNo] = useState(existing?.ref_no ?? '')
  const [title, setTitle] = useState(existing?.title ?? '')
  const [titleAr, setTitleAr] = useState(existing?.title_ar ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const refused = await changedMeanwhile()
    setError(refused)
    if (refused) {
      setBusy(false)
      return
    }
    const payload = { ref_no: refNo.trim(), title: title.trim(), title_ar: titleAr.trim() }
    const result = existing
      ? await supabase.from('risk_assessment_sections').update(payload).eq('id', existing.id)
      : await supabase
          .from('risk_assessment_sections')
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
    <Modal title={existing ? t.risk.editSection : t.risk.addSection} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.risk.refNo} hint={t.risk.refNoHint}>
          <input
            dir="auto"
            className={inputCls}
            value={refNo}
            onChange={(e) => setRefNo(e.target.value)}
          />
        </Field>
        <Field label={t.risk.sectionTitle}>
          <input
            required
            dir="auto"
            className={inputCls}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <Field label={t.risk.sectionTitleAr}>
          <input
            dir="rtl"
            className={inputCls}
            value={titleAr}
            onChange={(e) => setTitleAr(e.target.value)}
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
  sectionTitle,
  canEdit,
  onEdit,
  onDelete,
  onSwitch,
  switching = false,
  onMove,
  canMoveUp = false,
  canMoveDown = false,
  moving = false,
}: {
  row: RiskAssessmentRow
  /** the heading this card sits under, so the card does not repeat it */
  sectionTitle?: string
  canEdit: boolean
  onEdit: () => void
  onDelete: () => void
  /** switching a hazard off keeps it, out of the form and the ratings */
  onSwitch?: (on: boolean) => void
  switching?: boolean
  /** move the hazard one place up (-1) or down (+1) inside its main point */
  onMove?: (dir: -1 | 1) => void
  canMoveUp?: boolean
  canMoveDown?: boolean
  moving?: boolean
}) {
  const lang = useRiskLang()
  const [open, setOpen] = useState(false)
  const on = rowEnabled(row)
  const repeatsHeading = !!sectionTitle && sectionTitle.trim() === row.task.trim()
  const task = pickText(lang, row.task, row.task_ar)
  const lists = pickLists(lang, row.controls, row.controls_ar)
  const controlCount = Math.max(0, ...lists.map((l) => l.items.length))
  const categories = rowCategories(row)
  const types = (row.control_types ?? []).map(cleanControlType)

  return (
    <Card className="p-4">
      <div dir={lang === 'ar' ? 'rtl' : undefined}>
      <div className={`flex items-start justify-between gap-3 ${on ? '' : 'opacity-60'}`}>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-ink">
            {row.sort_order}
            {!on && <Badge tone="slate">{t.risk.sectionOff}</Badge>}
            {categories.map((c) => (
              <span
                key={c}
                title={`${RISK_CATEGORY_LABEL[c].en} — ${RISK_CATEGORY_LABEL[c].ar}`}
                className="rounded bg-sunken px-1.5 py-0.5 text-[10px] text-mute"
              >
                {c}
              </span>
            ))}
          </p>
          {!repeatsHeading &&
            task.map((part, i) => (
              <p
                key={i}
                className={i === 0 ? 'mt-0.5 font-bold text-ink' : 'text-sm font-semibold text-mute'}
                dir={part.ar ? 'rtl' : 'auto'}
              >
                {part.text}
              </p>
            ))}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-center">
            <span className="block text-[10px] font-bold uppercase text-faint">
              {docLabel(lang === 'ar' ? 'ar' : 'en', 'initial')}
            </span>
            <RatingCell rating={row.initial_r ?? 0} />
          </span>
          <span className="text-faint rtl:rotate-180">→</span>
          <span className="text-center">
            <span className="block text-[10px] font-bold uppercase text-faint">
              {docLabel(lang === 'ar' ? 'ar' : 'en', 'residual')}
            </span>
            <RatingCell rating={row.residual_r ?? 0} />
          </span>
        </div>
      </div>

      {!on ? (
        <p className="mt-3 border-t border-hair pt-3 text-sm text-faint">
          <span className="text-mute" dir="auto">
            {pickOne(lang, row.hazard, row.hazard_ar) || '—'}
          </span>{' '}
          · {t.risk.hazardOffHint}
        </p>
      ) : (
      <dl className="mt-3 grid gap-2 border-t border-hair pt-3 text-sm sm:grid-cols-3">
        {(
          [
            [docLabel(lang, 'hazard'), row.hazard, row.hazard_ar],
            [docLabel(lang, 'risk'), row.risk, row.risk_ar],
            [docLabel(lang, 'effect'), row.effect, row.effect_ar],
          ] as const
        ).map(([label, en, ar]) => {
          const parts = pickText(lang, en, ar)
          return (
            <div key={label}>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-faint">
                {label}
              </dt>
              {parts.length === 0 ? (
                <dd className="text-body">—</dd>
              ) : (
                parts.map((part, i) => (
                  <dd
                    key={i}
                    className={`whitespace-pre-line ${i === 0 ? 'text-body' : 'text-mute'}`}
                    dir={part.ar ? 'rtl' : 'auto'}
                  >
                    {part.text}
                  </dd>
                ))
              )}
            </div>
          )
        })}
      </dl>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hair pt-3">
        {on ? (
          <button
            type="button"
            className="text-sm font-bold text-accent hover:underline"
            onClick={() => setOpen((v) => !v)}
          >
            {docLabel(lang, 'controls')} ({controlCount}) {open ? '▲' : '▼'}
          </button>
        ) : (
          <span />
        )}
        {canEdit && (
          <span className="flex flex-wrap items-center gap-2">
            {onMove && (
              <MoveButtons
                busy={moving}
                canUp={canMoveUp}
                canDown={canMoveDown}
                onMove={onMove}
              />
            )}
            {onSwitch && <OnOffSwitch on={on} busy={switching} onChange={onSwitch} />}
            <button
              type="button"
              className={btnQuiet}
              onClick={onEdit}
            >
              {t.common.edit}
            </button>
            <button
              type="button"
              className={btnQuietDanger}
              onClick={onDelete}
            >
              {t.common.delete}
            </button>
          </span>
        )}
      </div>

      {on && open && (
        <div
          className={`mt-3 grid gap-4 border-t border-hair pt-3 ${lists.length > 1 ? 'sm:grid-cols-2' : ''}`}
        >
          {lists.map((list, li) => (
            <ol
              key={li}
              className="list-decimal space-y-1 ps-5 text-sm text-body"
              dir={list.ar ? 'rtl' : 'ltr'}
            >
              {list.items.map((c, i) => (
                <li key={i}>
                  {c}
                  {types[i] && (
                    <span
                      className="ms-1.5 rounded bg-sunken px-1 py-0.5 text-[10px] font-bold text-mute"
                      dir="ltr"
                      title={types[i]
                        .split('')
                        .map((x) => CONTROL_TYPE_LABEL[x]?.en)
                        .join(', ')}
                    >
                      {types[i]}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          ))}
        </div>
      )}
      </div>
    </Card>
  )
}

/** Up / down arrows: move a main point or a hazard one place without re-entering it. */
function MoveButtons({
  busy,
  canUp,
  canDown,
  onMove,
}: {
  busy: boolean
  canUp: boolean
  canDown: boolean
  onMove: (dir: -1 | 1) => void
}) {
  const cls =
    'hd-btn hd-btn-icon'
  return (
    <span className="flex items-center gap-1" aria-busy={busy}>
      <button
        type="button"
        className={cls}
        disabled={busy || !canUp}
        onClick={() => onMove(-1)}
        title={t.risk.moveUp}
        aria-label={t.risk.moveUp}
      >
        ▲
      </button>
      <button
        type="button"
        className={cls}
        disabled={busy || !canDown}
        onClick={() => onMove(1)}
        title={t.risk.moveDown}
        aria-label={t.risk.moveDown}
      >
        ▼
      </button>
    </span>
  )
}

/** On / off for a main point or a hazard: on keeps it in the form, off keeps it out. */
function OnOffSwitch({
  on,
  busy,
  onChange,
}: {
  on: boolean
  busy: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy}
      onClick={() => onChange(!on)}
      className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs font-bold text-body hover:bg-sunken disabled:opacity-50"
    >
      <span
        className={`relative h-5 w-9 shrink-0 rounded-full transition ${
          on ? 'bg-brand' : 'bg-edge'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
            on ? 'start-[1.125rem]' : 'start-0.5'
          }`}
        />
      </span>
      {on ? t.risk.sectionOn : t.risk.sectionOff}
    </button>
  )
}

/** A main point's number and title, in the register's language. */
function SectionHeading({
  lang,
  section,
}: {
  lang: RiskLang
  section: RiskAssessmentSection | null
}) {
  if (!section) {
    return (
      <p className="text-lg font-extrabold leading-tight text-ink" dir="auto">
        {docLabel(lang, 'noSection')}
      </p>
    )
  }
  const parts = pickText(lang, section.title, section.title_ar)
  const [first, ...rest] = parts.length ? parts : [{ text: docLabel(lang, 'untitledSection'), ar: lang === 'ar' }]
  return (
    <>
      <p className="text-lg font-extrabold leading-tight text-ink" dir={first.ar ? 'rtl' : 'auto'}>
        {section.ref_no && (
          <span className="me-1.5 text-accent">
            {section.ref_no}.
          </span>
        )}
        {first.text}
      </p>
      {rest.map((part, i) => (
        <p key={i} className="text-sm font-bold text-mute" dir={part.ar ? 'rtl' : 'auto'}>
          {part.text}
        </p>
      ))}
    </>
  )
}

/**
 * One assessment in full. Rows can be read in document order — the order the
 * job runs in — or worst first, which is how you decide what to fix before the
 * crew goes anywhere near it.
 */
export function RiskAssessmentPage() {
  const { id } = useParams<{ id: string }>()
  const { can, profile } = useAuth()
  const queryClient = useQueryClient()
  const mayEdit = can('risk.edit')
  // a sent or approved assessment is read only until its writer says to change it
  const [unlocked, setUnlocked] = useState(false)
  // the main point a new hazard lands under; '' means the button at the top
  const [addUnder, setAddUnder] = useState<string | null>(null)
  const [editTarget, setEditTarget] = useState<RiskAssessmentRow | null>(null)
  const [showAddSection, setShowAddSection] = useState(false)
  const [editSection, setEditSection] = useState<RiskAssessmentSection | null>(null)
  const [worstFirst, setWorstFirst] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [switching, setSwitching] = useState<string | null>(null)
  // one move at a time: the next one must start from the order the last one saved
  const [moving, setMoving] = useState(false)
  const lang = useRiskLang()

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
  const sections = useQuery({
    queryKey: ['risk-assessment-sections', id],
    queryFn: () => fetchSections(id!),
    enabled: !!id,
  })

  if (head.isPending || rows.isPending || sections.isPending) return <Spinner />
  // only when there is nothing to show: a failed re-read must not close an open form
  if (head.error && !head.data) {
    return <ErrorBox message={dbErrorMessage(head.error)} onRetry={() => void head.refetch()} />
  }
  if (rows.error && !rows.data) {
    return <ErrorBox message={dbErrorMessage(rows.error)} onRetry={() => void rows.refetch()} />
  }
  if (sections.error && !sections.data) {
    return (
      <ErrorBox message={dbErrorMessage(sections.error)} onRetry={() => void sections.refetch()} />
    )
  }

  /**
   * Asked before every change: was it sent or approved since this screen last
   * read it? Then the change would quietly take that away, so it is not made.
   */
  async function changedMeanwhile(): Promise<string | null> {
    const seen = head.data!
    const { data: now, error } = await head.refetch()
    if (error || !now) return error ? dbErrorMessage(error) : t.errors.generic
    const s = riskState(now)
    if (s !== 'sent' && s !== 'approved') return null
    if (unlocked && now.submitted_at === seen.submitted_at && s === riskState(seen)) return null
    setUnlocked(false)
    return t.risk.changedMeanwhile
  }

  /** The same, for the buttons on the page itself; true when the change may go on. */
  async function mayChange(): Promise<boolean> {
    const refused = await changedMeanwhile()
    setActionError(refused)
    return !refused
  }

  /** After any change: the change itself, and the approval it may have taken away. */
  async function reload() {
    await Promise.all([
      rows.refetch(),
      sections.refetch(),
      head.refetch(),
      queryClient.invalidateQueries({ queryKey: ['risk-assessments'] }),
      queryClient.invalidateQueries({ queryKey: ['risk-print', id] }),
    ])
  }

  async function removeRow(row: RiskAssessmentRow) {
    if (!window.confirm(t.risk.deleteRowConfirm)) return
    if (!(await mayChange())) return
    const { error: err } = await supabase.from('risk_assessment_rows').delete().eq('id', row.id)
    if (err) {
      setActionError(dbErrorMessage(err))
      return
    }
    await reload()
  }

  // Deleting a main point leaves its hazards behind, unfiled rather than gone —
  // losing a dozen hazards to one mis-click is not a thing anyone can undo here.
  async function removeSection(section: RiskAssessmentSection) {
    if (!window.confirm(t.risk.deleteSectionConfirm)) return
    if (!(await mayChange())) return
    const { error: err } = await supabase
      .from('risk_assessment_sections')
      .delete()
      .eq('id', section.id)
    if (err) {
      setActionError(dbErrorMessage(err))
      return
    }
    await reload()
  }

  // Switching a main point off keeps everything in it — it only stops counting.
  async function setSectionEnabled(section: RiskAssessmentSection, on: boolean) {
    setSwitching(section.id)
    if (!(await mayChange())) {
      setSwitching(null)
      return
    }
    const { error: err } = await supabase
      .from('risk_assessment_sections')
      .update({ is_enabled: on })
      .eq('id', section.id)
    if (err) {
      setSwitching(null)
      setActionError(
        err.code === 'PGRST204' || /is_enabled/.test(err.message ?? '')
          ? t.risk.pendingEnable
          : dbErrorMessage(err),
      )
      return
    }
    await reload()
    setSwitching(null)
  }

  async function setRowEnabled(row: RiskAssessmentRow, on: boolean) {
    setSwitching(row.id)
    if (!(await mayChange())) {
      setSwitching(null)
      return
    }
    const { error: err } = await supabase
      .from('risk_assessment_rows')
      .update({ is_enabled: on })
      .eq('id', row.id)
    if (err) {
      setSwitching(null)
      setActionError(
        err.code === 'PGRST204' || /is_enabled/.test(err.message ?? '')
          ? t.risk.pendingEnable
          : dbErrorMessage(err),
      )
      return
    }
    await reload()
    setSwitching(null)
  }

  /**
   * Write a new order as 1..n, touching only the rows whose number changed.
   * Numbers are rewritten rather than swapped so that duplicates or gaps left
   * by older data cannot make a move silently do nothing.
   */
  async function saveOrder(
    table: 'risk_assessment_rows' | 'risk_assessment_sections',
    ordered: { id: string; sort_order: number; ref_no?: string }[],
    renumberRefs = false,
  ) {
    const changed = ordered
      .map((item, i) => ({
        id: item.id,
        patch: {
          sort_order: i + 1,
          ...(renumberRefs ? { ref_no: String(i + 1) } : {}),
        },
        same: item.sort_order === i + 1 && (!renumberRefs || item.ref_no === String(i + 1)),
      }))
      .filter((x) => !x.same)
    const results = await Promise.all(
      changed.map((x) => supabase.from(table).update(x.patch).eq('id', x.id)),
    )
    return results.find((r) => r.error)?.error ?? null
  }

  function swapped<T>(list: T[], index: number, dir: -1 | 1) {
    const next = [...list]
    const j = index + dir
    if (j < 0 || j >= next.length) return null
    ;[next[index], next[j]] = [next[j], next[index]]
    return next
  }

  async function moveSection(section: RiskAssessmentSection, dir: -1 | 1) {
    if (moving) return
    const list = swapped(sections.data!, sections.data!.findIndex((x) => x.id === section.id), dir)
    if (!list) return
    // Main points numbered 1, 2, 3… in order keep that numbering after a move;
    // numbers typed any other way (1.1, A, …) are left exactly as typed.
    const sequential = sections.data!.every((x, i) => x.ref_no.trim() === String(i + 1))
    setMoving(true)
    if (!(await mayChange())) {
      setMoving(false)
      return
    }
    const err = await saveOrder('risk_assessment_sections', list, sequential)
    if (err) setActionError(dbErrorMessage(err))
    await reload()
    setMoving(false)
  }

  // A hazard moves inside its own main point; the whole register is then
  // renumbered in reading order, so the number on each card stays sequential.
  async function moveRow(row: RiskAssessmentRow, groupRows: RiskAssessmentRow[], dir: -1 | 1) {
    if (moving) return
    const inGroup = swapped(groupRows, groupRows.findIndex((r) => r.id === row.id), dir)
    if (!inGroup) return
    const ordered = groups.flatMap((g) => (g.rows === groupRows ? inGroup : g.rows))
    setMoving(true)
    if (!(await mayChange())) {
      setMoving(false)
      return
    }
    const err = await saveOrder('risk_assessment_rows', ordered)
    if (err) setActionError(dbErrorMessage(err))
    await reload()
    setMoving(false)
  }

  const a = head.data
  const state = riskState(a)
  const settled = state === 'sent' || state === 'approved'
  const canEdit = mayEdit && (!settled || unlocked)
  const counted = activeRows(rows.data, sections.data)
  const pointsOff = sections.data.filter((x) => !sectionEnabled(x)).length
  const nextOrder = rows.data.reduce((m, r) => Math.max(m, r.sort_order), 0) + 1
  const nextSectionOrder = sections.data.reduce((m, x) => Math.max(m, x.sort_order), 0) + 1
  const worst = counted.reduce((m, r) => Math.max(m, r.initial_r ?? 0), 0)

  // Worst-first cuts across the main points on purpose: the question it answers
  // is what to fix before anyone goes near the job, not what order the job runs in.
  const byRating = [...counted].sort((x, y) => (y.initial_r ?? 0) - (x.initial_r ?? 0))
  const unfiled = rows.data.filter((r) => !r.section_id || !sections.data.some((x) => x.id === r.section_id))
  const groups: { section: RiskAssessmentSection | null; rows: RiskAssessmentRow[] }[] = [
    ...sections.data.map((section) => ({
      section,
      rows: rows.data.filter((r) => r.section_id === section.id),
    })),
    ...(unfiled.length > 0 ? [{ section: null, rows: unfiled }] : []),
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/risk" className={btnSecondary}>
          {t.common.back}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <RiskLangToggle />
          <Link to={`/risk/${a.id}/print`} className={btnPrimary}>
            {t.risk.print}
          </Link>
        </div>
      </div>

      <PageHeader
        title={pickOne(lang, a.title, a.title_ar)}
        subtitle={[a.project_name, a.location].filter(Boolean).join(' · ') || undefined}
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          {a.is_template && <Badge tone="teal">{t.risk.template}</Badge>}
          <Badge tone="slate">
            {t.risk.docNo} {a.doc_no}
          </Badge>
          <Badge tone="slate">{formatDateOnly(a.assessed_on)}</Badge>
          <Badge tone={RISK_STATE_TONE[state]}>{t.risk.states[state]}</Badge>
          {worst > 0 && (
            <span className="flex items-center gap-1.5 text-sm font-semibold text-mute">
              {t.risk.worst} <RatingCell rating={worst} />
            </span>
          )}
        </div>
        {lang === 'mix' && a.title_ar && (
          <p className="mt-3 border-t border-hair pt-3 font-bold text-body" dir="rtl">
            {a.title_ar}
          </p>
        )}
        <RiskApproval
          assessment={a}
          hasRows={rows.data.length > 0}
          mayEdit={mayEdit}
          mayApprove={can('risk.approve')}
          own={wroteRisk(a, profile?.id)}
          unlocked={unlocked}
          onUnlock={() => setUnlocked(true)}
          onDone={async () => {
            setUnlocked(false)
            await reload()
          }}
        />
      </Card>

      <details className="card">
        <summary className="cursor-pointer text-sm font-bold text-ink">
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
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="text-xs font-bold text-accent hover:underline"
                onClick={() => setWorstFirst((v) => !v)}
              >
                {worstFirst ? t.risk.inOrder : t.risk.highestFirst}
              </button>
              {canEdit && (
                <button
                  type="button"
                  className="text-xs font-bold text-accent hover:underline"
                  onClick={() => setShowAddSection(true)}
                >
                  {t.risk.addSection}
                </button>
              )}
            </div>
          }
        >
          {t.risk.rowsTitle} · {sections.data.length - pointsOff} {t.risk.points} ·{' '}
          {counted.length} {t.risk.hazards}
          {pointsOff > 0 && <> · {t.risk.pointsOff(pointsOff)}</>}
        </SectionTitle>

        {rows.data.length === 0 && sections.data.length === 0 ? (
          <EmptyState message={t.risk.noRows} />
        ) : worstFirst ? (
          <div className="space-y-2">
            {byRating.map((row) => (
              <HazardCard
                key={row.id}
                row={row}
                canEdit={canEdit}
                onEdit={() => setEditTarget(row)}
                onDelete={() => void removeRow(row)}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map((group) => {
              const groupOn = group.rows.filter(rowEnabled)
              const groupOff = group.rows.length - groupOn.length
              const groupWorst = groupOn.reduce((m, r) => Math.max(m, r.initial_r ?? 0), 0)
              const on = sectionEnabled(group.section)
              const sectionIndex = group.section
                ? sections.data.findIndex((x) => x.id === group.section!.id)
                : -1
              return (
                <section
                  key={group.section?.id ?? 'unfiled'}
                  className="space-y-2"
                  dir={lang === 'ar' ? 'rtl' : undefined}
                >
                  <div
                    className={`flex flex-wrap items-start justify-between gap-2 border-s-4 ps-3 ${
                      on ? 'border-accent' : 'border-edge'
                    }`}
                  >
                    <div className={`min-w-0 ${on ? '' : 'opacity-60'}`}>
                      <SectionHeading lang={lang} section={group.section} />
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-faint">
                        {groupOn.length} {t.risk.hazards}
                        {groupOff > 0 && <> · {t.risk.hazardsOff(groupOff)}</>}
                        {on && groupWorst > 0 && <RatingCell rating={groupWorst} />}
                        {!on && <Badge tone="slate">{t.risk.sectionOff}</Badge>}
                      </p>
                    </div>
                    {canEdit && group.section && (
                      <div className="flex flex-wrap items-center gap-1">
                        <MoveButtons
                          busy={moving}
                          canUp={sectionIndex > 0}
                          canDown={sectionIndex < sections.data.length - 1}
                          onMove={(d) => void moveSection(group.section!, d)}
                        />
                        <OnOffSwitch
                          on={on}
                          busy={switching === group.section.id}
                          onChange={(next) => void setSectionEnabled(group.section!, next)}
                        />
                        <button
                          type="button"
                          className={btnQuiet}
                          onClick={() => setAddUnder(group.section!.id)}
                        >
                          {t.risk.addRow}
                        </button>
                        <button
                          type="button"
                          className={btnQuiet}
                          onClick={() => setEditSection(group.section)}
                        >
                          {t.common.edit}
                        </button>
                        <button
                          type="button"
                          className={btnQuietDanger}
                          onClick={() => void removeSection(group.section!)}
                        >
                          {t.common.delete}
                        </button>
                      </div>
                    )}
                  </div>

                  {!on ? (
                    <p className="ps-3 text-sm text-faint">
                      {t.risk.hiddenHazards(group.rows.length)} · {t.risk.sectionOffHint}
                    </p>
                  ) : group.rows.length === 0 ? (
                    <p className="ps-3 text-sm text-faint">{t.risk.noRowsInSection}</p>
                  ) : (
                    group.rows.map((row, ri) => (
                      <HazardCard
                        key={row.id}
                        row={row}
                        sectionTitle={group.section?.title}
                        canEdit={canEdit}
                        onEdit={() => setEditTarget(row)}
                        onDelete={() => void removeRow(row)}
                        onSwitch={(next) => void setRowEnabled(row, next)}
                        switching={switching === row.id}
                        onMove={(d) => void moveRow(row, group.rows, d)}
                        canMoveUp={ri > 0}
                        canMoveDown={ri < group.rows.length - 1}
                        moving={moving}
                      />
                    ))
                  )}
                </section>
              )
            })}
          </div>
        )}
      </div>

      {addUnder !== null && id && (
        <RowFormModal
          assessmentId={id}
          sections={sections.data}
          defaultSectionId={addUnder}
          nextOrder={nextOrder}
          changedMeanwhile={changedMeanwhile}
          onSaved={reload}
          onClose={() => setAddUnder(null)}
        />
      )}
      {editTarget && id && (
        <RowFormModal
          assessmentId={id}
          existing={editTarget}
          sections={sections.data}
          nextOrder={nextOrder}
          changedMeanwhile={changedMeanwhile}
          onSaved={reload}
          onClose={() => setEditTarget(null)}
        />
      )}
      {showAddSection && id && (
        <SectionFormModal
          assessmentId={id}
          nextOrder={nextSectionOrder}
          changedMeanwhile={changedMeanwhile}
          onSaved={reload}
          onClose={() => setShowAddSection(false)}
        />
      )}
      {editSection && id && (
        <SectionFormModal
          assessmentId={id}
          existing={editSection}
          nextOrder={nextSectionOrder}
          changedMeanwhile={changedMeanwhile}
          onSaved={reload}
          onClose={() => setEditSection(null)}
        />
      )}
    </div>
  )
}
