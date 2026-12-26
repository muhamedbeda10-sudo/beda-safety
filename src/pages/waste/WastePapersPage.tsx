import { useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { formatDateOnly, formatDateTime, todayRiyadh } from '../../lib/format'
import { useLeaveGuard } from '../../lib/useLeaveGuard'
import { fetchCompanies } from '../../lib/waste'
import {
  MAX_PAPER_BYTES,
  PAPER_STATES,
  PAPER_TYPES,
  fetchPapers,
  paperLink,
  paperState,
  paperType,
  uploadPaper,
  type PaperState,
  type WastePaper,
} from '../../lib/wastePapers'
import {
  Badge,
  Card,
  EmptyState,
  ErrorBox,
  Field,
  Modal,
  SkeletonList,
  btnPrimary,
  btnQuiet,
  btnSecondary,
  inputCls,
  selectCls,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

const TONE = { ended: 'red', soon: 'amber', valid: 'green', open: 'slate', stopped: 'slate' } as const

function PaperForm({ paper, onClose }: { paper: WastePaper | null; onClose: () => void }) {
  const qc = useQueryClient()
  const companies = useQuery({ queryKey: ['waste', 'companies'], queryFn: fetchCompanies })
  const fileRef = useRef<HTMLInputElement>(null)
  // one name for this opened form, its paper and its file: a save sent twice stays one
  const [ids] = useState(() => ({
    paper: paper?.id ?? crypto.randomUUID(),
    form: crypto.randomUUID(),
  }))
  const [form, setForm] = useState({
    company_id: paper?.company_id ?? '',
    other_company_id: paper?.other_company_id ?? '',
    title: paper?.title ?? '',
    expires_on: paper?.expires_on ?? '',
    noEnd: !!paper && !paper.expires_on,
    note: paper?.note ?? '',
    is_active: paper?.is_active ?? true,
  })
  const [file, setFile] = useState<{
    id: string
    file: File
    path: string | null
    /** a file of this form was sent before: it may be on the paper already */
    sent: boolean
    /** the end as it stood before this file was chosen */
    before: Pick<typeof form, 'expires_on' | 'noEnd'>
  } | null>(null)
  const [saving, setSaving] = useState(false)
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (part: Partial<typeof form>) => {
    setTouched(true)
    setForm((f) => ({ ...f, ...part }))
  }
  const release = useLeaveGuard(touched, t.waste.leave)
  async function close() {
    if (saving || (touched && !window.confirm(t.waste.leave))) return
    await release()
    onClose()
  }

  function choose(f: File | undefined) {
    if (!f) return
    setError(null)
    if (!paperType(f)) return setError(t.papers.badType)
    if (f.size === 0) return setError(t.papers.emptyFile)
    if (f.size > MAX_PAPER_BYTES) return setError(t.papers.tooBig)
    setTouched(true)
    setFile({
      id: crypto.randomUUID(),
      file: f,
      path: null,
      sent: !!file && (file.sent || file.path !== null),
      before: file?.before ?? { expires_on: form.expires_on, noEnd: form.noEnd },
    })
    // the end of the older file is not the end of this one
    const asStored = form.expires_on === (paper?.expires_on ?? '') && form.noEnd === !paper?.expires_on
    if (paper?.versions.length && !file && asStored) set({ expires_on: '', noEnd: false })
  }

  function removeFile() {
    // the end written for this file must not land on the older one
    if (file && paper?.versions.length) set(file.before)
    setFile(null)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.company_id) return setError(t.papers.needCompany)
    if (!form.title.trim()) return setError(t.papers.needTitle)
    if (form.other_company_id === form.company_id) return setError(t.papers.sameCompany)
    if (!form.expires_on && !form.noEnd) return setError(t.papers.needDate)
    if (!form.noEnd && !/^20\d\d-/.test(form.expires_on)) {
      return setError(t.papers.badDate)
    }
    setSaving(true)
    try {
      let path = file?.path ?? null
      if (file && !path) {
        path = await uploadPaper(file.file)
        // pressed again after a failed save, the file is not sent twice
        setFile({ ...file, path })
      }
      const { error: err } = await supabase.rpc('fn_save_waste_paper', {
        p_id: ids.paper,
        p_seen: paper?.updated_at ?? null,
        p_paper: {
          form_id: ids.form,
          company_id: form.company_id,
          other_company_id: form.other_company_id || null,
          title: form.title.trim(),
          expires_on: form.noEnd ? null : form.expires_on,
          note: form.note,
          is_active: form.is_active,
          version: file && { id: file.id, file_path: path, file_name: file.file.name.slice(-300) },
        },
      })
      if (err) throw err
      void qc.invalidateQueries({ queryKey: ['needs-a-look'] })
      await qc.invalidateQueries({ queryKey: ['waste', 'papers'] })
      await release()
      onClose()
    } catch (err) {
      setError(dbErrorMessage(err))
      // it may have been saved, here or by somebody else: the list, and the form
      // opened from it next, start from what is stored now
      void qc.invalidateQueries({ queryKey: ['waste', 'papers'] })
      void qc.invalidateQueries({ queryKey: ['needs-a-look'] })
    } finally {
      setSaving(false)
    }
  }

  const options = (keep: string | null | undefined) =>
    (companies.data ?? [])
      .filter((c) => c.is_active || c.id === keep)
      .map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))
  const tick = (key: 'noEnd' | 'is_active', label: string) => (
    <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-body">
      <input
        type="checkbox"
        className="h-5 w-5 accent-brand"
        checked={form[key]}
        onChange={(e) => set({ [key]: e.target.checked })}
      />
      {label}
    </label>
  )

  return (
    <Modal title={paper ? t.papers.edit : t.papers.add} onClose={() => void close()}>
      <form onSubmit={onSubmit} noValidate>
        <fieldset disabled={saving} className="space-y-4">
          {companies.error && (
            <ErrorBox message={dbErrorMessage(companies.error)} onRetry={() => void companies.refetch()} />
          )}
          <Field label={`${t.papers.company} *`}>
            <select className={selectCls} value={form.company_id} onChange={(e) => set({ company_id: e.target.value })}>
              <option value="">{t.papers.chooseCompany}</option>
              {options(paper?.company_id)}
            </select>
          </Field>
          <Field label={t.papers.other} hint={t.papers.otherHint}>
            <select className={selectCls} value={form.other_company_id} onChange={(e) => set({ other_company_id: e.target.value })}>
              <option value="">{t.papers.noOther}</option>
              {options(paper?.other_company_id)}
            </select>
          </Field>
          <Field label={`${t.papers.name} *`} hint={t.papers.nameHint}>
            <input dir="auto" className={inputCls} maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <div className="space-y-2">
            <p className="hd-label text-ink">{paper?.versions.length ? t.papers.newVersion : t.papers.file}</p>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={btnSecondary} onClick={() => fileRef.current?.click()}>
                {t.papers.chooseFile}
              </button>
              {file && (
                <>
                  <bdi className="min-w-0 break-all text-sm text-body">{file.file.name}</bdi>
                  {/* once sent it may be on the paper already, even when no answer came */}
                  {!file.path && !file.sent && (
                    <button type="button" className={btnQuiet} onClick={removeFile}>
                      {t.papers.removeFile}
                    </button>
                  )}
                </>
              )}
            </div>
            <p className="hd-note">{paper?.versions.length ? t.papers.newVersionHint : t.papers.fileHint}</p>
            <input
              ref={fileRef}
              type="file"
              aria-label={t.papers.chooseFile}
              accept={Object.keys(PAPER_TYPES).join(',')}
              className="hidden"
              onChange={(e) => {
                choose(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
          <div>
            <Field label={t.papers.endsOn} hint={file && paper ? t.papers.endsOfNew : t.papers.endsHint}>
              <input
                type="date"
                className={inputCls}
                disabled={form.noEnd}
                value={form.noEnd ? '' : form.expires_on}
                onChange={(e) => set({ expires_on: e.target.value })}
              />
            </Field>
            {tick('noEnd', t.papers.noEnd)}
          </div>
          <Field label={t.waste.note}>
            <textarea dir="auto" className={`${inputCls} h-auto min-h-20 py-3`} maxLength={1000} value={form.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
          {paper && tick('is_active', t.papers.inUse)}
          {error && <ErrorBox message={error} />}
          <div className="flex gap-2">
            <button type="submit" className={btnPrimary}>
              {saving ? t.common.saving : t.common.save}
            </button>
            <button type="button" className={btnSecondary} onClick={() => void close()}>
              {t.common.cancel}
            </button>
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}

function PaperRow({
  p,
  state,
  onEdit,
  onOpen,
}: {
  p: WastePaper
  state: PaperState
  onEdit: () => void
  onOpen: (path: string) => void
}) {
  const [newest, ...older] = p.versions
  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <p className={`font-bold ${p.is_active ? 'text-ink' : 'text-mute'}`}>
            <bdi>{p.title}</bdi>
          </p>
          <p className="text-sm text-body">
            <bdi>{p.company?.name}</bdi>
            {p.other && (
              <>
                {' · '}
                <bdi>{p.other.name}</bdi>
              </>
            )}
          </p>
          <p className="text-sm text-mute">
            {p.expires_on ? `${t.papers.endsOn} ${formatDateOnly(p.expires_on)}` : t.papers.noEnd}
          </p>
          {p.note && (
            <p className="text-sm text-mute">
              <bdi>{p.note}</bdi>
            </p>
          )}
        </div>
        <Badge tone={TONE[state]}>{t.papers.states[state]}</Badge>
        {newest ? (
          <button type="button" className={btnQuiet} onClick={() => onOpen(newest.file_path)}>
            {t.papers.open}
          </button>
        ) : (
          <Badge tone="amber">{t.papers.noFile}</Badge>
        )}
        <button type="button" className={btnQuiet} aria-label={`${t.common.edit} ${p.title}`} onClick={onEdit}>
          {t.common.edit}
        </button>
      </div>
      {older.length > 0 && (
        <details className="text-sm text-body">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent">
            {t.papers.older}: {older.length}
          </summary>
          <ul className="divide-y divide-hair">
            {older.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 py-1">
                <div className="min-w-0 flex-1 basis-52">
                  <bdi className="break-all">{v.file_name}</bdi>
                  <p className="text-mute">
                    {t.papers.uploaded} {formatDateTime(v.uploaded_at)}
                    {v.expires_on && ` · ${t.papers.endsOn} ${formatDateOnly(v.expires_on)}`}
                  </p>
                </div>
                <button type="button" className={btnQuiet} onClick={() => onOpen(v.file_path)}>
                  {t.papers.open}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}

/** Each company's papers and the day each ends. A new file does not remove the older. */
export function WastePapersPage() {
  const today = todayRiyadh()
  const [params, setParams] = useSearchParams()
  // null: closed; 'new': an empty form
  const [editing, setEditing] = useState<WastePaper | 'new' | null>(null)
  const [openError, setOpenError] = useState<string | null>(null)
  const { data, isPending, error, refetch } = useQuery({ queryKey: ['waste', 'papers'], queryFn: fetchPapers })

  const q = params.get('q') ?? ''
  const company = params.get('company') ?? ''
  const state = params.get('state') ?? ''
  function setParam(key: string, value: string) {
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  const companies = new Map<string, string>()
  for (const p of data ?? []) {
    if (p.company) companies.set(p.company_id, p.company.name)
    if (p.other_company_id && p.other) companies.set(p.other_company_id, p.other.name)
  }
  const needle = q.trim().toLowerCase()
  const shown = (data ?? [])
    .map((p) => ({ p, state: paperState(p, today) }))
    .filter(({ p, state: s }) => {
      if (company && p.company_id !== company && p.other_company_id !== company) return false
      if (state && s !== state) return false
      return (
        !needle ||
        [p.title, p.company?.name, p.other?.name, p.note, p.versions[0]?.file_name]
          .join(' ')
          .toLowerCase()
          .includes(needle)
      )
    })
    // what ended or ends first is on top, then what does not end, then the stopped
    .sort(
      (a, b) =>
        Number(a.state === 'stopped') - Number(b.state === 'stopped') ||
        (a.p.expires_on ?? '9999').localeCompare(b.p.expires_on ?? '9999'),
    )

  async function open(path: string) {
    setOpenError(null)
    // opened by the press itself: a phone blocks a window that comes later
    const tab = window.open('', '_blank')
    try {
      const url = await paperLink(path)
      if (tab) {
        tab.opener = null
        tab.location.href = url
      } else window.location.assign(url)
    } catch (err) {
      tab?.close()
      setOpenError(dbErrorMessage(err))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>
          {t.papers.add}
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <input
          type="search"
          dir="auto"
          aria-label={t.papers.search}
          placeholder={t.papers.search}
          className={inputCls}
          value={q}
          onChange={(e) => setParam('q', e.target.value)}
        />
        <select aria-label={t.papers.company} className={selectCls} value={company} onChange={(e) => setParam('company', e.target.value)}>
          <option value="">{t.waste.allCompanies}</option>
          {[...companies].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select aria-label={t.papers.state} className={selectCls} value={state} onChange={(e) => setParam('state', e.target.value)}>
          <option value="">{t.papers.allStates}</option>
          {PAPER_STATES.map((s) => (
            <option key={s} value={s}>
              {t.papers.states[s]}
            </option>
          ))}
        </select>
      </div>
      {openError && <ErrorBox message={openError} />}
      {isPending ? (
        <SkeletonList />
      ) : error ? (
        <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
      ) : shown.length === 0 ? (
        <EmptyState message={data.length === 0 ? t.papers.none : t.papers.noMatch} />
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-hair">
            {shown.map(({ p, state: s }) => (
              <PaperRow key={p.id} p={p} state={s} onEdit={() => setEditing(p)} onOpen={(path) => void open(path)} />
            ))}
          </ul>
        </Card>
      )}
      {editing && <PaperForm paper={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
