import type { Borders, Cell, Workbook } from 'exceljs'
import type { WasteCompany } from './domain'
import { supabase } from './supabase'
import { compressImage } from './photos'
import { datePlusDays } from './format'

/**
 * Waste that leaves the factories: one record for each truck, numbered
 * HW-<year>-<0001> by the database, with a quantity for each kind of waste.
 * The department's three monthly forms are added up from these records.
 */

export type WasteForm = 'hazardous' | 'solid' | 'clinic'

/** The kinds, in the words and the order of the department's forms. */
export const WASTE_TYPES = [
  { key: 'oily_ppe', form: 'hazardous', ar: 'مهمات مبللة بالزيوت', en: 'Oily PPE' },
  { key: 'oil', form: 'hazardous', ar: 'الزيت', en: 'Oil' },
  { key: 'neon_lamps', form: 'hazardous', ar: 'لمبات نيون', en: 'Neon lamps' },
  { key: 'paint_powder', form: 'hazardous', ar: 'بودرة الدهان', en: 'Paint powder' },
  { key: 'chemical_containers', form: 'hazardous', ar: 'عبوات مواد كيميائية', en: 'Chemical containers' },
  { key: 'batteries', form: 'hazardous', ar: 'بطاريات تالفة', en: 'Dead batteries' },
  // not columns of the form: they are in the department's tracking papers
  { key: 'sludge', form: 'hazardous', ar: 'حمأة', en: 'Sludge' },
  { key: 'industrial_wastewater', form: 'hazardous', ar: 'مياه صرف صناعي', en: 'Industrial wastewater' },
  { key: 'sheet_metal', form: 'solid', ar: 'صاج', en: 'Sheet metal' },
  { key: 'plastic', form: 'solid', ar: 'بلاستيك', en: 'Plastic' },
  { key: 'galvanized_sheet', form: 'solid', ar: 'صاج مجلفن', en: 'Galvanized sheet' },
  { key: 'empty_drums', form: 'solid', ar: 'برميل فارغ', en: 'Empty drums' },
  { key: 'wood', form: 'solid', ar: 'خشب', en: 'Wood' },
  { key: 'cardboard', form: 'solid', ar: 'كرتون', en: 'Cardboard' },
  { key: 'clinic', form: 'clinic', ar: 'مخلفات طبية', en: 'Clinic waste' },
] as const satisfies readonly { key: string; form: WasteForm; ar: string; en: string }[]
export type WasteType = (typeof WASTE_TYPES)[number]['key']

export const WASTE_UNITS = ['kg', 'ton', 'litre', 'm3', 'piece'] as const
export type WasteUnit = (typeof WASTE_UNITS)[number]
export const UNIT_LABEL: Record<string, string> = {
  kg: 'kg كجم',
  ton: 'ton طن',
  litre: 'litre لتر',
  m3: 'm³ متر مكعب',
  piece: 'pcs قطعة',
}
export const UNIT_SHORT: Record<string, string> = {
  kg: 'kg',
  ton: 'ton',
  litre: 'L',
  m3: 'm³',
  piece: 'pcs',
}

export const WASTE_FORMS: Record<
  WasteForm,
  { code: string; title: string; hasTotal: boolean; signature: string }
> = {
  hazardous: {
    code: 'F-HSE-10-02',
    title: 'حصر المخلفات الخطرة لعام',
    hasTotal: true,
    signature: 'مسئول قسم السلامة والصحة المهنية والبيئة',
  },
  solid: {
    code: 'F-HSE-10-01',
    title: 'حصر المخلفات الصلبة الغير خطرة لعام',
    hasTotal: false,
    signature: 'مسئول السلامة والصحة المهنية والبيئة',
  },
  clinic: {
    code: 'F-HSE-10-03',
    title: 'حصر مخلفات العيادة وصناديق الاسعافات الاولية لعام',
    hasTotal: true,
    signature: 'مسئول السلامة والصحة المهنية والبيئة',
  },
}
export const FORM_ORDER: readonly WasteForm[] = ['hazardous', 'solid', 'clinic']

export function typeOf(key: string) {
  return WASTE_TYPES.find((x) => x.key === key)
}

