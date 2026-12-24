import type { Borders, Cell, Worksheet } from 'exceljs'
import {
  CONTROL_TYPES,
  RISK_CATEGORIES,
  RISK_LIKELIHOOD,
  RISK_SEVERITY,
  formBandColor,
} from './domain'
import type { RiskLang } from './riskLang'
import { linesOf, type FormModel } from './riskForm'
import {
  CONTROL_TYPE_LABEL,
  FORM_CODE,
  FORM_ISSUE_DATE,
  FORM_ISSUE_NO,
  FORM_LIKELIHOOD_AR,
  FORM_SEVERITY_AR,
  RISK_CATEGORY_LABEL,
  defLine,
  formLabel,
  formLabelOne,
} from '../i18n/riskDoc'

/**
 * The register as an .xlsx laid out like the company form, with the matrix and
 * its key underneath on the same sheet. Arabic turns the sheet right to left,
 * the way the Arabic form is kept.
 *
 * exceljs is loaded only when someone asks for a file: it is most of a megabyte
 * and nobody walking the factory with a scanner needs it.
 */

// No | Task | Hazard | Risk | Effect | Cat | L S R | Controls | Type | L S R
const WIDTHS = [6, 26, 24, 22, 22, 11, 9, 9, 9, 60, 11, 9, 9, 9]
const COLS = WIDTHS.length
const C = {
  no: 1,
  task: 2,
  hazard: 3,
  risk: 4,
  effect: 5,
  cat: 6,
  iL: 7,
  iS: 8,
  iR: 9,
  ctl: 10,
  type: 11,
  rL: 12,
  rS: 13,
  rR: 14,
}

const thin = { style: 'thin' as const, color: { argb: 'FF000000' } }
const BORDER: Partial<Borders> = { top: thin, left: thin, bottom: thin, right: thin }
const GREY = 'FFE2E8F0'
const LINE_PT = 14

/** Lines a text takes in a column of `width` characters, for row heights. */
function estLines(text: string, width: number): number {
  if (!text) return 1
  const per = Math.max(4, Math.floor(width * 0.95))
  return text.split('\n').reduce((n, p) => n + Math.max(1, Math.ceil(p.length / per)), 0)
}

function colWidth(from: number, to = from): number {
  let w = 0
  for (let c = from; c <= to; c++) w += WIDTHS[c - 1]
  return w
}

