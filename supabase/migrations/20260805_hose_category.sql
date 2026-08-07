-- New equipment category: fire hose cabinet (صندوق حريق).
-- Data: 17 cabinets imported (FH-01..FH-17, F2) each with a 6-item bilingual
-- checklist; panel checklist wording updated to Arabic + English.
alter table public.equipment drop constraint if exists equipment_category_check;
alter table public.equipment add constraint equipment_category_check
  check (category in ('extinguisher', 'panel', 'hose', 'other'));
