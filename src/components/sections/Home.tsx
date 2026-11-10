import Icon from "../Sidebar/Icon";
import { useEffect, useMemo, useState } from "react";
import { useCatalog } from "../../data/CatalogContext";
import { useAuth } from "../../auth/AuthContext";
import { loadDashboardInventoryData } from "../../data/inventorySettings";

export default function Home({ onSection: _onSection }: { onSection: (name: string) => void }) {
  const { groups, totalProductCodes } = useCatalog();
  const { session } = useAuth();
  const productCodes = useMemo(() => [...new Set(groups.flatMap((group) => group.codes))], [groups]);
  const [metrics, setMetrics] = useState({ warehouses: 0, racks: 0, low: 0, zero: 0, bad: 0 });
  const [metricsError, setMetricsError] = useState("");

  useEffect(() => {
    if (!session?.access_token) return;
    let active = true;
    loadDashboardInventoryData(session.access_token).then(({ warehouseCount, rackCount, quantities, settings }) => {
      if (!active) return;
      const totals = new Map<string, number>();
      quantities.forEach((row) => totals.set(row.item_code, (totals.get(row.item_code) ?? 0) + row.quantity));
      const settingsByCode = new Map(settings.map((setting) => [setting.item_code, setting]));
      setMetrics({
        warehouses: warehouseCount,
        racks: rackCount,
        low: productCodes.filter((code) => {
          const total = totals.get(code) ?? 0;
          const threshold = settingsByCode.get(code)?.low_stock_threshold ?? 0;
          return threshold > 0 && total > 0 && total <= threshold;
        }).length,
        zero: productCodes.filter((code) => (totals.get(code) ?? 0) === 0).length,
        bad: settings.reduce((total, setting) => total + setting.bad_stock_quantity, 0),
      });
      setMetricsError("");
    }).catch((reason: unknown) => {
      if (active) setMetricsError(reason instanceof Error ? reason.message : "Could not load dashboard metrics.");
    });
    return () => { active = false; };
  }, [productCodes, session?.access_token]);

  const cards = [
    ["Total Product Codes", totalProductCodes, "All codes in the catalog", "mint", "inventory"],
    ["Warehouses", metrics.warehouses, "Warehouses available in the system", "yellow", "racks"],
    ["Total Racks", metrics.racks, "Combined across accessible warehouses", "lilac", "racks"],
    ["Low Stocks", metrics.low, "Codes at or below their threshold", "peach", "info"],
    ["Zero Stocks", metrics.zero, "Catalog codes with no stock", "peach", "info"],
    ["Bad Stocks", metrics.bad, "Damaged or unusable units", "peach", "info"],
  ] as const;

  return (
    <div className="kpi-grid">
      {cards.map(([label, value, caption, tone, icon]) => (
        <div className="kpi-card" key={label}>
          <div className="kpi-top">
            <span>{label}</span>
            <i className={"kpi-icon " + tone}><Icon name={icon} size={21} /></i>
          </div>
          <strong>{value}</strong>
          <div className={"trend " + (tone === "peach" ? "down" : "up")}>
            <span>{metricsError || caption}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