/** Pictures of the signed form on one pickup; the database refuses more. */
export const MAX_FORMS = 4
export const FIRST_YEAR = 2017

const BUCKET = 'waste-forms'
const PAGE = 1000

const PICKUP_COLUMNS =
  '*, carrier:waste_companies!waste_pickups_carrier_id_fkey(name), receiver:waste_companies!waste_pickups_receiver_id_fkey(name), lines:waste_pickup_lines(waste_type, quantity, unit)' as const

/** Every pickup of a year, cancelled ones too, newest first. */
export async function fetchYear(year: number) {
  const page = async (from: number) => {
    const { data, error } = await supabase
      .from('waste_pickups')
      .select(PICKUP_COLUMNS)
      .gte('picked_on', `${year}-01-01`)
      .lte('picked_on', `${year}-12-31`)
      .order('picked_on', { ascending: false })
      .order('pickup_no', { ascending: false })
      .range(from, from + PAGE - 1)
    if (error) throw error
    return data
  }
  const rows = await page(0)
  // the service hands out a thousand rows at a time
  for (let last = rows.length; last === PAGE; ) {
    const next = await page(rows.length)
    rows.push(...next)
    last = next.length
  }
  return rows
}
export type Pickup = Awaited<ReturnType<typeof fetchYear>>[number]

