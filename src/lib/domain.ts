import type { Tables } from './database.types'

/**
 * Three roles, and everything else is a permission.
 *
 * owner  — one person. Only the owner makes or unmakes an administrator.
 * admin  — everything, and hands out permissions to ordinary people.
 * user   — exactly what an administrator has ticked.
 */
export type Role = 'owner' | 'admin' | 'user'
export const ASSIGNABLE_ROLES: Role[] = ['admin', 'user']
export type EquipmentCategory =
  | 'extinguisher'
  | 'panel'
  | 'hose'
  | 'department'
  | 'first_aid'
  | 'wire'
  | 'pump_room'
  | 'other'

/** Categories in the order the forms and filters offer them. */
export const EQUIPMENT_CATEGORIES: EquipmentCategory[] = [
  'extinguisher',
  'panel',
  'hose',
  'department',
  'first_aid',
  'wire',
  'pump_room',
  'other',
]

/** How often a new unit of each category is inspected, unless changed. */
export const CATEGORY_FREQUENCY: Partial<Record<EquipmentCategory, Frequency>> = {
  department: 'daily',
  first_aid: 'weekly',
  wire: 'weekly',
  pump_room: 'weekly',
}

/**
 * What a checklist item asks for. `check` is OK / Not OK / N.A; the others are
 * readings. The server judges readings: a number outside min/max, or a date
 * already past, makes the item Not OK. Text is kept as a record only.
 */
export type CheckKind = 'check' | 'number' | 'date' | 'text'
export const CHECK_KINDS: CheckKind[] = ['check', 'number', 'date', 'text']

export interface CheckTemplate {
  text: string
  kind?: CheckKind
  unit?: string
  min?: number | null
  max?: number | null
}

/** Lifting wires and slings: the type decides the checklist. */
export const WIRE_TYPES = ['Steel', 'Fabric'] as const
export type WireType = (typeof WIRE_TYPES)[number]
export const SWL_UNITS = ['Ton', 'kg'] as const

/** "2.5 Ton" as its number and unit. Older text that is not one stays in the number, to be corrected. */
export function readSwl(text: string): { value: string; unit: string } {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(ton|kg)s?\s*$/i.exec(text)
  if (!m) return { value: text.trim(), unit: '' }
  return { value: m[1], unit: m[2].toLowerCase() === 'kg' ? 'kg' : 'Ton' }
}

/** Extinguisher agent types, as written on the physical units. */
export const EXT_TYPES = ['CO2', 'بودرة', 'رغوى', 'مياه'] as const

/**
 * Form F-HSE-06-11 — the daily department walk-round (B.O.S). Items 1–21 are
 * the same for every department; a department adds its own after them.
 */
export const BOS_FORM = { code: 'F-HSE-06-11', issueNo: '2', issueDate: '2025-02-01' } as const

export const BOS_GENERAL_ITEMS: string[] = [
  'كابلات الكهرباء والبرايز والمفاتيح بحالة جيدة — Electrical cables, sockets and switches in good condition',
  'لا يوجد توصيلات كهربائية عشوائية أو ممتدة على الأرض — No improvised or floor-run electrical connections',
  'الأرضيات والممرات خالية من الزيوت والمياه لمنع خطر التزحلق — Floors and aisles free of oil and water (slip hazard)',
  'المواد مخزنة بطريقة سليمة — Materials stored properly',
  'يوجد جميع اللافتات الإرشادية بالقسم — All safety signs present in the department',
  'مهمات الوقاية الشخصية سليمة ومستخدمة طبقًا لنوع الخطر — PPE in good condition and used according to the hazard',
  'مستلزمات الإنتاج والنصف مشغول مخزنة في الأماكن المخصصة لذلك — Production supplies and WIP stored in designated areas',
  'مخلفات الإنتاج في المكان المخصص وتنقل بشكل دوري لمنطقة المخلفات — Production waste in its place and moved regularly to the waste area',
  'تعليمات الأمان للمعدات موجودة ومحدثة — Equipment safety instructions present and up to date',
  'تعليمات الأمان للكيماويات موجودة ومحدثة في أماكن الاستخدام والتخزين وعلى البراميل والعبوات — Chemical safety instructions present and up to date at use/storage points and on drums and containers',
  'التهوية بالقسم جيدة وجميع وحدات الشفط تعمل بكفاءة — Good ventilation; all extraction units working',
  'أجهزة الإطفاء سليمة ونظيفة وبحالة جيدة — Fire extinguishers intact, clean and in good condition',
  'يمكن الوصول لأجهزة الإطفاء بسهولة ولا يوجد تخزين أمامها — Extinguishers easy to reach, nothing stored in front',
  'ممرات الهروب بالقسم محددة وخالية من أي عوائق — Escape routes marked and clear of obstructions',
  'أبواب الهروب تفتح بسرعة وسهولة للخارج ولا يوجد عوائق أمامها أو خلفها — Emergency exits open outward quickly, unobstructed on both sides',
  'صناديق الإسعافات الأولية موجودة وبها الأدوات اللازمة ويمكن فتحها بسهولة — First-aid boxes present, stocked and easy to open',
  'يتم تطبيق نظام غلق مصادر الطاقة بالقسم — Lock-out / tag-out applied in the department',
  'يتم تطبيق إجراء تصاريح العمل لأعمال الصيانة والتركيبات — Permit-to-work applied for maintenance and installation jobs',
  'وحدة غسيل العين تعمل وبحالة جيدة — Eye-wash unit working and in good condition',
  'مرايات النقط العمياء سليمة وبحالة جيدة — Blind-spot mirrors intact and in good condition',
  'لا توجد عوائق أو تلفيات تؤثر على ركن السيارات بشكل آمن — No obstructions or damage affecting safe vehicle parking',
]

