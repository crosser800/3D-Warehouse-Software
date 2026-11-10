export type SlotColors = {
  empty: string;
  occupied: string;
  selected: string;
  search: string;
};

export type SlotColorRole = keyof SlotColors;

export const defaultSlotColors: SlotColors = {
  empty: "#16252c",
  occupied: "#d7ad35",
  selected: "#ffd43b",
  search: "#ff633f",
};

export const normalizeSlotColors = (colors?: Partial<SlotColors> | null): SlotColors =>
  Object.fromEntries(
    Object.entries(defaultSlotColors).map(([role, fallback]) => {
      const value = colors?.[role as SlotColorRole];
      return [role, typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback];
    }),
  ) as SlotColors;
