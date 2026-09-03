-- HSE 2 is a shared login used by three inspectors.
update public.profiles
set name = 'HSE 2', role = 'inspector'
where id = (select id from auth.users where email = 'hse2@linkmisr.com');

insert into public.profile_members (profile_id, name, sort_order)
select p.id, m.name, m.ord
from public.profiles p
cross join (values ('Abanoub George', 1), ('Mostafa Abdelkarim', 2), ('Ahmed Hassan', 3)) as m(name, ord)
where p.id = (select id from auth.users where email = 'hse2@linkmisr.com')
on conflict (profile_id, name) do nothing;
