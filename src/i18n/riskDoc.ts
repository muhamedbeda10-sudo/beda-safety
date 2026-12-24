import type { RiskLang } from '../lib/riskLang'
import type { RiskBand } from '../lib/domain'

/**
 * The words printed on the register itself — column heads, the matrix, the
 * signature block. These follow the register's own language switch rather
 * than the app's, because the sheet goes to site and is read by the crew.
 */
const en = {
  task: 'Task / activity',
  hazard: 'Hazard',
  risk: 'Risk',
  effect: 'Effect',
  controls: 'Control measures',
  initial: 'As found',
  residual: 'After controls',
  likelihood: 'Likelihood',
  severity: 'Severity',
  docNo: 'No.',
  assessedOn: 'Assessed on',
  projectName: 'Project / client',
  location: 'Location',
  assessedBy: 'Assessed by',
  approvedBy: 'Approved by',
  name: 'Name',
  date: 'Date',
  noSection: 'Not filed under a main point',
  untitledSection: 'Untitled',
}

type Key = keyof typeof en

const ar: Record<Key, string> = {
  task: 'المهمة / النشاط',
  hazard: 'مصدر الخطر',
  risk: 'الخطر',
  effect: 'التأثير',
  controls: 'إجراءات التحكم',
  initial: 'قبل الإجراءات',
  residual: 'بعد الإجراءات',
  likelihood: 'الاحتمالية',
  severity: 'الشدة',
  docNo: 'رقم',
  assessedOn: 'تاريخ التقييم',
  projectName: 'المشروع / العميل',
  location: 'الموقع',
  assessedBy: 'أعدّه',
  approvedBy: 'اعتمده',
  name: 'الاسم',
  date: 'التاريخ',
  noSection: 'غير مدرج تحت بند رئيسي',
  untitledSection: 'بدون عنوان',
}

/** A label in the register's language; both, separated, when mixed. */
export function docLabel(lang: RiskLang, key: Key, sep = ' / '): string {
  if (lang === 'en') return en[key]
  if (lang === 'ar') return ar[key]
  return `${en[key]}${sep}${ar[key]}`
}

/** Both halves, for places that stack them instead of joining them. */
export function docLabelParts(lang: RiskLang, key: Key): string[] {
  if (lang === 'en') return [en[key]]
  if (lang === 'ar') return [ar[key]]
  return [en[key], ar[key]]
}

export const RISK_LIKELIHOOD_AR = ['نادر', 'غير محتمل', 'ممكن', 'محتمل', 'شبه مؤكد'] as const
export const RISK_SEVERITY_AR = ['لا إصابة', 'طفيفة', 'متوسطة', 'كبيرة', 'كارثية'] as const

export const RISK_BANDS_AR: Record<RiskBand, string> = {
  low: 'منخفض — مراقبة',
  medium: 'متوسط — يلزم إجراءات تحكم',
  high: 'مرتفع — موافقة المشرف',
  extreme: 'شديد — إيقاف العمل',
}

export const RISK_LANG_LABEL: Record<RiskLang, string> = {
  en: 'English',
  ar: 'عربي',
  mix: 'EN + عربي',
}

/* ------------------------------------------------------------------------ */
/* The company form (F-HSE-01-01), for the exported sheet.                   */
/* ------------------------------------------------------------------------ */

const formEn = {
  company: 'LinkMisr International',
  dept: 'HSE Department',
  projectName: 'Project Name:',
  date: 'Date:',
  docNo: 'No.:',
  location: 'Location:',
  no: 'No',
  task: 'Task/Process',
  hazard: 'Hazard',
  risk: 'Risk',
  effect: 'Hazard Effect',
  category: 'Risk Category',
  initial: 'INITIAL RISK ASSESSMENT',
  residual: 'RESIDUAL RISK ASSESSMENT',
  l: 'L*',
  s: 'S*',
  r: 'R=(L*S)',
  controls: 'Control Measures',
  controlType: 'Type of the Risk Control Measure',
  phr: 'Process Hazard Review (PHR)',
  studyTeam: 'Study Team:',
  writtenBy: 'Written by',
  approvedBy: 'Approved by',
  notApproved: 'Not approved yet',
  memberName: 'Name',
  memberTitle: 'Job title',
  memberSign: 'Signature',
  definitions: 'Definitions and Abbreviations:',
  controlTypeHead: 'Type of the Risk Control Measure',
  riskClass: 'R: Risk Class',
  probability: 'P: Probability',
  severityDef: 'S: Severity',
  categoryHead: 'Risk Category',
  severity: 'Severity',
  likelihood: 'Likelihood',
  formCode: 'Form Code',
  issueNo: 'Issue no:',
  issueDate: 'Issue date',
}

