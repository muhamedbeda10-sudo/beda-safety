import type { Borders, Cell } from 'exceljs'
import type { WorkPermit } from './domain'
import { formatDateTime, riyadhDateOf } from './format'

/**
 * Permit-to-work log: one row per permit, numbered PTW-<year>-<0001> by the
 * database. A permit is open, closed when the job is handed back, or cancelled.
 * An open permit whose window has passed is "expired" until someone closes it.
 */

export const PERMIT_TYPES = [
  'hot',
  'height',
  'confined',
  'electrical',
  'lifting',
  'excavation',
  'cold',
  'other',
] as const
export type PermitType = (typeof PERMIT_TYPES)[number]

/** Bilingual labels, used on screen and in the Excel log. */
export const PERMIT_TYPE_LABELS: Record<PermitType, string> = {
  hot: 'أعمال ساخنة — Hot work',
  height: 'عمل على ارتفاع — Work at height',
  confined: 'أماكن مغلقة — Confined space',
  electrical: 'أعمال كهربائية / عزل — Electrical / isolation',
  lifting: 'رفع — Lifting',
  excavation: 'حفر — Excavation',
  cold: 'أعمال عامة (باردة) — Cold work',
  other: 'أخرى — Other',
}

export type PermitState = 'upcoming' | 'active' | 'expired' | 'closed' | 'cancelled'

export function permitState(p: Pick<WorkPermit, 'status' | 'valid_from' | 'valid_to'>, now = Date.now()): PermitState {
  if (p.status === 'closed') return 'closed'
  if (p.status === 'cancelled') return 'cancelled'
  if (new Date(p.valid_to).getTime() < now) return 'expired'
  if (new Date(p.valid_from).getTime() > now) return 'upcoming'
  return 'active'
}

export const PERMIT_STATE_TONE: Record<PermitState, 'green' | 'red' | 'teal' | 'slate'> = {
  active: 'green',
  upcoming: 'teal',
  expired: 'red',
  closed: 'slate',
  cancelled: 'slate',
}

const STATE_DOC: Record<PermitState, string> = {
  active: 'Active ساري',
  upcoming: 'Not started لم يبدأ',
  expired: 'Expired, not closed منتهي ولم يُغلق',
  closed: 'Closed مغلق',
  cancelled: 'Cancelled ملغي',
}

export function typesLabel(types: string[]): string {
  return types.map((x) => PERMIT_TYPE_LABELS[x as PermitType] ?? x).join('، ')
}

/* ------------------------------------------------------------------ *
 * Excel log
 * ------------------------------------------------------------------ */

const thin = { style: 'thin' as const, color: { argb: 'FF000000' } }
const BORDER: Partial<Borders> = { top: thin, left: thin, bottom: thin, right: thin }
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

function fill(c: Cell, argb: string) {
  c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }
}

const STATE_FILL: Partial<Record<PermitState, string>> = {
  active: 'FFDCFCE7',
  expired: 'FFFDE2E2',
  upcoming: 'FFE0E7FF',
}

/** The six kinds of the safety department's own log, spelled as its counters expect. */
const DEPT_CATEGORY: Partial<Record<PermitType, string>> = {
  hot: 'HOT PTW',
  height: 'Work at Height PTW',
  confined: 'Confined Space PTW',
  lifting: 'Lifting PTW',
  excavation: 'Excavation PTW',
  cold: 'Cold PTW',
}
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/**
 * One permit as a row of that log, its 14 columns in order. The log has one kind
 * for a permit, and knows only open and closed: other kinds, and a cancelled
 * permit, are said in the comment.
 */
export function departmentRow(p: WorkPermit, n: number): (string | number | null)[] {
  const day = (d: string | null) =>
    d ? [Number(d.slice(8, 10)), MONTHS[Number(d.slice(5, 7)) - 1], Number(d.slice(0, 4))] : [null, null, null]
  const main = PERMIT_TYPES.find((x) => p.permit_types.includes(x) && DEPT_CATEGORY[x])
  const rest = p.permit_types.filter((x) => x !== main)
  const comment = [
    p.status === 'cancelled' && 'Cancelled',
    rest.length > 0 && `${main ? 'Also: ' : ''}${typesLabel(rest)}`,
    p.close_note,
  ]
  return [
    n,
    main ? DEPT_CATEGORY[main]! : null,
    p.permit_no,
    ...day(p.issued_on),
    p.factory === 'F2 EXT' ? 'F2.EXT' : p.factory,
    p.location,
    p.issuer,
    p.status === 'open' ? 'Open' : 'Closed',
    ...day(p.closed_at && riyadhDateOf(p.closed_at)),
    comment.filter(Boolean).join(' · '),
  ]
}
const DEPT_HEADS: [string, number][] = [
  ['S/N', 6], ['permit Category', 22], ['permit NO', 16], ['Day', 6], ['Month', 12], ['Year', 7],
  ['Factory', 9], ['Zone', 24], ['HSE Officer', 22], ['Status', 9],
  ['Closed Day', 8], ['Closed Month', 12], ['Closed Year', 8], ['commient', 40],
]

