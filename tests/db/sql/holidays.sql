-- The two holiday functions and the holiday policies, which 20260805_schedule_anchors_and_holidays.sql
-- names in a comment and does not hold. Run right after it. For the test database only.

create or replace function public.fn_is_holiday(p_day date) returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from public.holidays
                 where kind = 'weekly' and weekday = extract(dow from p_day)::int)
      or exists (select 1 from public.holidays
                 where kind = 'date' and holiday_date = p_day);
$function$;
create or replace function public.fn_next_working_day(p_day date) returns date language plpgsql stable security definer set search_path to 'public' as $function$
declare
  v date := p_day;
  i int := 0;
begin
  while public.fn_is_holiday(v) and i < 14 loop
    v := v + 1;
    i := i + 1;
  end loop;
  return v;
end;
$function$;
alter table public.holidays enable row level security;
create policy holidays_select on public.holidays for select to authenticated using (true);
create policy holidays_write on public.holidays for all to authenticated using (public.fn_current_role()='admin') with check (public.fn_current_role()='admin');
