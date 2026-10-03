-- What changed in the app, in the team's own words. Shown once to each person
-- the next time they open it, so a new feature does not sit there unnoticed.
-- The service worker already ships new code on its own; this is the part that
-- tells people what arrived.
--
-- Applied as migrations `app_updates_announcements` and
-- `app_updates_seed_recent`.

create table if not exists public.app_updates (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  released_on date not null default (now() at time zone 'Asia/Riyadh')::date,
  title text not null,
  body text not null default '',
  is_published boolean not null default true,
  created_by uuid references public.profiles(id)
);

create index if not exists app_updates_feed_idx
  on public.app_updates (is_published, created_at desc);

alter table public.app_updates enable row level security;

-- Everyone signed in reads what is published; an admin also sees the drafts,
-- and only an admin writes.
create policy app_updates_select on public.app_updates
  for select to authenticated
  using (is_published or public.fn_current_role() = 'admin');

create policy app_updates_insert_admin on public.app_updates
  for insert to authenticated
  with check (public.fn_current_role() = 'admin');

create policy app_updates_update_admin on public.app_updates
  for update to authenticated
  using (public.fn_current_role() = 'admin')
  with check (public.fn_current_role() = 'admin');

create policy app_updates_delete_admin on public.app_updates
  for delete to authenticated
  using (public.fn_current_role() = 'admin');

-- The releases that had already gone out, so the first popup has something
-- real to say. Arabic, because that is what the team reads.
insert into public.app_updates (released_on, title, body, created_by)
select x.released_on, x.title, x.body,
       (select id from public.profiles where role = 'admin' order by created_at limit 1)
from (values
  (date '2026-10-03', 'طلب صرف لقسم كامل + طباعة الفورم',
   E'• الطلب بقى ينفع لشخص أو لقسم كامل أو لمصنع.\n• تقدر تعدّل أو تمسح أي طلب لسه مستنى موافقة.\n• فلتر PPE / يونيفورم وانت بتختار الأصناف.\n• زرار "Print form" بيطبع الطلب بنفس شكل F-ST-01-19 بالختم والتوقيعات.'),
  (date '2026-09-08', 'الأنواع والأسعار + نظام طلب الصرف',
   E'• كل صنف بقى تحته أنواع، وكل نوع له سعر.\n• مفيش صرف مباشر — كل صرف بيعدّي بطلب: Approve بيحجز الكمية، و Done بينزّلها من الرف.\n• المخزون بيوضّح: الموجود / المحجوز / المتاح.\n• الحد الأدنى بتكتبه في الجدول على طول، ولو قلّ عنه بيديك تحذير ولون مختلف.\n• التقرير بيطلع: كل شخص كلّف كام، كل صنف انصرف كام، ومقارنة بين الأنواع بالتكلفة.'),
  (date '2026-09-07', 'تابة المخزن + فلتر المصنع في التقارير',
   E'• تابة "Store" جديدة للأدمن: مخزون، صرف، موظفين بمقاساتهم، كتالوج، وتقرير.\n• اتسجّل ٥٥٢ موظف بمقاساتهم و٤٥ صنف من شيتات المخازن، وتاريخ صرف مارس–مايو كامل.\n• تقرير الفحوصات بقى فيه فلتر بالمصنع، ونسبة التغطية بتتحسب على مصنع واحد لما تختاره.'),
  (date '2026-09-06', 'الفحص كل أسبوعين + تعديل وحذف الفحص',
   E'• كل الطفايات وصناديق الحريق بقت تتفحص كل أسبوعين.\n• المشرف والأدمن يقدروا يعدّلوا أو يمسحوا أي فحص من صفحة المعدة.\n• الفحوصات التجريبية القديمة اتمسحت — البداية الحقيقية من ٦ سبتمبر.')
) as x(released_on, title, body)
where not exists (select 1 from public.app_updates);
