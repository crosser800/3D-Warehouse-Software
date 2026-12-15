import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { loadInventoryGlobalSettings, loadSlotColorSettings, saveInventoryGlobalSettings } from "./inventorySettings";
import { defaultSlotColors, normalizeSlotColors, type SlotColors } from "../components/Racks/RackOverview/slotColors";

type SlotColorState = {
  colors: SlotColors;
  saving: boolean;
  error: string;
  saveColors: (colors: SlotColors) => Promise<void>;
};

const SlotColorContext = createContext<SlotColorState | null>(null);
const storageKey = "wms-slot-colors";

const locallySavedColors = () => {
  try { return normalizeSlotColors(JSON.parse(localStorage.getItem(storageKey) || "null")); }
  catch { return defaultSlotColors; }
};

export function SlotColorProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [colors, setColors] = useState<SlotColors>(locallySavedColors);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session?.access_token) return;
    let active = true;
    loadSlotColorSettings(session.access_token).then((settings) => {
      if (!active) return;
      const loaded = normalizeSlotColors({
        empty: settings.empty_slot_color,
        occupied: settings.occupied_slot_color,
        selected: settings.selected_slot_color,
        search: settings.search_slot_color,
      });
      setColors(loaded);
      localStorage.setItem(storageKey, JSON.stringify(loaded));
      setError("");
    }).catch(() => {
      if (active) setColors(locallySavedColors());
    });
    return () => { active = false; };
  }, [session?.access_token]);

  const saveColors = async (next: SlotColors) => {
    const normalized = normalizeSlotColors(next);
    setColors(normalized);
    localStorage.setItem(storageKey, JSON.stringify(normalized));
    if (!session?.access_token) return;
    setSaving(true);
    setError("");
    try {
      const current = await loadInventoryGlobalSettings(session.access_token);
      await saveInventoryGlobalSettings({
        ...current,
        empty_slot_color: normalized.empty,
        occupied_slot_color: normalized.occupied,
        selected_slot_color: normalized.selected,
        search_slot_color: normalized.search,
      }, session.access_token);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save slot colors.");
      throw reason;
    } finally { setSaving(false); }
  };

  return <SlotColorContext.Provider value={{ colors, saving, error, saveColors }}>{children}</SlotColorContext.Provider>;
}

export const useSlotColors = () => {
  const value = useContext(SlotColorContext);
  if (!value) throw new Error("useSlotColors must be used inside SlotColorProvider");
  return value;
};
