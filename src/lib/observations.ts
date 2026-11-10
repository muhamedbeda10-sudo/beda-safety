import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { compressImage } from './photos'
import type { HseObservation } from './domain'

/**
 * Observation photos live in a private bucket. The row stores object paths;
 * anything that shows or exports a photo asks for short-lived signed URLs.
 */
export const OBS_BUCKET = 'observation-photos'
const SIGNED_TTL = 60 * 60 // seconds

/** Whether a Supabase error means the observations table is not there yet. */
export function isMissingTable(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { code?: string; message?: string }
  return (
    e.code === 'PGRST205' ||
    e.code === '42P01' ||
    /hse_observations/.test(e.message ?? '') && /does not exist|schema cache/i.test(e.message ?? '')
  )
}

export async function fetchObservation(id: string): Promise<HseObservation | null> {
  const { data, error } = await supabase.from('hse_observations').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data as HseObservation | null
}

/** Compresses and uploads one photo; returns its storage path. */
export async function uploadObservationPhoto(file: File): Promise<string> {
  const blob = await compressImage(file)
  const now = new Date()
  const path = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(OBS_BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
  })
  if (error) throw error
  return path
}

/** Best-effort removal; an orphaned file is harmless, a failed save is not. */
export async function removeObservationPhotos(paths: string[]): Promise<void> {
  if (!paths.length) return
  try {
    await supabase.storage.from(OBS_BUCKET).remove(paths)
  } catch {
    /* ignore */
  }
}

/** path -> signed URL, for every path asked for (missing ones are left out). */
export async function signPhotos(paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))]
  if (!unique.length) return {}
  const { data, error } = await supabase.storage.from(OBS_BUCKET).createSignedUrls(unique, SIGNED_TTL)
  if (error) throw error
  const out: Record<string, string> = {}
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl
  return out
}

export function useSignedPhotos(paths: string[]) {
  const key = [...paths].sort().join('|')
  return useQuery({
    queryKey: ['obs-photos', key],
    queryFn: () => signPhotos(paths),
    enabled: paths.length > 0,
    staleTime: (SIGNED_TTL - 300) * 1000,
  })
}

/** A photo as a data URL plus its pixel size, for embedding in exports. */
export interface EmbeddedPhoto {
  base64: string
  width: number
  height: number
}

export async function loadPhotoForExport(url: string): Promise<EmbeddedPhoto | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    const bitmap = await createImageBitmap(blob)
    const size = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    const base64 = await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => reject(r.error)
      r.readAsDataURL(blob)
    })
    return { base64, ...size }
  } catch {
    return null
  }
}

/** Lines of a multi-line field, trimmed, blanks dropped. */
export function linesOf(text: string | null | undefined): string[] {
  return (text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}
