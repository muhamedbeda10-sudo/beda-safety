import type { Borders, Cell, Workbook, Worksheet } from 'exceljs'
import { OBS_LEVEL_HEX, obsLevel, type HseObservation, type ObsLevel } from './domain'
import { loadPhotoForExport, signPhotos, type EmbeddedPhoto } from './observations'
import { OBS_DOC, OBS_SHIFT_DOC, obsDate } from '../i18n/obsDoc'

/**
 * HSE observation exports.
 *  - one report: an A4 sheet laid out like the paper form, photos embedded
 *  - the register: one row per observation, filterable, plus a summary sheet
 *
 * exceljs is loaded only when someone asks for a file.
 */

const thin = { style: 'thin' as const, color: { argb: 'FF000000' } }
const BORDER: Partial<Borders> = { top: thin, left: thin, bottom: thin, right: thin }
const GREY = 'FFE2E8F0'
const RED_SOFT = 'FFFDE2E2'
const GREEN_SOFT = 'FFDCFCE7'
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

async function newWorkbook(): Promise<Workbook> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Linkmisr Safety'
  wb.created = new Date()
  return wb
}

async function save(wb: Workbook, name: string) {
  const buffer = await wb.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: XLSX_MIME }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function safeName(s: string) {
  return s.replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
}

function fill(c: Cell, argb: string) {
  c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }
}

function estLines(text: string, widthChars: number): number {
  if (!text) return 1
  const per = Math.max(4, Math.floor(widthChars * 1.05))
  return text.split('\n').reduce((n, p) => n + Math.max(1, Math.ceil(p.length / per)), 0)
}

const tick = (on: boolean) => (on ? '☑' : '☐')

function riskLine(level: ObsLevel | null) {
  return (['high', 'medium', 'low'] as const).map((lv) => `${tick(level === lv)} ${OBS_DOC.levels[lv]}`).join('    ')
}

/* ------------------------------------------------------------------ *
 * One report
 * ------------------------------------------------------------------ */

// label | value | label | value
const WIDTHS = [18, 34, 18, 34]
const COL_PX = WIDTHS.map((w) => Math.round(w * 7 + 5))
const PHOTO_ROWS = 14
const PHOTO_ROW_PT = 20
const ROW_PX = (PHOTO_ROW_PT * 4) / 3

/** A pixel offset from the start of a column, as a fractional column index. */
function colAt(startCol: number, px: number): number {
  let c = startCol
  let left = px
  while (c < COL_PX.length - 1 && left > COL_PX[c]) {
    left -= COL_PX[c]
    c += 1
  }
  return c + left / COL_PX[c]
}

function placePhotos(
  wb: Workbook,
  ws: Worksheet,
  photos: EmbeddedPhoto[],
  startCol: number,
  firstRow: number, // 1-based
) {
  if (!photos.length) return
  const areaW = COL_PX[startCol] + COL_PX[startCol + 1] - 8
  const areaH = PHOTO_ROWS * ROW_PX - 8
  const cols = photos.length === 1 ? 1 : 2
  const rows = photos.length <= 2 ? 1 : 2
  const cellW = areaW / cols
  const cellH = areaH / rows
  photos.slice(0, 4).forEach((p, i) => {
    const gx = i % cols
    const gy = Math.floor(i / cols)
    const scale = Math.min((cellW - 4) / p.width, (cellH - 4) / p.height)
    const w = Math.max(10, Math.round(p.width * scale))
    const h = Math.max(10, Math.round(p.height * scale))
    const x = 4 + gx * cellW + (cellW - w) / 2
    const y = 4 + gy * cellH + (cellH - h) / 2
    const ext = p.base64.startsWith('data:image/png') ? 'png' : 'jpeg'
    const imageId = wb.addImage({ base64: p.base64, extension: ext })
    ws.addImage(imageId, {
      tl: { col: colAt(startCol, x), row: firstRow - 1 + y / ROW_PX } as never,
      ext: { width: w, height: h },
      editAs: 'oneCell',
    })
  })
}

