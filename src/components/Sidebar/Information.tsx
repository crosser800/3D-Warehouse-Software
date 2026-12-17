import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import styles from "./Information.module.css";
import { useCatalog, type CatalogDetails, type InventoryItem } from "../../data/CatalogContext";
import { useDeletionConfirmation } from "../common/DeletionConfirmation";
import { useAuth } from "../../auth/AuthContext";
import { loadWarehouses } from "../../data/rackStorage";
import PageHeading from "../common/PageHeading";
import {
  loadInventoryGlobalSettings, loadItemInventorySetting,
  saveProductInventory, type ItemStatus,
} from "../../data/inventorySettings";
import AddDeductInventory from "../Information/AddDeductInventory";
import InformationImageSection from "../Information/InformationImageSection";
import InformationSearchDetails from "../Information/InformationSearchDetails";

function getProducts(items: readonly InventoryItem[], detailsByGroupId: Record<string, CatalogDetails>) {
  return items.map(([code, name, category, groupId]) => ({
    code, name, category, groupId,
    type: detailsByGroupId[groupId]?.unitLabel ?? "units",
    status: detailsByGroupId[groupId]?.status ?? "New",
    summary: "No product summary has been added yet.",
  }));
}

export default function Information({ initialProductCode, initialVariationGroupId, onDirtyChange }: {
  onDirtyChange: (dirty: boolean) => void;
  initialProductCode: string | null;
  initialVariationGroupId: string | null;
}) {
  const confirmDelete = useDeletionConfirmation();
  const { session } = useAuth();
  const { items, detailsByGroupId, loading, error } = useCatalog();
  const products = useMemo(() => getProducts(items, detailsByGroupId), [items, detailsByGroupId]);
  const [query, setQuery] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState(initialVariationGroupId);
  const [image, setImage] = useState<string | null>(null);
  const [selectedWarehouse, setSelectedWarehouse] = useState("");
  const [productStocks, setProductStocks] = useState<{ id: string; name: string; count: number }[]>([]);
  const [stockError, setStockError] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState("0");
  const [badStockQuantity, setBadStockQuantity] = useState("0");
  const [itemStatus, setItemStatus] = useState<ItemStatus>("New");
  const [newItemDayThreshold, setNewItemDayThreshold] = useState("30");
  const [savedSettings, setSavedSettings] = useState({ lowStockThreshold: "0", badStockQuantity: "0", itemStatus: "New" as ItemStatus, newItemDayThreshold: "30" });
  const requestRef = useRef({ payload: "", id: "" });
  const [settingsItem, setSettingsItem] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [stockEdits, setStockEdits] = useState<Record<string, { value: string; expected: number }>>({});
  const [showInventoryAdjustment, setShowInventoryAdjustment] = useState(false);
  const [inventoryRevision, setInventoryRevision] = useState(0);

  const matches = useMemo(() => products.filter((item) =>
    `${item.code} ${item.name}`.toLowerCase().includes(query.toLowerCase())).slice(0, 5), [query, products]);
  const product = products.find((item) => item.groupId === selectedGroupId) ??
    products.find((item) => item.code === initialProductCode) ?? products[0] ?? {
      groupId: "", code: "", name: "", category: "", type: "", status: "New", summary: "",
    };

  const loadStockEffect = useEffectEvent(() => {
    if (!session?.access_token || !product.code) return;
    let active = true;
    const url = import.meta.env.VITE_HISTORY_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_HISTORY_SUPABASE_KEY as string | undefined;
    if (!url || !key) return;
    const headers = { apikey: key, Authorization: `Bearer ${session.access_token}` };
    Promise.all([
      loadWarehouses(session.access_token),
      fetch(`${url}/rest/v1/warehouse_item_quantities?select=warehouse_id,quantity&item_code=eq.${encodeURIComponent(product.code)}`, { headers })
        .then(async (response) => {
          if (!response.ok) throw new Error(`Could not load warehouse stock (${response.status}).`);
          return response.json() as Promise<{ warehouse_id: string; quantity: number }[]>;
        }),
    ]).then(([warehouses, quantities]) => {
      if (!active) return;
      const quantityByWarehouse = new Map(quantities.map((row) => [row.warehouse_id, row.quantity]));
      const stocks = warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name, count: quantityByWarehouse.get(warehouse.id) ?? 0 }));
      setProductStocks(stocks);
      setSelectedWarehouse((current) => stocks.some((stock) => stock.name === current) ? current : (stocks[0]?.name ?? ""));
      setStockError("");
    }).catch((reason: unknown) => {
      if (active) setStockError(reason instanceof Error ? reason.message : "Could not load warehouse stock.");
    });
    return () => { active = false; };
  });
  useEffect(() => loadStockEffect(), [product.code, session?.user.id, inventoryRevision]);

  const loadSettingsEffect = useEffectEvent(() => {
    if (!session?.access_token || !product.code) return;
    let active = true;
    Promise.all([
      loadItemInventorySetting(product.code, session.access_token),
      loadInventoryGlobalSettings(session.access_token),
    ]).then(([setting, globalSettings]) => {
      if (!active) return;
      setSettingsItem(product.code);
      setLowStockThreshold(String(setting.low_stock_threshold));
      setBadStockQuantity(String(setting.bad_stock_quantity));
      setItemStatus(setting.status);
      setNewItemDayThreshold(String(globalSettings.new_item_day_threshold));
      setSavedSettings({ lowStockThreshold: String(setting.low_stock_threshold), badStockQuantity: String(setting.bad_stock_quantity), itemStatus: setting.status, newItemDayThreshold: String(globalSettings.new_item_day_threshold) });
    }).catch((reason: unknown) => { if (active) setStockError(reason instanceof Error ? reason.message : "Could not load inventory settings."); });
    return () => { active = false; };
  });
  useEffect(() => loadSettingsEffect(), [product.code, session?.user.id]);

  const choose = (groupId: string) => {
    if (savingSettings) return;
    if (groupId !== product.groupId && settingsChanged) {
      setStockError("Save or revert your settings before switching products.");
      return;
    }
    setSelectedGroupId(groupId); setSelectedWarehouse(""); setImage(null); setQuery("");
  };
  const stockKey = `${product.groupId}:${selectedWarehouse}`;
  const selectedStock = stockEdits[stockKey]?.value ?? String(productStocks.find((stock) => stock.name === selectedWarehouse)?.count ?? 0);
  const totalWarehouseStock = productStocks.reduce((total, stock) => total + stock.count, 0);
  const upload = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImage(String(reader.result));
    reader.readAsDataURL(file);
  };
  const deleteImage = async () => {
    if (!await confirmDelete({ title: "Delete image?", message: `Remove the selected image for ${product.code}?`, confirmLabel: "Delete image" })) return;
    setImage(null);
  };
  const settingsChanged = lowStockThreshold !== savedSettings.lowStockThreshold || badStockQuantity !== savedSettings.badStockQuantity || itemStatus !== savedSettings.itemStatus || newItemDayThreshold !== savedSettings.newItemDayThreshold;
  const canSave = settingsItem === product.code && (Boolean(stockEdits[stockKey]) || settingsChanged);
  const dirty = settingsChanged || Object.values(stockEdits).some(
    ({value, expected}) => !value.trim() || Number(value) !== expected,
  );
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const saveGeneralStockSettings = async () => {
    if (!session?.access_token || !product.code || savingSettings || settingsItem !== product.code) return;
    const warehouse = productStocks.find((entry) => entry.name === selectedWarehouse);
    const draft = stockEdits[stockKey];
    const stockValue = Number(selectedStock);
    const values = [lowStockThreshold, badStockQuantity, newItemDayThreshold];
    if ((draft && (!draft.value.trim() || !Number.isSafeInteger(stockValue) || stockValue < 0)) ||
        values.some((value) => !value.trim() || !Number.isSafeInteger(Number(value)) || Number(value) < 0)) {
      setStockError("Enter nonnegative whole numbers for stock and thresholds.");
      return;
    }
    if (draft && !warehouse) { setStockError("Select a warehouse before saving stock."); return; }
    const stockChanged = Boolean(draft && stockValue !== draft.expected);
    if (!stockChanged && !settingsChanged) {
      setStockEdits((current) => { const next = { ...current }; delete next[stockKey]; return next; });
      return;
    }
    const snapshot = { lowStockThreshold, badStockQuantity, itemStatus, newItemDayThreshold };
    const payload = {
      item_code: product.code,
      settings: { low_stock_threshold: Number(lowStockThreshold), bad_stock_quantity: Number(badStockQuantity), status: itemStatus },
      global_settings: { new_item_day_threshold: Number(newItemDayThreshold) },
      expected_settings: { low_stock_threshold: Number(savedSettings.lowStockThreshold), bad_stock_quantity: Number(savedSettings.badStockQuantity), status: savedSettings.itemStatus },
      expected_global: { new_item_day_threshold: Number(savedSettings.newItemDayThreshold) },
      stock: stockChanged && warehouse && draft ? { warehouse_id: warehouse.id, quantity: stockValue, expected_quantity: draft.expected } : null,
    };
    const serialized = JSON.stringify(payload);
    if (requestRef.current.payload !== serialized) requestRef.current = { payload: serialized, id: crypto.randomUUID() };
    setSavingSettings(true); setStockError("");
    try {
      await saveProductInventory({ ...payload, request_id: requestRef.current.id }, session.access_token);
      setStockEdits((current) => {
        const next = { ...current };
        if (next[stockKey] === draft) delete next[stockKey];
        return next;
      });
      setSavedSettings(snapshot);
      setInventoryRevision((revision) => revision + 1);
    } catch (reason) {
      setStockError(reason instanceof Error ? reason.message : "Could not save inventory settings.");
    } finally { setSavingSettings(false); }
  };

  return (
    <div inert={savingSettings} aria-busy={savingSettings} className={styles.information}>
      <PageHeading className={styles.pageHeading} eyebrow="PRODUCT DETAILS" title="Product Information" description="View and manage product details, stock levels, and images." />
      <InformationSearchDetails
        query={query} onQueryChange={setQuery} matches={matches} product={product}
        productIndex={products.findIndex((item) => item.groupId === product.groupId) + 1}
        productCount={products.length} onChooseProduct={choose} loading={loading} catalogError={error}
        selectedWarehouse={selectedWarehouse} onWarehouseChange={setSelectedWarehouse}
        productStocks={productStocks} selectedStock={selectedStock}
        onSelectedStockChange={(value) => setStockEdits((current) => ({ ...current, [stockKey]: { value, expected: current[stockKey]?.expected ?? productStocks.find((row) => row.name === selectedWarehouse)?.count ?? 0 } }))}
        lowStockThreshold={lowStockThreshold} onLowStockThresholdChange={setLowStockThreshold}
        badStockQuantity={badStockQuantity} onBadStockQuantityChange={setBadStockQuantity}
        itemStatus={itemStatus} onItemStatusChange={setItemStatus}
        newItemDayThreshold={newItemDayThreshold} onNewItemDayThresholdChange={setNewItemDayThreshold}
        totalWarehouseStock={totalWarehouseStock} stockError={stockError} savingSettings={savingSettings} canSave={canSave}
        onSave={() => void saveGeneralStockSettings()} onOpenInventoryAdjustment={() => setShowInventoryAdjustment(true)}
      >
        <InformationImageSection
          imageUrl={detailsByGroupId[product.groupId]?.imageUrl} productName={product.name}
          uploadedImage={image} onUpload={upload} onDelete={() => void deleteImage()}
        />
      </InformationSearchDetails>
      {showInventoryAdjustment && (
        <AddDeductInventory
          items={products.map(({ code, name }) => ({ code, name }))}
          initialWarehouseName={selectedWarehouse}
          onClose={() => setShowInventoryAdjustment(false)}
          onSaved={() => setInventoryRevision((revision) => revision + 1)}
        />
      )}
    </div>
  );
}
