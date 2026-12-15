import type { Dispatch, SetStateAction } from "react";
import {
  getSideSlotCount,
  getSlotKey,
  type DivisionAxis,
  type RackConfig,
  type ShelfSide,
} from "./constants";
import { pruneAssignments } from "./rackLayoutUtils";

type UseShelfDraftActionsParams = {
  draftRack: RackConfig;
  setDraftRack: Dispatch<SetStateAction<RackConfig>>;
  selectedShelfForSlots: string | null;
  setSelectedShelfForSlots: (value: string | null) => void;
  selectedSide: ShelfSide;
  setSelectedSide: (value: ShelfSide) => void;
  selectedEditorSlot: string | null;
  setSelectedEditorSlot: (value: string | null) => void;
};

/**
 * Encapsulates shelf and slot draft mutations for RackOverview.
 */
export function useShelfDraftActions({
  draftRack,
  setDraftRack,
  selectedShelfForSlots,
  setSelectedShelfForSlots,
  selectedSide,
  setSelectedSide,
  selectedEditorSlot,
  setSelectedEditorSlot,
}: UseShelfDraftActionsParams) {
  const updateShelf = (
    id: string,
    key: "name" | "height",
    value: string | number,
  ) => {
    setDraftRack((current) => {
      const shelves = current.shelves.map((shelf) =>
        shelf.id === id ? { ...shelf, [key]: value } : shelf,
      );
      return {
        ...current,
        shelves,
        assignments: pruneAssignments(shelves, current.assignments),
      };
    });
  };

  const addShelf = () => {
    const newShelfId = crypto.randomUUID();
    setSelectedShelfForSlots(newShelfId);
    setSelectedSide("front");
    setSelectedEditorSlot(null);
    setDraftRack((current) => ({
      ...current,
      shelves: [
        ...current.shelves,
        {
          id: newShelfId,
          name: `Shelf ${current.shelves.length + 1}`,
          slots: 0,
          slotSplits: {},
          depthSplit: false,
          backSlots: 0,
          backSlotSplits: {},
          height: 0.9,
        },
      ],
    }));
  };

  const setShelfDepthSplit = (id: string, split: boolean) => {
    const shelf = draftRack.shelves.find((entry) => entry.id === id);
    if (!shelf) return;
    if (split && Object.values(shelf.slotSplits).includes("Z")) return;
    if (!split && (shelf.backSlots ?? 0) > 0) return;
    setSelectedShelfForSlots(id);
    setSelectedSide("front");
    setSelectedEditorSlot(null);
    setDraftRack((current) => ({
      ...current,
      shelves: current.shelves.map((entry) =>
        entry.id === id ? { ...entry, depthSplit: split } : entry,
      ),
    }));
  };

  const addSlotToSelectedShelf = () => {
    if (!selectedShelfForSlots) return;
    const shelf = draftRack.shelves.find(
      (entry) => entry.id === selectedShelfForSlots,
    );
    if (!shelf || getSideSlotCount(shelf, selectedSide) >= 24) return;
    setSelectedEditorSlot(
      getSlotKey(
        shelf.id,
        getSideSlotCount(shelf, selectedSide),
        0,
        selectedSide,
      ),
    );
    setDraftRack((current) => ({
      ...current,
      shelves: current.shelves.map((entry) =>
        entry.id === selectedShelfForSlots
          ? selectedSide === "back"
            ? { ...entry, backSlots: Math.min(24, (entry.backSlots ?? 0) + 1) }
            : { ...entry, slots: Math.min(24, entry.slots + 1) }
          : entry,
      ),
    }));
  };

  const removeSlotFromSelectedShelf = (index: number) => {
    if (!selectedShelfForSlots) return;
    setSelectedEditorSlot(null);
    setDraftRack((current) => {
      const selectedShelf = current.shelves.find(
        (shelf) => shelf.id === selectedShelfForSlots,
      );
      if (
        !selectedShelf ||
        index >= getSideSlotCount(selectedShelf, selectedSide)
      )
        return current;
      const slotSplits = Object.fromEntries(
        Object.entries(
          selectedSide === "back"
            ? selectedShelf.backSlotSplits
            : selectedShelf.slotSplits,
        )
          .map(([slot, axis]) => [Number(slot), axis] as const)
          .filter(([slot]) => slot !== index)
          .map(([slot, axis]) => [slot > index ? slot - 1 : slot, axis]),
      );
      const shelves = current.shelves.map((shelf) =>
        shelf.id !== selectedShelfForSlots
          ? shelf
          : selectedSide === "back"
            ? {
                ...shelf,
                backSlots: (shelf.backSlots ?? 0) - 1,
                backSlotSplits: slotSplits,
              }
            : { ...shelf, slots: shelf.slots - 1, slotSplits },
      );
      const assignments = { ...current.assignments };
      for (
        let slot = index;
        slot < getSideSlotCount(selectedShelf, selectedSide);
        slot++
      ) {
        for (let part = 0; part < 2; part++) {
          const fromKey = getSlotKey(
            selectedShelfForSlots,
            slot + 1,
            part,
            selectedSide,
          );
          const toKey = getSlotKey(
            selectedShelfForSlots,
            slot,
            part,
            selectedSide,
          );
          delete assignments[toKey];
          if (assignments[fromKey]) assignments[toKey] = assignments[fromKey];
          delete assignments[fromKey];
        }
      }
      return {
        ...current,
        shelves,
        assignments: pruneAssignments(shelves, assignments),
      };
    });
  };

  const setSlotSplit = (
    shelfId: string,
    side: ShelfSide,
    slotIndex: number,
    axis: DivisionAxis | null,
  ) => {
    setSelectedShelfForSlots(shelfId);
    setSelectedSide(side);
    if (
      axis === "Z" &&
      draftRack.shelves.find((shelf) => shelf.id === shelfId)?.depthSplit
    )
      return;
    if (
      !axis &&
      draftRack.assignments[getSlotKey(shelfId, slotIndex, 0, side)] &&
      draftRack.assignments[getSlotKey(shelfId, slotIndex, 1, side)]
    )
      return;
    setSelectedEditorSlot(getSlotKey(shelfId, slotIndex, 0, side));
    setDraftRack((current) => {
      const shelves = current.shelves.map((shelf) => {
        if (shelf.id !== shelfId) return shelf;
        const slotSplits = {
          ...(side === "back" ? shelf.backSlotSplits : shelf.slotSplits),
        };
        if (axis) slotSplits[slotIndex] = axis;
        else delete slotSplits[slotIndex];
        return side === "back"
          ? { ...shelf, backSlotSplits: slotSplits }
          : { ...shelf, slotSplits };
      });
      const assignments = { ...current.assignments };
      if (!axis) {
        const wholeKey = getSlotKey(shelfId, slotIndex, 0, side);
        const secondKey = getSlotKey(shelfId, slotIndex, 1, side);
        if (!assignments[wholeKey] && assignments[secondKey]) {
          assignments[wholeKey] = assignments[secondKey];
        }
      }
      return {
        ...current,
        shelves,
        assignments: pruneAssignments(shelves, assignments),
      };
    });
  };

  const removeShelf = (id: string) => {
    if (selectedShelfForSlots === id) {
      setSelectedShelfForSlots(
        draftRack.shelves.find((shelf) => shelf.id !== id)?.id ?? null,
      );
    }
    if (selectedEditorSlot?.startsWith(`${id}:`)) setSelectedEditorSlot(null);
    setDraftRack((current) => {
      const shelves =
        current.shelves.length > 1
          ? current.shelves.filter((shelf) => shelf.id !== id)
          : current.shelves;
      return {
        ...current,
        shelves,
        assignments: pruneAssignments(shelves, current.assignments),
      };
    });
  };

  return {
    updateShelf,
    addShelf,
    setShelfDepthSplit,
    addSlotToSelectedShelf,
    removeSlotFromSelectedShelf,
    setSlotSplit,
    removeShelf,
  };
}
