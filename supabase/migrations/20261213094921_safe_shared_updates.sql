-- Receipts are private to the actor; a repeated request cannot apply stock twice.
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('super_admin','admin','member','viewer'));
-- Preserve historical records when deleting a login/profile.
alter table public.warehouses drop constraint warehouses_created_by_fkey;
alter table public.warehouses add constraint warehouses_created_by_fkey foreign key (created_by) references public.profiles(id) on delete set null;
alter table public.warehouses drop constraint warehouses_updated_by_fkey;
alter table public.warehouses add constraint warehouses_updated_by_fkey foreign key (updated_by) references public.profiles(id) on delete set null;
alter table public.history_logs drop constraint history_logs_user_id_fkey;
alter table public.history_logs add constraint history_logs_user_id_fkey foreign key (user_id) references public.profiles(id) on delete set null;
create function public.save_account_profile(target uuid, username text, display_name text, account_role text, warehouse_names text[], permissions text[])
returns public.profiles language plpgsql security invoker set search_path = '' as $$
declare result public.profiles;
begin
  if auth.uid() is null or not public.current_user_is_super_admin() then raise exception 'Super administrator access required.'; end if;
  if target = auth.uid() and account_role <> 'super_admin' then raise exception 'Another super admin must change your role.'; end if;
  if username !~ '^[a-zA-Z0-9._-]{3,32}$' or length(btrim(display_name)) = 0 or account_role not in ('super_admin','admin','member','viewer') then raise exception 'Invalid account details.'; end if;
  if not permissions <@ array['Home','Inventory','Racks','Information','History','Accounts','Settings']::text[] then raise exception 'Unsupported section permission.'; end if;
  update public.profiles p set username=save_account_profile.username,display_name=btrim(save_account_profile.display_name),role=account_role,warehouse_names=save_account_profile.warehouse_names,updated_at=now() where p.id=target returning * into result;
  if not found then raise exception 'Account no longer exists.'; end if;
  delete from public.user_permissions where user_id=target;
  insert into public.user_permissions(user_id,permission_name) select target,p from unnest(permissions) p group by p;
  return result;
end $$;
revoke all on function public.save_account_profile(uuid,text,text,text,text[],text[]) from public, anon;
grant execute on function public.save_account_profile(uuid,text,text,text,text[],text[]) to authenticated;

create table public.warehouse_operation_receipts (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  request_id uuid not null,
  payload jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);
alter table public.warehouse_operation_receipts enable row level security;
grant select, insert on public.warehouse_operation_receipts to authenticated;
create policy "Actors read receipts" on public.warehouse_operation_receipts for select to authenticated using (user_id = (select auth.uid()));
create policy "Actors create receipts" on public.warehouse_operation_receipts for insert to authenticated with check (user_id = (select auth.uid()));

-- All layout writers, including older clients using REST, share this lock.
create function private.lock_warehouse_layout() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if TG_OP = 'UPDATE' and new.warehouse_id is distinct from old.warehouse_id then
    raise exception 'Moving records between warehouses is not supported.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('layout:' || coalesce(new.warehouse_id, old.warehouse_id)::text, 0));
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger serialize_rack_layout before insert or update or delete on public.warehouse_racks for each row execute function private.lock_warehouse_layout();
create trigger serialize_scene_layout before insert or update or delete on public.warehouse_scene_objects for each row execute function private.lock_warehouse_layout();

-- Viewers stay read-only even when assigned to a warehouse or using an older client.
create policy "Viewers cannot create racks" on public.warehouse_racks as restrictive for insert to authenticated with check (exists (select 1 from public.profiles where id=auth.uid() and role <> 'viewer'));
create policy "Viewers cannot update racks" on public.warehouse_racks as restrictive for update to authenticated using (exists (select 1 from public.profiles where id=auth.uid() and role <> 'viewer')) with check (exists (select 1 from public.profiles where id=auth.uid() and role <> 'viewer'));
create policy "Viewers cannot delete racks" on public.warehouse_racks as restrictive for delete to authenticated using (exists (select 1 from public.profiles where id=auth.uid() and role <> 'viewer'));
create policy "Viewers cannot create objects" on public.warehouse_scene_objects as restrictive for insert to authenticated with check (exists (select 1 from public.profiles where id=auth.uid() and role <> 'viewer'));
create policy "Viewers cannot update objects" on public.warehouse_scene_objects as restrictive for update to authenticated using (exists (select 1 from public.profiles where id=auth.uid() and role <> 'viewer')) with check (exists (select 1 from public.profiles where id=auth.uid() and role <> 'viewer'));
create policy "Viewers cannot delete objects" on public.warehouse_scene_objects as restrictive for delete to authenticated using (exists (select 1 from public.profiles where id=auth.uid() and role <> 'viewer'));

create function public.load_warehouse_layout(target uuid) returns jsonb language sql stable security invoker set search_path = '' as $$
  with snapshot as (
    select jsonb_build_object(
      'racks', coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from public.warehouse_racks r where warehouse_id = target), '[]'::jsonb),
      'objects', coalesce((select jsonb_agg(to_jsonb(o) order by o.id) from public.warehouse_scene_objects o where warehouse_id = target), '[]'::jsonb)
    ) as body
  ) select body || jsonb_build_object('revision', md5(body::text)) from snapshot;
