import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { RiskAssessment, RiskState } from '../../lib/domain'
import { RISK_STATES, RISK_STATE_TONE, riskState } from '../../lib/domain'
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
  btnQuietDanger,
  selectCls,
} from '../../components/ui'
import { RiskMatrix } from './RiskMatrix'
import { RiskLangToggle } from './RiskLangToggle'
import { pickText, useRiskLang } from '../../lib/riskLang'
import { t, dbErrorMessage } from '../../i18n/ar'

interface AssessmentRow extends RiskAssessment {
  rows: { count: number }[]
}

async function fetchAssessments() {
  const { data, error } = await supabase
    .from('risk_assessments')
    .select('*, rows:risk_assessment_rows(count)')
    .order('is_template', { ascending: false })
    .order('assessed_on', { ascending: false })
  if (error) throw error
  return (data ?? []) as unknown as AssessmentRow[]
}

function hazardCount(a: AssessmentRow) {
  return a.rows?.[0]?.count ?? 0
}

/** Copying the standing register, with somewhere to say what the copy is for. */
function CopyModal({ source, onClose }: { source: AssessmentRow; onClose: () => void }) {
  const navigate = useNavigate()
  const [title, setTitle] = useState(source.title)
  const [projectName, setProjectName] = useState(source.project_name)
  const [location, setLocation] = useState(source.location)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const { data, error: err } = await supabase.rpc('fn_copy_risk_assessment', {
      p_source: source.id,
      p_title: title.trim(),
      p_project_name: projectName.trim(),
      p_location: location.trim(),
    })
    setBusy(false)
    if (err || !data) {
      setError(err ? dbErrorMessage(err) : t.risk.copyFailed)
      return
    }
    navigate(`/risk/${data}`)
  }

  return (
    <Modal title={t.risk.newTitle} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.risk.assessmentTitle}>
          <input
            required
            dir="auto"
            className={inputCls}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <Field label={t.risk.projectName}>
          <input
            dir="auto"
            className={inputCls}
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
          />
        </Field>
        <Field label={t.risk.location}>
          <input
            dir="auto"
            className={inputCls}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </Field>
        {error && <ErrorBox message={error} />}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
          {busy ? t.common.saving : t.risk.newFromTemplate}
        </button>
      </form>
    </Modal>
  )
}

/**
 * Every assessment the company holds, the standing register first. The matrix
 * sits on this page rather than behind a link because it is the key to every
 * number on every row below it.
 */
export function RiskListPage() {
  const { can } = useAuth()
  const canEdit = can('risk.edit')
  const [state, setState] = useState<RiskState | ''>('')
  const [copyFrom, setCopyFrom] = useState<AssessmentRow | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const lang = useRiskLang()

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['risk-assessments'],
    queryFn: fetchAssessments,
  })

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  async function remove(a: AssessmentRow) {
    if (!window.confirm(t.risk.deleteConfirm)) return
    setActionError(null)
    const { error: err } = await supabase.from('risk_assessments').delete().eq('id', a.id)
    if (err) {
      setActionError(dbErrorMessage(err))
      return
    }
    await refetch()
  }

  const template = data.find((a) => a.is_template)
  const all = data.filter((a) => !a.is_template)
  const others = state ? all.filter((a) => riskState(a) === state) : all

  return (
    <div className="space-y-5">
      <PageHeader title={t.risk.title} subtitle={t.risk.subtitle} />
      <div className="-mt-3">
        <RiskLangToggle />
      </div>

      {actionError && <ErrorBox message={actionError} />}

      {template && (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <Badge tone="teal">{t.risk.template}</Badge>
              {pickText(lang, template.title, template.title_ar).map((part, i) => (
                <p
                  key={i}
                  className={
                    i === 0 ? 'mt-2 text-lg font-extrabold text-ink' : 'font-bold text-mute'
                  }
                  dir={part.ar ? 'rtl' : 'auto'}
                >
                  {part.text}
                </p>
              ))}
              <p className="mt-0.5 text-sm text-mute">
                {hazardCount(template)} {t.risk.hazards} · {t.risk.templateHint}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link to={`/risk/${template.id}`} className={btnSecondary}>
                {t.risk.rowsTitle}
              </Link>
              {canEdit && (
                <button type="button" className={btnPrimary} onClick={() => setCopyFrom(template)}>
                  {t.risk.newFromTemplate}
                </button>
              )}
            </div>
          </div>
        </Card>
      )}

      <Card>
        <SectionTitle>{t.risk.matrixTitle}</SectionTitle>
        <p className="mb-3 text-sm text-mute">{t.risk.matrixHint}</p>
        <RiskMatrix />
      </Card>

      <div>
        <SectionTitle
          action={
            <select
              aria-label={t.equipment.filterStatus}
              className={`${selectCls} w-auto`}
              value={state}
              onChange={(e) => setState(e.target.value as RiskState | '')}
            >
              <option value="">{t.risk.allStates}</option>
              {RISK_STATES.map((s) => (
                <option key={s} value={s}>
                  {t.risk.states[s]}
                </option>
              ))}
            </select>
          }
        >
          {t.risk.title}
        </SectionTitle>
        {others.length === 0 ? (
          <EmptyState message={state ? t.risk.noneInState : t.common.noData} />
        ) : (
          <div className="space-y-2">
            {others.map((a) => (
              <Card key={a.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/risk/${a.id}`} className="min-w-0 flex-1">
                    {pickText(lang, a.title, a.title_ar).map((part, i) => (
                      <p
                        key={i}
                        className={i === 0 ? 'font-bold text-ink' : 'text-sm font-semibold text-mute'}
                        dir={part.ar ? 'rtl' : 'auto'}
                      >
                        {i === 0 && (
                          <span className="me-1.5 text-faint" dir="ltr">
                            #{a.doc_no}
                          </span>
                        )}
                        {part.text}
                      </p>
                    ))}
                    <p className="mt-0.5 text-sm text-mute" dir="auto">
                      {[a.project_name, a.location].filter(Boolean).join(' · ')}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-faint" dir="ltr">
                      {formatDateOnly(a.assessed_on)} · {hazardCount(a)} {t.risk.hazards}
                    </p>
                  </Link>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <Badge tone={RISK_STATE_TONE[riskState(a)]}>{t.risk.states[riskState(a)]}</Badge>
                    {canEdit && (
                      <button
                        type="button"
                        className={btnQuietDanger}
                        onClick={() => void remove(a)}
                      >
                        {t.common.delete}
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {copyFrom && <CopyModal source={copyFrom} onClose={() => setCopyFrom(null)} />}
    </div>
  )
}
