import { LocateFixed, Plus, Trash2, X } from "lucide-react";
import type { WarehouseSceneObject } from "./warehouseSceneObjects";
import ItemAssignment from "./ItemAssignment";
import NumericField from "./NumericField";
import InspectorAccordion from "./InspectorAccordion";
import { useDeletionConfirmation } from "../../common/DeletionConfirmation";
import styles from "./RackOverview.module.css";

export default function SceneObjectConfiguration({
  object,
  assigning,
  onApproach,
  onChange,
  onClose,
  selectedSlot,
  onSelectSlot,
}: {
  object: WarehouseSceneObject;
  assigning: boolean;
  onApproach: () => void;
  onChange: (next: WarehouseSceneObject) => void;
  onClose: () => void;
  selectedSlot: string | null;
  onSelectSlot: (slot: string | null) => void;
}) {
  const confirmDelete = useDeletionConfirmation();
  const slotCount = Math.max(0, Math.floor(object.stackSlots ?? 0));
  const slotPrefix = `${object.id}:stack:`;
  const selectedIndex = selectedSlot?.startsWith(slotPrefix)
    ? Number(selectedSlot.slice(slotPrefix.length))
    : -1;
  const selectedLocation =
    Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex < slotCount
      ? `${object.name}-S${selectedIndex + 1}`
      : null;
  const assignments = object.assignments ?? {};

  const removeSlot = async (index: number) => {
    const label = `${object.name}-S${index + 1}`;
    const confirmed = await confirmDelete({
      title: "Delete stacking slot?",
      message: `Delete ${label} and any assigned item?`,
      confirmLabel: "Delete slot",
    });
    if (!confirmed) return;
    const nextAssignments = Object.fromEntries(
      Object.entries(assignments).flatMap(([key, sku]) => {
        if (!key.startsWith(slotPrefix)) return [[key, sku]];
        const assignedIndex = Number(key.slice(slotPrefix.length));
        if (!Number.isInteger(assignedIndex) || assignedIndex === index) return [];
        return [[`${slotPrefix}${assignedIndex > index ? assignedIndex - 1 : assignedIndex}`, sku]];
      }),
    );
    if (selectedIndex === index) onSelectSlot(null);
    else if (selectedIndex > index) onSelectSlot(`${slotPrefix}${selectedIndex - 1}`);
    onChange({ ...object, stackSlots: slotCount - 1, assignments: nextAssignments });
  };

  const renderField = (
    key: keyof WarehouseSceneObject,
    label: string,
    opts?: { step?: number; min?: number; max?: number; integer?: boolean },
  ) => (
    <div className={styles.propertyRow} key={key}>
      <span className={styles.propertyLabel}>{label}</span>
      <NumericField
        step={opts?.step ?? 0.1}
        min={opts?.min}
        max={opts?.max}
        integer={opts?.integer}
        value={Number(object[key])}
        ariaLabel={label}
        onValueChange={(value) =>
          onChange({
            ...object,
            [key]: key === "rotationY" ? ((value % 360) + 360) % 360 : value,
          })
        }
      />
    </div>
  );

  return (
    <section className={styles.sceneObjectConfig} aria-label={`${object.name} configuration`}>
      <header>
        <div>
          <span>{assigning ? "ITEM ASSIGNMENT" : `${object.kind.toUpperCase()} CONFIGURATION`}</span>
          <h3>{object.name}</h3>
        </div>
        {!assigning && (
          <button type="button" className={styles.openRackPreview} onClick={onApproach}
            title={`Move camera to ${object.name}`} aria-label={`Approach ${object.kind}`}>
            <LocateFixed size={16} aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Close configuration" title="Close configuration">
          <X size={16} aria-hidden="true" />
        </button>
      </header>
      <div className={styles.sceneObjectBody}>
        <InspectorAccordion title="Dimensions" defaultOpen={!assigning}>
          <div className={styles.propertyGrid}>
            {object.kind === "wall" ? (
              <>
                {renderField("width", "Wall length (m)", { min: 0.2 })}
                {renderField("height", "Wall height (m)", { min: 0.2 })}
                {renderField("depth", "Thickness (m)", { min: 0.05 })}
              </>
            ) : object.kind === "stairs" ? (
              <>
                {renderField("width", "Stair width (m)", { min: 0.3 })}
                {renderField("steps", "Steps", { min: 1, step: 1, integer: true })}
                {renderField("runGap", "Run gap (m)", { min: 0.1, step: 0.05 })}
                {renderField("riseGap", "Rise gap (m)", { min: 0.05, step: 0.05 })}
              </>
            ) : (
              <>
                {renderField("depth", "Length (m)", { min: 0.2 })}
                {renderField("width", "Width (m)", { min: 0.2 })}
                {renderField("height", "Height (m)", { min: 0.2 })}
              </>
            )}
          </div>
        </InspectorAccordion>

        <InspectorAccordion title="Transform & Position" defaultOpen={false}>
          <div className={styles.propertyGrid}>
            {renderField("x", "Position X (m)")}
            {renderField("y", "Position Y (m)")}
            {renderField("z", "Position Z (m)")}
            {renderField("rotationY", "Rotation Y (°)", { min: 0, max: 359, step: 15, integer: true })}
          </div>
        </InspectorAccordion>

        {object.kind === "stillage" && (
          <>
            <InspectorAccordion
              title="Stacking Slots"
              badge={`${slotCount}`}
              defaultOpen
              headerAction={
                <button
                  type="button"
                  className={styles.accordionAddButton}
                  onClick={() => {
                    onSelectSlot(`${slotPrefix}${slotCount}`);
                    onChange({ ...object, stackSlots: slotCount + 1 });
                  }}
                >
                  <Plus size={14} aria-hidden="true" /> Add slot
                </button>
              }
            >
              {slotCount > 0 ? (
                <div className={`${styles.slotEditorList} ${styles.stillageSlotList}`}>
                  {Array.from({ length: slotCount }, (_, index) => {
                    const key = `${slotPrefix}${index}`;
                    return (
                      <div className={styles.slotEditorItem} key={key}>
                        <button
                          type="button"
                          className={`${styles.slotEditorSelect} ${selectedSlot === key ? styles.slotEditorSelected : ""}`}
                          aria-pressed={selectedSlot === key}
                          onClick={() => onSelectSlot(key)}
                        >
                          <span>{assignments[key] ?? "Blank"}</span>
                          <small>{object.name}-S{index + 1}</small>
                        </button>
                        <button
                          type="button"
                          className={styles.slotEditorRemove}
                          onClick={() => void removeSlot(index)}
                          aria-label={`Remove ${object.name}-S${index + 1}`}
                          title="Remove slot"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className={styles.slotEditorEmpty}>
                  No stacking slots yet. Add a slot above to assign items.
                </p>
              )}
            </InspectorAccordion>
            <ItemAssignment
              key={selectedSlot ?? "no-stillage-slot"}
              locationLabel={selectedLocation}
              assignedSku={selectedLocation && selectedSlot ? (assignments[selectedSlot] ?? null) : null}
              onAssign={(sku) =>
                selectedSlot && onChange({ ...object, assignments: { ...assignments, [selectedSlot]: sku } })
              }
              onClear={() => {
                if (!selectedSlot) return;
                const next = { ...assignments };
                delete next[selectedSlot];
                onChange({ ...object, assignments: next });
              }}
            />
          </>
        )}
      </div>
    </section>
  );
}
