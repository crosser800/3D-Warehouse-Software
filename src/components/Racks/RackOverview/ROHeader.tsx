import styles from "./RackOverview.module.css";
import type { WarehouseOption } from "../../../data/rackStorage";
import { Search, X, ChevronDown, Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type ItemCodeMatch = {
  key: string;
  slotKey: string;
  itemCode: string;
  rackName: string;
  shelfName: string;
  slotLabel: string;
};
export default function ROHeader({
  layoutStatus,
  onRetry,
  canEditLayout,
  rackDraftOpen,
  editMode,
  onToggleEdit,
  onAddRack,
  onAddObject,
  warehouses,
  selectedWarehouseId,
  onWarehouseChange,
  onSaveLayout,
  savingLayout,
  layoutSaved,
  layoutDirty,
  itemSearch,
  onItemSearchChange,
  itemMatches,
  onSelectItemMatch,
  overviewFullscreen,
  onToggleOverviewFullscreen,
}: {
  canEditLayout: boolean;
  layoutStatus: "ready" | "loading" | "failed";
  onRetry: () => void;
  rackDraftOpen: boolean;
  editMode: boolean;
  onToggleEdit: () => void;
  onAddRack: () => void;
  onAddObject?: (kind: "wall" | "stairs" | "stillage") => void;
  warehouses: WarehouseOption[];
  selectedWarehouseId: string;
  onWarehouseChange: (warehouseId: string) => void;
  onSaveLayout: () => void;
  savingLayout: boolean;
  layoutSaved: boolean;
  layoutDirty: boolean;
  itemSearch: string;
  onItemSearchChange: (value: string) => void;
  itemMatches: ItemCodeMatch[];
  onSelectItemMatch: (match: ItemCodeMatch) => void;
  overviewFullscreen: boolean;
  onToggleOverviewFullscreen: () => void;
}) {
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const addTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!addMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!addMenuRef.current?.contains(event.target as Node)) setAddMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAddMenuOpen(false);
        addTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [addMenuOpen]);

  return (
    <header className={styles.roHeader}>
      <div className={styles.roHeaderMain}>
        <div className={styles.roActions}>
          <div className={styles.itemSearchArea}>
            <label className={styles.itemSearchField}>
              <Search size={17} aria-hidden="true" />
              <input type="search" value={itemSearch} onChange={(event) => onItemSearchChange(event.target.value)}
                placeholder="Search item code" aria-label="Search item code in selected warehouse"
                disabled={!selectedWarehouseId} />
              {itemSearch && <button type="button" className={styles.clearItemSearch} onClick={() => onItemSearchChange("")} aria-label="Clear item code search"><X size={16} aria-hidden="true" /></button>}
            </label>
            {itemSearch.trim() && <div className={styles.itemSearchResults} aria-live="polite">
              <strong>{itemMatches.length ? `${itemMatches.length} location${itemMatches.length === 1 ? "" : "s"} in this warehouse` : "No matching locations in this warehouse"}</strong>
              {itemMatches.map((match) => <button type="button" key={match.key} onClick={() => onSelectItemMatch(match)}>
                <b>{match.itemCode}</b><span>{match.rackName} / {match.shelfName} / {match.slotLabel}</span>
              </button>)}
            </div>}
          </div>
          <div className={styles.roFilters}>
          <label className={styles.headerView}>
            <select className={styles.viewSelect} value={selectedWarehouseId}
              onChange={(event) => onWarehouseChange(event.target.value)}
              aria-label="Warehouse layout">
              {warehouses.length === 0 && <option value="">No warehouse</option>}
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
              ))}
            </select>
          </label>
          </div>
          <div className={styles.roActionButtons}>
          <button
            className={`${styles.editButton} ${layoutDirty ? styles.saveLayoutDirty : ""}`}
            onClick={layoutStatus === "failed" ? onRetry : editMode ? onSaveLayout : onToggleEdit}
            disabled={layoutStatus !== "failed" && (!canEditLayout || layoutStatus !== "ready" || rackDraftOpen || !selectedWarehouseId || (editMode && (savingLayout || !layoutDirty)))}
          >
            {layoutStatus === "failed" ? "Retry" : selectedWarehouseId && layoutStatus === "loading" ? "Loading…" :
              !canEditLayout ? "View only" : editMode ? savingLayout ? "Saving..." : layoutSaved ? "Saved ✓" : "Save layout" : "Edit layout"}
          </button>
          <div className={styles.addObjectMenu} ref={addMenuRef}>
            <button
              ref={addTriggerRef}
              type="button"
              className={styles.addRackButton}
              onClick={() => setAddMenuOpen((open) => !open)}
              disabled={rackDraftOpen || !selectedWarehouseId || !editMode}
              aria-expanded={addMenuOpen}
              aria-haspopup="menu"
            >
              + Add object <ChevronDown size={14} aria-hidden="true" />
            </button>
            {addMenuOpen && <div className={styles.addObjectOptions} role="menu">
              <button type="button" role="menuitem" onClick={() => { setAddMenuOpen(false); onAddRack(); }}>Rack</button>
              <button type="button" role="menuitem" onClick={() => { setAddMenuOpen(false); onAddObject?.("wall"); }}>Wall</button>
              <button type="button" role="menuitem" onClick={() => { setAddMenuOpen(false); onAddObject?.("stairs"); }}>Stairs</button>
              <button type="button" role="menuitem" onClick={() => { setAddMenuOpen(false); onAddObject?.("stillage"); }}>Stillage container</button>
            </div>}
          </div>
          <button type="button" className={styles.fullscreenButton}
            onClick={onToggleOverviewFullscreen}
            aria-label={overviewFullscreen ? "Exit full screen overview" : "Enter full screen overview"}
            aria-pressed={overviewFullscreen}
            title={overviewFullscreen ? "Exit full screen" : "Full screen"}>
            {overviewFullscreen ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}
          </button>
          </div>
        </div>
      </div>
    </header>
  );
}
