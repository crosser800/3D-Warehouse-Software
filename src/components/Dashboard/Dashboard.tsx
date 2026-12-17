import Icon from "../Sidebar/Icon";
import { useEffect, useMemo, useState } from "react";
import { useCatalog } from "../../data/CatalogContext";
import { useAuth } from "../../auth/AuthContext";
import { loadDashboardInventoryData, loadRecordedStockAdditions, type RecordedStockAddition } from "../../data/inventorySettings";

export default function Dashboard() {
  const { groups, totalProductCodes, loading, error, refresh } = useCatalog();
  const { session } = useAuth();
  const productCodes = useMemo(() => [...new Set(groups.flatMap((group) => group.codes))], [groups]);
  const [metrics, setMetrics] = useState<Awaited<ReturnType<typeof loadDashboardInventoryData>> | null>(null);
  const [metricsError, setMetricsError] = useState("");
  const [additions, setAdditions] = useState<RecordedStockAddition[]>([]);
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId || !metrics) return;
    const refresh = () => setAdditions(loadRecordedStockAdditions(userId, metrics.warehouseIds));
    refresh();
    window.addEventListener("wms-stock-additions-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("wms-stock-additions-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [userId, metrics]);

  useEffect(() => {
    if (!session?.access_token) return;
    let active = true;
    loadDashboardInventoryData(session.access_token).then((data) => {
      if (!active) return;
      setMetrics(data);
      setMetricsError("");
    }).catch((reason: unknown) => {
      if (active) setMetricsError(reason instanceof Error ? reason.message : "Could not load dashboard metrics.");
    });
    return () => { active = false; };
  }, [session?.access_token]);

  const stock = useMemo(() => {
      if (!metrics) return null;
      const { quantities, settings } = metrics;
      const totals = new Map<string, number>();
      quantities.forEach((row) => totals.set(row.item_code, (totals.get(row.item_code) ?? 0) + row.quantity));
      const settingsByCode = new Map(settings.map((setting) => [setting.item_code, setting]));
      return {
        low: productCodes.filter((code) => {
          const total = totals.get(code) ?? 0;
          const threshold = settingsByCode.get(code)?.low_stock_threshold ?? 0;
          return threshold > 0 && total > 0 && total <= threshold;
        }).length,
        zero: productCodes.filter((code) => (totals.get(code) ?? 0) === 0).length,
        bad: settings.reduce((total, setting) => total + setting.bad_stock_quantity, 0),
      };
  }, [metrics, productCodes]);

  const catalogReady = !loading && !error;
  const cards = [
    ["Total Product Codes", catalogReady ? totalProductCodes : null, "All codes in the catalog", "mint", "inventory"],
    ["Warehouses", metrics?.warehouseCount, "Warehouses available in the system", "yellow", "racks"],
    ["Total Racks", metrics?.rackCount, "Combined across accessible warehouses", "lilac", "racks"],
    ["Low Stocks", catalogReady ? stock?.low : null, "Codes at or below their threshold", "peach", "info"],
    ["Zero Stocks", catalogReady ? stock?.zero : null, "Catalog codes with no stock", "peach", "info"],
    ["Bad Stocks", stock?.bad, "Damaged or unusable units", "peach", "info"],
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
      {!loading && error && <div role="alert">Catalog unavailable. <button onClick={refresh}>Retry</button></div>}
      {metricsError && <div role="alert">{metricsError}</div>}
      <div className="kpi-grid">
        {cards.map(([label, value, caption, tone, icon]) => (
          <div className="kpi-card" key={label}>
            <div className="kpi-top">
              <span>{label}</span>
              <i className={"kpi-icon " + tone}><Icon name={icon} size={21} /></i>
            </div>
            <strong>{value ?? "—"}</strong>
            <div className={"trend " + (tone === "peach" ? "down" : "up")}>
              <span>{value != null ? caption : (value === null ? !loading && error : metricsError) ? "Unavailable" : "Loading…"}</span>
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
        <small className="stock-chart-note">Your adjustments on this device for warehouses you can access.</small>
      </section>
    </div>
  );
}
