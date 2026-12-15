import type { ItemRackLocation } from "../../data/rackStorage";

export default function RackDD({ warehouseId, locations, onSelect }: {
  warehouseId: string;
  locations: ItemRackLocation[];
  onSelect: (location: ItemRackLocation) => void;
}) {
  const matches = locations.filter((location) => location.warehouseId === warehouseId);
  return (
    <div>
      <h3>Rack / Shelf / Slot</h3>
      <select defaultValue="" disabled={!warehouseId || !matches.length}
        onChange={(event) => {
          const location = matches.find((entry) => `${entry.rackId}:${entry.slotKey}` === event.target.value);
          if (location) onSelect(location);
        }}>
        <option value="">{warehouseId ? "Select a storage location" : "Select a warehouse first"}</option>
        {matches.map((location) => (
          <option key={`${location.rackId}:${location.slotKey}`} value={`${location.rackId}:${location.slotKey}`}>
            {location.rackName} / {location.shelfName} / {location.slotLabel}
          </option>
        ))}
      </select>
    </div>
  );
}
