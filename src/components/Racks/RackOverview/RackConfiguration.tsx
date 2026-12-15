import { useEffect, useId, useRef, useState, type Dispatch, type KeyboardEvent, type SetStateAction } from "react";
import { ChevronLeft, ChevronRight, LayoutGrid, LocateFixed, X } from "lucide-react";
import styles from "./RackOverview.module.css";
import { useDeletionConfirmation } from "../../common/DeletionConfirmation";
import RackPreview3D from "./RackPreview3D";
import SlotEditor from "./SlotEditor";
import ItemAssignment from "./ItemAssignment";
import NumericField from "./NumericField";
import InspectorAccordion from "./InspectorAccordion";
import ShelfHeightVisualizer from "./ShelfHeightVisualizer";
import {
  getShelfLocations, getSlotAxis, getSlotKey, getSlotLabel,
  type DivisionAxis, type RackConfig, type ShelfSide,
} from "./constants";

type RackConfigurationProps = {
  compact: boolean;
  editingRackName: string | null;
  selectedRackCount: number;
  draftRack: RackConfig;
  setDraftRack: Dispatch<SetStateAction<RackConfig>>;
  selectedEditorSlot: string | null;
  setSelectedEditorSlot: (value: string | null) => void;
  selectedShelfForSlots: string | null;
  setSelectedShelfForSlots: (value: string | null) => void;
  selectedSide: ShelfSide;
  setSelectedSide: (value: ShelfSide) => void;
  onClose: () => void;
  onOpenPreview: () => void;
  onApproachRack: () => void;
  saveRack: () => void;
  updateShelf: (id: string, key: "name" | "height", value: string | number) => void;
  addShelf: () => void;
  removeShelf: (id: string) => void;
  setShelfDepthSplit: (id: string, split: boolean) => void;
  addSlotToSelectedShelf: () => void;
  removeSlotFromSelectedShelf: (index: number) => void;
  setSlotSplit: (shelfId: string, side: ShelfSide, slotIndex: number, axis: DivisionAxis | null) => void;
  selectEditorLocation: (key: string) => void;
  mode: "inspector" | "modal";
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  width: number;
  onWidthChange: (width: number) => void;
  validationError?: string | null;
};

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function RackConfiguration({
  editingRackName, selectedRackCount, draftRack, setDraftRack, selectedEditorSlot, setSelectedEditorSlot,
  selectedShelfForSlots, setSelectedShelfForSlots, selectedSide, setSelectedSide,
  onClose, onOpenPreview, onApproachRack, saveRack, updateShelf, addShelf, removeShelf, setShelfDepthSplit,
  addSlotToSelectedShelf, removeSlotFromSelectedShelf, setSlotSplit, selectEditorLocation,
  compact, mode, collapsed, onCollapsedChange, width, onWidthChange, validationError,
}: RackConfigurationProps) {
  const [resizing, setResizing] = useState(false);
  const [hoveredShelfId, setHoveredShelfId] = useState<string | null>(null);
  const confirmDelete = useDeletionConfirmation();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const headingId = useId();
  const nameInputId = useId();
  const nameErrorId = useId();

  useEffect(() => {
    if (mode !== "modal") return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const firstFocusable = dialog?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    if (!compact) firstFocusable?.focus();

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (compact || event.key !== "Tab" || !dialog) return;
      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus?.();
    };
  }, [mode, compact]);

  const handleResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 40 : 16;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onWidthChange(Math.min(680, width + step));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onWidthChange(Math.max(320, width - step));
    }
  };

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
  const preview = mode === "modal" && (
    <div className={styles.rackPreview}>
      <RackPreview3D
        rack={draftRack}
        selectedSlot={selectedEditorSlot}
        selectedShelfId={hoveredShelfId ?? selectedShelfForSlots}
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
          {draftRack.length}m × {draftRack.width}m × {draftRack.height}m
        </small>
      </p>
    </div>
  );
  const showRackNameField = mode === "modal" || selectedRackCount <= 1;

  return (
    <div
      className={
        mode === "modal"
          ? styles.editorBackdrop
          : `${styles.inspectorBackdrop} ${collapsed ? styles.inspectorCollapsed : ""} ${resizing ? styles.inspectorResizing : ""}`
      }
      style={mode === "inspector" ? { width: collapsed ? 42 : `min(${width}px, calc(100% - 24px))` } : undefined}
    >
      {mode === "inspector" && collapsed ? (
        <button
          type="button"
          className={styles.inspectorExpand}
          onClick={() => onCollapsedChange(false)}
          aria-label="Expand rack inspector"
          title="Expand rack inspector"
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
      ) : (
        <>
          {!compact && mode === "inspector" && (
            <div
              className={styles.inspectorResize}
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize rack inspector"
              aria-valuemin={320}
              aria-valuemax={680}
              aria-valuenow={width}
              tabIndex={0}
              onKeyDown={handleResizeKeyDown}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                const panel = event.currentTarget.parentElement;
                const bounds = panel?.getBoundingClientRect();
                let nextWidth = width;
                setResizing(true);
                const move = (moveEvent: PointerEvent) => {
                  if (!bounds) return;
                  nextWidth = Math.max(320, Math.min(680, bounds.right - 12 - moveEvent.clientX));
                  if (panel) panel.style.width = `${nextWidth}px`;
                };
                const stop = () => {
                  window.removeEventListener("pointermove", move);
                  window.removeEventListener("pointerup", stop);
                  window.removeEventListener("pointercancel", stop);
                  onWidthChange(nextWidth);
                  setResizing(false);
                };
                window.addEventListener("pointermove", move);
                window.addEventListener("pointerup", stop, { once: true });
                window.addEventListener("pointercancel", stop, { once: true });
              }}
            />
          )}
          <div
            ref={dialogRef}
            className={styles.rackEditor}
            role={!compact && mode === "modal" ? "dialog" : "region"}
            aria-modal={!compact && mode === "modal" ? true : undefined}
            aria-labelledby={headingId}
          >
            <div className={styles.editorHeading}>
              <div>
                <span>{mode === "inspector" ? "LIVE RACK LAYOUT" : editingRackName ? "EDIT RACK" : "RACK EDITOR"}</span>
                <h3 id={headingId}>
                  {mode === "inspector" && selectedRackCount > 1
                    ? `Edit ${selectedRackCount} selected racks`
                    : editingRackName
                    ? `Edit ${draftRack.name || editingRackName}`
                    : "Configure a new rack"}
                </h3>
              </div>
              {mode === "inspector" && (
                <button
                  type="button"
                  className={styles.openRackPreview}
                  onClick={onOpenPreview}
                  disabled={selectedRackCount !== 1}
                  title={selectedRackCount !== 1 ? "Select exactly one rack to open its preview" : "Open isolated rack preview and slot editor"}
                  aria-label="Open rack preview"
                >
                  <LayoutGrid size={16} aria-hidden="true" />
                </button>
              )}
              {mode === "inspector" && (
                <button
                  type="button"
                  className={styles.openRackPreview}
                  onClick={onApproachRack}
                  disabled={selectedRackCount !== 1}
                  title="Move camera to this rack"
                  aria-label="Approach rack"
                >
                  <LocateFixed size={16} aria-hidden="true" />
                </button>
              )}
              {(!compact || mode === "modal") && <button
                type="button"
                onClick={() => (mode === "inspector" ? onCollapsedChange(true) : onClose())}
                aria-label={mode === "inspector" ? "Collapse rack inspector" : "Close rack editor"}
                title={mode === "inspector" ? "Collapse inspector" : "Close editor"}
              >
                {mode === "inspector" ? <ChevronRight size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}
              </button>}
              {mode === "inspector" && (
                <button type="button" onClick={onClose} aria-label="Close rack inspector" title="Close inspector">
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            {!compact && preview}
            <div className={styles.editorConfiguration}>
              <InspectorAccordion title="Dimensions & Identity" defaultOpen>
                <div className={styles.propertyGrid}>
                  {showRackNameField && (
                    <>
                      <div className={styles.propertyRow}>
                        <label className={styles.propertyLabel} htmlFor={nameInputId}>Rack name</label>
                        <input
                          id={nameInputId}
                          value={draftRack.name}
                          onChange={(event) => setDraftRack((current) => ({ ...current, name: event.target.value }))}
                          placeholder={mode === "modal" ? "Example: Rack E1" : undefined}
                          aria-invalid={Boolean(validationError)}
                          aria-describedby={validationError ? nameErrorId : undefined}
                        />
                      </div>
                      {validationError && (
                        <p id={nameErrorId} className={styles.inlineFieldError} role="alert">
                          {validationError}
                        </p>
                      )}
                    </>
                  )}
                  <div className={styles.propertyRow}>
                    <span className={styles.propertyLabel}>Length (m)</span>
                    <NumericField
                      min={0.8}
                      step={0.1}
                      value={draftRack.length}
                      ariaLabel="Rack length (m)"
                      onValueChange={(length) => setDraftRack((current) => ({ ...current, length }))}
                    />
                  </div>
                  <div className={styles.propertyRow}>
                    <span className={styles.propertyLabel}>Width (m)</span>
                    <NumericField
                      min={0.5}
                      step={0.1}
                      value={draftRack.width}
                      ariaLabel="Rack width (m)"
                      onValueChange={(width) => setDraftRack((current) => ({ ...current, width }))}
                    />
                  </div>
                  <div className={styles.propertyRow}>
                    <span className={styles.propertyLabel}>Height (m)</span>
                    <NumericField
                      min={1}
                      step={0.1}
                      value={draftRack.height}
                      ariaLabel="Rack height (m)"
                      onValueChange={(height) => setDraftRack((current) => ({ ...current, height }))}
                    />
                  </div>
                  <div className={styles.propertyRow}>
                    <span className={styles.propertyLabel}>Rotation Y (°)</span>
                    <NumericField
                      integer
                      min={0}
                      max={359}
                      step={15}
                      value={draftRack.rotationY ?? 0}
                      ariaLabel="Rotation Y (degrees)"
                      onValueChange={(rotationY) =>
                        setDraftRack((current) => ({
                          ...current,
                          rotationY: ((rotationY % 360) + 360) % 360,
                        }))
                      }
                    />
                  </div>
                </div>
              </InspectorAccordion>

              {compact && preview && <InspectorAccordion title="Rack preview" defaultOpen={false}>{preview}</InspectorAccordion>}
              <InspectorAccordion title="Advanced Structure" defaultOpen={mode === "modal"}>
                <div className={styles.propertyGrid}>
                  <div className={styles.propertyRow}>
                    <span className={styles.propertyLabel}>Separators</span>
                    <NumericField
                      integer
                      min={0}
                      max={12}
                      step={1}
                      value={draftRack.separators ?? 0}
                      ariaLabel="Vertical separators"
                      onValueChange={(separators) =>
                        setDraftRack((current) => ({
                          ...current,
                          separators: Math.min(12, Math.max(0, Math.floor(separators))),
                        }))
                      }
                    />
                  </div>
                  <label className={styles.rackOption}>
                    <input
                      type="checkbox"
                      checked={draftRack.showRoof !== false}
                      onChange={(event) => setDraftRack((current) => ({ ...current, showRoof: event.target.checked }))}
                    />
                    <span>Show orange roof</span>
                  </label>
                  <label className={styles.rackOption}>
                    <input
                      type="checkbox"
                      checked={draftRack.showFloor !== false}
                      onChange={(event) => setDraftRack((current) => ({ ...current, showFloor: event.target.checked }))}
                    />
                    <span>Show base floor</span>
                  </label>
                </div>
              </InspectorAccordion>

              <InspectorAccordion
                title="Shelves"
                badge={`${draftRack.shelves.length}`}
                defaultOpen
                headerAction={
                  <button type="button" className={styles.accordionAddButton} onClick={addShelf}>
                    + Add shelf
                  </button>
                }
              >
                <p className={styles.shelfHelperText}>
                  Shelves stack upward from the floor. Changing a shelf’s height shifts shelves above it.
                </p>
                <div className={styles.shelfEditorLayout}>
                  {/* Vertical bar: shows each shelf proportional height bottom-to-top */}
                  <ShelfHeightVisualizer
                    shelves={draftRack.shelves}
                    rackHeight={draftRack.height}
                    activeShelfId={hoveredShelfId}
                    onHoverShelfId={setHoveredShelfId}
                  />
                  <div className={styles.shelfList}>
                  {[...draftRack.shelves].reverse().map((shelf, revIndex) => {
                    const shelfNumber = draftRack.shelves.length - revIndex;
                    return (
                    <div
                        className={`${styles.shelfRow} ${hoveredShelfId === shelf.id ? styles.shelfRowHighlight : ""}`}
                        key={shelf.id}
                        onMouseEnter={() => setHoveredShelfId(shelf.id)}
                        onMouseLeave={() => setHoveredShelfId(null)}
                      >
                      <b>{shelfNumber}</b>
                      <div className={styles.shelfQuickControls}>
                        <span>Front {shelf.slots} · Back {shelf.depthSplit ? shelf.backSlots : "—"}</span>
                        <button type="button" onClick={() => { setSelectedShelfForSlots(shelf.id); setSelectedSide("front"); }} aria-pressed={selectedShelfForSlots === shelf.id && selectedSide === "front"}>Front</button>
                        <button type="button" onClick={() => { setSelectedShelfForSlots(shelf.id); setSelectedSide("back"); }} disabled={!shelf.depthSplit} aria-pressed={selectedShelfForSlots === shelf.id && selectedSide === "back"}>Back</button>
                        <button type="button" onClick={() => setDraftRack((current) => ({ ...current, shelves: current.shelves.map((entry) => entry.id === shelf.id ? { ...entry, backSlots: entry.slots, backSlotSplits: { ...entry.slotSplits } } : entry) }))} disabled={!shelf.depthSplit}>Copy front to back</button>
                      </div>
                      <label>
                        Shelf name
                        <input
                          value={shelf.name}
                          onChange={(event) => updateShelf(shelf.id, "name", event.target.value)}
                        />
                      </label>
                      <label>
                        Height (m)
                        <NumericField
                          min={0.65}
                          step={0.05}
                          value={shelf.height}
                          ariaLabel={`${shelf.name} height (m)`}
                          onValueChange={(height) => updateShelf(shelf.id, "height", height)}
                        />
                      </label>
                      <button
                        type="button"
                        className={styles.removeShelf}
                        onClick={async () => {
                          const message =
                            selectedRackCount > 1
                              ? `Delete “${shelf.name}” from all ${selectedRackCount} selected racks? Its slots and assignments will also be removed.`
                              : `Delete “${shelf.name}” and all of its slots and assignments?`;
                          if (await confirmDelete({ title: "Delete shelf?", message, confirmLabel: "Delete shelf" })) removeShelf(shelf.id);
                        }}
                        disabled={draftRack.shelves.length === 1}
                        aria-label={`Remove ${shelf.name}`}
                        title={`Remove ${shelf.name}`}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                      {mode === "modal" && (
                        <div className={styles.shelfDepthControl}>
                          <span>Depth layout</span>
                          <button
                            type="button"
                            aria-pressed={shelf.depthSplit}
                            onClick={() => setShelfDepthSplit(shelf.id, !shelf.depthSplit)}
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
                            <small>Remove back slots before returning to single depth.</small>
                          )}
                          {!shelf.depthSplit && Object.values(shelf.slotSplits).includes("Z") && (
                            <small>Remove individual front/back slot splits before dividing the shelf.</small>
                          )}
                        </div>
                      )}
                    </div>
                    );
                  })}
                  </div>
                </div>
              </InspectorAccordion>

              {mode === "modal" && (
                <>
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
                    {editorSlots.length > 0 ? (
                      <div className={styles.slotPicker}>
                        {editorSlots.map((slot) => (
                          <button
                            type="button"
                            key={slot.key}
                            title={draftRack.assignments[slot.key] || slot.label}
                            aria-pressed={selectedEditorSlot === slot.key}
                            className={`${selectedEditorSlot === slot.key ? styles.selectedSlotButton : ""} ${draftRack.assignments[slot.key] ? styles.assignedSlotButton : ""}`}
                            onClick={() => selectEditorLocation(slot.key)}
                          >
                            <span>{draftRack.assignments[slot.key] || "Blank"}</span>
                            <small>{slot.label}</small>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className={styles.assignmentEmpty}>
                        <p>No storage locations yet. Add a slot to a shelf to inspect or assign items.</p>
                        <button
                          type="button"
                          className={styles.accordionAddButton}
                          onClick={addSlotToSelectedShelf}
                          disabled={!selectedShelfForSlots}
                        >
                          + Add slot to selected shelf
                        </button>
                      </div>
                    )}
                  </section>
                  <ItemAssignment
                    key={selectedEditorSlot ?? "none"}
                    locationLabel={selectedSlotDetails?.label ?? null}
                    assignedSku={selectedEditorSlot ? (draftRack.assignments[selectedEditorSlot] ?? null) : null}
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
                    <button type="button" onClick={onClose}>
                      Cancel
                    </button>
                    <button type="button" onClick={saveRack}>
                      {editingRackName ? "Save changes" : "Add to scene"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
