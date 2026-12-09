import Icon from "../Sidebar/Icon";
import type { ReactNode } from "react";
import type { ItemStatus } from "../../data/inventorySettings";
import styles from "../Sidebar/Information.module.css";

export type InformationProduct = {
  code: string; name: string; category: string; groupId: string;
  type: string; status: string; summary: string;
};
export type ProductStock = { id: string; name: string; count: number };

export default function InformationSearchDetails({
  query, onQueryChange, matches, product, productIndex, productCount, onChooseProduct,
  loading, catalogError, selectedWarehouse, onWarehouseChange, productStocks,
  selectedStock, onSelectedStockChange, lowStockThreshold, onLowStockThresholdChange,
  badStockQuantity, onBadStockQuantityChange, itemStatus, onItemStatusChange,
  newItemDayThreshold, onNewItemDayThresholdChange, totalWarehouseStock, stockError,
  savingSettings, canSave, onSave, onOpenInventoryAdjustment, children,
}: {
  query: string; onQueryChange: (value: string) => void;
  matches: InformationProduct[]; product: InformationProduct;
  productIndex: number; productCount: number; onChooseProduct: (groupId: string) => void;
  loading: boolean; catalogError: string | null;
  selectedWarehouse: string; onWarehouseChange: (value: string) => void;
  productStocks: ProductStock[]; selectedStock: string; onSelectedStockChange: (value: string) => void;
  lowStockThreshold: string; onLowStockThresholdChange: (value: string) => void;
  badStockQuantity: string; onBadStockQuantityChange: (value: string) => void;
  itemStatus: ItemStatus; onItemStatusChange: (value: ItemStatus) => void;
  newItemDayThreshold: string; onNewItemDayThresholdChange: (value: string) => void;
  totalWarehouseStock: number; stockError: string; savingSettings: boolean; canSave: boolean;
  onSave: () => void; onOpenInventoryAdjustment: () => void;
  children?: ReactNode;
}) {
  return (
    <>
    <section className={styles.details}>
      <div className={styles.searchBlock}>
        <div className={styles.searchHead}><label>Search Item</label><label>Index</label></div>
        <div className={styles.searchRow}>
          <div className={styles.search}>
            <input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Code, name..." />
            <span><Icon name="search" size={18} /></span>
            {query && <button type="button" className={styles.clearSearch} onClick={() => onQueryChange("")} aria-label="Clear item search" title="Clear search">×</button>}
            {query && <div className={styles.results}>
              {matches.map((match) => <button key={match.groupId} onClick={() => onChooseProduct(match.groupId)}><b>{match.code}</b><span>{match.name}</span></button>)}
              {!matches.length && <p>No product found</p>}
            </div>}
          </div>
          <div className={styles.index}>{productIndex} / {productCount}</div>
        </div>
        {loading && <p>Loading item codes…</p>}
        {catalogError && <p role="alert">{catalogError}</p>}
      </div>
      <div className={styles.formGrid}>
        <label>Product Code<input value={product.code} readOnly /></label>
        <label className={styles.wide}>Product Name<input value={product.name} readOnly /></label>
        <label>Warehouse<select value={selectedWarehouse} onChange={(event) => onWarehouseChange(event.target.value)}>{productStocks.map((stock) => <option key={stock.name}>{stock.name}</option>)}</select></label>
        <label>Category<input value={product.category} readOnly /></label>
        <label>Stocks<input type="number" min="0" value={selectedStock} onChange={(event) => onSelectedStockChange(event.target.value)} /></label>
        <label>Stock Type<input value={product.type} readOnly /></label>
        <label>Low Stock Threshold<input type="number" min="0" value={lowStockThreshold} onChange={(event) => onLowStockThresholdChange(event.target.value)} /></label>
        <label>Bad Stocks<input type="number" min="0" value={badStockQuantity} onChange={(event) => onBadStockQuantityChange(event.target.value)} /></label>
        <label>Status<select value={itemStatus} onChange={(event) => onItemStatusChange(event.target.value as ItemStatus)}>
          <option>Active</option><option>Inactive</option><option>New</option><option>Low Stock</option><option>No Stock</option><option>Phased Out</option><option>On Hold</option>
        </select></label>
        <label>New Item Day Threshold<input type="number" min="0" value={newItemDayThreshold} onChange={(event) => onNewItemDayThresholdChange(event.target.value)} /></label>
      </div>
      <div className={styles.actions}>
        <button onClick={onOpenInventoryAdjustment}>Add / Deduct Inventory</button>
        <button>Refresh</button>
        <button className={styles.save} disabled={savingSettings || !canSave} onClick={onSave}>{savingSettings ? "Saving..." : "Save"}</button>
      </div>
    </section>
      <div className={styles.summaryArea}>
        <label className={styles.summaryPanel}>Product Summary<textarea value={product.summary} readOnly /></label>
        <div className={styles.stockPanel}>
          <div className={styles.stockHeading}><div><span>Warehouse Stock Counts</span><small>{product.code}</small></div><strong>{totalWarehouseStock}</strong></div>
          <div className={styles.stockList}>{productStocks.map((stock) => (
            <div className={styles.stockRow} key={stock.name}><span>{stock.name}</span><div><i style={{ width: `${totalWarehouseStock > 0 ? (stock.count / totalWarehouseStock) * 100 : 0}%` }} /></div><strong>{stock.count}</strong></div>
          ))}</div>
          {stockError && <p role="alert">{stockError}</p>}
        </div>
        {children}
      </div>
    </>
  );
}
