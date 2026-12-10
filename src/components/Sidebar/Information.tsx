import { useEffect, useMemo, useState } from "react";
import styles from "./Information.module.css";
import { useCatalog, type CatalogDetails, type InventoryItem } from "../../data/CatalogContext";
import { useDeletionConfirmation } from "../common/DeletionConfirmation";
import { useAuth } from "../../auth/AuthContext";
import { loadWarehouses } from "../../data/rackStorage";
import PageHeading from "../common/PageHeading";
import {
  loadInventoryGlobalSettings, loadItemInventorySetting,
  saveInventoryGlobalSettings, saveItemInventorySetting, saveWarehouseItemQuantity, type ItemStatus,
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

export default function Information({ initialProductCode, initialVariationGroupId }: {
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
  const [savingSettings, setSavingSettings] = useState(false);
  const [stockEdits, setStockEdits] = useState<Record<string, string>>({});
  const [showInventoryAdjustment, setShowInventoryAdjustment] = useState(false);
  const [inventoryRevision, setInventoryRevision] = useState(0);

  const matches = useMemo(() => products.filter((item) =>
    `${item.code} ${item.name}`.toLowerCase().includes(query.toLowerCase())).slice(0, 5), [query, products]);
  const product = products.find((item) => item.groupId === selectedGroupId) ??
    products.find((item) => item.code === initialProductCode) ?? products[0] ?? {
      groupId: "", code: "", name: "", category: "", type: "", status: "New", summary: "",
    };

  useEffect(() => {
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
  }, [product.code, session?.access_token, inventoryRevision]);

  useEffect(() => {
    if (!session?.access_token || !product.code) return;
    Promise.all([
      loadItemInventorySetting(product.code, session.access_token),
      loadInventoryGlobalSettings(session.access_token),
    ]).then(([setting, globalSettings]) => {
      setLowStockThreshold(String(setting.low_stock_threshold));
      setBadStockQuantity(String(setting.bad_stock_quantity));
      setItemStatus(setting.status);
      setNewItemDayThreshold(String(globalSettings.new_item_day_threshold));
      setSavedSettings({ lowStockThreshold: String(setting.low_stock_threshold), badStockQuantity: String(setting.bad_stock_quantity), itemStatus: setting.status, newItemDayThreshold: String(globalSettings.new_item_day_threshold) });
    }).catch((reason: unknown) => setStockError(reason instanceof Error ? reason.message : "Could not load inventory settings."));
  }, [product.code, session?.access_token]);

  const choose = (groupId: string) => {
    setSelectedGroupId(groupId); setSelectedWarehouse(""); setImage(null); setQuery("");
  };
  const stockKey = `${product.groupId}:${selectedWarehouse}`;
  const selectedStock = stockEdits[stockKey] ?? String(productStocks.find((stock) => stock.name === selectedWarehouse)?.count ?? 0);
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
  const canSave = Object.keys(stockEdits).length > 0 || settingsChanged;
  const saveGeneralStockSettings = async () => {
    if (!session?.access_token || !product.code) return;
    setSavingSettings(true); setStockError("");
    const selectedWarehouseStock = productStocks.find((stock) => stock.name === selectedWarehouse);
    const stockValue = Number(selectedStock);
    const originalStock = selectedWarehouseStock?.count ?? 0;
    const stockChanged = Boolean(selectedWarehouseStock && Number.isInteger(stockValue) && stockValue >= 0 && stockValue !== originalStock);
    if (!stockChanged && !settingsChanged) return;
    try {
      await Promise.all([
        saveItemInventorySetting({
          item_code: product.code,
          low_stock_threshold: Math.max(0, Math.floor(Number(lowStockThreshold) || 0)),
          bad_stock_quantity: Math.max(0, Math.floor(Number(badStockQuantity) || 0)),
          status: itemStatus,
        }, session.access_token),
        saveInventoryGlobalSettings({ new_item_day_threshold: Math.max(0, Math.floor(Number(newItemDayThreshold) || 0)) }, session.access_token),
        ...(stockChanged && selectedWarehouseStock ? [saveWarehouseItemQuantity(selectedWarehouseStock.id, product.code, stockValue, session.access_token)] : []),
      ]);
      setStockEdits({});
      setSavedSettings({ lowStockThreshold, badStockQuantity, itemStatus, newItemDayThreshold });
      setInventoryRevision((revision) => revision + 1);
    } catch (reason) {
      setStockError(reason instanceof Error ? reason.message : "Could not save inventory settings.");
    } finally { setSavingSettings(false); }
  };

  return (
    <div className={styles.information}>
      <PageHeading className={styles.pageHeading} eyebrow="PRODUCT DETAILS" title="Product Information" description="View and manage product details, stock levels, and images." />
      <InformationSearchDetails
        query={query} onQueryChange={setQuery} matches={matches} product={product}
        productIndex={products.findIndex((item) => item.groupId === product.groupId) + 1}
        productCount={products.length} onChooseProduct={choose} loading={loading} catalogError={error}
        selectedWarehouse={selectedWarehouse} onWarehouseChange={setSelectedWarehouse}
        productStocks={productStocks} selectedStock={selectedStock}
        onSelectedStockChange={(value) => setStockEdits((current) => ({ ...current, [stockKey]: value }))}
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