export async function fetchPickup(id: string): Promise<Pickup | null> {
  const { data, error } = await supabase
    .from('waste_pickups')
    .select(PICKUP_COLUMNS)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function fetchCompanies(): Promise<WasteCompany[]> {
  const { data, error } = await supabase.from('waste_companies').select('*').order('name')
  if (error) throw error
  return data
}

/** Whether the carrier's licence had ended on that day: its last day still counts. */
export function licenceEnded(c: Pick<WasteCompany, 'licence_expires_on'>, on: string): boolean {
  return c.licence_expires_on !== null && c.licence_expires_on < on
}

export function licenceEndsSoon(c: Pick<WasteCompany, 'licence_expires_on'>, today: string): boolean {
  return (
    c.licence_expires_on !== null &&
    !licenceEnded(c, today) &&
    c.licence_expires_on <= datePlusDays(today, 30)
  )
}

export async function uploadSignedForm(file: File): Promise<string> {
  const path = `${new Date().getUTCFullYear()}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, await compressImage(file), { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

/** path -> link that works for an hour */
export async function signForms(paths: string[]): Promise<Record<string, string>> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
  if (error) throw error
  return Object.fromEntries(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])))
}

/**
 * Reads a typed quantity, Arabic digits and a decimal comma too. Null when it is
 * not one. "1,250" is refused: it may be a thousand or one and a quarter.
 */
export function parseQuantity(text: string): number | null {
  const s = text
    .trim()
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    // after a lone zero it can only be the decimal comma
    .replace(/^0,/, '0.')
    .replace(/,(?!\d{3}$)|٫/, '.')
  if (!/^\d{1,9}(\.\d{1,3})?$/.test(s)) return null
  const n = Number(s)
  return n > 0 ? n : null
}

const quantityFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
export function formatQuantity(n: number): string {
  return quantityFmt.format(n)
}

export interface Total {
  type: string
  unit: string
  quantity: number
}

/** Adds up lines by kind and unit, in the order of the forms. */
export function totalsOf(pickups: Pick<Pickup, 'lines' | 'cancelled_at'>[]): Total[] {
  // in thousandths, whole numbers, so that adding does not drift
  const sums = new Map<string, number>()
  for (const p of pickups) {
    if (p.cancelled_at) continue
    for (const l of p.lines) {
      const key = `${l.waste_type}|${l.unit}`
      sums.set(key, (sums.get(key) ?? 0) + Math.round(l.quantity * 1000))
    }
  }
  return WASTE_TYPES.flatMap((ty) =>
    WASTE_UNITS.flatMap((unit) => {
      const n = sums.get(`${ty.key}|${unit}`)
      return n ? [{ type: ty.key, unit, quantity: n / 1000 }] : []
    }),
  )
}

export interface MonthlyForm {
  /** a kind recorded in two units takes two columns; one not recorded keeps its own, without a unit */
  columns: { type: string; unit: string | null }[]
  /** twelve rows of a cell for each column */
  months: (number | null)[][]
  total: (number | null)[]
}

export function monthlyForm(pickups: Pickup[], form: WasteForm): MonthlyForm {
  const year = totalsOf(pickups)
  const columns = WASTE_TYPES.filter((ty) => ty.form === form).flatMap(
    (ty): MonthlyForm['columns'] => {
      const units = year.filter((x) => x.type === ty.key).map((x) => x.unit)
      return units.length
        ? units.map((unit) => ({ type: ty.key, unit }))
        : [{ type: ty.key, unit: ty.key === 'clinic' ? 'kg' : null }]
    },
  )
  const row = (sums: Total[]) =>
    columns.map((c) => sums.find((x) => x.type === c.type && x.unit === c.unit)?.quantity ?? null)
  const months = Array.from({ length: 12 }, (_, m) =>
    row(totalsOf(pickups.filter((p) => Number(p.picked_on.slice(5, 7)) === m + 1))),
  )
  return { columns, months, total: row(year) }
}

/* ------------------------------------------------------------------ *
 * Excel
 * ------------------------------------------------------------------ */

const thin = { style: 'thin' as const, color: { argb: 'FF000000' } }
const BORDER: Partial<Borders> = { top: thin, left: thin, bottom: thin, right: thin }
const NAVY = 'FF153D7A'
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
]

function put(cell: Cell, value: string | number | null, head = false) {
  cell.value = value
  cell.border = BORDER
  cell.alignment = { vertical: 'middle', horizontal: head ? 'center' : undefined, wrapText: true }
  cell.font = { name: 'Arial', size: 10, bold: head, color: { argb: head ? 'FFFFFFFF' : 'FF000000' } }
  if (head) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }
  if (typeof value === 'number') cell.numFmt = Number.isInteger(value) ? '#,##0' : '#,##0.###'
}

async function newWorkbook(): Promise<Workbook> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Linkmisr Safety'
  wb.created = new Date()
  return wb
}

async function save(wb: Workbook, name: string) {
  const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: XLSX_MIME }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * The log as it is filtered: a row for each kind on each truck, so that it can be
 * added up and pivoted. With one kind chosen, only its rows, as on the page.
 */
export async function exportPickups(rows: Pickup[], type: string, filterNote: string, today: string) {
  const wb = await newWorkbook()
  const ws = wb.addWorksheet('Pickups', {
    views: [{ state: 'frozen', ySplit: 3 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  type Line = Pickup['lines'][number]
  const cols: { h: string; w: number; v: (p: Pickup, l: Line) => string | number | null }[] = [
    { h: 'No.\nالرقم', w: 15, v: (p) => p.pickup_no },
    { h: 'Left on\nالتاريخ', w: 12, v: (p) => p.picked_on.replace(/-/g, '/') },
    { h: 'Factory\nالمصنع', w: 9, v: (p) => p.factory },
    { h: 'Waste\nنوع المخلفات', w: 26, v: (_, l) => typeOf(l.waste_type)?.ar ?? l.waste_type },
    { h: 'Quantity\nالكمية', w: 12, v: (_, l) => l.quantity },
    { h: 'Unit\nالوحدة', w: 14, v: (_, l) => UNIT_LABEL[l.unit] ?? l.unit },
    { h: 'Carrier\nالناقل', w: 26, v: (p) => p.carrier.name },
    { h: 'Received by\nالمستلم', w: 26, v: (p) => p.receiver?.name ?? '' },
    { h: 'Vehicle\nالسيارة', w: 14, v: (p) => p.vehicle_no },
    { h: 'Driver\nالسائق', w: 20, v: (p) => p.driver_name },
    { h: 'Manifest\nرقم البيان', w: 16, v: (p) => p.manifest_no },
    {
      h: 'Signed form\nالنموذج الموقّع',
      w: 14,
      v: (p) => (p.signed_forms.length ? 'Attached مرفق' : 'Missing ناقص'),
    },
    { h: 'Ended licence, why\nسبب النقل بترخيص منتهي', w: 28, v: (p) => p.licence_reason },
    { h: 'Note\nملاحظات', w: 28, v: (p) => p.note },
    { h: 'Cancelled, why\nسبب الإلغاء', w: 24, v: (p) => p.cancel_reason },
  ]
  ws.columns = cols.map((c) => ({ width: c.w }))
  ws.mergeCells(1, 1, 1, cols.length)
  ws.getCell(1, 1).value = 'سجل رفعات المخلفات — Waste pickups'
  ws.getCell(1, 1).font = { name: 'Arial', size: 14, bold: true, color: { argb: NAVY } }
  ws.mergeCells(2, 1, 2, cols.length)
  ws.getCell(2, 1).value = `${filterNote} · ${rows.length} · ${today.replace(/-/g, '/')}`
  cols.forEach((c, i) => put(ws.getCell(3, i + 1), c.h, true))
  ws.getRow(3).height = 32

  let r = 4
  for (const p of rows) {
    for (const l of p.lines) {
      if (type && l.waste_type !== type) continue
      cols.forEach((c, i) => {
        const cell = ws.getCell(r, i + 1)
        put(cell, c.v(p, l))
        if (p.cancelled_at) cell.font = { name: 'Arial', size: 10, strike: true, color: { argb: 'FF64748B' } }
      })
      r += 1
    }
  }
  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: Math.max(4, r - 1), column: cols.length } }
  ws.pageSetup.printTitlesRow = '3:3'
  await save(wb, `Waste-Pickups-${today}.xlsx`)
}

/** The department's three forms for a year, a sheet each, in their own words. */
export async function exportMonthlyForms(pickups: Pickup[], year: number, factory: string) {
  const wb = await newWorkbook()
  for (const form of FORM_ORDER) {
    const info = WASTE_FORMS[form]
    const { columns, months, total } = monthlyForm(pickups, form)
    const ws = wb.addWorksheet(info.code, {
      views: [{ rightToLeft: true }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
    })
    const clinic = form === 'clinic'
    const heads = [
      'م',
      'التاريخ',
      ...columns.map((c) =>
        clinic ? 'الكمية ( كجم )' : [typeOf(c.type)?.ar, c.unit && UNIT_LABEL[c.unit]].filter(Boolean).join('\n'),
      ),
      ...(clinic ? ['المحتويات'] : []),
      ...(form === 'solid' ? [] : ['ملاحظات']),
    ]
    ws.columns = heads.map((_, i) => ({ width: i === 0 ? 5 : clinic && i === 3 ? 30 : 16 }))
    ws.mergeCells(1, 1, 1, heads.length)
    ws.getCell(1, 1).value = `${info.title} ${year}`
    ws.getCell(1, 1).font = { name: 'Arial', size: 14, bold: true }
    ws.getCell(1, 1).alignment = { horizontal: 'center' }
    ws.mergeCells(2, 1, 2, heads.length)
    ws.getCell(2, 1).value = `المصنع: ${factory || 'كل المصانع'}`
    ws.getCell(2, 1).alignment = { horizontal: 'center' }
    heads.forEach((h, i) => put(ws.getCell(3, i + 1), h, true))
    ws.getRow(3).height = 34

    const line = (r: number, first: (string | number)[], cells: (number | null)[], contents: string) => {
      const all = [...first, ...cells, ...(clinic ? [contents] : [])]
      heads.forEach((_, i) => put(ws.getCell(r, i + 1), all[i] ?? null))
    }
    // these words are printed on the clinic's form in every month
    months.forEach((cells, m) => line(4 + m, [m + 1, MONTHS_AR[m]], cells, 'شاش - قطن - مخلفات طبية'))
    if (info.hasTotal) {
      line(16, ['', 'الإجمالي'], total, '')
      ws.getRow(16).font = { name: 'Arial', size: 10, bold: true }
    }
    ws.getCell(18, 2).value = `${info.signature}: ........................`
    ws.getCell(20, 2).value = `Form code: ${info.code}`
  }
  await save(wb, `Waste-Forms-${year}${factory ? '-' + factory.replace(' ', '-') : ''}.xlsx`)
}