/** The department-specific items printed on the plant's sample sheet — a
 *  starting point for a new department, edited per department. */
export const BOS_SAMPLE_DEPT_ITEMS: string[] = [
  'الخلايا الضوئية بحالة جيدة — Photo-cells in good condition',
  'معدات السلامة اليدوية متوفرة — Manual safety equipment available',
  'وجود حواجز حماية جانبية وخلفية — Side and rear protection barriers in place',
  'جميع الطلمبات في الوضع الطبيعي — All pumps in normal position',
  'جميع لوحات الإنذار في الوضع الطبيعي — All alarm panels in normal state',
  'جميع السلالم سليمة وليس بها عيوب — All ladders sound and free of defects',
]

/**
 * Form F-HSE-06-17, check of the lifting wires: its ten items, each on the type
 * it speaks of, then what a wire was checked for before and the form leaves out.
 */
const WIRE_COMMON = {
  data: { text: 'البيانات التي توضح حمولة الواير موجودة — The data showing the load of the wire is present' },
  load: {
    text: 'حمل الطرد يتناسب مع حمولة الواير قبل رفعه — The load of the package suits the wire before lifting',
  },
  grease: { text: 'لا توجد شحوم أو زيوت على الواير — No grease or oil on the wire' },
  tag: { text: 'بطاقة التعريف مقروءة وكود اللون موجود — ID tag legible and colour code present' },
} satisfies Record<string, CheckTemplate>

const WIRE_STEEL_ITEMS: CheckTemplate[] = [
  WIRE_COMMON.data,
  { text: 'لا يوجد قطع لـ 3 أسلاك في الجدلة الواحدة — No 3 broken wires in one strand' },
  { text: 'لا يوجد قطع لـ 6 أسلاك في اللفة الواحدة — No 6 broken wires in one lay' },
  { text: 'الواير غير معرض للالتواء — The wire is not bent or kinked' },
  WIRE_COMMON.load,
  WIRE_COMMON.grease,
  { text: 'معامل الأمان للواير الصلب 1 : 5 — Safety factor of the steel wire is 5 : 1' },
  { text: 'لا يوجد انضغاط أو تشوه أو تفكك في الجدائل — No crushing, birdcaging or loose strands' },
  { text: 'لا يوجد صدأ أو تآكل — No rust or corrosion' },
  { text: 'العروة والجلبة (Ferrule) سليمة — Eyes and ferrules intact' },
  WIRE_COMMON.tag,
]

