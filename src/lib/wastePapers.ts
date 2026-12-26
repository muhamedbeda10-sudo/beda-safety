import { supabase } from './supabase'
import { datePlusDays } from './format'

/**
 * The papers of the waste companies: contracts, licences and tax papers. They
 * hold prices, so only who manages the companies reads them, and each file opens
 * by a link that works for a few minutes.
 */

const BUCKET = 'waste-papers'
const LINK_SECONDS = 300
export const MAX_PAPER_BYTES = 20 * 1024 * 1024
export const PAPER_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
}

const PAPER_COLUMNS =
  '*, company:waste_companies!waste_papers_company_id_fkey(name), other:waste_companies!waste_papers_other_company_id_fkey(name), versions:waste_paper_versions(*)' as const

export async function fetchPapers() {
  const { data, error } = await supabase.from('waste_papers').select(PAPER_COLUMNS).order('title').order('id')
  if (error) throw error
  // the newest file first
  return data.map((p) => ({ ...p, versions: [...p.versions].sort((a, b) => b.version_no - a.version_no) }))
}
export type WastePaper = Awaited<ReturnType<typeof fetchPapers>>[number]

export const PAPER_STATES = ['ended', 'soon', 'valid', 'open', 'stopped'] as const
export type PaperState = (typeof PAPER_STATES)[number]

/** Its last day still counts; the warning starts 30 days before it. */
export function paperState(p: { expires_on: string | null; is_active: boolean }, today: string): PaperState {
  if (!p.is_active) return 'stopped'
  if (!p.expires_on) return 'open'
  if (p.expires_on < today) return 'ended'
  return p.expires_on <= datePlusDays(today, 30) ? 'soon' : 'valid'
}

/** The kind of the file; some computers do not name it, then its extension does. */
export function paperType(file: File): string | null {
  if (file.type) return file.type in PAPER_TYPES ? file.type : null
  const ext = file.name.split('.').pop()?.toLowerCase().replace('jpeg', 'jpg')
  return Object.keys(PAPER_TYPES).find((k) => PAPER_TYPES[k] === ext) ?? null
}

export async function uploadPaper(file: File): Promise<string> {
  const type = paperType(file)
  if (!type) throw new Error('INVALID_INPUT: not a paper')
  const path = `${new Date().getUTCFullYear()}/${crypto.randomUUID()}.${PAPER_TYPES[type]}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, new Blob([file], { type }), { contentType: type })
  if (error) throw error
  return path
}

export async function paperLink(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls([path], LINK_SECONDS)
  if (error) throw error
  const url = data[0]?.signedUrl
  if (!url) throw new Error(data[0]?.error ?? 'NOT_FOUND: file missing')
  return url
}