$$;

create function public.save_warehouse_layout(target uuid, expected_revision text, racks jsonb, objects jsonb, request_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  payload jsonb := jsonb_build_array('layout', target, expected_revision, racks, objects);
  receipt public.warehouse_operation_receipts;
  snapshot jsonb;
  row jsonb;
  changed integer;
begin
  if auth.uid() is null or not private.can_access_warehouse(target) then raise exception 'Warehouse access denied.'; end if;
  if exists (select 1 from public.profiles where id=auth.uid() and role='viewer') then raise exception 'Viewers cannot edit layouts.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text || request_id::text, 0));
  select * into receipt from public.warehouse_operation_receipts r where r.user_id = auth.uid() and r.request_id = save_warehouse_layout.request_id;
  if found then
    if receipt.payload <> payload then raise exception 'Request ID reused with different data.'; end if;
    return receipt.result;
  end if;
  if jsonb_typeof(racks) <> 'array' or jsonb_typeof(objects) <> 'array' then raise exception 'Invalid layout.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('layout:' || target::text, 0));
  snapshot := public.load_warehouse_layout(target);
  if expected_revision is distinct from snapshot->>'revision' then raise exception 'Layout changed. Reload this warehouse before saving.'; end if;
  -- Revision check makes this replacement safe: unseen concurrent objects reject the save.
  for row in select value from jsonb_array_elements(snapshot->'racks') loop
    if not exists (select 1 from jsonb_array_elements(racks) r where r->>'id'=row->>'id') then
      delete from public.warehouse_racks where id=(row->>'id')::uuid and warehouse_id=target;
      get diagnostics changed = row_count;
      if changed <> 1 then raise exception 'Rack cannot be deleted.'; end if;
    end if;
  end loop;
  for row in select value from jsonb_array_elements(snapshot->'objects') loop
    if not exists (select 1 from jsonb_array_elements(objects) o where o->>'id'=row->>'id') then
      delete from public.warehouse_scene_objects where id=(row->>'id')::uuid and warehouse_id=target;
      get diagnostics changed = row_count;
      if changed <> 1 then raise exception 'Scene object cannot be deleted.'; end if;
    end if;
  end loop;
  for row in select value from jsonb_array_elements(racks) loop
    if row->>'id' is null then
      insert into public.warehouse_racks (warehouse_id,rack_name,position_x,position_y,position_z,rotation_y,length,width,height,separators,configuration,created_by,updated_by)
      values (target,row->>'rack_name',(row->>'position_x')::float8,(row->>'position_y')::float8,(row->>'position_z')::float8,(row->>'rotation_y')::float8,(row->>'length')::float8,(row->>'width')::float8,(row->>'height')::float8,(row->>'separators')::int,row->'configuration',auth.uid(),auth.uid());
    else
      update public.warehouse_racks set rack_name=row->>'rack_name',position_x=(row->>'position_x')::float8,position_y=(row->>'position_y')::float8,position_z=(row->>'position_z')::float8,rotation_y=(row->>'rotation_y')::float8,length=(row->>'length')::float8,width=(row->>'width')::float8,height=(row->>'height')::float8,separators=(row->>'separators')::int,configuration=row->'configuration',updated_by=auth.uid(),updated_at=now()
      where id=(row->>'id')::uuid and warehouse_id=target;
      get diagnostics changed = row_count;
      if changed <> 1 then raise exception 'Rack was removed or cannot be edited.'; end if;
    end if;
  end loop;
  for row in select value from jsonb_array_elements(objects) loop
    if exists (select 1 from public.warehouse_scene_objects where id=(row->>'id')::uuid and warehouse_id=target) then
      update public.warehouse_scene_objects set object_name=row->>'object_name',object_type=row->>'object_type',position_x=(row->>'position_x')::float8,position_y=(row->>'position_y')::float8,position_z=(row->>'position_z')::float8,rotation_y=(row->>'rotation_y')::float8,configuration=row->'configuration',updated_by=auth.uid(),updated_at=now()
      where id=(row->>'id')::uuid and warehouse_id=target;
      get diagnostics changed = row_count;
      if changed <> 1 then raise exception 'Scene object cannot be edited.'; end if;
    else
      insert into public.warehouse_scene_objects (id,warehouse_id,object_name,object_type,position_x,position_y,position_z,rotation_y,configuration,created_by,updated_by)
      values ((row->>'id')::uuid,target,row->>'object_name',row->>'object_type',(row->>'position_x')::float8,(row->>'position_y')::float8,(row->>'position_z')::float8,(row->>'rotation_y')::float8,row->'configuration',auth.uid(),auth.uid());
    end if;
  end loop;
  snapshot := public.load_warehouse_layout(target);
  insert into public.warehouse_operation_receipts(user_id,request_id,payload,result) values(auth.uid(),request_id,payload,snapshot);
  return snapshot;
end $$;

create function public.apply_inventory_adjustments(adjustments jsonb, request_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare receipt public.warehouse_operation_receipts; entry jsonb;
begin
  if auth.uid() is null or not public.current_user_is_admin() then raise exception 'Administrator access required.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text || request_id::text,0));
  select * into receipt from public.warehouse_operation_receipts r where r.user_id=auth.uid() and r.request_id=apply_inventory_adjustments.request_id;
  if found then
    if receipt.payload <> adjustments then raise exception 'Request ID reused with different adjustments.'; end if;
    return;
  end if;
  -- Serialize missing rows too, and take locks in a consistent order.
  for entry in select value from jsonb_array_elements(adjustments) order by value->>'warehouse_id',value->>'item_code' loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('stock:' || (entry->>'warehouse_id') || ':' || (entry->>'item_code'),0));
  end loop;
  perform public.adjust_warehouse_inventory(adjustments);
  insert into public.warehouse_operation_receipts(user_id,request_id,payload,result) values(auth.uid(),request_id,adjustments,'null'::jsonb);
end $$;

create function public.save_product_inventory(item_code text, settings jsonb, global_settings jsonb, stock jsonb, expected_settings jsonb, expected_global jsonb, request_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  payload jsonb := jsonb_build_array('product',item_code,settings,global_settings,stock,expected_settings,expected_global);
  receipt public.warehouse_operation_receipts;
  current_item jsonb;
  current_global jsonb;
  current_quantity integer;
begin
  if auth.uid() is null or not public.current_user_is_admin() then raise exception 'Administrator access required.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text || request_id::text,0));
  select * into receipt from public.warehouse_operation_receipts r where r.user_id=auth.uid() and r.request_id=save_product_inventory.request_id;
  if found then
    if receipt.payload <> payload then raise exception 'Request ID reused with different data.'; end if;
    return;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('inventory-settings',0));
  select jsonb_build_object('low_stock_threshold',s.low_stock_threshold,'bad_stock_quantity',s.bad_stock_quantity,'status',s.status) into current_item from public.item_inventory_settings s where s.item_code=save_product_inventory.item_code for update;
  current_item := coalesce(current_item, '{"low_stock_threshold":0,"bad_stock_quantity":0,"status":"New"}'::jsonb);
  select jsonb_build_object('new_item_day_threshold',s.new_item_day_threshold) into current_global from public.inventory_global_settings s where id=true for update;
  current_global := coalesce(current_global,'{"new_item_day_threshold":30}'::jsonb);
  if current_item <> expected_settings or current_global <> expected_global then raise exception 'Inventory settings changed. Reload before saving.'; end if;
  if stock is not null then
    if not private.can_access_warehouse((stock->>'warehouse_id')::uuid) then raise exception 'Warehouse access denied.'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('stock:' || (stock->>'warehouse_id') || ':' || item_code,0));
    select quantity into current_quantity from public.warehouse_item_quantities q where q.warehouse_id=(stock->>'warehouse_id')::uuid and q.item_code=save_product_inventory.item_code for update;
    if coalesce(current_quantity,0) <> (stock->>'expected_quantity')::int then raise exception 'Stock changed. Reload the count before saving.'; end if;
    if (stock->>'quantity')::int < 0 then raise exception 'Stock cannot be negative.'; end if;
    insert into public.warehouse_item_quantities(warehouse_id,item_code,quantity) values((stock->>'warehouse_id')::uuid,item_code,(stock->>'quantity')::int)
    on conflict on constraint warehouse_item_quantities_warehouse_item_key do update set quantity=excluded.quantity,updated_at=now();
  end if;
  insert into public.item_inventory_settings(item_code,low_stock_threshold,bad_stock_quantity,status,updated_by) values(item_code,(settings->>'low_stock_threshold')::int,(settings->>'bad_stock_quantity')::int,settings->>'status',auth.uid())
  on conflict on constraint item_inventory_settings_pkey do update set low_stock_threshold=excluded.low_stock_threshold,bad_stock_quantity=excluded.bad_stock_quantity,status=excluded.status,updated_by=auth.uid(),updated_at=now();
  insert into public.inventory_global_settings(id,new_item_day_threshold,updated_by) values(true,(global_settings->>'new_item_day_threshold')::int,auth.uid())
  on conflict (id) do update set new_item_day_threshold=excluded.new_item_day_threshold,updated_by=auth.uid(),updated_at=now();
  insert into public.warehouse_operation_receipts(user_id,request_id,payload,result) values(auth.uid(),request_id,payload,'null'::jsonb);
end $$;

revoke all on function public.load_warehouse_layout(uuid), public.save_warehouse_layout(uuid,text,jsonb,jsonb,uuid), public.apply_inventory_adjustments(jsonb,uuid), public.save_product_inventory(text,jsonb,jsonb,jsonb,jsonb,jsonb,uuid) from public, anon;
grant execute on function public.load_warehouse_layout(uuid), public.save_warehouse_layout(uuid,text,jsonb,jsonb,uuid), public.apply_inventory_adjustments(jsonb,uuid), public.save_product_inventory(text,jsonb,jsonb,jsonb,jsonb,jsonb,uuid) to authenticated;
