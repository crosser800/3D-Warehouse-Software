import styles from "../Sidebar/Inventory.module.css";
import Icon from "../Sidebar/Icon";
import Pagination from "./Pagination";
import { useEffect, useRef } from "react";
import type { CatalogDetails, InventoryItem } from "../../data/CatalogContext";

export default function Catalog({
  loading,
  error,
  onRetry,
  items,
  detailsByGroupId,
  page,
  pages,
  selected,
  onSelect,
  onPageChange,
  onColumnCountChange,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  items: readonly InventoryItem[];
  detailsByGroupId: Record<string, CatalogDetails>;
  page: number;
  pages: number;
  selected: InventoryItem | null;
  onSelect: (item: InventoryItem) => void;
  onPageChange: (page: number) => void;
  onColumnCountChange: (count: number) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const updateColumns = () => {
      const count = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
      if (count) onColumnCountChange(count);
    };
    const observer = new ResizeObserver(updateColumns);
    observer.observe(grid);
    updateColumns();
    return () => observer.disconnect();
  }, [onColumnCountChange]);

  return (
    <section className={styles.catalog}>
      {error && (
        <div className={styles.catalogNotice} role="alert">
          {error} <button onClick={onRetry}>Retry</button>
        </div>
      )}
      {loading && (
        <div className={styles.catalogNotice}>Loading item codes…</div>
      )}
      <div className={styles.grid} ref={gridRef}>
        {items.map((item) => (
          <button
            className={`${styles.itemCard} ${selected?.[3] === item[3] ? styles.itemSelected : ""}`}
            onClick={() => onSelect(item)}
            key={item[3]}
          >
            <div className={styles.itemImage}>
              {detailsByGroupId[item[3]]?.thumbnailUrl ? (
                <img
                  src={detailsByGroupId[item[3]].thumbnailUrl || ""}
                  alt=""
                  loading="lazy"
                />
              ) : (
                <span>
                  <Icon name="inventory" size={36} />
                </span>
              )}
              <i />
            </div>
            <strong>{item[0]}</strong>
            <small>{item[1]}</small>
          </button>
        ))}
      </div>
      {!items.length && !loading && !error && (
        <div className={styles.noResults}>
          No inventory matches your search.
        </div>
      )}
      <Pagination page={page} pages={pages} onPageChange={onPageChange} />
    </section>
  );
}
