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