const WIRE_FABRIC_ITEMS: CheckTemplate[] = [
  WIRE_COMMON.data,
  WIRE_COMMON.load,
  WIRE_COMMON.grease,
  { text: 'لا يوجد قطع في الواير القماش — No cuts in the web sling' },
  { text: 'معامل الأمان للواير القماش 1 : 7 — Safety factor of the web sling is 7 : 1' },
  {
    text: 'بيانات الواير القماش موجودة مع مسئول الونش العلوي — The data of the web sling is with the person responsible for the overhead crane',
  },
  { text: 'لا يوجد تمزق أو احتكاك — No tears or abrasion' },
  { text: 'الخياطة سليمة — Stitching intact' },
  { text: 'لا يوجد تلف حراري أو كيميائي — No heat or chemical damage' },
  { text: 'لا يوجد عقد أو التواء — No knots or twists' },
  WIRE_COMMON.tag,
]

const WIRE_CHECKLISTS: Record<WireType, CheckTemplate[]> = {
  Steel: WIRE_STEEL_ITEMS,
  Fabric: WIRE_FABRIC_ITEMS,
}

/**
 * Form F-HSE-07-11, the weekly round of the first-aid boxes: what a box holds, an
 * expiry date for each thing that has one. The form of F2 has one ointment more.
 * It names no quantities, so none is asked for.
 */
const firstAidItems = (bruiseOintment: boolean): CheckTemplate[] => [
  { text: 'الصندوق نظيف وسليم ومقفول — Box clean, undamaged and closed' },
  { text: 'الصندوق في مكانه وسهل الوصول إليه وعليه علامة — Box in place, accessible and signed' },
  { text: 'بيتادين — Betadine', kind: 'date' },
  { text: 'مرهم حروق — Burn ointment', kind: 'date' },
  ...(bruiseOintment ? [{ text: 'مرهم كدمات — Bruise ointment', kind: 'date' as const }] : []),
  { text: 'قطرة للعين — Eye drops', kind: 'date' },
  { text: 'شاش — Gauze' },
  { text: 'قطن — Cotton' },
  { text: 'لاصق طبي — Medical tape' },
  { text: 'جوانتي لاتكس — Latex gloves' },
  { text: 'صندوق المخلفات الطبية — Medical waste box' },
  { text: 'نواقص تانية — Other shortages', kind: 'text' },
]
const FIRST_AID_F2 = firstAidItems(true)

const plain = (items: string[]): CheckTemplate[] => items.map((text) => ({ text }))

/** Default checklist per category (from the plant's inspection sheets). */
const CATEGORY_CHECKLISTS: Record<EquipmentCategory, CheckTemplate[]> = {
  first_aid: firstAidItems(false),
  wire: WIRE_STEEL_ITEMS,
  // form F-HSE-07-02: its 19 items, then what the round had before and the form
  // leaves out, the readings and the maintenance representative
  pump_room: [
    ...plain([
      'اختبار الطلمبة في حالة التشغيل اليدوي — Pump test, manual start',
      'اختبار الطلمبة في حالة التشغيل الأوتوماتيكي — Pump test, automatic start',
      'ثبات الضغط — Pressure is steady',
      'درجة حرارة جسم الطلمبة — Temperature of the pump body',
      'فتحات تهوية المحرك — Motor ventilation openings',
      'ثبات كابلات الكهرباء — Electric cables are fixed',
      'ضبط ضغط التشغيل — Operating pressure is set',
      'وسيلة تهوية الغرفة تعمل — Room ventilation works',
      'إضاءة الغرفة ملائمة — Room lighting is suitable',
      'سلامة جميع المحابس — All valves are sound',
      'سلامة جميع صمامات عدم الرجوع — All check valves are sound',
      'المكان خالي من أي عوائق أو مسببات حريق — No obstructions or causes of fire',
      'توصيل الطلمبات بالمولد الكهربي — Pumps are connected to the generator',
      'جميع أغطية خزان المياه محكمة الغلق وبحالة سليمة — All water tank covers are tight and sound',
      'منسوب المياه داخل الخزان كافي ويتم التعويض بصفة دورية — Water level is enough and topped up regularly',
      'العوامة الخاصة بمنسوب المياه تعمل وبحالة جيدة — The water level float works and is in good condition',
      'طلمبات الغاطس كلاهما يعمل بحالة جيدة — Both submersible pumps work well',
      'يوجد حساس دخان داخل غرفة الطلمبات — There is a smoke detector in the pump room',
      'توجد طفايات حريق بغرفة الطلمبات — There are fire extinguishers in the pump room',
      'طلمبة الديزل سليمة — Diesel pump in good condition',
      'طلمبة الجوكي سليمة — Jockey pump in good condition',
      'لوحات التحكم على وضع التشغيل الأوتوماتيك — Controllers set to AUTO',
      'المحابس الرئيسية مفتوحة ولا يوجد تسريب — Main valves open, no leaks',
    ]),
    { text: 'ضغط الشبكة — System pressure', kind: 'number', unit: 'bar' },
    { text: 'مستوى خزان المياه — Water tank level', kind: 'number', unit: '%', min: 0, max: 100 },
    { text: 'مستوى السولار — Diesel fuel level', kind: 'number', unit: '%', min: 0, max: 100 },
    { text: 'الأعطال — Faults', kind: 'text' },
    { text: 'ممثل إدارة الصيانة — Maintenance representative', kind: 'text' },
  ],
  extinguisher: plain([
    'ضغط الطفاية — Pressure',
    'الضاغط — Operating Lever',
    'القاذف — Nozzle',
    'البدن — Cylinder Body',
  ]),
  panel: plain([
    'إنذار الحريق — Fire Alarm',
    'حساسات غير نظيفة — Detector Dirty',
    'كواسر إنذار — Alarm Call Points',
    'حالة البطارية جيدة — Battery Condition Good',
  ]),
  hose: plain([
    'الصندوق — Fire Hose Cabinet',
    'الحنفية — Hose Reel Valve',
    'الخرطوم — Fire Hose Reel',
    'اللاواكير — Couplings',
    'الكاوتشات — Rubber Gaskets',
    'القاذف — Nozzle',
  ]),
  department: plain([...BOS_GENERAL_ITEMS, ...BOS_SAMPLE_DEPT_ITEMS]),
  other: [],
}

