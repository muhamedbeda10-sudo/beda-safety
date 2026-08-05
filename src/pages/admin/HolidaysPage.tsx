import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Holiday } from '../../lib/domain'
import { formatDateOnly, todayRiyadh } from '../../lib/format'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  SectionTitle,
  EmptyState,
  Field,
  inputCls,
  btnPrimary,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

async function fetchHolidays(): Promise<Holiday[]> {
  const { data, error } = await supabase.from('holidays').select('*').order('holiday_date')
  if (error) throw error
  return (data ?? []) as Holiday[]
}

/**
 * Admin holiday calendar: weekly rest days (toggle chips) plus specific
 * holiday dates. Daily inspections skip these days server-side.
 */
export function HolidaysPage() {
  const queryClient = useQueryClient()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['holidays'],
    queryFn: fetchHolidays,
  })

  const [date, setDate] = useState(todayRiyadh())
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function reload() {
    await queryClient.invalidateQueries({ queryKey: ['holidays'] })
  }

  async function toggleWeekday(dow: number) {
    setErr(null)
    const existing = data?.find((h) => h.kind === 'weekly' && h.weekday === dow)
    const res = existing
      ? await supabase.from('holidays').delete().eq('id', existing.id)
      : await supabase.from('holidays').insert({ kind: 'weekly', weekday: dow })
    if (res.error) setErr(dbErrorMessage(res.error))
    await reload()
  }

  async function addDate(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    const { error: insErr } = await supabase
      .from('holidays')
      .insert({ kind: 'date', holiday_date: date, name: name.trim() })
    setBusy(false)
    if (insErr) {
      setErr(dbErrorMessage(insErr))
      return
    }
    setName('')
    await reload()
  }

  async function removeDate(id: string) {
    setErr(null)
    const { error: delErr } = await supabase.from('holidays').delete().eq('id', id)
    if (delErr) setErr(dbErrorMessage(delErr))
    await reload()
  }

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  const weeklyOff = new Set(
    data.filter((h) => h.kind === 'weekly').map((h) => h.weekday as number),
  )
  const dates = data.filter((h) => h.kind === 'date')

  return (
    <div className="space-y-5">
      <PageHeader title={t.holidays.title} />
      <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">{t.holidays.hint}</p>

      <section>
        <SectionTitle>{t.holidays.weeklyTitle}</SectionTitle>
        <Card>
          <div className="flex flex-wrap gap-2">
            {t.weekdays.map((label, dow) => {
              const active = weeklyOff.has(dow)
              return (
                <button
                  key={dow}
                  type="button"
                  onClick={() => void toggleWeekday(dow)}
                  className={`rounded-full px-4 py-2 text-sm font-bold transition active:scale-[0.97] ${
                    active
                      ? 'bg-teal-700 text-white shadow-soft'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </Card>
      </section>

      <section>
        <SectionTitle>{t.holidays.datesTitle}</SectionTitle>
        <div className="space-y-3">
          <Card>
            <form onSubmit={addDate} className="flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  {t.holidays.dateLabel}
                </span>
                <input
                  type="date"
                  required
                  dir="ltr"
                  className={inputCls}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <div className="min-w-40 flex-1">
                <Field label={t.holidays.nameLabel}>
                  <input
                    className={inputCls}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t.holidays.namePlaceholder}
                  />
                </Field>
              </div>
              <button type="submit" disabled={busy} className={btnPrimary}>
                {busy ? t.common.saving : t.holidays.addDate}
              </button>
            </form>
          </Card>

          {dates.length === 0 ? (
            <EmptyState message={t.holidays.noDates} />
          ) : (
            <Card className="divide-y divide-slate-50 p-0">
              {dates.map((h) => (
                <div key={h.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="font-bold text-slate-800" dir="ltr">
                      {formatDateOnly(h.holiday_date as string)}
                    </p>
                    {h.name && <p className="text-sm text-slate-500">{h.name}</p>}
                  </div>
                  <button
                    type="button"
                    className="text-sm font-bold text-red-600"
                    onClick={() => void removeDate(h.id)}
                  >
                    {t.common.delete}
                  </button>
                </div>
              ))}
            </Card>
          )}
        </div>
      </section>

      {err && <ErrorBox message={err} />}
    </div>
  )
}
