alter table public.warehouse_scene_objects
  drop constraint warehouse_scene_objects_object_type_check,
  add constraint warehouse_scene_objects_object_type_check
    check (object_type in ('wall', 'stairs', 'stillage'));
