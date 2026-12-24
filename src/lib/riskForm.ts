import type { RiskAssessment, RiskAssessmentRow, RiskAssessmentSection } from './domain'
import { activeRows, cleanControlType, rowCategories, sectionEnabled } from './domain'
import { formatDate as formatMoment } from './format'
import { pickText, type RiskLang } from './riskLang'

/**
 * The register laid out as the company form lays it out, ready for either the
 * printed sheet or the Excel file — both draw from this so they cannot disagree.
 *
 * The form gives every control measure a line of its own (with its type beside
 * it), and stretches the hazard's cells down across those lines. The number and
 * the task stretch further still, across every hazard under the same main point.
 */

export interface FormControl {
  text: string
  type: string
}

export interface FormHazard {
  id: string
  /** the task cell starts on this hazard, and covers this many hazards' lines */
  taskSpanHazards: number
  task: string
  hazard: string
  risk: string
  effect: string
  /** e.g. "S\nL" — one code per line, like the form */
  category: string
  initial: { l: number; s: number; r: number }
  residual: { l: number; s: number; r: number }
  /** at least one, so a hazard with no measures still gets its line */
  controls: FormControl[]
}

export interface FormSection {
  key: string
  no: string
  hazards: FormHazard[]
  /** sheet lines the section covers */
  lines: number
}

export interface FormModel {
  title: string
  projectName: string
  location: string
  date: string
  docNo: string
  /** who wrote it and who approved it, the date on a line of its own; `approved` is empty until then */
  written: string
  approved: string
  sections: FormSection[]
}

function text(lang: RiskLang, en: string | null, ar: string | null): string {
  return pickText(lang, en, ar)
    .map((p) => p.text)
    .join('\n')
}

/** Control measures paired up line by line, each with its type. */
function controlsFor(lang: RiskLang, row: RiskAssessmentRow): FormControl[] {
  const en = row.controls ?? []
  const ar = row.controls_ar ?? []
  const types = row.control_types ?? []
  const n = Math.max(en.length, ar.length)
  const out: FormControl[] = []
  for (let i = 0; i < n; i++) {
    const t = text(lang, en[i] ?? '', ar[i] ?? '')
    if (t) out.push({ text: t, type: cleanControlType(types[i]) })
  }
  return out.length ? out : [{ text: '', type: '' }]
}

export function buildFormModel(
  lang: RiskLang,
  head: RiskAssessment,
  rows: RiskAssessmentRow[],
  sections: RiskAssessmentSection[],
  formatDate: (d: string) => string,
  writers: string,
  approver: string,
): FormModel {
  const signed = (who: string, on: string) => [who, on].filter(Boolean).join('\n')
  // a switched-off main point stays off the sheet, hazards and all
  // and so does a switched-off hazard
  rows = activeRows(rows, sections)
  sections = sections.filter((s) => sectionEnabled(s))
  const known = new Set(sections.map((s) => s.id))
  const groups: { section: RiskAssessmentSection | null; rows: RiskAssessmentRow[] }[] = [
    ...sections.map((section) => ({
      section,
      rows: rows.filter((r) => r.section_id === section.id),
    })),
    {
      section: null,
      rows: rows.filter((r) => !r.section_id || !known.has(r.section_id)),
    },
  ].filter((g) => g.rows.length > 0)

  const out: FormSection[] = groups.map((g, gi) => {
    const sectionTitle = g.section ? text(lang, g.section.title, g.section.title_ar) : ''
    const hazards: FormHazard[] = g.rows.map((r) => ({
      id: r.id,
      taskSpanHazards: 0,
      // a hazard with no task of its own reads under its main point's name
      task: text(lang, r.task, r.task_ar) || sectionTitle,
      hazard: text(lang, r.hazard, r.hazard_ar),
      risk: text(lang, r.risk, r.risk_ar),
      effect: text(lang, r.effect, r.effect_ar),
      category: rowCategories(r).join('\n'),
      initial: { l: r.initial_l, s: r.initial_s, r: r.initial_r ?? r.initial_l * r.initial_s },
      residual: { l: r.residual_l, s: r.residual_s, r: r.residual_r ?? r.residual_l * r.residual_s },
      controls: controlsFor(lang, r),
    }))

    // neighbouring hazards on the same task share one task cell, as on the form
    for (let i = 0; i < hazards.length; ) {
      let j = i + 1
      while (j < hazards.length && hazards[j].task === hazards[i].task) j++
      hazards[i].taskSpanHazards = j - i
      i = j
    }

    return {
      key: g.section?.id ?? 'unfiled',
      no: g.section?.ref_no?.trim() || String(gi + 1),
      hazards,
      lines: hazards.reduce((n, h) => n + h.controls.length, 0),
    }
  })

  return {
    title: text(lang, head.title, head.title_ar).replace(/\n/g, ' — '),
    projectName: head.project_name,
    location: head.location,
    date: formatDate(head.assessed_on),
    docNo: String(head.doc_no),
    written: signed(writers, formatDate(head.assessed_on)),
    approved: head.approved_at ? signed(approver, formatMoment(head.approved_at)) : '',
    sections: out,
  }
}

/** Lines a run of hazards covers, from hazard `from` for `count` hazards. */
export function linesOf(hazards: FormHazard[], from: number, count: number): number {
  let n = 0
  for (let i = from; i < from + count; i++) n += hazards[i].controls.length
  return n
}
