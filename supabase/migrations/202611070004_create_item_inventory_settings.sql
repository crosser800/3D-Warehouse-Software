create table public.item_inventory_settings (
  item_code text primary key check (length(btrim(item_code)) > 0),
  low_stock_threshold integer not null default 0 check (low_stock_threshold >= 0),
  bad_stock_quantity integer not null default 0 check (bad_stock_quantity >= 0),
  updated_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.item_inventory_settings enable row level security;
grant select, insert, update on table public.item_inventory_settings to authenticated;
create policy "Authenticated users read item inventory settings" on public.item_inventory_settings
for select to authenticated using (true);
create policy "Admins create item inventory settings" on public.item_inventory_settings
for insert to authenticated with check (updated_by = (select auth.uid()) and (select public.current_user_is_admin()));
create policy "Admins update item inventory settings" on public.item_inventory_settings
for update to authenticated using ((select public.current_user_is_admin()))
with check (updated_by = (select auth.uid()) and (select public.current_user_is_admin()));
