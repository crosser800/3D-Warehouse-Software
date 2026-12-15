alter table public.item_inventory_settings
  add column if not exists availability text not null default 'Available'
  check (availability in ('Available', 'Unavailable'));
