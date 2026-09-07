import { useMemo, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Employee } from '../../lib/domain'
import { useAuth } from '../../auth/AuthProvider'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  Badge,
  EmptyState,
  Modal,
  Field,
  inputCls,
  btnPrimary,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

const ALL = '__all__'
const PAGE = 60

/**
 * One person, carrying the same columns as the uniform sheet: the factory and
 * department they belong to and the four sizes the store issues against. The
 * payroll number is optional — most people on the sheets have none, and a
 * made-up code would only get in the way at the counter.
 */
function EmployeeFormModal({ existing, onClose }: { existing?: Employee; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [empCode, setEmpCode] = useState(existing?.emp_code ?? '')
  const [name, setName] = useState(existing?.name ?? '')
  const [department, setDepartment] = useState(existing?.department ?? '')
  const [factory, setFactory] = useState(existing?.factory ?? '')
  const [jobTitle, setJobTitle] = useState(existing?.job_title ?? '')
  const [shirt, setShirt] = useState(existing?.size_shirt ?? '')
  const [trouser, setTrouser] = useState(existing?.size_trouser ?? '')
  const [jeans, setJeans] = useState(existing?.size_jeans ?? '')
  const [shoe, setShoe] = useState(existing?.size_shoe ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [isActive, setIsActive] = useState(existing?.is_active ?? true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const payload = {
      emp_code: empCode.trim() || null,
      name: name.trim(),
      department: department.trim(),
      factory: factory.trim(),
      job_title: jobTitle.trim(),
      size_shirt: shirt.trim(),
      size_trouser: trouser.trim(),
      size_jeans: jeans.trim(),
      size_shoe: shoe.trim(),
      note: note.trim(),
      is_active: isActive,
    }
    const result = existing
      ? await supabase.from('employees').update(payload).eq('id', existing.id)
      : await supabase.from('employees').insert(payload)
    setBusy(false)
    if (result.error) {
      setError(dbErrorMessage(result.error))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['employees-admin'] })
    await queryClient.invalidateQueries({ queryKey: ['ppe-issue-data'] })
    onClose()
  }

  return (
    <Modal title={existing ? t.employees.editEmployee : t.employees.addEmployee} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.common.name}>
          <input
            required
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.employees.code} hint={t.employees.codeHint}>
            <input
              dir="ltr"
              className={inputCls}
              value={empCode}
              onChange={(e) => setEmpCode(e.target.value)}
            />
          </Field>
          <Field label={t.employees.factory}>
            <input
              className={inputCls}
              value={factory}
              onChange={(e) => setFactory(e.target.value)}
              placeholder="F2"
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.employees.department}>
            <input
              required
              className={inputCls}
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
          </Field>
          <Field label={t.employees.jobTitle}>
            <input
              className={inputCls}
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
            />
          </Field>
        </div>

        <p className="text-xs font-bold text-slate-500">{t.employees.sizes}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label={t.employees.sizeShirt}>
            <input className={inputCls} value={shirt} onChange={(e) => setShirt(e.target.value)} />
          </Field>
          <Field label={t.employees.sizeTrouser}>
            <input
              className={inputCls}
              value={trouser}
              onChange={(e) => setTrouser(e.target.value)}
            />
          </Field>
          <Field label={t.employees.sizeJeans}>
            <input className={inputCls} value={jeans} onChange={(e) => setJeans(e.target.value)} />
          </Field>
          <Field label={t.employees.sizeShoe}>
            <input className={inputCls} value={shoe} onChange={(e) => setShoe(e.target.value)} />
          </Field>
        </div>

        <Field label={t.common.note}>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>

        {existing && (
          <label className="flex items-center gap-2 font-semibold text-slate-700">
            <input
              type="checkbox"
              className="h-5 w-5 accent-teal-700"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            {t.common.active}
          </label>
        )}
        {error && <ErrorBox message={error} />}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
          {busy ? t.common.saving : t.common.save}
        </button>
      </form>
    </Modal>
  )
}

