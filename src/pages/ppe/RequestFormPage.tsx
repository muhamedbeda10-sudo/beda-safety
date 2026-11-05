import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { PpeRequestLineRow } from '../../lib/domain'
import { Spinner, ErrorBox, btnPrimary, btnSecondary } from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

/** The paper has fourteen ruled lines; print the empty ones too. */
const FORM_ROWS = 14

/** Document-control block printed at the foot of the paper form. */
const DOC_CONTROL = {
  docId: 'F-ST-01-19',
  issueNo: '00',
  revNo: '00',
  revDate: '01-03-07',
}

type Orientation = 'landscape' | 'portrait'
const ORIENTATION_KEY = 'requestForm.orientation'

/** Landscape unless this browser was last set to portrait. */
function loadOrientation(): Orientation {
  try {
    return localStorage.getItem(ORIENTATION_KEY) === 'portrait' ? 'portrait' : 'landscape'
  } catch {
    return 'landscape'
  }
}

async function fetchRequest(id: string) {
  const { data, error } = await supabase
    .from('v_ppe_request_lines')
    .select('*')
    .eq('request_id', id)
  if (error) throw error
  return (data ?? []) as PpeRequestLineRow[]
}

function arabicDate(iso: string | null) {
  if (!iso) return { d: '', m: '', y: '' }
  const dt = new Date(iso)
  return {
    d: String(dt.getDate()).padStart(2, '0'),
    m: String(dt.getMonth() + 1).padStart(2, '0'),
    y: String(dt.getFullYear()),
  }
}

/**
 * F-ST-01-19 — the store's own issue-request form, filled in. Laid out to
 * match the paper so a printed copy drops straight into the same file: the
 * same columns in the same order, the same three signature blocks
 * (القسم الطالب / إدارة المتابعة والتخطيط / مراقبة المخازن), the same
 * document-control block in the footer. Arabic and right-to-left regardless of the app
 * language, because the paper is.
 */
