import { useEffect, useRef, useState } from "react";
import { Minus, Plus, Search, X } from "lucide-react";
import { useAuth } from "../../auth/AuthContext";
import { adjustWarehouseInventory, RejectedAdjustment, type InventoryAdjustment } from "../../data/inventorySettings";
import { loadWarehouses, type WarehouseOption } from "../../data/rackStorage";
import styles from "./AddDeductInventory.module.css";

type PendingAdjustment = { id: string; adjustments: InventoryAdjustment[] };

function readPending(key: string): PendingAdjustment | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const request: PendingAdjustment = JSON.parse(raw);
  if (!request.id || !request.adjustments?.length || !request.adjustments.every(row =>
    row.warehouse_id && row.warehouse_id === request.adjustments[0].warehouse_id &&
    row.item_code && Number.isSafeInteger(row.amount) && row.amount !== 0
  )) throw new Error("Invalid saved adjustment. Check stock before continuing.");
  return request;
}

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
  const storageKey = `wms-pending-adjustment:${session?.user.id}`;
  const [pending, setPending] = useState<PendingAdjustment | null>(null);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [rows, setRows] = useState<AdjustmentRow[]>([newRow()]);
  const [activeRow, setActiveRow] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!session?.access_token) return;
    let active = true;
    loadWarehouses(session.access_token).then((options) => {
      if (!active) return;
      const saved = readPending(storageKey);
      setPending(saved);
      setWarehouses(options);
      setWarehouseId(current => current || options.find((warehouse) => warehouse.name === initialWarehouseName)?.id || options[0]?.id || "");
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load warehouses."));
    return () => { active = false; };
  }, [initialWarehouseName, session?.access_token, storageKey]);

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

  const clearPending = (id: string) => {
    if (readPending(storageKey)?.id === id) localStorage.removeItem(storageKey);
    setPending(null);
  };

  const submit = async () => {
    if (saving) return;
    if (!session?.access_token || (!pending && !warehouseId)) return;
    const adjustments = pending?.adjustments ?? rows.map((row) => ({
      warehouse_id: warehouseId,
      item_code: row.itemCode,
      amount: Number(row.amount),
    }));
    if (!pending && rows.some((row, index) => !row.itemCode || !Number.isSafeInteger(adjustments[index].amount) || adjustments[index].amount === 0)) {
      setError("Select an item and enter a nonzero whole number for every row.");
      return;
    }
    const request = pending ?? { id: crypto.randomUUID(), adjustments };
    setSaving(true);
    setError("");
    try {
      const saved = readPending(storageKey);
      if (saved?.id !== pending?.id) {
        setPending(saved);
        setError("Another window changed this adjustment. Check stock before continuing.");
        return;
      }
      // Store before sending so a lost response can be retried with the same receipt.
      if (!pending) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(request));
        } catch {
          setError("Nothing sent. Enable device storage or free space to save a safe retry.");
          return;
        }
        setPending(request);
      }
      try {
        await adjustWarehouseInventory(adjustments, session.access_token, request.id);
      } catch (reason) {
        if (reason instanceof RejectedAdjustment) clearPending(request.id);
        throw reason;
      }
      clearPending(request.id);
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
        {pending ? <div className={styles.rows}>
          <p role="status">{saving ? "Sending adjustment..." : "Confirmation pending. Retry the same request to finish safely."}</p>
          <strong>{warehouses.find(w => w.id === pending.adjustments[0].warehouse_id)?.name ?? pending.adjustments[0].warehouse_id}</strong>
          {pending.adjustments.map((row, i) => <p key={i}>{row.item_code} {row.amount > 0 ? "+" : ""}{row.amount}</p>)}
        </div> : <>
        <label className={styles.warehouse}>
          Warehouse
          <select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
            {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
          </select>
        </label>
        <div className={styles.columnLabels}><span /><span>Item code</span><span>Amount</span></div>
        <div className={styles.rows} ref={searchContainerRef}>
          {rows.map((row) => {
            const term = row.query.trim().toLowerCase();
            const matches = term
              ? items.filter((item) => `${item.code} ${item.name}`.toLowerCase().includes(term)).slice(0, 7)
              : items.slice(0, 7);
            return <div className={styles.row} key={row.id}>
              <div className={styles.rowButtons}>
                <button type="button" onClick={() => addRow(row.id)} title="Add another row" aria-label="Add another inventory row"><Plus size={17} /></button>
                {rows.length > 1 && <button type="button" onClick={() => removeRow(row.id)} title="Remove row" aria-label="Remove inventory row"><Minus size={15} /></button>}
              </div>
              <div className={styles.itemSearch}>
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
        </>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <footer>
          {pending ? <button type="button" onClick={() => {
            if (window.confirm("Have you verified the stock? Forgetting this retry cannot undo a committed adjustment.")) {
              clearPending(pending.id);
              onSaved();
              onClose();
            }
          }}>Forget retry</button> : <button type="button" onClick={onClose}>Cancel</button>}
          <button type="button" className={styles.submit} disabled={saving || (!pending && !warehouseId)} onClick={() => void submit()}>{saving ? "Applying..." : pending ? "Retry adjustment" : "Apply adjustments"}</button></footer>
      </section>
    </div>
  );
}
