+create or replace function public.adjust_warehouse_inventory(adjustments jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  adjustment jsonb;
  target_warehouse uuid;
  target_item text;
  delta integer;
  current_quantity integer;
  next_quantity integer;
begin
  if jsonb_typeof(adjustments) <> 'array' or jsonb_array_length(adjustments) = 0 then
    raise exception 'At least one inventory adjustment is required.';
  end if;

  for adjustment in select value from jsonb_array_elements(adjustments)
  loop
    if coalesce(adjustment->>'warehouse_id', '') = ''
      or coalesce(btrim(adjustment->>'item_code'), '') = ''
      or coalesce(adjustment->>'amount', '') !~ '^-?[0-9]+$' then
      raise exception 'Every adjustment requires a warehouse, item code, and integer amount.';
    end if;

    target_warehouse := (adjustment->>'warehouse_id')::uuid;
    target_item := btrim(adjustment->>'item_code');
    delta := (adjustment->>'amount')::integer;

    if delta = 0 then
      raise exception 'Adjustment amount cannot be zero for item %.', target_item;
    end if;

    select quantity
      into current_quantity
      from public.warehouse_item_quantities
      where warehouse_id = target_warehouse and item_code = target_item
      for update;

    if found then
      next_quantity := current_quantity + delta;
      if next_quantity < 0 then
        raise exception 'Insufficient stock for item %. Available: %, requested deduction: %.',
          target_item, current_quantity, abs(delta);
      end if;

      update public.warehouse_item_quantities
      set quantity = next_quantity, updated_at = now()
      where warehouse_id = target_warehouse and item_code = target_item;
    else
      if delta < 0 then
        raise exception 'Insufficient stock for item %. Available: 0, requested deduction: %.',
          target_item, abs(delta);
      end if;

      insert into public.warehouse_item_quantities (warehouse_id, item_code, quantity)
      values (target_warehouse, target_item, delta);
    end if;
  end loop;
end;
$$;

revoke all on function public.adjust_warehouse_inventory(jsonb) from public;
revoke all on function public.adjust_warehouse_inventory(jsonb) from anon;
grant execute on function public.adjust_warehouse_inventory(jsonb) to authenticated;