/** Every list a new unit may start with. */
export const STOCK_CHECKLISTS: CheckTemplate[][] = [
  ...Object.values(CATEGORY_CHECKLISTS),
  ...Object.values(WIRE_CHECKLISTS),
  FIRST_AID_F2,
].filter((l) => l.length > 0)

/** The list a new unit starts with, by its category, its factory and the type of a wire. */
export function startingChecklist(category: EquipmentCategory, factory: string, wireType: WireType) {
  if (category === 'wire') return WIRE_CHECKLISTS[wireType]
  if (category === 'first_aid' && factory === 'F2') return FIRST_AID_F2
  return CATEGORY_CHECKLISTS[category]
}

/**
 * Every permission the app hands out, grouped the way the screens are.
 *
 * The list is deliberately short: each one is enforced by the database, not
 * only by a hidden button. A permission that only hides a tab would be a lie
 * about who can reach the data behind it.
 */
export const PERMISSION_GROUPS = [
  {
    key: 'inspections',
    permissions: [
      'inspections.view',
      'inspections.submit',
      'inspections.edit',
      'equipment.manage',
      'equipment.print_labels',
      'reports.view',
    ],
  },
  {
    key: 'store',
    permissions: [
      'store.view',
      'store.request',
      'store.approve',
      'store.returns',
      'store.stock',
      'store.catalogue',
      'store.employees',
    ],
  },
  { key: 'risk', permissions: ['risk.view', 'risk.edit', 'risk.approve'] },
  { key: 'observations', permissions: ['observations.view', 'observations.edit'] },
  { key: 'permits', permissions: ['permits.view', 'permits.edit'] },
  { key: 'waste', permissions: ['waste.view', 'waste.edit', 'waste.docs'] },
  { key: 'settings', permissions: ['holidays.manage', 'updates.manage'] },
] as const

export type Permission = (typeof PERMISSION_GROUPS)[number]['permissions'][number]

export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap(
  (g) => g.permissions as readonly Permission[],
)

/** Permissions that are pointless without another one — ticking implies these. */
export const PERMISSION_REQUIRES: Partial<Record<Permission, Permission>> = {
  'inspections.submit': 'inspections.view',
  'inspections.edit': 'inspections.view',
  'equipment.manage': 'inspections.view',
  'equipment.print_labels': 'inspections.view',
  'store.request': 'store.view',
  'store.approve': 'store.view',
  'store.returns': 'store.view',
  'store.stock': 'store.view',
  'store.catalogue': 'store.view',
  'store.employees': 'store.view',
  'risk.edit': 'risk.view',
  'risk.approve': 'risk.view',
  'observations.edit': 'observations.view',
  'permits.edit': 'permits.view',
  'waste.edit': 'waste.view',
  'waste.docs': 'waste.view',
}
export type Frequency = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'every_n_days'
export const FREQUENCIES: Frequency[] = ['daily', 'weekly', 'biweekly', 'monthly', 'every_n_days']
export type InspectionMode = 'simple' | 'checklist'
export type AnswerResult = 'ok' | 'not_ok' | 'na'
export type LineStatus = 'issued' | 'returned' | 'damaged' | 'lost'

