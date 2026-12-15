alter table public.warehouse_racks
  add column warehouse_id uuid references public.warehouses(id) on delete cascade;
alter table public.warehouse_racks drop constraint warehouse_racks_rack_name_key;
alter table public.warehouse_racks
  add constraint warehouse_racks_warehouse_name_key unique (warehouse_id, rack_name);
alter table public.warehouse_racks alter column warehouse_id set not null;

drop policy "Authenticated users read racks" on public.warehouse_racks;
drop policy "Owners and admins create racks" on public.warehouse_racks;
drop policy "Owners and admins update racks" on public.warehouse_racks;
drop policy "Owners and admins delete racks" on public.warehouse_racks;

create policy "Assigned users read warehouse racks" on public.warehouse_racks
for select to authenticated using ((select private.can_access_warehouse(warehouse_id)));
create policy "Assigned users create warehouse racks" on public.warehouse_racks
for insert to authenticated with check (
  created_by = (select auth.uid()) and updated_by = (select auth.uid())
  and (select private.can_access_warehouse(warehouse_id)));
create policy "Owners and admins update warehouse racks" on public.warehouse_racks
for update to authenticated
using ((select private.can_access_warehouse(warehouse_id)) and
  (created_by = (select auth.uid()) or (select public.current_user_is_admin())))
with check (updated_by = (select auth.uid()) and
  (select private.can_access_warehouse(warehouse_id)) and
  (created_by = (select auth.uid()) or (select public.current_user_is_admin())));
create policy "Owners and admins delete warehouse racks" on public.warehouse_racks
for delete to authenticated
using ((select private.can_access_warehouse(warehouse_id)) and
  (created_by = (select auth.uid()) or (select public.current_user_is_admin())));
