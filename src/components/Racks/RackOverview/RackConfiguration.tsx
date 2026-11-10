import type { Dispatch, SetStateAction } from "react";
import { X } from "lucide-react";
import styles from "./RackOverview.module.css";
import { useDeletionConfirmation } from "../../common/DeletionConfirmation";
import RackPreview3D from "./RackPreview3D";
import SlotEditor from "./SlotEditor";
import ItemAssignment from "./ItemAssignment";
import NumericField from "./NumericField";
import {
  getShelfLocations, getSlotAxis, getSlotKey, getSlotLabel,
  type DivisionAxis, type RackConfig, type ShelfSide,
} from "./constants";

type RackConfigurationProps = {
  editingRackName: string | null;
  draftRack: RackConfig;
  setDraftRack: Dispatch<SetStateAction<RackConfig>>;
  selectedEditorSlot: string | null;
  setSelectedEditorSlot: (value: string | null) => void;
  selectedShelfForSlots: string | null;
  setSelectedShelfForSlots: (value: string | null) => void;
  selectedSide: ShelfSide;
  setSelectedSide: (value: ShelfSide) => void;
  onClose: () => void;
  saveRack: () => void;
  updateShelf: (id: string, key: "name" | "height", value: string | number) => void;
  addShelf: () => void;
  removeShelf: (id: string) => void;
  setShelfDepthSplit: (id: string, split: boolean) => void;
  addSlotToSelectedShelf: () => void;
  removeSlotFromSelectedShelf: (index: number) => void;
  setSlotSplit: (shelfId: string, side: ShelfSide, slotIndex: number, axis: DivisionAxis | null) => void;
  selectEditorLocation: (key: string) => void;
};

