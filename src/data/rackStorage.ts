import {
  getSlotLabel,
  type RackConfig,
  type ShelfConfig,
  type ShelfSide,
} from "../components/Racks/RackOverview/constants";
import type { WarehouseSceneObject } from "../components/Racks/RackOverview/warehouseSceneObjects";

const supabaseUrl = import.meta.env.VITE_HISTORY_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_HISTORY_SUPABASE_KEY as string | undefined;

type RackRow = {
  id: string;
  warehouse_id: string;
  rack_name: string;
  position_x: number;
  position_y: number;
  position_z: number;
  rotation_y: number;
  length: number;
  width: number;
  height: number;
  separators: number;
  configuration: {
    shelves?: ShelfConfig[];
    assignments?: Record<string, string>;
    showRoof?: boolean;
    showFloor?: boolean;
  };
};

const getUserId = (accessToken: string) => {
  try {
    const payload = accessToken.split(".")[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")));
    return typeof decoded.sub === "string" ? decoded.sub : null;
  } catch {
    return null;
  }
};

const request = async <T>(path: string, accessToken: string, init?: RequestInit) => {
  if (!supabaseUrl || !supabaseKey) throw new Error("Rack storage is not configured.");
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || body?.hint || `Rack storage request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
};

const fromRow = (row: RackRow): RackConfig => ({
  databaseId: row.id,
  warehouseId: row.warehouse_id,
  name: row.rack_name,
  x: row.position_x,
  y: row.position_y,
  z: row.position_z,
  rotationY: row.rotation_y,
  length: row.length,
  width: row.width,
  height: row.height,
  separators: row.separators,
  showRoof: row.configuration?.showRoof ?? true,
  showFloor: row.configuration?.showFloor ?? true,
  shelves: row.configuration?.shelves ?? [],
  assignments: row.configuration?.assignments ?? {},
});

type LayoutRows = { revision: string; racks: RackRow[]; objects: WarehouseSceneObjectRow[] };
export const loadWarehouseLayout = async (token: string, warehouseId: string) => {
  const result = await request<LayoutRows>("rpc/load_warehouse_layout", token, {
    method: "POST", body: JSON.stringify({ target: warehouseId }),
  });
  return { revision: result.revision, racks: result.racks.map(fromRow), objects: result.objects.map(fromSceneObjectRow) };
};
export const saveWarehouseLayout = async (warehouseId: string, revision: string, racks: RackConfig[], objects: WarehouseSceneObject[], requestId: string, token: string) => {
  const result = await request<LayoutRows>("rpc/save_warehouse_layout", token, {
    method: "POST", body: JSON.stringify({ target: warehouseId, expected_revision: revision, request_id: requestId,
      racks: racks.map((r) => ({ id: r.databaseId, rack_name: r.name.trim(), position_x: r.x, position_y: r.y ?? 0, position_z: r.z, rotation_y: r.rotationY ?? 0, length: r.length, width: r.width, height: r.height, separators: r.separators ?? 0,
        configuration: { shelves: r.shelves, assignments: r.assignments, showRoof: r.showRoof !== false, showFloor: r.showFloor !== false } })),
      objects: objects.map((o) => ({ id: o.id, object_name: o.name, object_type: o.kind, position_x: o.x, position_y: o.y, position_z: o.z, rotation_y: o.rotationY,
        configuration: { width: o.width, height: o.height, depth: o.depth, runGap: o.runGap, riseGap: o.riseGap, steps: o.steps, stackSlots: o.stackSlots ?? 0, assignments: o.assignments ?? {} } })),
    }),
  });
  return { revision: result.revision, racks: result.racks.map(fromRow), objects: result.objects.map(fromSceneObjectRow) };
};

export type WarehouseOption = { id: string; name: string };

type WarehouseSceneObjectRow = {
  id: string; warehouse_id: string; object_name: string; object_type: "wall" | "stairs" | "stillage";
  position_x: number; position_y: number; position_z: number; rotation_y: number;
  configuration: Pick<WarehouseSceneObject, "width" | "height" | "depth" | "runGap" | "riseGap" | "steps" | "stackSlots" | "assignments">;
};
const fromSceneObjectRow = (row: WarehouseSceneObjectRow): WarehouseSceneObject => ({
  id: row.id, name: row.object_name, kind: row.object_type,
  x: row.position_x, y: row.position_y, z: row.position_z, rotationY: row.rotation_y,
  ...row.configuration,
});

export const loadWarehouseSceneObjects = async (accessToken: string, warehouseId: string) => {
  const rows = await request<WarehouseSceneObjectRow[]>(
    `warehouse_scene_objects?select=*&warehouse_id=eq.${encodeURIComponent(warehouseId)}&order=created_at.asc`, accessToken,
  );
  return rows.map(fromSceneObjectRow);
};

export const loadWarehouses = (accessToken: string) =>
  request<WarehouseOption[]>("warehouses?select=id,name&order=name.asc", accessToken);

export const loadCurrentUserRole = async (accessToken: string) => {
  const userId = getUserId(accessToken);
  if (!userId) return null;
  const rows = await request<{ role: string }[]>(`profiles?select=role&id=eq.${encodeURIComponent(userId)}`, accessToken);
  return rows[0]?.role ?? null;
};

export const removeWarehouse = (warehouseId: string, accessToken: string) =>
  request<void>(`warehouses?id=eq.${encodeURIComponent(warehouseId)}`, accessToken, { method: "DELETE" });

export const createWarehouse = async (name: string, accessToken: string) => {
  const userId = getUserId(accessToken);
  if (!userId) throw new Error("The signed-in account could not be identified.");
  const rows = await request<WarehouseOption[]>("warehouses?select=id,name", accessToken, {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      name: name.trim(),
      mapping: { warehouseName: name.trim(), racks: [] },
      created_by: userId,
      updated_by: userId,
    }),
  });
  if (!rows[0]) throw new Error("Supabase did not return the new warehouse.");
  return rows[0];
};

export const loadRacks = async (accessToken: string, warehouseId: string) => {
  const rows = await request<RackRow[]>(
    `warehouse_racks?select=*&warehouse_id=eq.${encodeURIComponent(warehouseId)}&order=created_at.asc`,
    accessToken,
  );
  return rows.map(fromRow);
};

export type ItemRackLocation = {
  warehouseId: string;
  warehouseName: string;
  rackId: string;
  rackName: string;
  shelfName: string;
  slotLabel: string;
  slotKey: string;
};

export type RackLocationFocus = ItemRackLocation & {
  itemCode: string;
  itemName: string;
};

export const loadItemRackLocations = async (
  itemCode: string,
  accessToken: string,
): Promise<ItemRackLocation[]> => {
  if (!itemCode) return [];
  const warehouses = await loadWarehouses(accessToken);
  const rackGroups = await Promise.all(
    warehouses.map(async (warehouse) => ({
      warehouse,
      racks: await loadRacks(accessToken, warehouse.id),
    })),
  );
  return rackGroups.flatMap(({ warehouse, racks }) =>
    racks.flatMap((rack) =>
      Object.entries(rack.assignments)
        .filter(([, assignedCode]) => assignedCode === itemCode)
        .flatMap(([slotKey]) => {
          const parts = slotKey.split(":");
          const shelf = rack.shelves.find((entry) => entry.id === parts[0]);
          if (!shelf) return [];
          const isBack = parts[1] === "back";
          const side: ShelfSide = isBack ? "back" : "front";
          const baseSlot = Number(parts[isBack ? 2 : 1]);
          const division = Number(parts[isBack ? 3 : 2]);
          if (!Number.isFinite(baseSlot) || !Number.isFinite(division)) return [];
          return [{
            warehouseId: warehouse.id,
            warehouseName: warehouse.name,
            rackId: rack.databaseId ?? rack.name,
            rackName: rack.name,
            shelfName: shelf.name,
            slotLabel: getSlotLabel(rack.name, shelf, baseSlot, division, side),
            slotKey,
          }];
        }),
    ),
  );
};
