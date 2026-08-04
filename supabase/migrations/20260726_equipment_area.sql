-- Equipment gains a free-text Area (zone within the factory).
alter table public.equipment add column if not exists area text not null default '';
