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
      <p className="no-print text-sm text-slate-500">{t.label.printHint}</p>

      <div className="mx-auto w-[105mm] max-w-full rounded-xl border-2 border-slate-900 bg-white p-6 text-center print:rounded-none print:border-4">
        <p className="text-2xl font-extrabold text-slate-900">{data.name}</p>
        <p className="mt-1 font-mono text-3xl font-extrabold tracking-wider text-slate-900" dir="ltr">
          {data.tag_number}
        </p>
        {qrDataUrl && (
          <img src={qrDataUrl} alt={data.qr_code} className="mx-auto mt-4 h-56 w-56" />
        )}
        <p className="mt-2 font-mono text-sm text-slate-600" dir="ltr">
          {data.qr_code}
        </p>
        <p className="mt-1 text-sm font-semibold text-slate-700">
          {t.equipment.factory}: {data.location}
        </p>
      </div>
    </div>
  )
}
