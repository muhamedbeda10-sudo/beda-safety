import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser'
import { supabase } from '../lib/supabase'
import { inputCls, btnPrimary } from '../components/ui'
import { t } from '../i18n/ar'

/**
 * Resolves a scanned/typed code to an active equipment id.
 * Accepts either the QR value or the human-readable tag number.
 */
async function resolveEquipment(code: string): Promise<string | null> {
  const trimmed = code.trim()
  if (!trimmed) return null
  const { data } = await supabase
    .from('equipment')
    .select('id')
    .or(`qr_code.eq.${trimmed},tag_number.eq.${trimmed}`)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle()
  return data?.id ?? null
}

export function ScanPage() {
  const navigate = useNavigate()
  const videoRef = useRef<HTMLVideoElement>(null)
  const busyRef = useRef(false)
  const trackRef = useRef<MediaStreamTrack | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cameraFailed, setCameraFailed] = useState(false)
  const [starting, setStarting] = useState(true)
  const [manualCode, setManualCode] = useState('')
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
      void resolveEquipment(result.getText()).then((id) => {
        if (cancelled) return
        if (id) {
          controls?.stop()
          navigate(`/inspect/${id}`)
        } else {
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

  async function onManualSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const id = await resolveEquipment(manualCode)
    if (id) navigate(`/inspect/${id}`)
    else setError(t.scan.notFound)
  }

  return (
    <div className="flex h-dvh flex-col bg-slate-950">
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
        <div className="absolute inset-x-0 top-0 space-y-1 p-4 text-center">
          <p className="inline-block rounded-full bg-black/60 px-4 py-1.5 text-sm font-bold text-white">
            {starting ? t.scan.starting : cameraFailed ? t.scan.cameraError : t.scan.hint}
          </p>
          {!starting && !cameraFailed && (
            <p className="text-xs font-semibold text-white/80">{t.scan.tapToFocus}</p>
          )}
        </div>
        {error && (
          <div className="absolute inset-x-4 bottom-4 rounded-xl bg-red-600/95 p-3 text-center font-bold text-white">
            {error}
          </div>
        )}
      </div>

      <div className="bg-white p-4 pb-24">
        <p className="mb-2 text-sm font-bold text-slate-600">{t.scan.manualEntry}</p>
        <form onSubmit={onManualSubmit} className="flex gap-2">
          <input
            dir="ltr"
            className={inputCls}
            placeholder={t.scan.manualPlaceholder}
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
          />
          <button type="submit" className={btnPrimary}>
            {t.scan.go}
          </button>
        </form>
      </div>
    </div>
  )
}
