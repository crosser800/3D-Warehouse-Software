import { useState } from "react";
import { useCatalog } from "../../../data/CatalogContext";
import styles from "./RackOverview.module.css";

export default function QuickSlotAssignment({ slotLabel, assignedSku, onAssign, onClose }: {
  slotLabel: string;
  assignedSku: string | null;
  onAssign: (sku: string | null) => void;
  onClose: () => void;
}) {
  const { items, loading, error } = useCatalog();
  const [query, setQuery] = useState("");
  const matches = [...new Map(items.map((item) => [item[0], item])).values()]
    .filter(([sku, name]) => `${sku} ${name}`.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 20);
  return <section className={styles.quickSlotEditor} aria-label={`Edit ${slotLabel}`}>
    <div className={styles.quickSlotHeading}><strong>{slotLabel}</strong><button type="button" onClick={onClose} aria-label="Close slot editor">×</button></div>
    <p>Assigned item: <strong>{assignedSku ?? "None"}</strong></p>
    <label>Replace item<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search SKU or item name" /></label>
    <div className={styles.quickSlotResults}>
      {matches.map(([sku, name]) => <button type="button" key={sku} onClick={() => onAssign(sku)} aria-pressed={assignedSku === sku}><strong>{sku}</strong><span>{name}</span></button>)}
      {loading && <span>Loading items…</span>}
      {error && <span>{error}</span>}
      {!loading && !error && matches.length === 0 && <span>No matching items</span>}
    </div>
    <button type="button" onClick={() => onAssign(null)} disabled={!assignedSku}>Clear assignment</button>
  </section>;
}
