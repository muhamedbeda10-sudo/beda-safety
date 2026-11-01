import { useSyncExternalStore } from 'react'

/**
 * Which language the risk register is read in: English, Arabic, or both side
 * by side. The register holds every field in both languages; this only picks
 * what is shown, never what is stored, so flipping it cannot lose anything.
 *
 * Remembered per device, like the theme: the office laptop prints in both,
 * the site tablet reads in Arabic, and neither should have to ask twice.
 */
export type RiskLang = 'en' | 'ar' | 'mix'

export const RISK_LANGS: readonly RiskLang[] = ['en', 'ar', 'mix']

const KEY = 'linkmisr.riskLang'
const listeners = new Set<() => void>()

function read(): RiskLang {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'en' || v === 'ar' || v === 'mix' ? v : 'mix'
  } catch {
    return 'mix'
  }
}

let current: RiskLang = read()

export function setRiskLang(lang: RiskLang) {
  current = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    /* private mode — it lasts until the tab closes */
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // another tab changed it
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      current = read()
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useRiskLang(): RiskLang {
  return useSyncExternalStore(subscribe, () => current, () => 'mix' as RiskLang)
}

export interface LangText {
  text: string
  ar: boolean
}

/**
 * The parts of a bilingual field to show. A field missing in the chosen
 * language falls back to the other one rather than going blank — an empty
 * hazard cell reads as "no hazard", which is the one thing it must not say.
 */
export function pickText(lang: RiskLang, en: string | null, ar: string | null): LangText[] {
  const e = (en ?? '').trim()
  const a = (ar ?? '').trim()
  if (lang === 'en') return e ? [{ text: e, ar: false }] : a ? [{ text: a, ar: true }] : []
  if (lang === 'ar') return a ? [{ text: a, ar: true }] : e ? [{ text: e, ar: false }] : []
  const out: LangText[] = []
  if (e) out.push({ text: e, ar: false })
  if (a) out.push({ text: a, ar: true })
  return out
}

/** Same rule for the numbered control lists. */
export function pickLists(
  lang: RiskLang,
  en: string[],
  ar: string[],
): { items: string[]; ar: boolean }[] {
  if (lang === 'en') return en.length ? [{ items: en, ar: false }] : ar.length ? [{ items: ar, ar: true }] : []
  if (lang === 'ar') return ar.length ? [{ items: ar, ar: true }] : en.length ? [{ items: en, ar: false }] : []
  const out: { items: string[]; ar: boolean }[] = []
  if (en.length) out.push({ items: en, ar: false })
  if (ar.length) out.push({ items: ar, ar: true })
  return out
}

/** One string for places that hold a single line, such as a page title. */
export function pickOne(lang: RiskLang, en: string | null, ar: string | null): string {
  return pickText(lang === 'mix' ? 'en' : lang, en, ar)[0]?.text ?? ''
}