export type Profile = Tables<'profiles'>
export type EquipmentType = Tables<'equipment_types'>
export type ChecklistItem = Tables<'checklist_items'>
export type Equipment = Tables<'equipment'>
export type EquipmentChecklistItem = Tables<'equipment_checklist_items'>
export type Inspection = Tables<'inspections'>
export type InspectionAnswer = Tables<'inspection_answers'>
export type Employee = Tables<'employees'>
export type PpeItem = Tables<'ppe_items'>
export type PpeVariant = Tables<'ppe_variants'>
export type PpeIssue = Tables<'ppe_issues'>
export type PpeIssueLine = Tables<'ppe_issue_lines'>
export type StockMovement = Tables<'stock_movements'>
export type Holiday = Tables<'holidays'>
export type AppUpdate = Tables<'app_updates'>
export type ProfileMember = Tables<'profile_members'>
export type StockLevel = Tables<'v_stock_levels'>
export type PpeIssueLogRow = Tables<'v_ppe_issue_log'>
export type PpeRequest = Tables<'ppe_requests'>
export type PpeRequestLineRow = Tables<'v_ppe_request_lines'>
export type RiskAssessment = Tables<'risk_assessments'>
export type RiskAssessmentRow = Tables<'risk_assessment_rows'>
export type RiskAssessmentSection = Tables<'risk_assessment_sections'>
export type HseObservation = Tables<'hse_observations'>
export type WorkPermit = Tables<'work_permits'>
export type WasteCompany = Tables<'waste_companies'>

/** Where an issue request has got to. Approved holds stock; done releases it. */
export type RequestStatus = 'pending' | 'approved' | 'done' | 'rejected' | 'cancelled'

/** Answer payload sent to fn_submit_inspection */
export interface AnswerInput {
  checklist_item_id: string
  result: AnswerResult
  note?: string
  photo_url?: string
}

/** Per-item answer payload sent to fn_submit_equipment_inspection (checklist mode) */
export interface EquipmentAnswerInput {
  equipment_checklist_item_id: string
  item_text_snapshot: string
  result: AnswerResult
  /** readings only: the number, date (YYYY-MM-DD) or text; the server sets the result */
  value?: string
  note?: string
  photo_url?: string
}

/** Line payload sent to fn_create_ppe_request */
export interface IssueLineInput {
  ppe_variant_id: string
  qty: number
}

export type DueStatus = 'overdue' | 'due_today' | 'due_soon' | 'ok'

/** Equipment due status relative to today's date in Asia/Riyadh. */
export function dueStatus(nextDueDate: string, today: string): DueStatus {
  if (nextDueDate < today) return 'overdue'
  if (nextDueDate === today) return 'due_today'
  const due = new Date(nextDueDate + 'T00:00:00Z').getTime()
  const now = new Date(today + 'T00:00:00Z').getTime()
  const days = Math.round((due - now) / 86_400_000)
  return days <= 3 ? 'due_soon' : 'ok'
}

/**
 * How a unit's schedule reads in one line: the frequency plus whatever anchor
 * it hangs on — the weekday, the days of the month, or the interval.
 */
export function scheduleSummary(
  eq: Pick<Equipment, 'frequency' | 'schedule_weekday' | 'schedule_monthdays' | 'interval_days'>,
  labels: { frequency: Record<string, string>; weekdays: readonly string[] },
): string {
  const base = labels.frequency[eq.frequency] ?? eq.frequency
  if (eq.frequency === 'every_n_days') {
    return eq.interval_days ? `Every ${eq.interval_days} days` : base
  }
  if (eq.frequency === 'weekly' || eq.frequency === 'biweekly') {
    return eq.schedule_weekday != null ? `${base} — ${labels.weekdays[eq.schedule_weekday]}` : base
  }
  if (eq.frequency === 'monthly' && eq.schedule_monthdays?.length) {
    const days = [...eq.schedule_monthdays].sort((a, b) => a - b)
    return `${base} — ${days.length > 1 ? 'days' : 'day'} ${days.join(', ')}`
  }
  return base
}

