import { supabase } from './supabase'

/** Whether the factory rests on this date: a weekly rest day or a dated holiday. */
export async function fetchIsHoliday(date: string): Promise<boolean> {
  const { data, error } = await supabase.from('holidays').select('kind, weekday, holiday_date')
  if (error) throw error
  // 0 is Sunday, here and in the table; a bare date is read as UTC, so the day cannot slip
  const weekday = new Date(date).getUTCDay()
  return (data ?? []).some((h) =>
    h.kind === 'weekly' ? h.weekday === weekday : h.holiday_date === date,
  )
}
