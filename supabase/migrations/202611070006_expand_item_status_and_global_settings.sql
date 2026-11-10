alter table public.item_inventory_settings
  drop constraint if exists item_inventory_settings_availability_check;

alter table public.item_inventory_settings
  rename column availability to status;

alter table public.item_inventory_settings
  alter column status set default 'New';

update public.item_inventory_settings
set status = case status
  when 'Available' then 'Active'
  when 'Unavailable' then 'Inactive'
  else status
end;

alter table public.item_inventory_settings
  add constraint item_inventory_settings_status_check
  check (status in ('Active', 'Inactive', 'New', 'Low Stock', 'No Stock', 'Phased Out', 'On Hold'));

create table public.inventory_global_settings (
  id boolean primary key default true check (id = true),
  new_item_day_threshold integer not null default 30 check (new_item_day_threshold >= 0),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.inventory_global_settings enable row level security;
grant select, insert, update on table public.inventory_global_settings to authenticated;

create policy "Authenticated users read global inventory settings"
on public.inventory_global_settings for select to authenticated using (true);

create policy "Admins create global inventory settings"
on public.inventory_global_settings for insert to authenticated
with check (id = true and updated_by = (select auth.uid()) and (select public.current_user_is_admin()));

create policy "Admins update global inventory settings"
on public.inventory_global_settings for update to authenticated
using ((select public.current_user_is_admin()))
with check (id = true and updated_by = (select auth.uid()) and (select public.current_user_is_admin()));

insert into public.inventory_global_settings (id, new_item_day_threshold)
values (true, 30)
on conflict (id) do nothing;
