-- An item is the thing ("جوانتى ضد القطع"); a type is the make of it you
-- actually buy ("Major L.3" at one price, "مكابس L.5" at another). The size
-- stays underneath, so a stock line is item + type + size — which is exactly
-- the row the storekeeper counts on the shelf.
--
-- The catalogue arrived from the sheets with the type baked into the item's
-- name, so 45 names collapse into 19 items carrying 45 types. The variant rows
-- themselves are only re-parented, never recreated: the imported history and
-- every stock movement point at variant ids, and they all stay valid.

alter table public.ppe_variants add column if not exists type_name text not null default '';
alter table public.ppe_variants add column if not exists unit_price numeric(12, 2) not null default 0;
alter table public.ppe_variants drop constraint if exists ppe_variants_unit_price_check;
alter table public.ppe_variants add constraint ppe_variants_unit_price_check check (unit_price >= 0);

-- a size is unique within a type now, not within an item
alter table public.ppe_variants drop constraint if exists ppe_variants_ppe_item_id_size_label_key;
alter table public.ppe_variants drop constraint if exists ppe_variants_item_type_size_key;

create table public._family_map (old_name text primary key, family text, type_name text);
insert into public._family_map values
('جوانتى Major ضد القطع L.3','جوانتى ضد القطع','Major L.3'),
('جوانتى ضد القطع مكابس L.5','جوانتى ضد القطع','مكابس L.5'),
('جوانتى احماض','جوانتى احماض',''),
('جوانتى حرارى لحام','جوانتى حرارى لحام',''),
('جوانتى شرقية','جوانتى شرقية',''),
('حذاء سيفتى panda كوتش','حذاء سيفتى','panda كوتش'),
('حذاء سيفتى panda مكتبى','حذاء سيفتى','panda مكتبى'),
('حذاء سيفتى xena','حذاء سيفتى','xena'),
('حذاء سيفتى باندا shield','حذاء سيفتى','باندا shield'),
('حذاء سيفتي panda ESD','حذاء سيفتى','panda ESD'),
('خوذة بيضاء 3m','خوذة','بيضاء 3m'),
('خوذة زرقاء','خوذة','زرقاء'),
('خوذة صفراء 3m','خوذة','صفراء 3m'),
('سدادة اذن','سدادة اذن',''),
('فيست فسفورى','فيست','فسفورى'),
('فيست كحلى','فيست','كحلى'),
('كم ضد القطع','كم ضد القطع',''),
('كمامة بفلتر','كمامة','بفلتر'),
('كمامة ورقية','كمامة','ورقية'),
('مريلة جلد كروم','مريلة جلد كروم',''),
('نظارة رايش شفاف','نظارة','رايش شفاف'),
('نظارة لحام سوداء','نظارة','لحام سوداء'),
('تيشرت كحلى صيفى','تيشرت صيفى','كحلى'),
('تيشرت رمادى فاتح صيفى','تيشرت صيفى','رمادى فاتح'),
('تيشرت بيج فاتح صيفى','تيشرت صيفى','بيج فاتح'),
('تيشرت لبنى صيفى','تيشرت صيفى','لبنى'),
('تيشرت اخضر فاتح صيفى','تيشرت صيفى','اخضر فاتح'),
('تيشرت زيتى غامق صيفى','تيشرت صيفى','زيتى غامق'),
('تيشرت كحلى شتوى','تيشرت شتوى','كحلى'),
('تيشرت رمادى فاتح شتوى','تيشرت شتوى','رمادى فاتح'),
('تيشرت لبنى شتوى','تيشرت شتوى','لبنى'),
('تيشرت اخضر فاتح شتوى','تيشرت شتوى','اخضر فاتح'),
('سويت شيرت كحلى','سويت شيرت','كحلى'),
('سويت شيرت رمادى فاتح','سويت شيرت','رمادى فاتح'),
('سويت شيرت بيج فاتح','سويت شيرت','بيج فاتح'),
('سويت شيرت لبنى','سويت شيرت','لبنى'),
('سويت شيرت اخضر فاتح','سويت شيرت','اخضر فاتح'),
('سويت شيرت زيتى غامق','سويت شيرت','زيتى غامق'),
('بنطلون قماش','بنطلون قماش',''),
('بنطلون جينز','بنطلون جينز',''),
('جاكيت رمادي غامق','جاكيت','رمادي غامق'),
('حذاء السلامة (مكتبى)','حذاء السلامة','مكتبى'),
('حذاء السلامة (شيلد)','حذاء السلامة','شيلد'),
('حذاء السلامة (طبى)','حذاء السلامة','طبى'),
('حذاء السلامة (بيزول)','حذاء السلامة','بيزول');

-- the family items that do not exist yet under their own name
insert into public.ppe_items (name, category, unit)
select distinct m.family, i.category, i.unit
from public._family_map m
join public.ppe_items i on i.name = m.old_name
where not exists (
  select 1 from public.ppe_items x where x.name = m.family and x.category = i.category
);

update public.ppe_variants v
set ppe_item_id = f.id, type_name = m.type_name
from public.ppe_items o, public._family_map m, public.ppe_items f
where v.ppe_item_id = o.id
  and o.name = m.old_name
  and f.name = m.family
  and f.category = o.category;

delete from public.ppe_items i
where not exists (select 1 from public.ppe_variants v where v.ppe_item_id = i.id);

alter table public.ppe_variants
  add constraint ppe_variants_item_type_size_key unique (ppe_item_id, type_name, size_label);

drop table public._family_map;

-- What a line cost when it left the store. Prices change; a report of March
-- must not move because a price was updated in September. Null on the imported
-- history, which was issued at prices nobody recorded — the reports fall back
-- to the catalogue price for those, so they light up the moment prices are in.
alter table public.ppe_issue_lines add column if not exists unit_price numeric(12, 2);