/** The five factories — equipment location is always one of these. */
export const FACTORIES = ['F1', 'F2', 'F2 EXT', 'F3', 'F4'] as const
export type Factory = (typeof FACTORIES)[number]

/** Where the app lives. It is printed on the gates: keep this address alive if the app ever moves. */
const APP_ADDRESS = 'https://linkmisr-safety.vercel.app'

/** The code on a factory's gate: fixed, so a label printed once stays right. */
export function gateCode(factory: Factory): string {
  return 'GATE-' + factory.replace(' ', '-')
}

/**
 * What the label holds: the page's full address, so any phone's camera opens it
 * too. Always the app's own, wherever the sheet is printed from.
 */
export function gateUrl(factory: Factory): string {
  return `${APP_ADDRESS}/gate/${gateCode(factory)}`
}

/** Takes the code alone or the address on the label. */
export function factoryOfGate(code: string): Factory | null {
  const c = code.trim().replace(/^https?:\/\/[^/]+\/gate\//i, '').replace(/[/?#].*$/, '').toUpperCase()
  return FACTORIES.find((f) => gateCode(f) === c) ?? null
}

/** Generates an equipment QR value like EQ-4F7A9C2E. */
export function generateQrCode(): string {
  const bytes = new Uint8Array(4)
  crypto.getRandomValues(bytes)
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `EQ-${hex.toUpperCase()}`
}

/**
 * The 5x5 matrix. Likelihood x severity gives a rating from 1 to 25, and the
 * band that rating falls in decides what has to happen next — which is the only
 * reason anyone scores a hazard in the first place.
 */
export const RISK_LIKELIHOOD = ['Rarely', 'Unlikely', 'Possible', 'Likely', 'Almost Certain'] as const
export const RISK_SEVERITY = ['No Injury', 'Minor', 'Moderate', 'Major', 'Catastrophic'] as const

export type RiskBand = 'low' | 'medium' | 'high' | 'extreme'

/** The band a rating falls in. The cut-offs follow the company's matrix. */
export function riskBand(rating: number): RiskBand {
  if (rating <= 4) return 'low'
  if (rating <= 9) return 'medium'
  if (rating <= 15) return 'high'
  return 'extreme'
}

/** Tailwind classes for a rating cell, so the matrix and the register agree. */
export const RISK_BAND_CLASS: Record<RiskBand, string> = {
  low: 'bg-good-tint text-good',
  medium: 'bg-warn-tint text-warn',
  high: 'bg-warn text-surface',
  extreme: 'bg-danger text-surface',
}

/**
 * What a hazard touches, as the company form (F-HSE-01-01) codes it. A hazard
 * can touch more than one.
 */
export const RISK_CATEGORIES = ['S', 'H', 'E', 'L'] as const
export type RiskCategory = (typeof RISK_CATEGORIES)[number]

/** Where a control measure sits in the hierarchy of controls, as the form codes it. */
export const CONTROL_TYPES = ['G', 'H', 'I', 'J', 'K', 'L'] as const
export type ControlType = (typeof CONTROL_TYPES)[number]

/** The risk categories on a row, cleaned and in the form's order. */
export function rowCategories(row: { risk_category?: string[] | null }): RiskCategory[] {
  const set = new Set(row.risk_category ?? [])
  return RISK_CATEGORIES.filter((c) => set.has(c))
}

/** A control type entry ('KH') cleaned to the letters the form knows, in order. */
export function cleanControlType(value: string | null | undefined): string {
  const set = new Set((value ?? '').toUpperCase().split(''))
  return CONTROL_TYPES.filter((c) => set.has(c)).join('')
}

/**
 * The form's own three colours for a rating — green up to 8, yellow 9 to 12,
 * red from 15 — used on the exported sheet so it matches the paper form.
 */
export function formBandColor(rating: number): string {
  if (rating <= 8) return '92D050'
  if (rating <= 12) return 'FFFF00'
  return 'FF0000'
}

/**
 * Whether a main point is switched on. A main point that predates the switch
 * (or a database the migration has not reached yet) counts as on.
 */
export function sectionEnabled(section: { is_enabled?: boolean | null } | null | undefined): boolean {
  return section?.is_enabled !== false
}

/** Whether a single hazard is switched on; one from before the switch counts as on. */
export function rowEnabled(row: { is_enabled?: boolean | null }): boolean {
  return row.is_enabled !== false
}

/**
 * The hazards that count: everything except a switched-off hazard and the
 * hazards under a switched-off main point.
 */
export function activeRows<R extends { section_id: string | null; is_enabled?: boolean | null }>(
  rows: R[],
  sections: { id: string; is_enabled?: boolean | null }[],
): R[] {
  const off = new Set(sections.filter((s) => !sectionEnabled(s)).map((s) => s.id))
  return rows.filter((r) => rowEnabled(r) && (!r.section_id || !off.has(r.section_id)))
}

/**
 * Where an assessment stands. Nothing stores the word: it is read from the
 * dates the database writes at each step, so the two cannot disagree.
 */
export type RiskState = 'draft' | 'sent' | 'returned' | 'approved'
export const RISK_STATES: readonly RiskState[] = ['draft', 'returned', 'sent', 'approved']

export function riskState(
  a: Pick<RiskAssessment, 'approved_at' | 'submitted_at' | 'returned_at'>,
): RiskState {
  if (a.approved_at) return 'approved'
  if (a.submitted_at) return 'sent'
  return a.returned_at ? 'returned' : 'draft'
}

export const RISK_STATE_TONE = {
  draft: 'slate',
  sent: 'amber',
  returned: 'red',
  approved: 'green',
} as const

/** Whether this person wrote any of what is waiting: the database refuses their approval. */
export function wroteRisk(
  a: Pick<RiskAssessment, 'assessed_by' | 'submitted_by' | 'written_by'>,
  personId: string | undefined,
): boolean {
  if (!personId) return false
  return (
    a.assessed_by === personId || a.submitted_by === personId || a.written_by.includes(personId)
  )
}

/* ------------------------------------------------------------------ *
 * HSE observations — the walk-round report (one finding per sheet).
 * ------------------------------------------------------------------ */

export type ObsShift = 'first' | 'second' | 'third'
export const OBS_SHIFTS: readonly ObsShift[] = ['first', 'second', 'third']
export type ObsStatus = 'open' | 'closed'
export type ObsLevel = 'low' | 'medium' | 'high'
export const OBS_LEVELS: readonly ObsLevel[] = ['high', 'medium', 'low']

/** Photos kept per side of the report — the sheet has room for no more. */
export const OBS_MAX_PHOTOS = 4

/**
 * The 3 x 3 matrix the observation is scored on. The database computes the same
 * level as a generated column; this is for the form while it is being filled.
 *   1-2 low · 3-4 medium · 6-9 high
 */
export function obsLevel(likelihood: number, severity: number): ObsLevel {
  const r = likelihood * severity
  if (r >= 6) return 'high'
  if (r >= 3) return 'medium'
  return 'low'
}

/** Tailwind classes for a level, shared by the matrix, badges and lists. */
export const OBS_LEVEL_CLASS: Record<ObsLevel, string> = {
  low: 'bg-good-tint text-good',
  medium: 'bg-warn-tint text-warn',
  high: 'bg-danger-tint text-danger',
}

/** Fill colours for the printed sheet and the Excel file (RRGGBB). */
export const OBS_LEVEL_HEX: Record<ObsLevel, string> = {
  low: '92D050',
  medium: 'FFC000',
  high: 'FF4D4D',
}

/** Whether an open observation is past the date it was due to be fixed. */
export function obsOverdue(o: Pick<HseObservation, 'status' | 'due_date'>, today: string): boolean {
  return o.status === 'open' && !!o.due_date && o.due_date < today
}

/** A number reading outside its min / max, the same rule the server applies. */
export function readingOutOfRange(
  raw: string,
  min: number | null | undefined,
  max: number | null | undefined,
): boolean {
  const v = Number(raw.trim().replace(',', '.'))
  if (!raw.trim() || Number.isNaN(v)) return false
  return (min != null && v < min) || (max != null && v > max)
}

/** One answer as stored, short enough for a history line: "Pressure 7.5 bar ✗". */
export function answerLabel(a: { item_text_snapshot: string; value?: string | null }) {
  const name = a.item_text_snapshot.split(' — ')[1] ?? a.item_text_snapshot
  return a.value ? `${name}: ${a.value}` : name
}
