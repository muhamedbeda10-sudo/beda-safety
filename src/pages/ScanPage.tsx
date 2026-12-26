import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser'
import { supabase } from '../lib/supabase'
import { factoryOfGate, gateCode } from '../lib/domain'
import { formatDateOnly, todayRiyadh } from '../lib/format'
import { fetchIsHoliday } from '../lib/holidays'
import { useAuth } from '../auth/AuthProvider'
import { t } from '../i18n/ar'

/**
 * Resolves a scanned QR value to an active equipment id. Inspections can only
 * be opened from a real scan — there is deliberately no manual entry.
 */
async function resolveEquipment(code: string): Promise<string | null> {
  const trimmed = code.trim()
  if (!trimmed) return null
  const { data } = await supabase
    .from('equipment')
    .select('id')
    .eq('qr_code', trimmed)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle()
  return data?.id ?? null
}

/** What an inspection that just ended leaves for the scanner. */
export interface Afterwards {
  /** a passed unit, whose result is said here and not on a page of its own */
  saved?: { tag_number: string; nextDue: string | null }
  /** the unit just inspected: its code is still in front of the phone */
  last?: string
  /** where the person is standing */
  place?: { location: string; area: string | null }
}

/** What is still due where the last unit stood, the oldest first. */
async function fetchPlaceLeft({ location, area }: NonNullable<Afterwards['place']>, today: string) {
  let q = supabase
    .from('equipment')
    .select('id, name, tag_number, frequency')
    .eq('is_active', true)
    .is('out_of_service_at', null)
    .eq('location', location)
    .lte('next_due_date', today)
    .order('next_due_date')
    .order('tag_number')
  if (area) q = q.eq('area', area)
  const { data, error } = await q
  if (error) throw error
  const holiday = await fetchIsHoliday(today)
  // a day of rest holds back the daily walk only, as on the home page
  return data.filter((u) => !(holiday && u.frequency === 'daily'))
}