type FormKey = keyof typeof formEn

const formAr: Record<FormKey, string> = {
  company: 'LinkMisr International',
  dept: 'إدارة السلامة والصحة المهنية',
  projectName: 'اسم المشروع:',
  date: 'التاريخ:',
  docNo: 'رقم:',
  location: 'الموقع:',
  no: 'م',
  task: 'المهمة / العملية\n(خطوات العمل)',
  hazard: 'تحديد الخطر',
  risk: 'تحديد المخاطر',
  effect: 'تأثير الخطر',
  category: 'فئة المخاطر\n(التصنيف)',
  initial: 'تقييم الخطر المبدئي',
  residual: 'تقييم الخطر المتبقي',
  l: 'الاحتمالية',
  s: 'الشدة',
  r: 'النتيجة',
  controls: 'تحديد وسائل التحكم',
  controlType: 'نوع مقياس التحكم في المخاطر',
  phr: 'مراجعة اخطار العمليات',
  studyTeam: 'أعضاء الفريق:',
  writtenBy: 'أعدّه',
  approvedBy: 'اعتمده',
  notApproved: 'لم يُعتمد بعد',
  memberName: 'الاسم',
  memberTitle: 'المسمى الوظيفي',
  memberSign: 'التوقيع',
  definitions: 'التعريفات والاختصارات:',
  controlTypeHead: 'نوع وسيلة التحكم',
  riskClass: 'R: درجة الخطورة',
  probability: 'P: احتمال الحدوث',
  severityDef: 'S: شدة التأثير',
  categoryHead: 'التصنيف',
  severity: 'الشدة',
  likelihood: 'الاحتمالية',
  formCode: 'كود النموذج',
  issueNo: 'رقم الإصدار:',
  issueDate: 'تاريخ الإصدار',
}

/**
 * A form label. The Arabic form carries the English under every Arabic head,
 * so Arabic and mixed both come out bilingual — Arabic first on the Arabic
 * sheet, English first on the mixed one.
 */
export function formLabel(lang: RiskLang, key: FormKey): string {
  if (lang === 'en' || formEn[key] === formAr[key]) return formEn[key]
  if (lang === 'ar') return `${formAr[key]}\n${formEn[key]}`
  return `${formEn[key]}\n${formAr[key]}`
}

/** A label in one language only, for the tight cells of the matrix block. */
export function formLabelOne(lang: RiskLang, key: FormKey): string {
  return lang === 'ar' ? formAr[key] : formEn[key]
}

export const FORM_CODE = 'F-HSE-01-01'
export const FORM_ISSUE_NO = '2'
export const FORM_ISSUE_DATE = '25/5/2025'

export const RISK_CATEGORY_LABEL: Record<string, { en: string; ar: string }> = {
  S: { en: 'Safety', ar: 'يؤثر على السلامة' },
  H: { en: 'Health', ar: 'يؤثر على الصحة' },
  E: { en: 'Environment', ar: 'يؤثر على البيئة' },
  L: { en: 'Legal requirements', ar: 'متطلبات قانونية' },
}

export const CONTROL_TYPE_LABEL: Record<string, { en: string; ar: string }> = {
  G: { en: 'Elimination', ar: 'إلغاء' },
  H: { en: 'Substitution', ar: 'استبدال' },
  I: { en: 'Isolation', ar: 'عزل' },
  J: { en: 'Engineering control', ar: 'تحكم هندسي' },
  K: { en: 'Administrative control', ar: 'تحكم إداري' },
  L: { en: 'PPE', ar: 'مهمات وقاية شخصية' },
}

/** The matrix heads exactly as the paper form words them. */
export const FORM_LIKELIHOOD_AR = [
  'نادر حدوثه',
  'غير محتمل حدوثه',
  'ممكن أن يحدث',
  'محتمل حدوثه',
  'شبه مؤكد حدوثه',
] as const
export const FORM_SEVERITY_AR = [
  'إصابة خفيفة',
  'إصابات طفيفة / غير خطرة',
  'إصابة متوسطة / إصابات خطرة',
  'إصابة كبيرة / العجز',
  'كارثية / وفاة',
] as const

/** One definition line: "G : Elimination", in the sheet's language(s). */
export function defLine(lang: RiskLang, code: string, label: { en: string; ar: string }): string {
  if (lang === 'en') return `${code} : ${label.en}`
  if (lang === 'ar') return `${code} : ${label.ar}`
  return `${code} : ${label.en} / ${label.ar}`
}