function SizeChip({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
      {label} <span className="font-extrabold text-slate-800">{value}</span>
    </span>
  )
}

export function EmployeesPage() {
  const { role } = useAuth()
  const canWrite = role === 'storekeeper' || role === 'admin'
  const [showAdd, setShowAdd] = useState(false)
  const [editTarget, setEditTarget] = useState<Employee | null>(null)
  const [search, setSearch] = useState('')
  const [factory, setFactory] = useState(ALL)
  const [limit, setLimit] = useState(PAGE)

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['employees-admin'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .order('factory')
        .order('name')
      if (error) throw error
      return (data ?? []) as Employee[]
    },
  })

  const factories = useMemo(
    () => [...new Set((data ?? []).map((e) => e.factory || '—'))].sort(),
    [data],
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (data ?? []).filter(
      (emp) =>
        (factory === ALL || (emp.factory || '—') === factory) &&
        (!term ||
          emp.name.toLowerCase().includes(term) ||
          (emp.emp_code ?? '').toLowerCase().includes(term) ||
          emp.department.toLowerCase().includes(term) ||
          emp.job_title.toLowerCase().includes(term)),
    )
  }, [data, search, factory])

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  // 550-odd people would be a wall of cards on a phone; grow the list on demand
  const shown = filtered.slice(0, limit)

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.employees.title}
        subtitle={`${filtered.length} ${t.employees.countSuffix}`}
        action={
          canWrite ? (
            <button type="button" className={btnPrimary} onClick={() => setShowAdd(true)}>
              {t.employees.addEmployee}
            </button>
          ) : undefined
        }
      />

      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input
          className={inputCls}
          placeholder={t.employees.searchPlaceholder}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setLimit(PAGE)
          }}
        />
        <select
          className={inputCls}
          value={factory}
          onChange={(e) => {
            setFactory(e.target.value)
            setLimit(PAGE)
          }}
        >
          <option value={ALL}>{t.dailyReport.allFactories}</option>
          {factories.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>

      {shown.length === 0 && <EmptyState message={t.common.noData} />}

      <div className="space-y-2">
        {shown.map((emp) => (
          <Card key={emp.id}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-slate-800">
                  {emp.name}
                  {emp.emp_code && (
                    <span className="ms-2 font-mono text-xs text-slate-400" dir="ltr">
                      {emp.emp_code}
                    </span>
                  )}
                </p>
                <p className="text-sm text-slate-500">
                  {emp.factory && <span className="font-semibold text-teal-700">{emp.factory}</span>}
                  {emp.factory && ' · '}
                  {emp.department}
                  {emp.job_title && ` · ${emp.job_title}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!emp.is_active && <Badge tone="slate">{t.common.inactive}</Badge>}
                {canWrite && (
                  <button
                    type="button"
                    className="rounded-lg px-2 py-1 text-sm font-bold text-teal-700 hover:bg-teal-50"
                    onClick={() => setEditTarget(emp)}
                  >
                    {t.common.edit}
                  </button>
                )}
              </div>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              <SizeChip label={t.employees.sizeShirt} value={emp.size_shirt} />
              <SizeChip label={t.employees.sizeTrouser} value={emp.size_trouser} />
              <SizeChip label={t.employees.sizeJeans} value={emp.size_jeans} />
              <SizeChip label={t.employees.sizeShoe} value={emp.size_shoe} />
            </div>
            {emp.note && <p className="mt-2 text-xs text-slate-400">{emp.note}</p>}
          </Card>
        ))}
      </div>

      {filtered.length > shown.length && (
        <button
          type="button"
          className="w-full rounded-xl bg-white py-3 text-sm font-bold text-teal-700 ring-1 ring-slate-200"
          onClick={() => setLimit((n) => n + PAGE)}
        >
          {t.employees.showMore} ({filtered.length - shown.length})
        </button>
      )}

      {showAdd && <EmployeeFormModal onClose={() => setShowAdd(false)} />}
      {editTarget && <EmployeeFormModal existing={editTarget} onClose={() => setEditTarget(null)} />}
    </div>
  )
}
