import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { supabase } from '../lib/supabase'
import { Spinner, ErrorBox, btnPrimary, btnSecondary } from '../components/ui'
import { t, dbErrorMessage } from '../i18n/ar'

/**
 * Printable QR label: equipment name + tag number + QR image.
 * Sized for an A6-ish sticker; browsers scale via the print dialog.
 */
export function QrLabelPage() {
  const { id } = useParams<{ id: string }>()
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['equipment-label', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('equipment')
        .select('name, tag_number, qr_code, location')
        .eq('id', id!)
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error(t.scan.notFound)
      return data
    },
    enabled: !!id,
  })

  useEffect(() => {
    if (!data) return
    void QRCode.toDataURL(data.qr_code, { width: 512, margin: 1 }).then(setQrDataUrl)
  }, [data])

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-800">{t.label.title}</h1>
        <div className="flex gap-2">
          <button type="button" className={btnSecondary} onClick={() => window.history.back()}>
            {t.common.back}
          </button>
          <button type="button" className={btnPrimary} onClick={() => window.print()}>
            {t.common.print}
          </button>
        </div>
      </div>
      {/* On-screen reference only — never printed, so the sticker stays clean. */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-3 text-center">
        <p className="text-lg font-extrabold text-slate-800">{data.name}</p>
        <p className="font-mono text-sm font-bold text-teal-700" dir="ltr">
          {data.tag_number} · {data.location}
        </p>
      </div>
      <p className="no-print text-sm text-slate-500">{t.label.printHint}</p>

      {/* Printed sticker: the barcode only, no other details. */}
      <div className="mx-auto flex w-[105mm] max-w-full items-center justify-center rounded-xl border-2 border-slate-900 bg-white p-6 print:rounded-none print:border-0">
        {qrDataUrl && <img src={qrDataUrl} alt={data.qr_code} className="h-64 w-64" />}
      </div>
    </div>
  )
}