export async function exportRiskExcel(
  model: FormModel,
  lang: RiskLang,
  { onePage = true }: { onePage?: boolean } = {},
): Promise<void> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Linkmisr Safety'
  wb.created = new Date()

  const ws = wb.addWorksheet('R.A', {
    views: [{ rightToLeft: lang === 'ar', state: 'frozen', ySplit: 5 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      // one sheet of paper, or as many pages tall as it needs
      fitToHeight: onePage ? 1 : 0,
      horizontalCentered: true,
      margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0.2, footer: 0.2 },
    },
    headerFooter: { oddFooter: `&L${FORM_CODE}&RPage &P / &N` },
  })
  ws.columns = WIDTHS.map((width) => ({ width }))
  ws.pageSetup.printTitlesRow = '4:5'

  const put = (
    row: number,
    col: number,
    value: string | number,
    opts: {
      toRow?: number
      toCol?: number
      bold?: boolean
      size?: number
      fill?: string
      align?: 'center' | 'left' | 'right'
      border?: boolean
    } = {},
  ): Cell => {
    const toRow = opts.toRow ?? row
    const toCol = opts.toCol ?? col
    if (toRow !== row || toCol !== col) ws.mergeCells(row, col, toRow, toCol)
    const cell = ws.getCell(row, col)
    cell.value = value
    cell.font = { name: 'Calibri', size: opts.size ?? 10, bold: opts.bold }
    cell.alignment = {
      wrapText: true,
      vertical: 'middle',
      horizontal: opts.align ?? 'center',
      readingOrder: lang === 'ar' ? 'rtl' : 'ltr',
    }
    if (opts.fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${opts.fill}` } }
    if (opts.border !== false) {
      for (let r = row; r <= toRow; r++)
        for (let c = col; c <= toCol; c++) ws.getCell(r, c).border = BORDER
    }
    return cell
  }

  /* ---- head ---- */
  const brand = ws.getCell(1, 1)
  ws.mergeCells(1, 1, 3, 2)
  brand.value = {
    richText: [
      { text: 'Link', font: { name: 'Calibri', bold: true, size: 14, color: { argb: 'FF153D7A' } } },
      { text: 'Misr', font: { name: 'Calibri', bold: true, size: 14, color: { argb: 'FFD71920' } } },
      { text: ' International\n', font: { name: 'Calibri', bold: true, size: 12 } },
      { text: formLabel(lang, 'dept'), font: { name: 'Calibri', bold: true, size: 10 } },
    ],
  }
  brand.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' }
  for (let r = 1; r <= 3; r++) for (let c = 1; c <= 2; c++) ws.getCell(r, c).border = BORDER

  put(1, 3, model.title.replace(/ — /g, '\n'), { toRow: 2, toCol: COLS, bold: true, size: 16 })
  const project =
    `${formLabelOne(lang, 'projectName')} ${model.projectName}` +
    (model.location ? `   ·   ${formLabelOne(lang, 'location')} ${model.location}` : '')
  put(3, 3, project, { toCol: 9, bold: true, align: lang === 'ar' ? 'right' : 'left' })
  put(3, 10, `${formLabelOne(lang, 'date')} ${model.date}`, { bold: true })
  put(3, 11, `${formLabelOne(lang, 'docNo')} ${model.docNo}`, { toCol: COLS, bold: true })
  ws.getRow(1).height = 24
  ws.getRow(2).height = 24
  ws.getRow(3).height = 22

  /* ---- column heads ---- */
  const h = (col: number, key: Parameters<typeof formLabel>[1], toCol = col, two = true) =>
    put(4, col, formLabel(lang, key), {
      toRow: two ? 5 : 4,
      toCol,
      bold: true,
      fill: GREY.slice(2),
    })
  h(C.no, 'no')
  h(C.task, 'task')
  h(C.hazard, 'hazard')
  h(C.risk, 'risk')
  h(C.effect, 'effect')
  h(C.cat, 'category')
  h(C.iL, 'initial', C.iR, false)
  h(C.ctl, 'controls')
  h(C.type, 'controlType')
  h(C.rL, 'residual', C.rR, false)
  for (const [l, s, r] of [
    [C.iL, C.iS, C.iR],
    [C.rL, C.rS, C.rR],
  ]) {
    put(5, l, formLabel(lang, 'l'), { bold: true, fill: GREY.slice(2) })
    put(5, s, formLabel(lang, 's'), { bold: true, fill: GREY.slice(2) })
    put(5, r, formLabel(lang, 'r'), { bold: true, fill: GREY.slice(2) })
  }
  ws.getRow(4).height = lang === 'en' ? 30 : 60
  ws.getRow(5).height = lang === 'en' ? 18 : 30

  /* ---- the register ---- */
  let row = 6
  const textAlign = lang === 'ar' ? 'right' : 'left'
  for (const sec of model.sections) {
    const secStart = row
    sec.hazards.forEach((hz, hi) => {
      const start = row
      const n = hz.controls.length

      // each control line as tall as its own text needs
      hz.controls.forEach((c, ci) => {
        const r = start + ci
        put(r, C.ctl, c.text ? `${ci + 1}. ${c.text}` : '', { align: textAlign })
        put(r, C.type, c.type.split('').join('\n'), { bold: true })
        ws.getRow(r).height = Math.max(
          estLines(c.text, colWidth(C.ctl)),
          c.type.length || 1,
        ) * LINE_PT + 4
      })
      const end = start + n - 1

      // the hazard's own cells stretch down across its control lines
      put(start, C.hazard, hz.hazard, { toRow: end })
      put(start, C.risk, hz.risk, { toRow: end })
      put(start, C.effect, hz.effect, { toRow: end })
      put(start, C.cat, hz.category, { toRow: end, bold: true })
      put(start, C.iL, hz.initial.l, { toRow: end, bold: true })
      put(start, C.iS, hz.initial.s, { toRow: end, bold: true })
      put(start, C.iR, hz.initial.r, { toRow: end, bold: true, size: 12, fill: formBandColor(hz.initial.r) })
      put(start, C.rL, hz.residual.l, { toRow: end, bold: true })
      put(start, C.rS, hz.residual.s, { toRow: end, bold: true })
      put(start, C.rR, hz.residual.r, { toRow: end, bold: true, size: 12, fill: formBandColor(hz.residual.r) })

      // a merged cell does not grow to fit, so make the lines tall enough for
      // the longest of the hazard's own cells
      const need =
        Math.max(
          estLines(hz.hazard, colWidth(C.hazard)),
          estLines(hz.risk, colWidth(C.risk)),
          estLines(hz.effect, colWidth(C.effect)),
          hz.taskSpanHazards === 1 ? estLines(hz.task, colWidth(C.task)) : 0,
        ) *
          LINE_PT +
        6
      let have = 0
      for (let r = start; r <= end; r++) have += ws.getRow(r).height ?? LINE_PT
      if (have < need) {
        const extra = (need - have) / n
        for (let r = start; r <= end; r++) ws.getRow(r).height = (ws.getRow(r).height ?? LINE_PT) + extra
      }

      if (hz.taskSpanHazards > 0) {
        const lines = linesOf(sec.hazards, hi, hz.taskSpanHazards)
        put(start, C.task, hz.task, { toRow: start + lines - 1, bold: true })
      }
      row = end + 1
    })
    put(secStart, C.no, sec.no, { toRow: row - 1, bold: true, size: 12 })
  }

  /* ---- the matrix and its key, under the register ---- */
  row += 1
  put(row, 1, formLabel(lang, 'phr'), { toCol: COLS, bold: true, size: 13, fill: GREY.slice(2) })
  ws.getRow(row).height = lang === 'en' ? 22 : 34
  row += 2

  matrixKey(ws, row, lang, put)
  row += 8

  // the 5 x 5, likelihood down the side and severity across the top
  const sev = (i: number) =>
    lang === 'en'
      ? RISK_SEVERITY[i]
      : lang === 'ar'
        ? FORM_SEVERITY_AR[i]
        : `${RISK_SEVERITY[i]}\n${FORM_SEVERITY_AR[i]}`
  const lik = (i: number) =>
    lang === 'en'
      ? RISK_LIKELIHOOD[i]
      : lang === 'ar'
        ? FORM_LIKELIHOOD_AR[i]
        : `${RISK_LIKELIHOOD[i]}\n${FORM_LIKELIHOOD_AR[i]}`
  const mCols: [number, number][] = [
    [1, 2],
    [3, 3],
    [4, 4],
    [5, 5],
    [6, 7],
    [8, 9],
  ]
  put(row, 1, `${formLabelOne(lang, 'likelihood')} \\ ${formLabelOne(lang, 'severity')}`, {
    toCol: 2,
    bold: true,
    fill: GREY.slice(2),
  })
  RISK_SEVERITY.forEach((_, s) => {
    const [a, b] = mCols[s + 1]
    put(row, a, `${sev(s)}\n(${s + 1})`, { toCol: b, bold: true, fill: GREY.slice(2) })
  })
  ws.getRow(row).height = lang === 'mix' ? 58 : 44
  RISK_LIKELIHOOD.forEach((_, l) => {
    const r = row + 1 + l
    put(r, 1, `${lik(l)} (${l + 1})`, { toCol: 2, bold: true, fill: GREY.slice(2) })
    RISK_SEVERITY.forEach((__, s) => {
      const v = (l + 1) * (s + 1)
      const [a, b] = mCols[s + 1]
      put(r, a, v, { toCol: b, bold: true, size: 12, fill: formBandColor(v) })
    })
    ws.getRow(r).height = lang === 'mix' ? 30 : 22
  })
  row += 7

  // who sat on the study
  put(row, 1, formLabel(lang, 'studyTeam'), { toCol: 9, bold: true, border: false, align: textAlign })
  ws.getRow(row).height = lang === 'en' ? 16 : 28
  row += 1
  put(row, 1, formLabel(lang, 'memberName'), { toCol: 4, bold: true, fill: GREY.slice(2) })
  put(row, 5, formLabel(lang, 'memberTitle'), { toCol: 9, bold: true, fill: GREY.slice(2) })
  put(row, 10, formLabel(lang, 'memberSign'), { toCol: COLS, bold: true, fill: GREY.slice(2) })
  ws.getRow(row).height = lang === 'en' ? 18 : 30
  for (let i = 1; i <= 5; i++) {
    put(row + i, 1, '', { toCol: 4 })
    put(row + i, 5, '', { toCol: 9 })
    put(row + i, 10, '', { toCol: COLS })
    ws.getRow(row + i).height = 24
  }
  row += 7

  put(row, 1, formLabel(lang, 'writtenBy'), { toCol: 2, bold: true, fill: GREY.slice(2) })
  put(row, 3, model.written, { toCol: 6 })
  put(row, 7, formLabel(lang, 'approvedBy'), { toCol: 9, bold: true, fill: GREY.slice(2) })
  put(row, 10, model.approved || formLabel(lang, 'notApproved'), { toCol: COLS })
  ws.getRow(row).height =
    Math.max(2, estLines(model.written, colWidth(3, 6)), estLines(model.approved, colWidth(10, COLS))) *
      LINE_PT +
    4
  row += 2

  put(row, 1, formLabel(lang, 'formCode'), { toCol: 2, bold: true, fill: GREY.slice(2) })
  put(row, 3, FORM_CODE, { bold: true })
  put(row, 4, formLabel(lang, 'issueNo'), { bold: true, fill: GREY.slice(2) })
  put(row, 5, FORM_ISSUE_NO, { bold: true })
  put(row, 6, formLabel(lang, 'issueDate'), { toCol: 9, bold: true, fill: GREY.slice(2) })
  put(row, 10, FORM_ISSUE_DATE, { bold: true })
  ws.getRow(row).height = lang === 'en' ? 18 : 30

  ws.pageSetup.printArea = `A1:N${row}`

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Risk-Assessment-${model.docNo}-${lang}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** The definitions block: control types, risk class, risk category. Seven rows. */
function matrixKey(
  ws: Worksheet,
  top: number,
  lang: RiskLang,
  put: (
    row: number,
    col: number,
    value: string | number,
    opts?: { toRow?: number; toCol?: number; bold?: boolean; fill?: string; align?: 'center' | 'left' | 'right'; border?: boolean },
  ) => Cell,
) {
  const align = lang === 'ar' ? 'right' : 'left'
  put(top - 1, 1, formLabel(lang, 'definitions'), { toCol: 9, bold: true, border: false, align })
  put(top, 1, formLabel(lang, 'controlTypeHead'), { toCol: 3, bold: true, fill: GREY.slice(2) })
  put(top, 4, formLabel(lang, 'riskClass'), { toCol: 5, bold: true, fill: GREY.slice(2) })
  put(top, 6, formLabel(lang, 'categoryHead'), { toCol: 10, bold: true, fill: GREY.slice(2) })
  CONTROL_TYPES.forEach((c, i) => put(top + 1 + i, 1, defLine(lang, c, CONTROL_TYPE_LABEL[c]), { toCol: 3, align }))
  const cls = [formLabel(lang, 'probability'), formLabel(lang, 'severityDef'), 'R = P × S', '', '', '']
  cls.forEach((v, i) => put(top + 1 + i, 4, v, { toCol: 5, align }))
  ;[...RISK_CATEGORIES, '', ''].forEach((c, i) =>
    put(top + 1 + i, 6, c ? defLine(lang, c, RISK_CATEGORY_LABEL[c]) : '', { toCol: 10, align }),
  )
  ws.getRow(top).height = lang === 'en' ? 18 : 30
  for (let i = 1; i <= 6; i++) ws.getRow(top + i).height = lang === 'en' ? 16 : 30
}