export async function exportPermitLog(
  rows: WorkPermit[],
  { today, filterNote }: { today: string; filterNote: string },
): Promise<void> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Linkmisr Safety'
  wb.created = new Date()
  const ws = wb.addWorksheet('PTW Log', {
    views: [{ state: 'frozen', ySplit: 3 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  const now = Date.now()

  const cols: { h: string; w: number; v: (p: WorkPermit) => string | number | null }[] = [
    { h: 'Permit no.\nرقم التصريح', w: 15, v: (p) => p.permit_no },
    { h: 'Issued on\nتاريخ الإصدار', w: 12, v: (p) => p.issued_on.replace(/-/g, '/') },
    { h: 'Type of work\nنوع العمل', w: 30, v: (p) => typesLabel(p.permit_types) },
    { h: 'Factory\nالمصنع', w: 9, v: (p) => p.factory },
    { h: 'Location\nالمكان', w: 24, v: (p) => p.location },
    { h: 'Work description\nوصف العمل', w: 40, v: (p) => p.work_description },
    { h: 'Contractor / dept.\nالمقاول / القسم', w: 22, v: (p) => p.contractor },
    { h: 'Performed by\nالمنفذ', w: 20, v: (p) => p.performer },
    { h: 'Workers\nالعدد', w: 8, v: (p) => p.workers_count },
    { h: 'Issued by\nمصدر التصريح', w: 20, v: (p) => p.issuer },
    { h: 'Valid from\nمن', w: 17, v: (p) => formatDateTime(p.valid_from) },
    { h: 'Valid to\nإلى', w: 17, v: (p) => formatDateTime(p.valid_to) },
    { h: 'Precautions\nالاحتياطات', w: 36, v: (p) => p.precautions },
    { h: 'Status\nالحالة', w: 16, v: (p) => STATE_DOC[permitState(p, now)] },
    { h: 'Closed at\nوقت الإغلاق', w: 17, v: (p) => (p.closed_at ? formatDateTime(p.closed_at) : '') },
    { h: 'Closing note\nملاحظة الإغلاق', w: 30, v: (p) => p.close_note },
  ]
  ws.columns = cols.map((c) => ({ width: c.w }))
  const last = cols.length

  ws.mergeCells(1, 1, 1, last)
  const title = ws.getCell(1, 1)
  title.value = 'سجل تصاريح العمل — Permit to Work Log'
  title.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF153D7A' } }
  ws.getRow(1).height = 26
  ws.mergeCells(2, 1, 2, last)
  const sub = ws.getCell(2, 1)
  sub.value = `${filterNote} · ${rows.length} · ${today.replace(/-/g, '/')}`
  sub.font = { name: 'Arial', size: 9, color: { argb: 'FF475569' } }

  const head = ws.getRow(3)
  cols.forEach((c, i) => {
    const cell = head.getCell(i + 1)
    cell.value = c.h
    cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.border = BORDER
    fill(cell, 'FF153D7A')
  })
  head.height = 32

  const statusCol = cols.findIndex((c) => c.h.startsWith('Status')) + 1
  rows.forEach((p, idx) => {
    const r = ws.getRow(4 + idx)
    let lines = 1
    cols.forEach((c, i) => {
      const cell = r.getCell(i + 1)
      const v = c.v(p)
      cell.value = v
      cell.font = { name: 'Arial', size: 9 }
      cell.alignment = { vertical: 'top', wrapText: true }
      cell.border = BORDER
      if (typeof v === 'string' && v) {
        const per = Math.max(4, Math.floor(c.w * 1.05))
        lines = Math.max(lines, v.split('\n').reduce((n, x) => n + Math.max(1, Math.ceil(x.length / per)), 0))
      }
    })
    r.height = Math.min(160, Math.max(18, lines * 12 + 6))
    const st = permitState(p, now)
    const sc = r.getCell(statusCol)
    sc.font = { name: 'Arial', size: 9, bold: true }
    const f = STATE_FILL[st]
    if (f) fill(sc, f)
  })
  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + Math.max(1, rows.length), column: last } }
  ws.pageSetup.printTitlesRow = '3:3'

  // the department's columns, oldest first, to be copied into its own log
  const dept = wb.addWorksheet('permit To Work', { views: [{ state: 'frozen', ySplit: 1 }] })
  dept.columns = DEPT_HEADS.map(([, width]) => ({ width }))
  dept.addRow(DEPT_HEADS.map(([h]) => h)).font = { name: 'Arial', size: 10, bold: true }
  const oldestFirst = [...rows].sort((a, b) => a.permit_year - b.permit_year || a.seq - b.seq)
  oldestFirst.forEach((p, i) => {
    dept.addRow(departmentRow(p, i + 1)).font = { name: 'Arial', size: 10 }
  })

  const buffer = await wb.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: XLSX_MIME }))
  const a = document.createElement('a')
  a.href = url
  a.download = `PTW-Log-${today}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
