import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { formatDateTime } from '../../lib/format'
import { Spinner, ErrorBox, btnPrimary, btnSecondary } from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

interface SlipLine {
  id: string
  qty: number
  status: string
  ppe_variants: {
    size_label: string
    ppe_items: { name: string; unit: string; is_returnable: boolean } | null
  } | null
}

async function fetchSlip(issueId: string) {
  const [issueRes, linesRes] = await Promise.all([
    supabase
      .from('ppe_issues')
      .select('id, issued_at, note, factory, employees(emp_code, name, department, factory), profiles(name)')
      .eq('id', issueId)
      .maybeSingle(),
    supabase
      .from('ppe_issue_lines')
      .select('id, qty, status, ppe_variants(size_label, ppe_items(name, unit, is_returnable))')
      .eq('issue_id', issueId)
      .order('created_at'),
  ])
  if (issueRes.error) throw issueRes.error
  if (!issueRes.data) throw new Error(t.errors.generic)
  if (linesRes.error) throw linesRes.error
  return {
    issue: issueRes.data,
    lines: (linesRes.data ?? []) as unknown as SlipLine[],
  }
}

/** Printable PPE issue slip with a signature line for the recipient. */
export function IssueSlipPage() {
  const { id } = useParams<{ id: string }>()

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['ppe-issue-slip', id],
    queryFn: () => fetchSlip(id!),
    enabled: !!id,
  })

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const { issue, lines } = data
  const employee = issue.employees as {
    emp_code: string | null
    name: string
    department: string
    factory: string
  } | null
  const issuer = issue.profiles as { name: string } | null

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between">
        <p className="font-bold text-good">{t.issue.success}</p>
        <div className="flex gap-2">
          <Link to="/store/issue" className={btnSecondary}>
            {t.issue.title}
          </Link>
          <button type="button" className={btnPrimary} onClick={() => window.print()}>
            {t.common.print}
          </button>
        </div>
      </div>

      <div className="rounded-xl border-2 border-slate-800 bg-white p-6 text-slate-900 print:rounded-none print:border">
        <h1 className="text-center text-xl font-extrabold text-slate-900">{t.issue.slip.title}</h1>

        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 border-y border-slate-300 py-3 text-sm">
          <p>
            <span className="text-slate-500">{t.issue.slip.number}:</span>{' '}
            <b className="font-mono" dir="ltr">
              {issue.id.slice(0, 8).toUpperCase()}
            </b>
          </p>
          <p>
            <span className="text-slate-500">{t.issue.slip.date}:</span>{' '}
            <b>{formatDateTime(issue.issued_at)}</b>
          </p>
          <p>
            <span className="text-slate-500">{t.issue.slip.employee}:</span>{' '}
            <b>
              {employee?.name}
              {employee?.emp_code ? ` (${employee.emp_code})` : ''}
            </b>
          </p>
          <p>
            <span className="text-slate-500">{t.issue.slip.department}:</span>{' '}
            <b>{employee?.department}</b>
          </p>
          <p>
            <span className="text-slate-500">{t.issue.slip.factory}:</span>{' '}
            <b>{issue.factory || employee?.factory || '—'}</b>
          </p>
          <p className="col-span-2">
            <span className="text-slate-500">{t.issue.slip.issuedBy}:</span> <b>{issuer?.name}</b>
          </p>
          {issue.note && (
            <p className="col-span-2">
              <span className="text-slate-500">{t.common.note}:</span> {issue.note}
            </p>
          )}
        </div>

        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b-2 border-slate-800 text-start">
              <th className="py-2 text-start font-bold">{t.issue.slip.item}</th>
              <th className="py-2 text-start font-bold">{t.issue.slip.size}</th>
              <th className="py-2 text-center font-bold">{t.issue.slip.qty}</th>
              <th className="py-2 text-center font-bold">{t.issue.slip.type}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id} className="border-b border-slate-200">
                <td className="py-2 font-semibold">{line.ppe_variants?.ppe_items?.name}</td>
                <td className="py-2">{line.ppe_variants?.size_label}</td>
                <td className="py-2 text-center font-bold">
                  {line.qty} {line.ppe_variants?.ppe_items?.unit}
                </td>
                <td className="py-2 text-center">
                  {line.ppe_variants?.ppe_items?.is_returnable
                    ? t.ppeItems.returnable
                    : t.ppeItems.consumable}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-10 flex justify-between text-sm">
          <div className="text-center">
            <p className="mb-8 text-slate-500">{t.issue.slip.signature}</p>
            <p className="border-t border-slate-400 px-8 pt-1">{employee?.name}</p>
          </div>
          <div className="text-center">
            <p className="mb-8 text-slate-500">{t.issue.slip.issuedBy}</p>
            <p className="border-t border-slate-400 px-8 pt-1">{issuer?.name}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
