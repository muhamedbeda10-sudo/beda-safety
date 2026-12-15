import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { supabase } from '../lib/supabase'
import { FACTORIES } from '../lib/domain'
import { Spinner, ErrorBox, EmptyState, PageHeader, inputCls, btnPrimary, btnSecondary } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

type Unit = {
  id: string
  name: string
  tag_number: string
  qr_code: string
  location: string
  area: string | null
  category: string | null
}

async function fetchUnits(): Promise<Unit[]> {
  const { data, error } = await supabase
    .from('equipment')
    .select('id, name, tag_number, qr_code, location, area, category')
    .eq('is_active', true)
    .order('location')
    .order('tag_number')
  if (error) throw error
  return (data ?? []) as Unit[]
}

/** Sizes that suit common sticker sheets; the QR stays big enough to scan from a phone. */
const SIZES = {
  small: { cols: 'grid-cols-5', qr: 'w-[30mm]' },
  large: { cols: 'grid-cols-3', qr: 'w-[48mm]' },
} as const
type Size = keyof typeof SIZES

/**
 * Every active unit's QR code on one printable sheet, with its tag number and
 * place under it — for re-labelling a whole factory in one go instead of one
 * sticker at a time.
 */
export function QrSheetPage() {
  const [factory, setFactory] = useState('')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [size, setSize] = useState<Size>('small')
  const [svgs, setSvgs] = useState<Record<string, string>>({})

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['equipment-qr-sheet'],
    queryFn: fetchUnits,
  })

  const filtered = useMemo(() => {
    if (!data) return []
    const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return data.filter((u) => {
      if (factory && u.location !== factory) return false
      if (category && (u.category ?? 'other') !== category) return false
      if (terms.length) {
        const hay = [u.tag_number, u.name, u.area, u.location].join(' ').toLowerCase()
        if (!terms.every((w) => hay.includes(w))) return false
      }
      return true
    })
  }, [data, factory, category, search])

  // SVG prints sharp at any sticker size; codes are made once and kept.
  useEffect(() => {
    if (!data) return
    let cancelled = false
    const missing = data.filter((u) => !svgs[u.qr_code])
    if (missing.length === 0) return
    void Promise.all(
      missing.map(async (u) => [u.qr_code, await QRCode.toString(u.qr_code, { type: 'svg', margin: 1 })] as const),
    ).then((pairs) => {
      if (cancelled) return
      setSvgs((prev) => {
        const next = { ...prev }
        for (const [code, svg] of pairs) next[code] = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
        return next
      })
    })
    return () => {
      cancelled = true
    }
  }, [data, svgs])

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const categories = Array.from(new Set(data.map((u) => u.category ?? 'other')))
  const layout = SIZES[size]

  return (
    <div className="space-y-4">
      <div className="no-print space-y-4">
        <PageHeader
          title={t.qrSheet.title}
          subtitle={
            filtered.length === data.length
              ? `${data.length} ${t.equipment.units}`
              : `${filtered.length} ${t.common.of} ${data.length}`
          }
          action={
            <div className="flex gap-2">
              <button type="button" className={btnSecondary} onClick={() => window.history.back()}>
                {t.common.back}
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={filtered.length === 0}
                onClick={() => window.print()}
              >
                {t.common.print}
              </button>
            </div>
          }
        />
        <div className="grid gap-2.5 sm:grid-cols-4">
          <input
            type="search"
            className={inputCls}
            placeholder={t.equipment.searchPlaceholder}
            aria-label={t.equipment.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className={inputCls}
            aria-label={t.equipment.factory}
            value={factory}
            onChange={(e) => setFactory(e.target.value)}
          >
            <option value="">{t.equipment.factory}: {t.common.all}</option>
            {FACTORIES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <select
            className={inputCls}
            aria-label={t.equipment.category}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">{t.equipment.category}: {t.common.all}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {t.equipment.categories[c] ?? c}
              </option>
            ))}
          </select>
          <select
            className={inputCls}
            aria-label={t.qrSheet.size}
            value={size}
            onChange={(e) => setSize(e.target.value as Size)}
          >
            <option value="small">{t.qrSheet.small}</option>
            <option value="large">{t.qrSheet.large}</option>
          </select>
        </div>
        <p className="text-sm text-mute">{t.qrSheet.hint}</p>
      </div>

      {filtered.length === 0 ? (
        <EmptyState message={t.equipment.noMatches} />
      ) : (
        <div className={`grid ${layout.cols} gap-2 bg-white p-2 text-slate-900 print:gap-1 print:p-0`} dir="ltr">
          {filtered.map((u) => (
            <div
              key={u.id}
              className="flex break-inside-avoid flex-col items-center rounded-lg border border-slate-300 p-1.5 text-center"
            >
              {svgs[u.qr_code] ? (
                <img src={svgs[u.qr_code]} alt={u.qr_code} className={`${layout.qr} aspect-square max-w-full`} />
              ) : (
                <span className={`${layout.qr} aspect-square max-w-full animate-pulse rounded bg-slate-100`} />
              )}
              <p className="mt-1 font-mono text-[11px] font-extrabold leading-tight">{u.tag_number}</p>
              <p className="w-full truncate text-[9px] leading-tight text-slate-600" dir="auto">
                {[u.location, u.area].filter(Boolean).join(' · ')}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
