export const rackData = [
  { zone: "A", occupancy: 92, color: 0xd7ad35 },
  { zone: "B", occupancy: 68, color: 0xe2bf58 },
  { zone: "C", occupancy: 74, color: 0xcaa331 },
  { zone: "D", occupancy: 41, color: 0x878b88 },
];

export type RackView = "Isometric" | "Top" | "Front" | "Side";
export type DivisionAxis = "X" | "Y" | "Z";
export type ShelfSide = "front" | "back";
export type ShelfConfig = {
  id: string;
  name: string;
  slots: number;
  slotSplits: Record<number, DivisionAxis>;
  depthSplit: boolean;
  backSlots: number;
  backSlotSplits: Record<number, DivisionAxis>;
  height: number;
};
export type RackConfig = {
  databaseId?: string;
  warehouseId?: string;
  name: string;
  length: number;
  width: number;
  height: number;
  separators: number;
  showRoof?: boolean;
  showFloor?: boolean;
  shelves: ShelfConfig[];
  x: number;
  y: number;
  z: number;
  rotationY: number;
  assignments: Record<string, string>;
};

export const getSlotKey = (
  shelfId: string,
  baseSlot: number,
  division: number,
  side: ShelfSide = "front",
) =>
  side === "back"
    ? `${shelfId}:back:${baseSlot}:${division}`
    : `${shelfId}:${baseSlot}:${division}`;

export const getShelfSides = (shelf: ShelfConfig): ShelfSide[] =>
  shelf.depthSplit ? ["front", "back"] : ["front"];

export const getSideSlotCount = (shelf: ShelfConfig, side: ShelfSide) =>
  side === "back" ? (shelf.backSlots ?? 0) : shelf.slots;

export const getSlotAxis = (
  shelf: ShelfConfig,
  baseSlot: number,
  side: ShelfSide = "front",
) =>
  (side === "back" ? shelf.backSlotSplits : shelf.slotSplits)?.[baseSlot] ??
  null;

export const getSlotPartCount = (
  shelf: ShelfConfig,
  baseSlot: number,
  side: ShelfSide = "front",
) => (getSlotAxis(shelf, baseSlot, side) ? 2 : 1);

export const getShelfLocations = (shelf: ShelfConfig) =>
  getShelfSides(shelf).flatMap((side) =>
    Array.from({ length: getSideSlotCount(shelf, side) }, (_, baseSlot) =>
      Array.from(
        { length: getSlotPartCount(shelf, baseSlot, side) },
        (_, division) => ({ side, baseSlot, division }),
      ),
    ).flat(),
  );

const partNames: Record<DivisionAxis, [string, string]> = {
  X: ["Left", "Right"],
  Y: ["Bottom", "Top"],
  Z: ["Front", "Back"],
};

export const getSlotPartName = (axis: DivisionAxis, part: number) =>
  partNames[axis][part];

export const getSlotLabel = (
  rackName: string,
  shelf: ShelfConfig,
  baseSlot: number,
  division: number,
  side: ShelfSide = "front",
) => {
  const axis = getSlotAxis(shelf, baseSlot, side);
  const sideLabel = shelf.depthSplit
    ? `-${side === "front" ? "Front" : "Back"}`
    : "";
  return `${rackName}-${shelf.name}${sideLabel}-S${baseSlot + 1}${axis ? `-${getSlotPartName(axis, division)}` : ""}`;
};

export const createDefaultShelves = (count = 1): ShelfConfig[] =>
  Array.from({ length: count }, (_, index) => ({
    id: crypto.randomUUID(),
    name: `Shelf ${index + 1}`,
    slots: 0,
    slotSplits: {},
    depthSplit: false,
    backSlots: 0,
    backSlotSplits: {},
    height: 0.9,
  }));

export const createSampleShelves = (count = 4): ShelfConfig[] =>
  createDefaultShelves(count).map((shelf) => ({ ...shelf, slots: 3 }));

export const viewDescriptions: Record<RackView, string> = {
  Isometric: "Angled view showing rack depth and multiple levels",
  Top: "Overhead view for finding aisles and rack positions",
  Front: "Front view for identifying the exact shelf and slot",
  Side: "Side view for inspecting shelf height and rack levels",
};
