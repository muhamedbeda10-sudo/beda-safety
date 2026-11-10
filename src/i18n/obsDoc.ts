/**
 * Labels on the printed / exported HSE OBSERVATION sheet. The paper form is
 * bilingual on every label (Arabic beside English), so the export is too —
 * independent of the language the app itself is shown in.
 */
export const OBS_DOC = {
  title: 'HSE OBSERVATION REPORT',
  titleAr: 'تقرير ملاحظة السلامة والصحة المهنية',
  dept: 'HSE Department — إدارة السلامة',
  formCode: 'Report number — رقم التقرير',
  shift: 'Shift\nالوردية',
  date: 'Date\nالتاريخ',
  factory: 'Factory\nاسم المصنع',
  reportNo: 'Report number\nرقم التقرير',
  before: 'Before corrective action\nالصورة قبل الإجراء التصحيحي',
  after: 'After corrective action\nالصورة بعد الإجراء التصحيحي',
  location: 'Location\nالمكان',
  status: 'Status\nالحالة',
  closed: 'Closed مغلقة',
  open: 'Open مفتوحة',
  risk: 'Risk ratio\nمعدل الخطورة',
  description: 'Description\nالوصف',
  immediate: 'Immediate action\nالإجراء الفوري',
  corrective: 'Corrective action\nالإجراء التصحيحي',
  responsible: 'Responsible\nالمسؤول عن التنفيذ',
  dueDate: 'Due — موعد التنفيذ',
  distribution: 'Distribution list\nقائمة التوزيع',
  observer: 'Observed by\nبواسطة',
  noPhoto: 'No photo — لا توجد صورة',
  levels: { high: 'High عالي', medium: 'Medium متوسط', low: 'Low منخفض' } as Record<string, string>,
  levelRange: {
    high: '6–9 act now, isolate the area — إجراء فوري وعزل المنطقة',
    medium: '3–4 plan the fix with a due date — خطة تصحيح بموعد',
    low: '1–2 monitor — متابعة',
  } as Record<string, string>,
  likelihoods: ['Unlikely\nغير محتمل', 'Possible\nمحتمل', 'Likely\nمرجح'],
  severities: ['Minor\nبسيطة', 'Serious\nمتوسطة', 'Major\nجسيمة'],
  lxs: 'L × S',
  registerTitle: 'HSE OBSERVATIONS REGISTER — سجل ملاحظات السلامة',
}

export const OBS_SHIFT_DOC: Record<string, string> = {
  first: 'First — الأولى',
  second: 'Second — الثانية',
  third: 'Third — الثالثة',
}

/** YYYY-MM-DD as the paper form writes it: 2026/03/15. */
export function obsDate(d: string | null | undefined): string {
  return d ? d.replace(/-/g, '/') : ''
}
