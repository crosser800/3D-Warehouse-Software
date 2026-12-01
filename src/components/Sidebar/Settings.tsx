import { useEffect, useState } from "react";
import {
  Check,
  Database,
  FolderPlus,
  HardDrive,
  Plus,
  Palette,
  RefreshCw,
  Server,
} from "lucide-react";
import { useCatalog } from "../../data/CatalogContext";
import { useAuth } from "../../auth/AuthContext";
import styles from "./Settings.module.css";
import { createWarehouse, loadCurrentUserRole, loadWarehouses, removeWarehouse, type WarehouseOption } from "../../data/rackStorage";
import ColorPicker from "../common/ColorPicker";
import { useSlotColors } from "../../data/SlotColorContext";
import type { SlotColorRole } from "../Racks/RackOverview/slotColors";

export default function Settings({ onHome: _onHome }: { onHome: () => void }) {
  const { categories, refresh } = useCatalog();
  const { session } = useAuth();
  const { colors, saving: savingSlotColors, error: slotColorError, saveColors } = useSlotColors();
  const [slotColorDraft, setSlotColorDraft] = useState(colors);
  const [slotColorsSaved, setSlotColorsSaved] = useState(false);
  const [rackHoverHighlight, setRackHoverHighlight] = useState(() => localStorage.getItem("wms-rack-hover-highlight") !== "false");
  const [rackHoverColor, setRackHoverColor] = useState(() => localStorage.getItem("wms-rack-hover-color") || "#f28c28");
  const updateRackHoverHighlight = (enabled: boolean, color = rackHoverColor) => {
    setRackHoverHighlight(enabled);
    setRackHoverColor(color);
    localStorage.setItem("wms-rack-hover-highlight", String(enabled));
    localStorage.setItem("wms-rack-hover-color", color);
    window.dispatchEvent(new CustomEvent("wms-rack-hover-highlight", { detail: { enabled, color } }));
  };
  useEffect(() => setSlotColorDraft(colors), [colors]);
  const updateSlotColor = (role: SlotColorRole, value: string) =>
    setSlotColorDraft((current) => ({ ...current, [role]: value }));
  const persistSlotColors = async () => {
    setSlotColorsSaved(false);
    try {
      await saveColors(slotColorDraft);
      setSlotColorsSaved(true);
      window.setTimeout(() => setSlotColorsSaved(false), 2500);
    } catch { /* The context exposes the save error. */ }
  };
  const [categoryList, setCategoryList] = useState(
    categories.filter((category) => category !== "All"),
  );
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [warehouseError, setWarehouseError] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [warehouseName, setWarehouseName] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedWarehouse, setSelectedWarehouse] = useState("");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncedAt, setSyncedAt] = useState("Not synced yet");
  const [autoSync, setAutoSync] = useState(true);
  const [syncCountdown, setSyncCountdown] = useState(300);
  const autoSyncSeconds = 300;
  const [storage, setStorage] = useState<{ usedBytes: number; remainingBytes: number; quotaBytes: number } | null>(null);
  const [storageError, setStorageError] = useState("");
  const [storageLoading, setStorageLoading] = useState(false);
  const loadStorage = async () => {
    if (!session?.access_token) { setStorageError("Sign in to view Storage usage."); return; }
    const url = import.meta.env.VITE_HISTORY_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_HISTORY_SUPABASE_KEY as string | undefined;
    if (!url || !key) { setStorageError("Account Storage is not configured."); return; }
    setStorageLoading(true); setStorageError("");
    try {
      const headers = { apikey: key, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" };
      let usedBytes = 0;
      for (const bucket of ["item-images", "category-images"]) {
        let offset = 0;
        while (true) {
          const response = await fetch(`${url}/storage/v1/object/list/${encodeURIComponent(bucket)}`, { method: "POST", headers, body: JSON.stringify({ prefix: "", limit: 1000, offset }) });
          const data = await response.json();
          if (!response.ok) throw new Error(data.message || data.error || `Could not read ${bucket} Storage.`);
          for (const object of data as Array<{ metadata?: { size?: number } | null }>) usedBytes += Number(object.metadata?.size) || 0;
          if (data.length < 1000) break;
          offset += data.length;
        }
      }
      const quotaBytes = 1_000_000_000;
      setStorage({ usedBytes, remainingBytes: Math.max(0, quotaBytes - usedBytes), quotaBytes });
    } catch (error) { setStorageError(error instanceof Error ? error.message : "Could not load Storage usage."); }
    finally { setStorageLoading(false); }
  };
  useEffect(() => { void loadStorage(); }, [session?.access_token]);
  const usedPercent = storage?.quotaBytes ? Math.min(100, storage.usedBytes / storage.quotaBytes * 100) : 0;
  const freePercent = Math.max(0, 100 - usedPercent);
  const formatMb = (bytes: number) => `${(bytes / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 0 })} MB`;
  const addCategory = () => {
    const value = categoryName.trim();
    if (value && !categoryList.includes(value))
      setCategoryList((current) => [...current, value].sort());
    setCategoryName("");
  };
  useEffect(() => {
    if (!session?.access_token) return;
    Promise.all([loadWarehouses(session.access_token), loadCurrentUserRole(session.access_token)])
      .then(([rows, role]) => {
        setWarehouses(rows);
        setIsSuperAdmin(role === "super_admin");
        setWarehouseError("");
      })
      .catch((error: unknown) => setWarehouseError(error instanceof Error ? error.message : "Could not load warehouses."));
  }, [session?.access_token]);
  const addWarehouse = async () => {
    const value = warehouseName.trim();
    if (!value || warehouses.some((warehouse) => warehouse.name === value) || !session?.access_token) return;
    try {
      const warehouse = await createWarehouse(value, session.access_token);
      setWarehouses((current) => [...current, warehouse].sort((a, b) => a.name.localeCompare(b.name)));
      setWarehouseName("");
      setWarehouseError("");
    } catch (error) {
      setWarehouseError(error instanceof Error ? error.message : "Could not add warehouse.");
    }
  };
  const deleteSelectedWarehouse = async () => {
    if (!isSuperAdmin || !selectedWarehouse || !session?.access_token) return;
    const warehouse = warehouses.find((option) => option.id === selectedWarehouse);
    if (!warehouse || !window.confirm(`Remove ${warehouse.name}? Its racks and stock records may also be removed.`)) return;
    try {
      await removeWarehouse(warehouse.id, session.access_token);
      setWarehouses((current) => current.filter((option) => option.id !== warehouse.id));
      setSelectedWarehouse("");
      setWarehouseError("");
    } catch (error) { setWarehouseError(error instanceof Error ? error.message : "Could not remove warehouse."); }
  };
  const syncCatalog = async () => {
    setSyncing(true);
    setSyncCountdown(autoSyncSeconds);
    await new Promise((resolve) => setTimeout(resolve, 500));
    refresh();
    setSyncedAt(new Date().toLocaleString());
    setSyncing(false);
  };
  useEffect(() => {
    if (!autoSync) return;
    const timer = window.setInterval(() => {
      setSyncCountdown((current) => {
        if (current <= 1) {
          void syncCatalog();
          return autoSyncSeconds;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [autoSync]);
  const countdownLabel = `${Math.floor(syncCountdown / 60)}:${String(syncCountdown % 60).padStart(2, "0")}`;
  return (
    <div className={styles.settings}>
      <header className={styles.header}>
        <p>WORKSPACE CONFIGURATION</p>
        <h1>Settings</h1>
        <span>
          Manage catalog categories, warehouses, synchronization, and storage
          usage.
        </span>
      </header>
      <div className={styles.layout}>
        <section className={styles.card}>
          <div className={styles.cardTitle}>
            <span className={styles.titleIcon}>
              <FolderPlus size={18} />
            </span>
            <div>
              <h2>Category settings</h2>
              <p>Add and organize catalog categories.</p>
            </div>
          </div>
          <div className={styles.addRow}>
            <input
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && addCategory()}
              placeholder="New category name"
            />
            <button className={styles.primary} onClick={addCategory}>
              <Plus size={16} /> Add
            </button>
          </div>
          <select
            className={styles.settingsSelect}
            value={selectedCategory}
            onChange={(event) => setSelectedCategory(event.target.value)}
          >
            <option value="">Select a category to inspect</option>
            {categoryList.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </section>
        <section className={styles.card}>
          <div className={styles.cardTitle}>
            <span className={styles.titleIcon}>
              <Server size={18} />
            </span>
            <div>
              <h2>Warehouse settings</h2>
              <p>Add warehouses used by your stock records.</p>
            </div>
          </div>
          <div className={styles.addRow}>
            <input
              value={warehouseName}
              onChange={(event) => setWarehouseName(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && void addWarehouse()}
              placeholder="New warehouse name"
            />
            <button className={styles.primary} onClick={() => void addWarehouse()}>
              <Plus size={16} /> Add
            </button>
          </div>
          <select
            className={styles.settingsSelect}
            value={selectedWarehouse}
            onChange={(event) => setSelectedWarehouse(event.target.value)}
          >
            <option value="">Select a warehouse to inspect</option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
            ))}
          </select>
          {selectedWarehouse && (
            <div className={styles.selectionNote}>
              {warehouses.find((warehouse) => warehouse.id === selectedWarehouse)?.name} is ready for configuration.
            </div>
          )}
          {isSuperAdmin && selectedWarehouse && <button className={styles.danger} onClick={() => void deleteSelectedWarehouse()}>Remove warehouse</button>}
          {warehouseError && <div className={styles.selectionNote}>{warehouseError}</div>}
        </section>
        <section className={`${styles.card} ${styles.syncCard}`}>
          <div className={styles.cardTitle}>
            <span className={styles.titleIcon}>
              <RefreshCw size={18} />
            </span>
            <div>
              <h2>Sync control</h2>
              <p>Refresh catalog data from the connected catalog API.</p>
            </div>
          </div>
          <div className={styles.syncBody}>
            <div>
              <strong>Catalog synchronization</strong>
              <small>{syncedAt}</small>
            </div>
            <button
              className={styles.primary}
              onClick={syncCatalog}
              disabled={syncing}
            >
              {syncing ? (
                <RefreshCw className={styles.spin} size={16} />
              ) : (
                <Check size={16} />
              )}{" "}
              {syncing ? "Syncing" : "Sync now"}
            </button>
          </div>
          <div className={styles.autoSyncRow}>
            <span><RefreshCw size={14} /> Auto-sync {autoSync ? "enabled" : "disabled"} {autoSync && `· next sync in ${countdownLabel}`}</span>
            <button className={styles.secondary} onClick={() => { setAutoSync((enabled) => !enabled); setSyncCountdown(autoSyncSeconds); }}>
              {autoSync ? "Turn off" : "Turn on"}
            </button>
          </div>
          <div className={styles.syncNote}>
            <Database size={15} /> Products, variations, categories, and images
            will be refreshed.
          </div>
        </section>
        <section className={styles.card}>
          <div className={styles.cardTitle}>
            <span className={styles.titleIcon}><Palette size={18} /></span>
            <div>
              <h2>Rack slot colors</h2>
              <p>Colors used for each slot state in the rack overview.</p>
            </div>
          </div>
          <div className={styles.rackHoverSetting}>
            <input type="checkbox" aria-label="Enable rack hover highlight" checked={rackHoverHighlight} onChange={(event) => updateRackHoverHighlight(event.target.checked)} />
            <label><strong>Highlight rack on hover</strong><small>Show a colored outline around the rack under the pointer in Rack overview.</small></label>
            <input className={styles.rackHoverColor} type="color" aria-label="Rack hover highlight color" value={rackHoverColor} disabled={!rackHoverHighlight} onChange={(event) => updateRackHoverHighlight(rackHoverHighlight, event.target.value)} />
          </div>
          <div className={styles.colorPickerList}>
            <ColorPicker label="Empty slot" description="Available storage location" value={slotColorDraft.empty} onChange={(value) => updateSlotColor("empty", value)} />
            <ColorPicker label="Occupied slot" description="Location assigned to an item" value={slotColorDraft.occupied} onChange={(value) => updateSlotColor("occupied", value)} />
            <ColorPicker label="Selected slot" description="Location selected manually" value={slotColorDraft.selected} onChange={(value) => updateSlotColor("selected", value)} />
            <ColorPicker label="Search slot" description="Location focused from item search" value={slotColorDraft.search} onChange={(value) => updateSlotColor("search", value)} />
          </div>
          <div className={styles.colorActions}>
            <span>{slotColorError || (slotColorsSaved ? "Slot colors saved." : "Changes appear after saving.")}</span>
            <button className={styles.primary} onClick={() => void persistSlotColors()} disabled={savingSlotColors}>
              {savingSlotColors ? "Saving..." : "Save colors"}
            </button>
          </div>
        </section>
        <section className={styles.card}>
          <div className={styles.cardTitle}>
            <span className={styles.titleIcon}>
              <HardDrive size={18} />
            </span>
            <div>
              <h2>Storage usage</h2>
              <p>Supabase storage capacity and estimated free space.</p>
            </div>
          </div>
          <div className={styles.metric}>
            <div>
              <span>Supabase storage capacity</span>
              <strong>{storage ? `${usedPercent.toFixed(1)}%` : "—"}</strong>
            </div>
            <div className={styles.bar}>
              <i style={{ width: `${usedPercent}%` }} />
            </div>
            <small>{storage ? `${formatMb(storage.usedBytes)} used of ${formatMb(storage.quotaBytes)}` : storageLoading ? "Loading Storage usage…" : storageError || "Storage usage unavailable"}</small>
          </div>
          <div className={styles.metric}>
            <div>
              <span>Estimated free storage</span>
              <strong>{storage ? `${freePercent.toFixed(1)}%` : "—"}</strong>
            </div>
            <div className={`${styles.bar} ${styles.free}`}>
              <i style={{ width: `${freePercent}%` }} />
            </div>
            <small>{storage ? `${formatMb(storage.remainingBytes)} estimated available` : "Updated from Supabase Storage"}</small>
          </div>
        </section>
      </div>
    </div>
  );
}
