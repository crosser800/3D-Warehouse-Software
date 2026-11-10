alter table public.inventory_global_settings
  add column empty_slot_color text not null default '#16252c'
    check (empty_slot_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column occupied_slot_color text not null default '#d7ad35'
    check (occupied_slot_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column selected_slot_color text not null default '#ffd43b'
    check (selected_slot_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column search_slot_color text not null default '#ff633f'
    check (search_slot_color ~ '^#[0-9A-Fa-f]{6}$');
