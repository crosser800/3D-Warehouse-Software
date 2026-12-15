import {
  getShelfLocations,
  getSlotKey,
  type RackConfig,
  type ShelfConfig,
} from "./constants";

export const pruneAssignments = (
  shelves: ShelfConfig[],
  assignments: Record<string, string>,
) => {
  const validKeys = new Set(
    shelves.flatMap((shelf) =>
      getShelfLocations(shelf).map(({ side, baseSlot, division }) =>
        getSlotKey(shelf.id, baseSlot, division, side),
      ),
    ),
  );
  return Object.fromEntries(
    Object.entries(assignments).filter(([key]) => validKeys.has(key)),
  );
};

export const applyLayoutChanges = (
  target: RackConfig,
  draft: RackConfig,
  baseline: RackConfig,
  touched: Set<string>,
): RackConfig => {
  const next = { ...target };
  const sharedFields = ["length", "width", "height", "separators", "showRoof", "showFloor", "rotationY"] as const;
  sharedFields.forEach((field) => {
    if (touched.has(field)) Object.assign(next, { [field]: draft[field] });
  });

  let shelves = target.shelves.map((shelf) => ({ ...shelf }));
  if (touched.has("shelves")) {
    shelves = draft.shelves.map((draftShelf) => {
      const baseIndex = baseline.shelves.findIndex((shelf) => shelf.id === draftShelf.id);
      if (baseIndex < 0) {
        return {
          ...structuredClone(draftShelf), id: crypto.randomUUID(), slots: 0, backSlots: 0,
          slotSplits: {}, backSlotSplits: {}, depthSplit: false,
        };
      }
      const targetShelf = target.shelves[baseIndex];
      if (!targetShelf) return { ...structuredClone(draftShelf), id: crypto.randomUUID(), slots: 0, backSlots: 0, slotSplits: {}, backSlotSplits: {}, depthSplit: false };
      const result = { ...targetShelf };
      if (touched.has(`shelfHeight:${baseIndex}`)) result.height = draftShelf.height;
      if (touched.has(`shelfName:${baseIndex}`)) result.name = draftShelf.name;
      return result;
    });
    shelves.push(...target.shelves.slice(baseline.shelves.length).map((shelf) => ({ ...shelf })));
  }
  next.shelves = shelves;
  next.assignments = pruneAssignments(shelves, target.assignments);
  return next;
};
