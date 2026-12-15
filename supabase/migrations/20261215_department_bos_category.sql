-- New equipment category: department walk-round (BOS) — form F-HSE-06-11
-- "التقرير اليومى للمرور على الأقسام / Daily B.O.S Inspection Sheet".
--
-- A department is registered like any unit: a QR at its entrance, a daily
-- schedule and a per-department checklist (the 21 general items of the form
-- plus that department's own items). Inspections reuse
-- fn_submit_equipment_inspection unchanged; the weekly sheet is printed from
-- the same inspection rows.
--
-- Applied to the live project on 2026-12-15. Safe to run again.

alter table public.equipment drop constraint if exists equipment_category_check;
alter table public.equipment add constraint equipment_category_check
  check (category in ('extinguisher', 'panel', 'hose', 'department', 'other'));

insert into public.app_updates (released_on, title, body, is_published, created_by)
select date '2026-12-15',
       'المرور اليومي على الأقسام (BOS)',
       E'• نوع جديد في المعدات: "قسم — مرور BOS". سجّل كل قسم مرة واحدة، والـ 21 بند العام من نموذج F-HSE-06-11 بيتملوا لوحدهم، وزوّد بنود القسم الخاصة.\n• اطبع QR وعلّقه على باب القسم، والمرور اليومي بيتسجل بالمسح زي أي معدة.\n• من صفحة القسم: "شيت BOS الأسبوعي" بيطلع النموذج بشكله الورقي (السبت → الجمعة، نعم / لا، الملاحظات، القائم بالمرور) جاهز للطباعة.',
       true,
       (select id from public.profiles where role in ('owner', 'admin') order by created_at limit 1)
where not exists (
  select 1 from public.app_updates where title = 'المرور اليومي على الأقسام (BOS)'
);