export default function RackConfiguration({
  editingRackName, draftRack, setDraftRack, selectedEditorSlot, setSelectedEditorSlot,
  selectedShelfForSlots, setSelectedShelfForSlots, selectedSide, setSelectedSide,
  onClose, saveRack, updateShelf, addShelf, removeShelf, setShelfDepthSplit,
  addSlotToSelectedShelf, removeSlotFromSelectedShelf, setSlotSplit, selectEditorLocation,
}: RackConfigurationProps) {
  const confirmDelete = useDeletionConfirmation();
  const editorSlots = draftRack.shelves.flatMap((shelf) =>
    getShelfLocations(shelf).map(({ side, baseSlot, division }) => ({
      key: getSlotKey(shelf.id, baseSlot, division, side),
      label: getSlotLabel(
        draftRack.name || "Rack",
        shelf,
        baseSlot,
        division,
        side,
      ),
      shelfName: shelf.name,
      side,
      baseSlot,
      division,
      axis: getSlotAxis(shelf, baseSlot, side),
    })),
  );
  const selectedSlotDetails = editorSlots.find(
    (slot) => slot.key === selectedEditorSlot,
  );
  return (
          <div className={styles.editorBackdrop}>
            <div className={styles.rackEditor}>
              <div className={styles.editorHeading}>
                <div>
                  <span>{editingRackName ? "EDIT RACK" : "RACK EDITOR"}</span>
                  <h3>
                    {editingRackName
                      ? `Edit ${editingRackName}`
                      : "Configure a new rack"}
                  </h3>
                </div>
                <button
                  onClick={onClose}
                  aria-label="Close rack editor"
                >
                  <X size={16} />
                </button>
              </div>
              <div className={styles.rackPreview}>
                <RackPreview3D
                  rack={draftRack}
                  selectedSlot={selectedEditorSlot}
                  selectedShelfId={selectedShelfForSlots}
                  onSelectSlot={selectEditorLocation}
                />
                <p>
                  <strong>
                    {draftRack.shelves.reduce(
                      (total, shelf) => total + getShelfLocations(shelf).length,
                      0,
                    )}
                  </strong>
                  storage locations will be created
                  <small>
                    {draftRack.length}m × {draftRack.width}m ×{" "}
                    {draftRack.height}m
                  </small>
                </p>
              </div>
              <div className={styles.editorConfiguration}>
                <label>
                  Rack name
                  <input
                    value={draftRack.name}
                    readOnly={Boolean(editingRackName)}
                    onChange={(event) =>
                      setDraftRack({ ...draftRack, name: event.target.value })
                    }
                    placeholder="Example: Rack E1"
                  />
                </label>
                <div className={styles.editorGrid}>
                  <label>
                    Rack length (m)
                    <NumericField min={0.8} step={0.1} value={draftRack.length}
                      onValueChange={(length) => setDraftRack((current) => ({ ...current, length }))} />
                  </label>
                  <label>
                    Rack width (m)
                    <NumericField min={0.5} step={0.1} value={draftRack.width}
                      onValueChange={(width) => setDraftRack((current) => ({ ...current, width }))} />
                  </label>
                  <label>
                    Rack height (m)
                    <NumericField min={1} step={0.1} value={draftRack.height}
                      onValueChange={(height) => setDraftRack((current) => ({ ...current, height }))} />
                  </label>
                  <label>
                    Vertical separators
                    <NumericField integer min={0} max={12} step={1} value={draftRack.separators ?? 0}
                      onValueChange={(separators) => setDraftRack((current) => ({ ...current,
                        separators: Math.min(12, Math.max(0, Math.floor(separators))),
                      }))} />
                  </label>
                  <label>
                    Rotation Y (°)
                    <NumericField integer min={0} max={359} step={15} value={draftRack.rotationY ?? 0}
                      onValueChange={(rotationY) => setDraftRack((current) => ({ ...current,
                        rotationY: ((rotationY % 360) + 360) % 360,
                      }))} />
                  </label>
                </div>
                <div className={styles.shelfEditor}>
                  <div className={styles.shelfEditorHeader}>
                    <div>
                      <span>SHELF CONFIGURATION</span>
                      <strong>{draftRack.shelves.length} shelves</strong>
                    </div>
                    <button onClick={addShelf}>+ Add shelf</button>
                  </div>
                  <div className={styles.shelfList}>
                    {draftRack.shelves.map((shelf, index) => (
                      <div className={styles.shelfRow} key={shelf.id}>
                        <b>{index + 1}</b>
                        <label>
                          Shelf name
                          <input
                            value={shelf.name}
                            onChange={(event) =>
                              updateShelf(shelf.id, "name", event.target.value)
                            }
                          />
                        </label>
                        <label>
                          Shelf height (m)
                          <NumericField min={0.65} step={0.05} value={shelf.height}
                            onValueChange={(height) => updateShelf(shelf.id, "height", height)} />
                        </label>
                        <button
                          className={styles.removeShelf}
                          onClick={async () => {
                            if (await confirmDelete({ title: "Delete shelf?", message: `Delete “${shelf.name}” and all of its slots and assignments?`, confirmLabel: "Delete shelf" })) removeShelf(shelf.id);
                          }}
                          disabled={draftRack.shelves.length === 1}
                          aria-label={`Remove ${shelf.name}`}
                        >
                          <X size={14} />
                        </button>
                        <div className={styles.shelfDepthControl}>
                          <span>Depth layout</span>
                          <button
                            type="button"
                            aria-pressed={shelf.depthSplit}
                            onClick={() =>
                              setShelfDepthSplit(shelf.id, !shelf.depthSplit)
                            }
                            disabled={
                              shelf.depthSplit
                                ? shelf.backSlots > 0
                                : Object.values(shelf.slotSplits).includes("Z")
                            }
                          >
                            {shelf.depthSplit
                              ? "Front & back (change to single)"
                              : "Single depth (split front / back)"}
                          </button>
                          {shelf.depthSplit && shelf.backSlots > 0 && (
                            <small>
                              Remove back slots before returning to single
                              depth.
                            </small>
                          )}
                          {!shelf.depthSplit &&
                            Object.values(shelf.slotSplits).includes("Z") && (
                              <small>
                                Remove individual front/back slot splits before
                                dividing the shelf.
                              </small>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <SlotEditor
                  shelves={draftRack.shelves}
                  selectedShelfId={selectedShelfForSlots}
                  selectedSide={selectedSide}
                  onSelectShelf={(id) => {
                    setSelectedShelfForSlots(id);
                    setSelectedSide("front");
                    setSelectedEditorSlot(null);
                  }}
                  onSelectSide={(side) => {
                    setSelectedSide(side);
                    setSelectedEditorSlot(null);
                  }}
                  onAddSlot={addSlotToSelectedShelf}
                  onRemoveSlot={removeSlotFromSelectedShelf}
                  rackName={draftRack.name || "Rack"}
                  selectedLocation={selectedEditorSlot}
                  onSelectLocation={selectEditorLocation}
                  onSplitSlot={setSlotSplit}
                  assignments={draftRack.assignments}
                />
                <section className={styles.selectedStoragePanel}>
                  <div className={styles.assignmentHeading}>
                    <div>
                      <span>SELECTED STORAGE</span>
                      <strong>Choose a storage location to inspect</strong>
                    </div>
                    <b>{editorSlots.length} locations</b>
                  </div>
                  <div className={styles.slotPicker}>
                    {editorSlots.map((slot) => (
                      <button
                        type="button"
                        key={slot.key}
                        title={`${slot.label}${draftRack.assignments[slot.key] ? ` · ${draftRack.assignments[slot.key]}` : ""}`}
                        className={`${selectedEditorSlot === slot.key ? styles.selectedSlotButton : ""} ${draftRack.assignments[slot.key] ? styles.assignedSlotButton : ""}`}
                        onClick={() => selectEditorLocation(slot.key)}
                      >
                        <span>{slot.label}</span>
                        <small>
                          {draftRack.assignments[slot.key] ?? "Empty"}
                        </small>
                      </button>
                    ))}
                  </div>
                </section>
                <ItemAssignment
                  key={selectedEditorSlot ?? "none"}
                  locationLabel={selectedSlotDetails?.label ?? null}
                  assignedSku={
                    selectedEditorSlot
                      ? (draftRack.assignments[selectedEditorSlot] ?? null)
                      : null
                  }
                  onAssign={(sku) => {
                    if (!selectedEditorSlot) return;
                    setDraftRack((current) => ({
                      ...current,
                      assignments: {
                        ...current.assignments,
                        [selectedEditorSlot]: sku,
                      },
                    }));
                  }}
                  onClear={() => {
                    if (!selectedEditorSlot) return;
                    setDraftRack((current) => {
                      const assignments = { ...current.assignments };
                      delete assignments[selectedEditorSlot];
                      return { ...current, assignments };
                    });
                  }}
                />
                <div className={styles.editorActions}>
                  <button onClick={onClose}>
                    Cancel
                  </button>
                  <button onClick={saveRack}>
                    {editingRackName ? "Save changes" : "Add to scene"}
                  </button>
                </div>
              </div>
            </div>
          </div>
  );
}
