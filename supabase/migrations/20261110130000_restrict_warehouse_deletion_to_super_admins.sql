grant delete on table public.warehouses to authenticated;

drop policy if exists "Super admins delete warehouses" on public.warehouses;
create policy "Super admins delete warehouses"
on public.warehouses
for delete
to authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'super_admin'
  )
);
