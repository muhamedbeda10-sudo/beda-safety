-- Equipment categories with category-specific definition fields:
--   extinguisher: ext_type (CO2/بودرة/رغوى), capacity, manufacture_year, serial_no
--   panel:        model, serial_no
--   other:        name only (as before)
alter table public.equipment
  add column if not exists category text not null default 'other'
    check (category in ('extinguisher', 'panel', 'other')),
  add column if not exists ext_type text not null default '',
  add column if not exists capacity text not null default '',
  add column if not exists manufacture_year text not null default '',
  add column if not exists model text not null default '',
  add column if not exists serial_no text not null default '';
