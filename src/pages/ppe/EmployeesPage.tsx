import { useMemo, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Employee } from '../../lib/domain'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  Badge,
  Modal,
  Field,
  inputCls,
  btnPrimary,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

/**
 * Manual CRUD for v1. Kept as a thin form over the employees table so a
 * bulk Excel import can be added later as another writer to the same API.
 */
function EmployeeFormModal({ existing, onClose }: { existing?: Employee; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [empCode, setEmpCode] = useState(existing?.emp_code ?? '')
  const [name, setName] = useState(existing?.name ?? '')
  const [department, setDepartment] = useState(existing?.department ?? '')
  const [isActive, setIsActive] = useState(existing?.is_active ?? true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const payload = {
      emp_code: empCode.trim(),
      name: name.trim(),
      department: department.trim(),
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
    await queryClient.invalidateQueries({ queryKey: ['employees-active'] })
    await queryClient.invalidateQueries({ queryKey: ['ppe-issue-data'] })
    onClose()
  }

  return (
    <Modal
      title={existing ? t.employees.editEmployee : t.employees.addEmployee}
      onClose={onClose}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.employees.code}>
          <input
            required
            dir="ltr"
            className={inputCls}
            value={empCode}
            onChange={(e) => setEmpCode(e.target.value)}
            placeholder="EMP-006"
          />
        </Field>
        <Field label={t.common.name}>
          <input required className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t.employees.department}>
          <input
            required
            className={inputCls}
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          />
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

export function EmployeesPage() {
  const [showAdd, setShowAdd] = useState(false)
  const [editTarget, setEditTarget] = useState<Employee | null>(null)
  const [search, setSearch] = useState('')

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['employees-admin'],
    queryFn: async () => {
      const { data, error } = await supabase.from('employees').select('*').order('emp_code')
      if (error) throw error
      return (data ?? []) as Employee[]
    },
  })

  const filtered = useMemo(() => {
    if (!data) return []
    const term = search.trim().toLowerCase()
    if (!term) return data
    return data.filter(
      (emp) =>
        emp.name.toLowerCase().includes(term) ||
        emp.emp_code.toLowerCase().includes(term) ||
        emp.department.toLowerCase().includes(term),
    )
  }, [data, search])

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.employees.title}
        action={
          <button type="button" className={btnPrimary} onClick={() => setShowAdd(true)}>
            {t.employees.addEmployee}
          </button>
        }
      />

      <input
        className={inputCls}
        placeholder={t.common.search}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="space-y-2">
        {filtered.map((emp) => (
          <Card key={emp.id}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-slate-800">
                  {emp.name}
                  <span className="ms-2 font-mono text-xs text-slate-400" dir="ltr">
                    {emp.emp_code}
                  </span>
                </p>
                <p className="text-sm text-slate-500">{emp.department}</p>
              </div>
              <div className="flex items-center gap-2">
                {!emp.is_active && <Badge tone="slate">{t.common.inactive}</Badge>}
                <button
                  type="button"
                  className="rounded-lg px-2 py-1 text-sm font-bold text-teal-700 hover:bg-teal-50"
                  onClick={() => setEditTarget(emp)}
                >
                  {t.common.edit}
                </button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {showAdd && <EmployeeFormModal onClose={() => setShowAdd(false)} />}
      {editTarget && (
        <EmployeeFormModal existing={editTarget} onClose={() => setEditTarget(null)} />
      )}
    </div>
  )
}
