const apiUrl = import.meta.env.VITE_HISTORY_SUPABASE_URL as string | undefined;
const apiKey = import.meta.env.VITE_HISTORY_SUPABASE_KEY as string | undefined;

export type ItemInventorySetting = {
  item_code: string;
  low_stock_threshold: number;
  bad_stock_quantity: number;
  status: ItemStatus;
};
export type ItemStatus = "Active" | "Inactive" | "New" | "Low Stock" | "No Stock" | "Phased Out" | "On Hold";
export type InventoryGlobalSettings = {
  new_item_day_threshold: number;
  empty_slot_color?: string;
  occupied_slot_color?: string;
  selected_slot_color?: string;
  search_slot_color?: string;
};
export type WarehouseQuantity = { item_code: string; quantity: number };
export type InventoryAdjustment = { warehouse_id: string; item_code: string; amount: number };
export type RecordedStockAddition = { at: string; units: number };
const STOCK_ADDITIONS_KEY = "wms-stock-additions";

export const loadRecordedStockAdditions = (): RecordedStockAddition[] => {
  try {
    const rows = JSON.parse(localStorage.getItem(STOCK_ADDITIONS_KEY) || "[]");
    return Array.isArray(rows) ? rows.filter((row) => Number.isFinite(row?.units) && typeof row?.at === "string") : [];
  } catch {
    return [];
  }
};

const recordStockAdditions = (adjustments: InventoryAdjustment[]) => {
  const units = adjustments.reduce((total, row) => total + Math.max(0, row.amount), 0);
  if (!units) return;
  const records = loadRecordedStockAdditions();
  records.push({ at: new Date().toISOString(), units });
  localStorage.setItem(STOCK_ADDITIONS_KEY, JSON.stringify(records.slice(-5000)));
};

const headers = (token: string, extra?: Record<string, string>) => ({
  apikey: apiKey as string,
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
  ...extra,
});

const ensureConfigured = () => {
  if (!apiUrl || !apiKey) throw new Error("Inventory settings are not configured.");
};

const userIdFromToken = (token: string) => {
  try {
    const value = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(value.padEnd(Math.ceil(value.length / 4) * 4, "="))).sub as string;
  } catch { return ""; }
};

const fetchAll = async <T,>(path: string, token: string): Promise<T[]> => {
  ensureConfigured();
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const separator = path.includes("?") ? "&" : "?";
    const response = await fetch(`${apiUrl}/rest/v1/${path}${separator}limit=1000&offset=${offset}`, { headers: headers(token) });
    if (!response.ok) throw new Error(`Inventory data request failed (${response.status}).`);
    const page = await response.json() as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
};

const tableCount = async (table: string, token: string) => {
  ensureConfigured();
  const response = await fetch(`${apiUrl}/rest/v1/${table}?select=*&limit=1`, {
    headers: headers(token, { Prefer: "count=exact" }),
  });
  if (!response.ok) throw new Error(`Could not count ${table} (${response.status}).`);
  const count = Number(response.headers.get("content-range")?.split("/")[1]);
  return Number.isFinite(count) ? count : 0;
};

export const loadItemInventorySetting = async (itemCode: string, token: string) => {
  const rows = await fetchAll<ItemInventorySetting>(
    `item_inventory_settings?select=item_code,low_stock_threshold,bad_stock_quantity,status&item_code=eq.${encodeURIComponent(itemCode)}`,
    token,
  );
  return rows[0] ?? { item_code: itemCode, low_stock_threshold: 0, bad_stock_quantity: 0, status: "New" };
};

export const loadInventoryGlobalSettings = async (token: string) => {
  const rows = await fetchAll<InventoryGlobalSettings>(
    "inventory_global_settings?select=new_item_day_threshold&id=eq.true",
    token,
  );
  return rows[0] ?? { new_item_day_threshold: 30 };
};

export const loadSlotColorSettings = async (token: string) => {
  const rows = await fetchAll<InventoryGlobalSettings>(
    "inventory_global_settings?select=empty_slot_color,occupied_slot_color,selected_slot_color,search_slot_color&id=eq.true",
    token,
  );
  return rows[0] ?? {};
};

export const saveInventoryGlobalSettings = async (
  settings: InventoryGlobalSettings,
  token: string,
) => {
  ensureConfigured();
  const response = await fetch(`${apiUrl}/rest/v1/inventory_global_settings?on_conflict=id`, {
    method: "POST",
    headers: headers(token, { Prefer: "resolution=merge-duplicates,return=representation" }),
    body: JSON.stringify({ id: true, ...settings, updated_by: userIdFromToken(token), updated_at: new Date().toISOString() }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || `Could not save global inventory settings (${response.status}).`);
  }
  return (await response.json() as InventoryGlobalSettings[])[0];
};

export const saveItemInventorySetting = async (
  setting: ItemInventorySetting,
  token: string,
) => {
  ensureConfigured();
  const response = await fetch(`${apiUrl}/rest/v1/item_inventory_settings?on_conflict=item_code`, {
    method: "POST",
    headers: headers(token, { Prefer: "resolution=merge-duplicates,return=representation" }),
    body: JSON.stringify({ ...setting, updated_by: userIdFromToken(token), updated_at: new Date().toISOString() }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || `Could not save inventory settings (${response.status}).`);
  }
  return (await response.json() as ItemInventorySetting[])[0];
};

export const adjustWarehouseInventory = async (
  adjustments: InventoryAdjustment[],
  token: string,
) => {
  ensureConfigured();
  const response = await fetch(`${apiUrl}/rest/v1/rpc/adjust_warehouse_inventory`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify({ adjustments }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || `Could not adjust inventory (${response.status}).`);
  }
  recordStockAdditions(adjustments);
};

export const saveWarehouseItemQuantity = async (
  warehouseId: string,
  itemCode: string,
  quantity: number,
  token: string,
) => {
  ensureConfigured();
  const response = await fetch(`${apiUrl}/rest/v1/warehouse_item_quantities?on_conflict=warehouse_id,item_code`, {
    method: "POST",
    headers: headers(token, { Prefer: "resolution=merge-duplicates,return=representation" }),
    body: JSON.stringify({ warehouse_id: warehouseId, item_code: itemCode, quantity }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || `Could not save warehouse stock (${response.status}).`);
  }
  return (await response.json() as { warehouse_id: string; item_code: string; quantity: number }[])[0];
};

export const loadDashboardInventoryData = async (token: string) => {
  const [warehouseCount, rackCount, quantities, settings] = await Promise.all([
    tableCount("warehouses", token),
    tableCount("warehouse_racks", token),
    fetchAll<WarehouseQuantity>("warehouse_item_quantities?select=item_code,quantity", token),
    fetchAll<ItemInventorySetting>("item_inventory_settings?select=item_code,low_stock_threshold,bad_stock_quantity,status", token),
  ]);
  return { warehouseCount, rackCount, quantities, settings };
};
