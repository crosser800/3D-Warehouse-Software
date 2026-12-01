import Icon from "../Sidebar/Icon";
import { useEffect, useMemo, useState } from "react";
import { useCatalog } from "../../data/CatalogContext";
import { useAuth } from "../../auth/AuthContext";
import { loadDashboardInventoryData, loadRecordedStockAdditions, type RecordedStockAddition } from "../../data/inventorySettings";

export default function Dashboard() {
  const { groups, totalProductCodes } = useCatalog();
  const { session } = useAuth();
  const productCodes = useMemo(() => [...new Set(groups.flatMap((group) => group.codes))], [groups]);
  const [metrics, setMetrics] = useState({ warehouses: 0, racks: 0, low: 0, zero: 0, bad: 0 });
  const [metricsError, setMetricsError] = useState("");
  const [additions, setAdditions] = useState<RecordedStockAddition[]>(loadRecordedStockAdditions);

  useEffect(() => {
    const refresh = () => setAdditions(loadRecordedStockAdditions());
    window.addEventListener("wms-stock-additions-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("wms-stock-additions-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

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

  const week = Array.from({ length: 7 }, (_, index) => {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - (6 - index));
    const nextDay = new Date(day);
    nextDay.setDate(day.getDate() + 1);
    const units = additions.reduce((sum, row) => {
      const time = new Date(row.at).getTime();
      return time >= day.getTime() && time < nextDay.getTime() ? sum + row.units : sum;
    }, 0);
    return { label: day.toLocaleDateString(undefined, { weekday: "short" }), units };
  });
  const chartMax = Math.max(1, ...week.map((day) => day.units));
  const weekTotal = week.reduce((sum, day) => sum + day.units, 0);

  return (
    <div className="home-dashboard">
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
      <section className="stock-chart-panel" aria-labelledby="stock-additions-title">
        <div className="stock-chart-heading">
          <div>
            <span className="stock-chart-eyebrow">INVENTORY ACTIVITY · LAST 7 DAYS</span>
            <h2 id="stock-additions-title">Stock added</h2>
            <p>Units recorded from successful positive stock adjustments</p>
          </div>
          <div className="stock-chart-total"><strong>{weekTotal.toLocaleString()}</strong><span>units added</span></div>
        </div>
        <div className="stock-chart" role="img" aria-label={`Stock added by day. ${week.map((day) => `${day.label}: ${day.units} units`).join(", ")}`}>
          {week.map((day) => <div className="stock-chart-day" key={day.label}>
            <div className="stock-chart-bar-track"><i style={{ height: `${Math.max(day.units ? 8 : 0, (day.units / chartMax) * 100)}%` }} /></div>
            <strong>{day.units.toLocaleString()}</strong>
            <span>{day.label}</span>
          </div>)}
        </div>
        {!additions.length && <p className="stock-chart-empty">New additions will appear here after stock is added.</p>}
        <small className="stock-chart-note">Tracks adjustments made on this device; older changes are not included.</small>
      </section>
    </div>
  );
}
