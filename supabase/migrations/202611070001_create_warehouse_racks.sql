create table public.warehouse_racks (
  id uuid primary key default gen_random_uuid(),
  rack_name text not null unique check (length(btrim(rack_name)) > 0),
  position_x double precision not null default 0,
  position_y double precision not null default 0,
  position_z double precision not null default 0,
  rotation_y double precision not null default 0,
  length double precision not null check (length > 0),
  width double precision not null check (width > 0),
  height double precision not null check (height > 0),
  separators integer not null default 0 check (separators between 0 and 12),
  configuration jsonb not null default '{"shelves":[],"assignments":{}}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.warehouse_racks enable row level security;
grant select, insert, update, delete on table public.warehouse_racks to authenticated;

create policy "Authenticated users read racks" on public.warehouse_racks for select to authenticated using (true);
create policy "Owners and admins create racks" on public.warehouse_racks for insert to authenticated
with check (created_by = (select auth.uid()) and updated_by = (select auth.uid()));
create policy "Owners and admins update racks" on public.warehouse_racks for update to authenticated
using (created_by = (select auth.uid()) or (select public.current_user_is_admin()))
with check (updated_by = (select auth.uid()) and
  (created_by = (select auth.uid()) or (select public.current_user_is_admin())));
create policy "Owners and admins delete racks" on public.warehouse_racks for delete to authenticated
using (created_by = (select auth.uid()) or (select public.current_user_is_admin()));
