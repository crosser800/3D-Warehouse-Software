import { useEffect, useRef } from "react";
import type { ItemRackLocation } from "../../data/rackStorage";

export default function WarehouseDD({
  selectedItemCode,
  locations,
  value,
  loading,
  onChange,
}: {
  selectedItemCode: string | null;
  locations: ItemRackLocation[];
  value: string;
  loading: boolean;
  onChange: (warehouseId: string) => void;
}) {
  const selectRef = useRef<HTMLSelectElement>(null);
  const warehouses = [...new Map(locations.map((location) => [
    location.warehouseId,
    location.warehouseName,
  ])).entries()];
  useEffect(() => {
    if (selectedItemCode && warehouses.length) selectRef.current?.focus();
  }, [selectedItemCode, warehouses.length]);
  return (
    <div>
      <h3>Warehouse</h3>
      <select ref={selectRef} value={value} disabled={!selectedItemCode || loading || !warehouses.length}
        onChange={(event) => onChange(event.target.value)}>
        <option value="">
          {!selectedItemCode
            ? "Select an item first"
            : loading
              ? "Finding locations..."
              : warehouses.length
                ? "Select a warehouse"
                : "No assigned warehouse"}
        </option>
        {warehouses.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </div>
  );
}