export function ScanPage() {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { saved, last, place } = (useLocation().state ?? {}) as Afterwards
  // read by the camera, which is not started again for it
  const lastId = useRef(last)
  lastId.current = last
  const lastSeen = useRef(0)
  const today = todayRiyadh()
  const left = useQuery({
    queryKey: ['place-left', place?.location, place?.area, today],
    queryFn: () => fetchPlaceLeft(place!, today),
    enabled: !!place,
    staleTime: 0,
  })
  const videoRef = useRef<HTMLVideoElement>(null)
  const busyRef = useRef(false)
  const trackRef = useRef<MediaStreamTrack | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [again, setAgain] = useState(false)
  const [cameraFailed, setCameraFailed] = useState(false)
  const [starting, setStarting] = useState(true)
  const [focusRing, setFocusRing] = useState<{ x: number; y: number } | null>(null)

  /** Tap-to-focus: nudge the camera to refocus where the user tapped. */
  async function focusAt(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    const py = e.clientY - rect.top
    setFocusRing({ x: px, y: py })
    setTimeout(() => setFocusRing(null), 700)

    const track = trackRef.current
    if (!track?.getCapabilities) return
    try {
      const caps = track.getCapabilities() as Record<string, unknown>
      const modes = (caps.focusMode as string[] | undefined) ?? []
      const advanced: Record<string, unknown>[] = []
      if (caps.pointsOfInterest) {
        advanced.push({ pointsOfInterest: [{ x: px / rect.width, y: py / rect.height }] })
      }
      if (modes.includes('single-shot')) advanced.push({ focusMode: 'single-shot' })
      if (!advanced.length) return
      await track.applyConstraints({ advanced } as unknown as MediaTrackConstraints)
      if (modes.includes('continuous')) {
        setTimeout(() => {
          void track
            .applyConstraints({ advanced: [{ focusMode: 'continuous' }] } as unknown as MediaTrackConstraints)
            .catch(() => {})
        }, 1400)
      }
    } catch {
      /* focus control not supported on this device */
    }
  }

  useEffect(() => {
    let controls: IScannerControls | null = null
    let cancelled = false
    const reader = new BrowserQRCodeReader()

    function onDecode(result: { getText: () => string } | undefined) {
      if (!result || busyRef.current || cancelled) return
      busyRef.current = true
      // a factory's gate is not a unit: it opens the page of that factory
      const factory = factoryOfGate(result.getText())
      if (factory) {
        controls?.stop()
        navigate(`/gate/${gateCode(factory)}`)
        return
      }
      void resolveEquipment(result.getText()).then((id) => {
        if (cancelled) return
        const seen = lastSeen.current
        if (id && id === lastId.current) lastSeen.current = Date.now()
        if (id && id === lastId.current && (!seen || Date.now() - seen < 4000)) {
          // the phone still looks at the unit that was just saved; pointed away and
          // back at it, it opens, for a check after a repair
          setError(null)
          setAgain(true)
          setTimeout(() => {
            busyRef.current = false
          }, 1500)
        } else if (id) {
          controls?.stop()
          navigate(`/inspect/${id}`, { state: { viaScan: true } })
        } else {
          setAgain(false)
          setError(t.scan.notFound)
          // let the inspector re-aim without reloading the page
          setTimeout(() => {
            busyRef.current = false
          }, 1500)
        }
      })
    }

    async function start() {
      if (!videoRef.current) return
      try {
        // Ask for the rear camera, continuous auto-focus and a high resolution
        // right at stream creation — devices honour focus best this way, and the
        // extra resolution lets the QR decode across a wider distance range.
        const videoConstraints = {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          advanced: [{ focusMode: 'continuous' }],
        } as unknown as MediaTrackConstraints

        // prefer the rich constraints; fall back to the default device
        try {
          controls = await reader.decodeFromConstraints(
            { video: videoConstraints },
            videoRef.current,
            onDecode,
          )
        } catch {
          controls = await reader.decodeFromVideoDevice(undefined, videoRef.current, onDecode)
        }
        if (!cancelled) {
          setStarting(false)
          // enable continuous auto-focus when the device supports it
          const stream = videoRef.current.srcObject as MediaStream | null
          const track = stream?.getVideoTracks?.()[0] ?? null
          trackRef.current = track
          try {
            const caps = track?.getCapabilities?.() as Record<string, unknown> | undefined
            const modes = (caps?.focusMode as string[] | undefined) ?? []
            if (track && modes.includes('continuous')) {
              await track.applyConstraints({
                advanced: [{ focusMode: 'continuous' }],
              } as unknown as MediaTrackConstraints)
            }
          } catch {
            /* focus control not supported */
          }
        }
      } catch {
        if (!cancelled) {
          setCameraFailed(true)
          setStarting(false)
        }
      }
    }

    void start()
    return () => {
      cancelled = true
      controls?.stop()
      trackRef.current = null
    }
  }, [navigate])

  return (
    <div className="flex h-dvh flex-col bg-black">
      <div className="relative flex-1" onClick={focusAt}>
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="absolute inset-0 h-full w-full object-cover"
        />
        {/* aiming frame */}
        {!cameraFailed && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-56 w-56 rounded-2xl border-4 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
          </div>
        )}
        {/* tap-to-focus ring */}
        {focusRing && (
          <span
            className="pointer-events-none absolute z-20 h-16 w-16 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border-2 border-white/90"
            style={{ left: focusRing.x, top: focusRing.y }}
          />
        )}
        <div className="absolute inset-x-0 top-0 space-y-2 p-3 text-center">
          {saved && (
            <div
              role="status"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-3 rounded-2xl bg-good px-4 py-3 text-start text-surface"
            >
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {t.scan.savedOk}: <bdi>{saved.tag_number}</bdi> {t.scan.isOk}
                </p>
                {saved.nextDue && (
                  <p className="text-sm">
                    {t.inspection.nextDue} {formatDateOnly(saved.nextDue)}
                  </p>
                )}
              </div>
              {(can('inspections.view') || can('reports.view')) && (
                <Link
                  to={`/equipment/${last}`}
                  className="flex min-h-11 items-center rounded-xl border border-surface/70 px-3 text-sm font-bold"
                >
                  {t.scan.openUnit}
                </Link>
              )}
            </div>
          )}
          <p className="inline-block rounded-full bg-black/60 px-4 py-1.5 text-sm font-bold text-white">
            {starting ? t.scan.starting : cameraFailed ? t.scan.cameraError : again ? t.scan.justSaved : t.scan.hint}
          </p>
          {!starting && !cameraFailed && (
            <p className="text-xs font-semibold text-white/80">{t.scan.tapToFocus}</p>
          )}
        </div>
        {/* above the phone's menu, which stands over the picture */}
        <div className="absolute inset-x-3 bottom-[calc(70px+env(safe-area-inset-bottom))] space-y-2 md:bottom-4">
          {error && (
            <div role="alert" className="rounded-xl bg-danger p-3 text-center font-bold text-surface">
              {error}
            </div>
          )}
          {place && left.data && (
            <div role="status" className="rounded-2xl bg-black/75 px-4 py-3 text-white">
              <p className="font-bold">
                {left.data.length > 0 ? `${left.data.length} ${t.scan.leftIn}` : t.scan.noneLeft}{' '}
                <bdi>{[place.location, place.area].filter(Boolean).join(', ')}</bdi>
              </p>
              {left.data[0] && (
                <p className="text-sm text-white/85">
                  {t.scan.next}: <bdi>{left.data[0].tag_number}</bdi>, <bdi>{left.data[0].name}</bdi>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
