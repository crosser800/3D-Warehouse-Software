import { useEffect, useRef, useState } from "react";
import { Minus, Plus, Search, X } from "lucide-react";
import { useAuth } from "../../auth/AuthContext";
import { adjustWarehouseInventory } from "../../data/inventorySettings";
import { loadWarehouses, type WarehouseOption } from "../../data/rackStorage";
import styles from "./AddDeductInventory.module.css";

type ItemOption = { code: string; name: string };
type AdjustmentRow = { id: string; query: string; itemCode: string; amount: string };
const newRow = (): AdjustmentRow => ({ id: crypto.randomUUID(), query: "", itemCode: "", amount: "" });

export default function AddDeductInventory({ items, initialWarehouseName, onClose, onSaved }: {
  items: ItemOption[];
  initialWarehouseName?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { session } = useAuth();
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [rows, setRows] = useState<AdjustmentRow[]>([newRow()]);
  const [activeRow, setActiveRow] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!session?.access_token) return;
    loadWarehouses(session.access_token).then((options) => {
      setWarehouses(options);
      setWarehouseId(options.find((warehouse) => warehouse.name === initialWarehouseName)?.id ?? options[0]?.id ?? "");
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load warehouses."));
  }, [initialWarehouseName, session?.access_token]);

  useEffect(() => {
    if (!activeRow) return;
    const closeSuggestions = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setActiveRow(null);
      }
    };
    document.addEventListener("mousedown", closeSuggestions);
    return () => document.removeEventListener("mousedown", closeSuggestions);
  }, [activeRow]);

  const updateRow = (id: string, patch: Partial<AdjustmentRow>) =>
    setRows((current) => current.map((row) => row.id === id ? { ...row, ...patch } : row));
  const addRow = (afterId: string) => setRows((current) => {
    const index = current.findIndex((row) => row.id === afterId);
    const next = [...current];
    next.splice(index + 1, 0, newRow());
    return next;
  });
  const removeRow = (id: string) => setRows((current) => current.length === 1 ? current : current.filter((row) => row.id !== id));

  const requestRef = useRef({ payload: "", id: "" });
  const submit = async () => {
    if (saving) return;
    if (!session?.access_token || !warehouseId) return;
    const adjustments = rows.map((row) => ({
      warehouse_id: warehouseId,
      item_code: row.itemCode,
      amount: Number(row.amount),
    }));
    if (rows.some((row, index) => !row.itemCode || !Number.isInteger(adjustments[index].amount) || adjustments[index].amount === 0)) {
      setError("Select an item and enter a nonzero whole number for every row.");
      return;
    }
    const payload = JSON.stringify(adjustments);
    if (requestRef.current.payload !== payload) requestRef.current = { payload, id: crypto.randomUUID() };
    setSaving(true);
    setError("");
    try {
      await adjustWarehouseInventory(adjustments, session.access_token, requestRef.current.id);
      window.dispatchEvent(new Event("wms-stock-additions-updated"));
      onSaved();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update inventory.");
    } finally { setSaving(false); }
  };

  return (
    <div className={styles.backdrop} role="presentation" onMouseDown={(event) => !saving && event.target === event.currentTarget && onClose()}>
      <section className={styles.modal} inert={saving} aria-busy={saving} role="dialog" aria-modal="true" aria-labelledby="inventory-adjustment-title">
        <header>
          <div><span>QUICK INVENTORY UPDATE</span><h2 id="inventory-adjustment-title">Add / Deduct Inventory</h2></div>
          <button type="button" onClick={onClose} aria-label="Close inventory adjustment"><X size={19} /></button>
        </header>
        <label className={styles.warehouse}>
          Warehouse
          <select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
            {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
          </select>
        </label>
        <div className={styles.columnLabels}><span /><span>Item code</span><span>Amount</span></div>
        <div className={styles.rows} ref={searchContainerRef}>
          {rows.map((row, rowIndex) => {
            const term = row.query.trim().toLowerCase();
            const matches = term
              ? items.filter((item) => `${item.code} ${item.name}`.toLowerCase().includes(term)).slice(0, 7)
              : items.slice(0, 7);
            return <div className={styles.row} key={row.id}>
              <div className={styles.rowButtons}>
                <button type="button" onClick={() => addRow(row.id)} title="Add another row" aria-label="Add another inventory row"><Plus size={17} /></button>
                {rows.length > 1 && <button type="button" onClick={() => removeRow(row.id)} title="Remove row" aria-label="Remove inventory row"><Minus size={15} /></button>}
              </div>
              <div className={`${styles.itemSearch} ${rowIndex >= rows.length - 2 ? styles.openUp : ""}`}>
                <Search size={16} />
                <input value={row.query} placeholder="Search item code or name" onFocus={() => setActiveRow(row.id)}
                  onChange={(event) => { updateRow(row.id, { query: event.target.value, itemCode: "" }); setActiveRow(row.id); }} />
                {row.query && <button type="button" className={styles.clearSearch} aria-label="Clear item search"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => { updateRow(row.id, { query: "", itemCode: "" }); setActiveRow(null); }}><X size={15} /></button>}
                {activeRow === row.id && <div className={styles.results}>
                  {matches.map((item) => <button type="button" key={item.code} onMouseDown={(event) => event.preventDefault()}
                    onClick={() => { updateRow(row.id, { query: `${item.code} — ${item.name}`, itemCode: item.code }); setActiveRow(null); }}>
                    <b>{item.code}</b><span>{item.name}</span>
                  </button>)}
                  {!matches.length && <p>No matching item code</p>}
                </div>}
              </div>
              <input className={styles.amount} type="number" step="1" value={row.amount} placeholder="6 or -6"
                onChange={(event) => updateRow(row.id, { amount: event.target.value })} />
            </div>;
          })}
        </div>
        <p className={styles.hint}>Positive numbers add stock. Negative numbers deduct stock.</p>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <footer><button type="button" onClick={onClose}>Cancel</button><button type="button" className={styles.submit} disabled={saving || !warehouseId} onClick={() => void submit()}>{saving ? "Applying..." : "Apply adjustments"}</button></footer>
      </section>
    </div>
  );
}
