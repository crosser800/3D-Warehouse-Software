import { Plus, Trash2 } from "lucide-react";
import {
  getSlotAxis,
  getSlotKey,
  getSlotLabel,
  getSlotPartCount,
  getSideSlotCount,
  type DivisionAxis,
  type ShelfConfig,
  type ShelfSide,
} from "./constants";
import styles from "./RackOverview.module.css";
import { useDeletionConfirmation } from "../../common/DeletionConfirmation";

type SlotEditorProps = {
  shelves: ShelfConfig[];
  selectedShelfId: string | null;
  selectedSide: ShelfSide;
  onSelectShelf: (id: string) => void;
  onSelectSide: (side: ShelfSide) => void;
  onAddSlot: () => void;
  onRemoveSlot: (index: number) => void;
  rackName: string;
  selectedLocation: string | null;
  onSelectLocation: (key: string) => void;
  onSplitSlot: (
    shelfId: string,
    side: ShelfSide,
    slotIndex: number,
    axis: DivisionAxis | null,
  ) => void;
  assignments: Record<string, string>;
};

export default function SlotEditor({
  shelves,
  selectedShelfId,
  selectedSide,
  onSelectShelf,
  onSelectSide,
  onAddSlot,
  onRemoveSlot,
  rackName,
  selectedLocation,
  onSelectLocation,
  onSplitSlot,
  assignments,
}: SlotEditorProps) {
  const confirmDelete = useDeletionConfirmation();
  const selectedShelf =
    shelves.find((shelf) => shelf.id === selectedShelfId) ?? shelves[0];
  const locationPrefix = selectedShelf
    ? selectedSide === "back"
      ? `${selectedShelf.id}:back:`
      : `${selectedShelf.id}:`
    : "";
  const selectedSlotIndex =
    selectedShelf &&
    selectedLocation?.startsWith(locationPrefix) &&
    (selectedSide === "back" ||
      !selectedLocation.startsWith(`${selectedShelf.id}:back:`))
      ? Number(selectedLocation.split(":")[selectedSide === "back" ? 2 : 1])
      : null;
  const validSlotIndex =
    selectedSlotIndex !== null &&
    Number.isInteger(selectedSlotIndex) &&
    selectedSlotIndex >= 0 &&
    selectedSlotIndex <
      (selectedShelf ? getSideSlotCount(selectedShelf, selectedSide) : 0)
      ? selectedSlotIndex
      : null;
  const splitAxis =
    selectedShelf && validSlotIndex !== null
      ? getSlotAxis(selectedShelf, validSlotIndex, selectedSide)
      : null;
  const bothPartsOccupied = Boolean(
    selectedShelf &&
    validSlotIndex !== null &&
    assignments[
      getSlotKey(selectedShelf.id, validSlotIndex, 0, selectedSide)
    ] &&
    assignments[getSlotKey(selectedShelf.id, validSlotIndex, 1, selectedSide)],
  );
  const splitOptions: {
    axis: DivisionAxis | null;
    label: string;
    detail: string;
  }[] = [
    { axis: null, label: "Whole", detail: "One location" },
    { axis: "X", label: "Left / right", detail: "Width" },
    { axis: "Y", label: "Top / bottom", detail: "Height" },
    { axis: "Z", label: "Front / back", detail: "Depth" },
  ];

  return (
    <section className={styles.slotEditor}>
      <div className={styles.slotEditorHeader}>
        <div>
          <span>SLOT CONFIGURATION</span>
          <strong>Select a slot to choose its layout</strong>
        </div>
        <button
          type="button"
          onClick={onAddSlot}
          disabled={
            !selectedShelf ||
            getSideSlotCount(selectedShelf, selectedSide) >= 24
          }
        >
          <Plus size={15} aria-hidden="true" /> Add{" "}
          {selectedShelf?.depthSplit ? `${selectedSide} ` : ""}slot
        </button>
      </div>
      <label className={styles.slotShelfSelect}>
        Shelf to edit
        <select
          value={selectedShelf?.id ?? ""}
          onChange={(event) => onSelectShelf(event.target.value)}
        >
          {shelves.map((shelf) => (
            <option key={shelf.id} value={shelf.id}>
              {shelf.name} ·{" "}
              {shelf.slots + (shelf.depthSplit ? shelf.backSlots : 0)} slots
            </option>
          ))}
        </select>
      </label>
      {selectedShelf?.depthSplit && (
        <div
          className={styles.shelfSidePicker}
          role="group"
          aria-label="Shelf side to edit"
        >
          <span>Side to edit</span>
          <div>
            {(["front", "back"] as const).map((side) => (
              <button
                type="button"
                key={side}
                onClick={() => onSelectSide(side)}
                className={selectedSide === side ? styles.shelfSideActive : ""}
                aria-pressed={selectedSide === side}
              >
                {side === "front" ? "Front" : "Back"} ·{" "}
                {getSideSlotCount(selectedShelf, side)} slots
              </button>
            ))}
          </div>
          <small>
            Front and back have independent slots. Rotate the preview to inspect
            the back.
          </small>
        </div>
      )}
      {selectedShelf && getSideSlotCount(selectedShelf, selectedSide) > 0 ? (
        <div className={styles.slotEditorList}>
          {Array.from(
            { length: getSideSlotCount(selectedShelf, selectedSide) },
            (_, index) => (
              <div
                className={styles.slotEditorItem}
                key={`${selectedShelf.id}-${selectedSide}-${index}`}
              >
                <button
                  type="button"
                  className={`${styles.slotEditorSelect} ${validSlotIndex === index ? styles.slotEditorSelected : ""}`}
                  onClick={() =>
                    onSelectLocation(
                      getSlotKey(selectedShelf.id, index, 0, selectedSide),
                    )
                  }
                  aria-pressed={validSlotIndex === index}
                >
                  <span>Slot {index + 1}</span>
                  <small>
                    {getSlotAxis(selectedShelf, index, selectedSide)
                      ? splitOptions.find(
                          (option) =>
                            option.axis ===
                            getSlotAxis(selectedShelf, index, selectedSide),
                        )?.label
                      : "Whole · 1 location"}
                  </small>
                </button>
                <button
                  type="button"
                  className={styles.slotEditorRemove}
                  onClick={async () => {
                    if (await confirmDelete({ title: "Delete slot?", message: `Delete slot ${index + 1} and its item assignments?`, confirmLabel: "Delete slot" })) onRemoveSlot(index);
                  }}
                  aria-label={`Remove slot ${index + 1}`}
                  title={`Remove slot ${index + 1}`}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            ),
          )}
        </div>
      ) : (
        <p className={styles.slotEditorEmpty}>
          {selectedShelf?.depthSplit
            ? `The ${selectedSide} side`
            : "This shelf"}{" "}
          has no slots yet. Add a slot to see it in the preview.
        </p>
      )}
      {selectedShelf && validSlotIndex !== null && (
        <div className={styles.slotSplitPanel}>
          <div className={styles.slotSplitHeading}>
            <strong>
              {selectedShelf.depthSplit
                ? `${selectedSide === "front" ? "Front" : "Back"} `
                : ""}
              Slot {validSlotIndex + 1} layout
            </strong>
            <small>Only this slot will change.</small>
          </div>
          <div
            className={styles.slotSplitOptions}
            role="group"
            aria-label={`Split direction for slot ${validSlotIndex + 1}`}
          >
            {splitOptions
              .filter(
                (option) =>
                  !selectedShelf.depthSplit ||
                  option.axis !== "Z" ||
                  splitAxis === "Z",
              )
              .map((option) => (
                <button
                  type="button"
                  key={option.axis ?? "whole"}
                  className={
                    splitAxis === option.axis ? styles.slotSplitActive : ""
                  }
                  onClick={() =>
                    onSplitSlot(
                      selectedShelf.id,
                      selectedSide,
                      validSlotIndex,
                      option.axis,
                    )
                  }
                  aria-pressed={splitAxis === option.axis}
                  aria-describedby={
                    option.axis === null && splitAxis !== null && bothPartsOccupied
                      ? "slot-split-warning"
                      : undefined
                  }
                  disabled={
                    option.axis === null &&
                    splitAxis !== null &&
                    bothPartsOccupied
                  }
                  title={
                    option.axis === null &&
                    splitAxis !== null &&
                    bothPartsOccupied
                      ? "Clear one assigned item before merging these locations"
                      : undefined
                  }
                >
                  <strong>{option.label}</strong>
                  <small>{option.detail}</small>
                </button>
              ))}
          </div>
          {bothPartsOccupied && splitAxis && (
            <p id="slot-split-warning" className={styles.slotSplitWarning}>
              Clear one assigned item before changing this slot back to Whole.
            </p>
          )}
          <div className={styles.slotSplitLocations}>
            <span>Resulting locations</span>
            <div>
              {Array.from(
                { length: getSlotPartCount(selectedShelf, validSlotIndex) },
                (_, part) => {
                  const key = getSlotKey(
                    selectedShelf.id,
                    validSlotIndex,
                    part,
                    selectedSide,
                  );
                  return (
                    <button
                      type="button"
                      key={key}
                      className={
                        selectedLocation === key
                          ? styles.slotSplitLocationActive
                          : ""
                      }
                      onClick={() => onSelectLocation(key)}
                      aria-pressed={selectedLocation === key}
                    >
                      {getSlotLabel(
                        rackName,
                        selectedShelf,
                        validSlotIndex,
                        part,
                        selectedSide,
                      )}
                    </button>
                  );
                },
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
