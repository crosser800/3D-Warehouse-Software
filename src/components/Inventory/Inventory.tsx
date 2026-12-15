import { useEffect, useMemo, useState } from "react";
import styles from "../Sidebar/Inventory.module.css";
import {
  compareInventoryItems,
  useCatalog,
  type InventoryItem,
} from "../../data/CatalogContext";
import Categories from "./Categories";
import Catalog from "./Catalog";
import RackDD from "./RackDD";
import WarehouseDD from "./WarehouseDD";
import { useAuth } from "../../auth/AuthContext";
import { loadItemRackLocations, type ItemRackLocation, type RackLocationFocus } from "../../data/rackStorage";
import PageHeading from "../common/PageHeading";
import Icon from "../Sidebar/Icon";

export default function Inventory({
  onProceed,
  onOpenRackLocation,
}: {
  onProceed: (code: string, groupId: string) => void;
  onOpenRackLocation: (target: RackLocationFocus) => void;
}) {
  const { session } = useAuth();
  const {
    items,
    categories,
    categoryImages,
    detailsByGroupId,
    loading,
    error,
    refresh,
  } = useCatalog();
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<InventoryItem | null>(null);
  const [locations, setLocations] = useState<ItemRackLocation[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState("");
  const [locationsLoading, setLocationsLoading] = useState(false);
  const [locationsError, setLocationsError] = useState("");
  const [columns, setColumns] = useState(4);
  const perPage = columns * 3;
  const filtered = useMemo(
    () =>
      items
        .filter(
          (item) =>
            (category === "All" || item[2] === category) &&
            `${item[0]} ${item[1]}`.toLowerCase().includes(query.toLowerCase()),
        )
        .sort(compareInventoryItems),
    [category, items, query],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);
  const visible = filtered.slice((page - 1) * perPage, page * perPage);

  useEffect(() => {
    setSelectedWarehouseId("");
    setLocations([]);
    setLocationsError("");
    if (!selected?.[0] || !session?.access_token) return;
    let active = true;
    setLocationsLoading(true);
    loadItemRackLocations(selected[0], session.access_token)
      .then((nextLocations) => {
        if (active) setLocations(nextLocations);
      })
      .catch((reason: unknown) => {
        if (active) setLocationsError(reason instanceof Error ? reason.message : "Could not load item locations.");
      })
      .finally(() => {
        if (active) setLocationsLoading(false);
      });
    return () => { active = false; };
  }, [selected, session?.access_token]);

  const selectCategory = (name: string) => {
    setCategory(name);
    setPage(1);
    setSelected(null);
  };

  const updateQuery = (value: string) => {
    setQuery(value);
    setPage(1);
  };

  return (
    <div className={styles.inventory}>
      <PageHeading eyebrow="WAREHOUSE STOCK" title="Inventory" description="Browse and manage items across your warehouses." />
      <Categories
        categories={categories}
        images={categoryImages}
        selected={category}
        onSelect={selectCategory}
      />
      <Catalog
        loading={loading}
        error={error}
        onRetry={refresh}
        items={visible}
        detailsByGroupId={detailsByGroupId}
        page={page}
        pages={pages}
        selected={selected}
        onSelect={setSelected}
        onPageChange={setPage}
        onColumnCountChange={setColumns}
      />
      <aside className={styles.filters}>
        <div className={styles.searchFilter}>
          <div className={styles.search}>
            <span><Icon name="search" size={17} /></span>
            <input value={query} onChange={(event) => updateQuery(event.target.value)} placeholder="Search SKU or item name..." aria-label="Search SKU or item name" />
            <button onClick={() => updateQuery("")}>Clear</button>
          </div>
        </div>
        <div className={styles.warehouseFilter}>
          <WarehouseDD selectedItemCode={selected?.[0] ?? null} locations={locations}
            value={selectedWarehouseId} loading={locationsLoading} onChange={setSelectedWarehouseId} />
        </div>
        <div className={styles.rackFilter}>
          <RackDD warehouseId={selectedWarehouseId} locations={locations}
            onSelect={(location) => selected && onOpenRackLocation({
              ...location,
              itemCode: selected[0],
              itemName: selected[1],
            })} />
        </div>
        {locationsError && <div className={styles.locationError}>{locationsError}</div>}
        {selected && (
          <div className={styles.proceed}>
            <span>Selected item</span>
            <strong>{selected[0]}</strong>
            <small>{selected[1]}</small>
            <button onClick={() => onProceed(selected[0], selected[3])}>
              Proceed to {selected[0]} <b>→</b>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