export async function exportObservationExcel(o: HseObservation): Promise<void> {
  const urls = await signPhotos([...o.before_photos, ...o.after_photos])
  const load = (paths: string[]) =>
    Promise.all(paths.map((p) => (urls[p] ? loadPhotoForExport(urls[p]) : Promise.resolve(null)))).then(
      (xs) => xs.filter((x): x is EmbeddedPhoto => !!x),
    )
  const [before, after] = await Promise.all([load(o.before_photos), load(o.after_photos)])

  const wb = await newWorkbook()
  const ws = wb.addWorksheet('Observation', {
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  })
  ws.columns = WIDTHS.map((width) => ({ width }))

  let row = 1
  const put = (
    r: number,
    c1: number,
    c2: number,
    value: string,
    opts: { bold?: boolean; size?: number; bg?: string; center?: boolean; color?: string } = {},
  ) => {
    if (c2 > c1) ws.mergeCells(r, c1, r, c2)
    const cell = ws.getCell(r, c1)
    cell.value = value
    cell.font = { name: 'Arial', size: opts.size ?? 10, bold: opts.bold, color: opts.color ? { argb: opts.color } : undefined }
    cell.alignment = {
      vertical: 'middle',
      horizontal: opts.center ? 'center' : 'left',
      wrapText: true,
      readingOrder: 'ltr',
    }
    for (let c = c1; c <= c2; c++) {
      ws.getCell(r, c).border = BORDER
      if (opts.bg) fill(ws.getCell(r, c), opts.bg)
    }
    return cell
  }
  const height = (r: number, ...texts: [string, number][]) => {
    const lines = Math.max(1, ...texts.map(([s, w]) => estLines(s, w)))
    ws.getRow(r).height = Math.max(20, lines * 14 + 6)
  }

  // title
  put(row, 1, 1, 'LinkMisr International\nHSE', { bold: true, center: true, color: 'FF153D7A' })
  put(row, 2, 3, `${OBS_DOC.title}\n${OBS_DOC.titleAr}`, { bold: true, size: 13, center: true })
  put(row, 4, 4, `${OBS_DOC.formCode}\n${o.report_no}`, { bold: true, center: true })
  ws.getRow(row).height = 40
  row += 1

  // head
  put(row, 1, 1, OBS_DOC.shift, { bold: true, bg: GREY })
  put(row, 2, 2, OBS_SHIFT_DOC[o.shift] ?? o.shift)
  put(row, 3, 3, OBS_DOC.date, { bold: true, bg: GREY })
  put(row, 4, 4, obsDate(o.observed_on))
  ws.getRow(row).height = 30
  row += 1
  put(row, 1, 1, OBS_DOC.factory, { bold: true, bg: GREY })
  put(row, 2, 2, `linkmisr international ${o.factory}`)
  put(row, 3, 3, OBS_DOC.reportNo, { bold: true, bg: GREY })
  put(row, 4, 4, o.report_no, { bold: true })
  ws.getRow(row).height = 30
  row += 2

  // before | after banner
  put(row, 1, 2, OBS_DOC.before, { bold: true, center: true, bg: RED_SOFT })
  put(row, 3, 4, OBS_DOC.after, { bold: true, center: true, bg: GREEN_SOFT })
  ws.getRow(row).height = 30
  row += 1

  // photo area
  const photoTop = row
  for (let i = 0; i < PHOTO_ROWS; i++) ws.getRow(photoTop + i).height = PHOTO_ROW_PT
  ws.mergeCells(photoTop, 1, photoTop + PHOTO_ROWS - 1, 2)
  ws.mergeCells(photoTop, 3, photoTop + PHOTO_ROWS - 1, 4)
  for (const c of [1, 3]) {
    const cell = ws.getCell(photoTop, c)
    cell.border = BORDER
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
    cell.font = { name: 'Arial', size: 9, color: { argb: 'FF94A3B8' } }
  }
  if (!before.length) ws.getCell(photoTop, 1).value = OBS_DOC.noPhoto
  if (!after.length) ws.getCell(photoTop, 3).value = OBS_DOC.noPhoto
  placePhotos(wb, ws, before, 0, photoTop)
  placePhotos(wb, ws, after, 2, photoTop)
  row += PHOTO_ROWS

  const closed = o.status === 'closed'
  const afterLevel =
    o.after_likelihood && o.after_severity ? obsLevel(o.after_likelihood, o.after_severity) : null
  const statusLine = `${tick(closed)} ${OBS_DOC.closed}    ${tick(!closed)} ${OBS_DOC.open}`

  const pair = (lbl: string, left: string, right: string, lblRight = lbl) => {
    put(row, 1, 1, lbl, { bold: true, bg: GREY })
    put(row, 2, 2, left || '—')
    put(row, 3, 3, lblRight, { bold: true, bg: GREY })
    put(row, 4, 4, right || '—')
    height(row, [left, WIDTHS[1]], [right, WIDTHS[3]], [lbl, WIDTHS[0]])
    row += 1
  }

  pair(OBS_DOC.location, o.location, o.after_location || (closed ? o.location : ''))
  pair(
    OBS_DOC.status,
    statusLine,
    closed && o.closed_on ? `${statusLine}\n${obsDate(o.closed_on)}` : statusLine,
  )
  // risk row, the selected level coloured
  pair(OBS_DOC.risk, riskLine(o.risk_level as ObsLevel), riskLine(afterLevel))
  fill(ws.getCell(row - 1, 2), `FF${OBS_LEVEL_HEX[o.risk_level as ObsLevel] ?? 'FFFFFF'}`)
  if (afterLevel) fill(ws.getCell(row - 1, 4), `FF${OBS_LEVEL_HEX[afterLevel]}`)
  pair(OBS_DOC.description, o.description, o.after_description)
  pair(
    OBS_DOC.immediate,
    o.immediate_action,
    [o.responsible, o.due_date ? `${OBS_DOC.dueDate}: ${obsDate(o.due_date)}` : ''].filter(Boolean).join('\n'),
    OBS_DOC.responsible,
  )

  put(row, 1, 1, OBS_DOC.corrective, { bold: true, bg: GREY })
  put(row, 2, 4, o.corrective_action || '—')
  height(row, [o.corrective_action, WIDTHS[1] + WIDTHS[2] + WIDTHS[3]])
  row += 2

  const dist = o.distribution.join('    ')
  put(row, 1, 1, OBS_DOC.distribution, { bold: true, bg: GREY })
  put(row, 2, 4, dist || '—')
  height(row, [dist, WIDTHS[1] + WIDTHS[2] + WIDTHS[3]], [OBS_DOC.distribution, WIDTHS[0]])
  row += 1
  put(row, 1, 1, OBS_DOC.observer, { bold: true, bg: GREY })
  put(row, 2, 4, o.observer_name || '—')
  ws.getRow(row).height = 30
  row += 2

  // matrix key
  put(row, 1, 1, OBS_DOC.lxs, { bold: true, center: true, bg: GREY })
  OBS_DOC.severities.forEach((s, i) => put(row, 2 + i, 2 + i, s, { bold: true, center: true, bg: GREY }))
  ws.getRow(row).height = 30
  row += 1
  for (const l of [3, 2, 1]) {
    put(row, 1, 1, OBS_DOC.likelihoods[l - 1], { bold: true, bg: GREY })
    for (const s of [1, 2, 3]) {
      const lv = obsLevel(l, s)
      const mine = l === o.likelihood && s === o.severity
      const c = put(row, 1 + s, 1 + s, `${l * s}${mine ? '  ◄' : ''}`, { bold: true, center: true, bg: `FF${OBS_LEVEL_HEX[lv]}` })
      if (mine) c.border = { top: { style: 'thick' }, left: { style: 'thick' }, bottom: { style: 'thick' }, right: { style: 'thick' } }
    }
    ws.getRow(row).height = 28
    row += 1
  }
  for (const lv of ['high', 'medium', 'low'] as const) {
    put(row, 1, 1, OBS_DOC.levels[lv], { bold: true, bg: `FF${OBS_LEVEL_HEX[lv]}` })
    put(row, 2, 4, OBS_DOC.levelRange[lv])
    row += 1
  }

  ws.pageSetup.printArea = `A1:D${row - 1}`
  await save(wb, `HSE-Observation-${safeName(o.report_no)}.xlsx`)
}

