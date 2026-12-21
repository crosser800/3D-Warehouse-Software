import { X } from "lucide-react";
import { getShelfLocations, getSlotKey, getSlotLabel, type RackConfig } from "./constants";
import ItemAssignment from "./ItemAssignment";
import styles from "./RackOverview.module.css";

export default function QuickSlotAssignment({ rack, slotKey, slotLabel, onSelect, onAssign, onClose }: {
  rack: RackConfig;
  slotKey: string | null;
  slotLabel: string;
  onSelect: (key: string, label: string) => void;
  onAssign: (sku: string | null) => void;
  onClose: () => void;
}) {
  return (
    <section className={styles.quickSlotEditor} aria-label={slotKey ? "Slot assignment" : "Choose a slot"}>
      <header className={styles.editorHeading}>
        <div>
          <span>ITEM ASSIGNMENT</span>
          <h3>{slotKey ? slotLabel : "Choose a slot"}</h3>
        </div>
        <button type="button" onClick={onClose} aria-label={slotKey ? "Close slot editor" : "Close slot list"}>
          <X size={16} aria-hidden="true" />
        </button>
      </header>
      {slotKey ? (
        <ItemAssignment key={slotKey} locationLabel={slotLabel}
          assignedSku={rack.assignments[slotKey] ?? null}
          onAssign={onAssign} onClear={() => onAssign(null)} />
      ) : (
        <div className={styles.quickSlotChooser}>
          {rack.shelves.flatMap(shelf => getShelfLocations(shelf).map(({ side, baseSlot, division }) => {
            const key = getSlotKey(shelf.id, baseSlot, division, side);
            const label = getSlotLabel(rack.name, shelf, baseSlot, division, side);
            return (
              <button type="button" key={key} onClick={() => onSelect(key, label)}>
                {label}<span>{rack.assignments[key] ?? "Empty"}</span>
              </button>
            );
          }))}
        </div>
      )}
    </section>
  );
}
