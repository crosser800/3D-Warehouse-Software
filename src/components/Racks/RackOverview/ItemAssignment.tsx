import { Package, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useCatalog } from "../../../data/CatalogContext";
import styles from "./RackOverview.module.css";
import { useDeletionConfirmation } from "../../common/DeletionConfirmation";

type ItemAssignmentProps = {
  locationLabel: string | null;
  assignedSku: string | null;
  onAssign: (sku: string) => void;
  onClear: () => void;
};

export default function ItemAssignment({
  locationLabel,
  assignedSku,
  onAssign,
  onClear,
}: ItemAssignmentProps) {
  const confirmDelete = useDeletionConfirmation();
  const [query, setQuery] = useState("");
  const { items, loading, error } = useCatalog();
  const uniqueItems = useMemo(
    () => [...new Map(items.map((item) => [item[0], item])).values()],
    [items],
  );
  const selectedItem = uniqueItems.find(([sku]) => sku === assignedSku);
  const matches = uniqueItems
    .filter(([sku, name]) =>
      `${sku} ${name}`.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .slice(0, 50);

  return (
    <section className={styles.itemAssignmentPanel} aria-label="Item selection">
      <div className={styles.assignmentHeading}>
        <div>
          <span>ITEM SELECTION</span>
          <strong>Assign an item to this location</strong>
        </div>
      </div>
      {!locationLabel ? (
        <p className={styles.assignmentEmpty}>
          Select a storage location above to choose its item.
        </p>
      ) : (
        <>
          <div className={styles.itemAssignmentCurrent}>
            <Package size={20} aria-hidden="true" />
            <div>
              <small>{locationLabel}</small>
              <strong>
                {selectedItem?.[1] ?? assignedSku ?? "No item assigned"}
              </strong>
              {assignedSku && <span>{assignedSku}</span>}
            </div>
            {assignedSku && (
              <button
                type="button"
                onClick={async () => {
                  if (await confirmDelete({ title: "Clear item assignment?", message: `Remove ${assignedSku} from ${locationLabel}?`, confirmLabel: "Clear assignment" })) onClear();
                }}
                aria-label={`Clear item from ${locationLabel}`}
              >
                <X size={16} aria-hidden="true" /> Clear
              </button>
            )}
          </div>
          <label className={styles.assignmentSearch}>
            Search by SKU or item name
            <span>
              <Search size={18} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search code or product name..."
              />
            </span>
          </label>
          <div className={styles.inventoryChoices} aria-label="Available items">
            {matches.map(([sku, name, category]) => (
              <button
                type="button"
                key={sku}
                className={assignedSku === sku ? styles.chosenItem : ""}
                title={`${name} · ${category}`}
                aria-label={`${assignedSku === sku ? "Assigned" : "Assign"} ${sku}: ${name}`}
                onClick={() => onAssign(sku)}
                aria-pressed={assignedSku === sku}
              >
                <Package size={18} aria-hidden="true" />
                <span>
                  <strong>{sku}</strong>
                </span>
                <b>{assignedSku === sku ? "Assigned" : "Assign"}</b>
              </button>
            ))}
            {loading && (
              <div className={styles.inventorySkeletonList} aria-busy="true" aria-label="Loading item codes">
                {Array.from({ length: 4 }, (_, index) => (
                  <div className={styles.inventorySkeletonRow} key={index} />
                ))}
              </div>
            )}
            {error && <p>{error}</p>}
            {matches.length === 0 && !loading && !error && (
              <p>No items match your search.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