export function RequestFormPage() {
  const { id } = useParams<{ id: string }>()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['ppe-request-form', id],
    queryFn: () => fetchRequest(id!),
    enabled: !!id,
  })
  const [orientation, setOrientation] = useState<Orientation>(loadOrientation)
  const chooseOrientation = (o: Orientation) => {
    setOrientation(o)
    try {
      localStorage.setItem(ORIENTATION_KEY, o)
    } catch {
      /* private mode — the choice just won't be remembered */
    }
  }

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />
  if (data.length === 0) return <ErrorBox message={t.common.noData} />

  const head = data[0]
  const date = arabicDate(head.requested_at)
  const approved = head.status === 'approved' || head.status === 'done'
  const blanks = Math.max(0, FORM_ROWS - data.length)
  const landscape = orientation === 'landscape'
  // Landscape paper is shorter, so tighten the rows to keep all 14 on one page.
  const cy = landscape ? 'py-1' : 'py-1.5'

  return (
    <div className="space-y-4">
      <style>
        {landscape
          ? '@media print { @page { size: A4 landscape; margin: 8mm } main { padding: 0 !important; } }'
          : '@media print { @page { size: A4 portrait } }'}
      </style>

      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link to="/store/requests" className={btnSecondary}>
          {t.requests.title}
        </Link>
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label={t.requests.formOrientation}
            className="inline-flex overflow-hidden rounded-lg border border-edge"
          >
            {(['landscape', 'portrait'] as const).map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={orientation === o}
                onClick={() => chooseOrientation(o)}
                className={`px-3 py-2 text-sm font-semibold transition-colors ${
                  orientation === o ? 'bg-accent text-white' : 'bg-surface text-body hover:bg-raised'
                }`}
              >
                {o === 'landscape' ? t.requests.formLandscape : t.requests.formPortrait}
              </button>
            ))}
          </div>
          <button type="button" className={btnPrimary} onClick={() => window.print()}>
            {t.dailyReport.print}
          </button>
        </div>
      </div>

      <div
        dir="rtl"
        lang="ar"
        className={`mx-auto w-full ${landscape ? 'max-w-5xl' : 'max-w-3xl'} border border-slate-900 bg-white p-6 text-slate-900 print:border-0 print:p-0`}
      >
        <div className={`relative ${landscape ? 'mb-2' : 'mb-4'} flex min-h-12 flex-col items-center justify-center gap-1 sm:flex-row`}>
          {/* Both lines are forced to the same width (textLength) so the
              wordmark sits exactly over the tagline, on screen and in print. */}
          <svg
            style={{ direction: 'ltr' }}
            className="h-12 w-[170px] self-end sm:absolute sm:left-0 sm:top-0"
            viewBox="0 0 170 48"
            role="img"
            aria-label="LINKMISR — Advanced Storage Solutions"
          >
            <text
              x="0"
              y="30"
              textLength="170"
              lengthAdjust="spacingAndGlyphs"
              fontSize="32"
              fontWeight="900"
              fontFamily="Arial, Helvetica, sans-serif"
            >
              <tspan fill="#1f2a5a">LINK</tspan>
              <tspan fill="#dc2626">MISR</tspan>
            </text>
            <text
              x="0"
              y="44"
              textLength="170"
              lengthAdjust="spacing"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="Arial, Helvetica, sans-serif"
              fill="#64748b"
            >
              ADVANCED STORAGE SOLUTIONS
            </text>
          </svg>
          <h1 className="text-xl font-extrabold">طلب صرف</h1>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-x-8 gap-y-1.5 text-sm">
          <p>
            القسم الطالب : <b className="border-b border-dotted border-slate-500 px-2">{head.target_name}</b>
          </p>
          <p>
            التاريخ : <b className="px-1" dir="ltr">{date.d} / {date.m} / {date.y}</b>
          </p>
          <p>
            رقم أمر الانتاج :{' '}
            <b className="border-b border-dotted border-slate-500 px-2">
              {head.production_order || '—'}
            </b>
          </p>
          <p>
            رقم الطلب : <b className="px-1" dir="ltr">#{head.doc_no}</b>
          </p>
        </div>

        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100">
              <th className={`w-14 border border-slate-800 px-1 ${cy} font-bold`}>مسلسل</th>
              <th className={`border border-slate-800 px-2 ${cy} font-bold`}>الصنف</th>
              <th className={`w-24 border border-slate-800 px-1 ${cy} font-bold`}>رقم العملية</th>
              <th className={`w-16 border border-slate-800 px-1 ${cy} font-bold`}>الوحدة</th>
              <th className={`w-16 border border-slate-800 px-1 ${cy} font-bold`}>الكمية</th>
              <th className={`w-36 border border-slate-800 px-2 ${cy} font-bold`}>ملاحظات</th>
            </tr>
          </thead>
          <tbody>
            {data.map((l, i) => (
              <tr key={l.line_id}>
                <td className={`border border-slate-800 px-1 ${cy} text-center`}>{i + 1}</td>
                <td className={`border border-slate-800 px-2 ${cy}`}>
                  {l.item_name}
                  {l.type_name ? ` — ${l.type_name}` : ''}
                  {l.size_label && l.size_label !== 'One size' ? ` — ${l.size_label}` : ''}
                </td>
                <td className={`border border-slate-800 px-1 ${cy} text-center`}>
                  {l.operation_no || ''}
                </td>
                <td className={`border border-slate-800 px-1 ${cy} text-center`}>{l.unit}</td>
                <td className={`border border-slate-800 px-1 ${cy} text-center font-bold`}>
                  {l.qty}
                </td>
                <td className={`border border-slate-800 px-2 ${cy}`}>{l.line_note ?? ''}</td>
              </tr>
            ))}
            {Array.from({ length: blanks }, (_, i) => (
              <tr key={`blank-${i}`}>
                <td className={`border border-slate-800 px-1 ${cy} text-center text-slate-300`}>
                  {data.length + i + 1}
                </td>
                <td className={`border border-slate-800 px-2 ${cy}`}>&nbsp;</td>
                <td className={`border border-slate-800 px-1 ${cy}`} />
                <td className={`border border-slate-800 px-1 ${cy}`} />
                <td className={`border border-slate-800 px-1 ${cy}`} />
                <td className={`border border-slate-800 px-2 ${cy}`} />
              </tr>
            ))}
          </tbody>
        </table>

        {head.request_note && (
          <p className="mt-2 text-sm">
            ملاحظات : <span className="text-slate-700">{head.request_note}</span>
          </p>
        )}

        <div className={`${landscape ? 'mt-5' : 'mt-10'} grid grid-cols-3 gap-4 text-center text-sm`}>
          <div>
            <p className="font-bold">القسم الطالب</p>
            <p className="mt-6 border-b border-dotted border-slate-600" />
            <p className="mt-1 text-[11px] text-slate-500">{head.requested_by_name ?? ''}</p>
          </div>
          <div>
            <p className="font-bold">إدارة المتابعة والتخطيط</p>
            <p className="mt-6 border-b border-dotted border-slate-600" />
            <p className="mt-1 text-[11px] text-slate-500">
              {approved ? (head.approved_by_name ?? '') : ''}
            </p>
          </div>
          <div>
            <p className="font-bold">مراقبة المخازن</p>
            <p className="mt-6 border-b border-dotted border-slate-600" />
            <p className="mt-1 text-[11px] text-slate-500">&nbsp;</p>
          </div>
        </div>

        <div
          dir="ltr"
          className={`${landscape ? 'mt-4' : 'mt-10'} flex items-start justify-between text-[11px] leading-snug font-semibold text-slate-700`}
        >
          <div>
            <p>Doc. ID: {DOC_CONTROL.docId}</p>
            <p>Iss. No: {DOC_CONTROL.issueNo}</p>
            <p>Rev. Date: {DOC_CONTROL.revDate}</p>
          </div>
          <div>
            <p>Pages: 1 OF 1</p>
            <p>Rev. No: {DOC_CONTROL.revNo}</p>
            <p>Re. Date: {DOC_CONTROL.revDate}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
