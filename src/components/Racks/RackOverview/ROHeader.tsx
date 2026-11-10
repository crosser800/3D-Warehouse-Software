import styles from "./RackOverview.module.css";
import type { RackView } from "./constants";
import type { WarehouseOption } from "../../../data/rackStorage";
import { Search, X } from "lucide-react";

export type ItemCodeMatch = {
  key: string;
  slotKey: string;
  itemCode: string;
  rackName: string;
  shelfName: string;
  slotLabel: string;
};
export default function ROHeader({
  view,
  editMode,
  onViewChange,
  onToggleEdit,
  onAddRack,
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
}: {
  view: RackView;
  editMode: boolean;
  onViewChange: (view: RackView) => void;
  onToggleEdit: () => void;
  onAddRack: () => void;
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
}) {
  return (
    <header className={styles.roHeader}>
      <div className={styles.roHeaderMain}>
        <div className={styles.roTitle}>
          <span>LIVE WAREHOUSE MAP</span>
          <h2>Rack overview</h2>
        </div>
        <div className={styles.roActions}>
          <div className={styles.itemSearchArea}>
            <label className={styles.itemSearchField}>
              <Search size={17} aria-hidden="true" />
              <input type="search" value={itemSearch} onChange={(event) => onItemSearchChange(event.target.value)}
                placeholder="Search item code" aria-label="Search item code in selected warehouse"
                disabled={!selectedWarehouseId} />
              {itemSearch && <button type="button" className={styles.clearItemSearch} onClick={() => onItemSearchChange("")} aria-label="Clear item code search"><X size={16} /></button>}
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
            <span>WAREHOUSE</span>
            <select className={styles.viewSelect} value={selectedWarehouseId}
              onChange={(event) => onWarehouseChange(event.target.value)}
              aria-label="Warehouse layout">
              {warehouses.length === 0 && <option value="">No warehouse</option>}
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
              ))}
            </select>
          </label>
          <label className={styles.headerView}>
            <span>VIEW</span>
            <select
              className={styles.viewSelect}
              value={view}
              onChange={(event) => onViewChange(event.target.value as RackView)}
              aria-label="Rack camera view"
            >
              <option value="Isometric">Isometric</option>
              <option value="Top">Top</option>
              <option value="Front">Front</option>
              <option value="Side">Side</option>
            </select>
          </label>
          </div>
          <div className={styles.roActionButtons}>
          <button
            className={`${styles.editButton} ${editMode ? styles.editActive : ""}`}
            onClick={onToggleEdit}
          >
            {editMode ? "Finish editing" : "Edit layout"}
          </button>
          <button className={`${styles.saveLayoutButton} ${layoutDirty ? styles.saveLayoutDirty : ""}`}
            onClick={onSaveLayout} disabled={!selectedWarehouseId || savingLayout || !layoutDirty}>
            {savingLayout ? "Saving..." : layoutSaved ? "Saved ✓" : "Save layout"}
          </button>
          <button className={styles.addRackButton} onClick={onAddRack} disabled={!selectedWarehouseId}>
            + Add rack
          </button>
          </div>
        </div>
      </div>
    </header>
  );
}
