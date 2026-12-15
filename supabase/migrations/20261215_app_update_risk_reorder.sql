-- Announce moving risk steps up/down in the app's "What's new" panel, and note
-- that 20261110_hse_observations.sql went live the same day.
-- Applied to the live project on 2026-12-15. Safe to run again: adds the note once.

insert into public.app_updates (released_on, title, body, is_published, created_by)
select date '2026-12-15',
       'الريسك: نقل الخطوات لفوق ولتحت',
       E'• أسهم ▲▼ على كل نقطة رئيسية وكل خطر في تقييم المخاطر: تغيّر الترتيب بضغطة من غير ما تمسح وتعيد الإدخال.\n• الخطر بيتنقل جوه النقطة الرئيسية بتاعته، والترقيم بيتظبط لوحده.\n• الترتيب الجديد بيظهر في الطباعة والإكسيل.',
       true,
       (select id from public.profiles where role in ('owner', 'admin') order by created_at limit 1)
where not exists (
  select 1 from public.app_updates where title = 'الريسك: نقل الخطوات لفوق ولتحت'
);