/* ------------------------------------------------------------------ *
 * The register
 * ------------------------------------------------------------------ */

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000)
}

export async function exportObservationRegister(
  rows: HseObservation[],
  { today, filterNote }: { today: string; filterNote: string },
): Promise<void> {
  const wb = await newWorkbook()
  const ws = wb.addWorksheet('Register', {
    views: [{ state: 'frozen', ySplit: 3 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })

  const cols: { h: string; w: number; v: (o: HseObservation) => string | number | Date | null }[] = [
    { h: 'Report no.\nرقم التقرير', w: 16, v: (o) => o.report_no },
    { h: 'Date\nالتاريخ', w: 12, v: (o) => obsDate(o.observed_on) },
    { h: 'Shift\nالوردية', w: 14, v: (o) => OBS_SHIFT_DOC[o.shift] ?? o.shift },
    { h: 'Factory\nالمصنع', w: 9, v: (o) => o.factory },
    { h: 'Location\nالمكان', w: 26, v: (o) => o.location },
    { h: 'Description\nالوصف', w: 44, v: (o) => o.description },
    { h: 'Immediate action\nالإجراء الفوري', w: 32, v: (o) => o.immediate_action },
    { h: 'Corrective action\nالإجراء التصحيحي', w: 36, v: (o) => o.corrective_action },
    { h: 'Risk\nالخطورة', w: 14, v: (o) => OBS_DOC.levels[o.risk_level] ?? o.risk_level },
    { h: 'L×S', w: 6, v: (o) => o.risk_score },
    { h: 'Responsible\nالمسؤول', w: 22, v: (o) => o.responsible },
    { h: 'Due\nالموعد', w: 12, v: (o) => obsDate(o.due_date) },
    { h: 'Status\nالحالة', w: 12, v: (o) => (o.status === 'closed' ? 'Closed مغلقة' : obsOverdueLabel(o, today)) },
    { h: 'Closed on\nتاريخ الإغلاق', w: 12, v: (o) => obsDate(o.closed_on) },
    {
      h: 'Days open\nأيام الفتح',
      w: 9,
      v: (o) => Math.max(0, daysBetween(o.observed_on, o.status === 'closed' && o.closed_on ? o.closed_on : today)),
    },
    {
      h: 'Risk after\nالخطورة بعد',
      w: 14,
      v: (o) =>
        o.after_likelihood && o.after_severity ? OBS_DOC.levels[obsLevel(o.after_likelihood, o.after_severity)] : '',
    },
    { h: 'Photos B/A\nالصور', w: 9, v: (o) => `${o.before_photos.length}/${o.after_photos.length}` },
    { h: 'Observed by\nبواسطة', w: 18, v: (o) => o.observer_name },
    { h: 'Distribution\nالتوزيع', w: 30, v: (o) => o.distribution.join(', ') },
  ]
  ws.columns = cols.map((c) => ({ width: c.w }))
  const last = cols.length

  ws.mergeCells(1, 1, 1, last)
  const title = ws.getCell(1, 1)
  title.value = OBS_DOC.registerTitle
  title.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF153D7A' } }
  ws.getRow(1).height = 26
  ws.mergeCells(2, 1, 2, last)
  const sub = ws.getCell(2, 1)
  sub.value = `${filterNote} · ${rows.length} · ${obsDate(today)}`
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

  rows.forEach((o, idx) => {
    const r = ws.getRow(4 + idx)
    let lines = 1
    cols.forEach((c, i) => {
      const cell = r.getCell(i + 1)
      const v = c.v(o)
      cell.value = v as never
      cell.font = { name: 'Arial', size: 9 }
      cell.alignment = { vertical: 'top', wrapText: true }
      cell.border = BORDER
      if (typeof v === 'string') lines = Math.max(lines, estLines(v, c.w))
    })
    r.height = Math.min(160, Math.max(18, lines * 12 + 6))
    const lvCell = r.getCell(9)
    fill(lvCell, `FF${OBS_LEVEL_HEX[o.risk_level as ObsLevel] ?? 'FFFFFF'}`)
    lvCell.font = { name: 'Arial', size: 9, bold: true }
    const st = r.getCell(13)
    st.font = {
      name: 'Arial',
      size: 9,
      bold: true,
      color: { argb: o.status === 'closed' ? 'FF047857' : 'FFB91C1C' },
    }
  })
  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + Math.max(1, rows.length), column: last } }
  ws.pageSetup.printTitlesRow = '3:3'

  // summary: factory x level, open / closed
  const sum = wb.addWorksheet('Summary')
  sum.columns = [{ width: 14 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }]
  const sh = ['Factory المصنع', 'High عالي', 'Medium متوسط', 'Low منخفض', 'Open مفتوحة', 'Closed مغلقة', 'Total']
  sh.forEach((h, i) => {
    const c = sum.getCell(1, i + 1)
    c.value = h
    c.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    c.border = BORDER
    fill(c, 'FF153D7A')
  })
  sum.getRow(1).height = 30
  const factories = [...new Set(rows.map((o) => o.factory))].sort()
  const line = (name: string, set: HseObservation[], r: number, bold = false) => {
    const vals = [
      name,
      set.filter((o) => o.risk_level === 'high').length,
      set.filter((o) => o.risk_level === 'medium').length,
      set.filter((o) => o.risk_level === 'low').length,
      set.filter((o) => o.status === 'open').length,
      set.filter((o) => o.status === 'closed').length,
      set.length,
    ]
    vals.forEach((v, i) => {
      const c = sum.getCell(r, i + 1)
      c.value = v
      c.font = { name: 'Arial', size: 10, bold }
      c.alignment = { horizontal: i ? 'center' : 'left' }
      c.border = BORDER
      if (bold) fill(c, GREY)
    })
  }
  factories.forEach((f, i) => line(f || '—', rows.filter((o) => o.factory === f), 2 + i))
  line('Total', rows, 2 + factories.length, true)

  await save(wb, `HSE-Observations-Register-${today}.xlsx`)
}

function obsOverdueLabel(o: HseObservation, today: string) {
  return o.due_date && o.due_date < today ? 'Open — overdue متأخرة' : 'Open مفتوحة'
}
