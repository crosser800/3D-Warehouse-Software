create table public.warehouse_scene_objects (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.warehouses(id) on delete cascade,
  object_name text not null check (length(btrim(object_name)) > 0),
  object_type text not null check (object_type in ('wall', 'stairs')),
  position_x double precision not null default 0,
  position_y double precision not null default 0,
  position_z double precision not null default 0,
  rotation_y double precision not null default 0,
  configuration jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint warehouse_scene_objects_name_key unique (warehouse_id, object_name)
);

alter table public.warehouse_scene_objects enable row level security;
grant select, insert, update, delete on public.warehouse_scene_objects to authenticated;

create policy "Assigned users read warehouse scene objects"
on public.warehouse_scene_objects for select to authenticated
using ((select private.can_access_warehouse(warehouse_id)));

create policy "Assigned users create warehouse scene objects"
on public.warehouse_scene_objects for insert to authenticated
with check (
  created_by = (select auth.uid()) and updated_by = (select auth.uid())
  and (select private.can_access_warehouse(warehouse_id))
);

create policy "Owners and admins update warehouse scene objects"
on public.warehouse_scene_objects for update to authenticated
using ((select private.can_access_warehouse(warehouse_id)) and
  (created_by = (select auth.uid()) or (select public.current_user_is_admin())))
with check (
  updated_by = (select auth.uid()) and
  (select private.can_access_warehouse(warehouse_id)) and
  (created_by = (select auth.uid()) or (select public.current_user_is_admin()))
);

create policy "Owners and admins delete warehouse scene objects"
on public.warehouse_scene_objects for delete to authenticated
using ((select private.can_access_warehouse(warehouse_id)) and
  (created_by = (select auth.uid()) or (select public.current_user_is_admin())));
