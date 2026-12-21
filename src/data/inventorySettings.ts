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
export type RecordedStockAddition = { at: string; units: number; requestId: string };
const stockNamespace = "wms-stock-additions-v2";
const retention = 7 * 86400000;
const stockKey = (userId: string, warehouseId: string) =>
  JSON.stringify([stockNamespace, apiUrl, userId, warehouseId]);
const isStockKey = (key: string) =>
  key === "wms-stock-additions" || key.startsWith('["' + stockNamespace + '",');

const readAdditions = (key: string): RecordedStockAddition[] => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const rows = JSON.parse(raw);
    const cutoff = Date.now() - retention;
    const valid = Array.isArray(rows) ? rows.filter(row => Number.isFinite(row?.units) && Date.parse(row.at) > cutoff) : [];
    if (!valid.length) localStorage.removeItem(key);
    else if (valid.length !== rows.length) localStorage.setItem(key, JSON.stringify(valid));
    return valid;
  } catch {
    return [];
  }
};

let expiryTimer: number | undefined;
let nextExpiry = Infinity;

function scheduleExpiry(at: number) {
  if (at >= nextExpiry) return;
  window.clearTimeout(expiryTimer);
  nextExpiry = at;
  expiryTimer = window.setTimeout(() => {
    sweepStockHistory();
    window.dispatchEvent(new Event("wms-stock-additions-updated"));
  }, Math.min(retention, Math.max(0, at - Date.now())));
}

// Include inactive accounts and the legacy device-wide chart, even before login.
function sweepStockHistory() {
  window.clearTimeout(expiryTimer);
  nextExpiry = Infinity;
  let earliest = Infinity;
  try {
    for (const key of Object.keys(localStorage).filter(isStockKey)) {
      for (const row of readAdditions(key)) {
        earliest = Math.min(earliest, Date.parse(row.at) + retention);
      }
    }
  } catch { /* Storage may be disabled in the WebView. */ }
  scheduleExpiry(earliest);
}

export function startStockRetention() {
  sweepStockHistory();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      sweepStockHistory();
      window.dispatchEvent(new Event("wms-stock-additions-updated"));
    }
  });
  window.addEventListener("storage", event => {
    if (event.key && isStockKey(event.key)) sweepStockHistory();
  });
}

export const loadRecordedStockAdditions = (userId: string, warehouseIds: string[]) =>
  warehouseIds.flatMap(id => readAdditions(stockKey(userId, id)));

const recordStockAdditions = (adjustments: InventoryAdjustment[], userId: string, requestId: string) => {
  if (!userId) return;
  const totals = new Map<string, number>();
  for (const row of adjustments) {
    if (row.amount > 0) totals.set(row.warehouse_id, (totals.get(row.warehouse_id) ?? 0) + row.amount);
  }
  for (const [id, units] of totals) {
    const key = stockKey(userId, id);
    const records = readAdditions(key);
    if (records.some(record => record.requestId === requestId)) continue;
    records.push({ at: new Date().toISOString(), units, requestId });
    try {
      localStorage.setItem(key, JSON.stringify(records.slice(-5000)));
      scheduleExpiry(Date.parse(records[records.length - 1].at) + retention);
    }
    catch { /* A local metric must never invalidate a committed stock adjustment. */ }
  }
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

export const saveSlotColorSettings = async (
  settings: Required<Omit<InventoryGlobalSettings, "new_item_day_threshold">>,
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

export class RejectedAdjustment extends Error {}

export const adjustWarehouseInventory = async (
  adjustments: InventoryAdjustment[],
  token: string,
  requestId: string,
) => {
  ensureConfigured();
  const response = await fetch(`${apiUrl}/rest/v1/rpc/apply_inventory_adjustments`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify({ adjustments, request_id: requestId }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    if (response.status === 400 && body?.code) throw new RejectedAdjustment(body.message);
    throw new Error(body?.message || `Could not adjust inventory (${response.status}).`);
  }
  recordStockAdditions(adjustments, userIdFromToken(token), requestId);
};

export const saveProductInventory = async (payload: {
  item_code: string;
  settings: Omit<ItemInventorySetting, "item_code">;
  global_settings: InventoryGlobalSettings;
  expected_settings: Omit<ItemInventorySetting, "item_code">;
  expected_global: InventoryGlobalSettings;
  stock: { warehouse_id: string; quantity: number; expected_quantity: number } | null;
  request_id: string;
}, token: string) => {
  ensureConfigured();
  const response = await fetch(`${apiUrl}/rest/v1/rpc/save_product_inventory`, {
    method: "POST", headers: headers(token), body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || `Could not save inventory (${response.status}).`);
  }
};

export const loadDashboardInventoryData = async (token: string) => {
  const [warehouses, rackCount, quantities, settings] = await Promise.all([
    fetchAll<{id: string}>("warehouses?select=id&order=id.asc", token),
    tableCount("warehouse_racks", token),
    fetchAll<WarehouseQuantity>("warehouse_item_quantities?select=item_code,quantity&order=id.asc", token),
    fetchAll<ItemInventorySetting>("item_inventory_settings?select=item_code,low_stock_threshold,bad_stock_quantity,status&order=item_code.asc", token),
  ]);
  return { warehouseCount: warehouses.length, warehouseIds: warehouses.map(row => row.id), rackCount, quantities, settings };
};
