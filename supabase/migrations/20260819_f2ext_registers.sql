-- F2 EXT registers imported from the plant's inspection sheets:
--   58 extinguishers (FE-X01..FE-X58), 29 hose cabinets (FH-X01..FH-X29),
--   5 alarm/control panels (FP-X1..FP-X5) — all location 'F2 EXT', monthly,
--   each with its category checklist. Data-only; applied directly to the
--   project (see the import in the session log).
--
-- Schema-affecting part: extinguisher checklist wording is now bilingual to
-- match the sheets (e.g. 'ضغط الطفاية — Pressure'), applied to existing rows:
update public.equipment_checklist_items i
set item_text = case i.item_text
  when 'ضغط الطفاية' then 'ضغط الطفاية — Pressure'
  when 'الضاغط' then 'الضاغط — Operating Lever'
  when 'القاذف' then 'القاذف — Nozzle'
  when 'البدن' then 'البدن — Cylinder Body'
  else i.item_text end
from public.equipment e
where e.id = i.equipment_id and e.category = 'extinguisher';
