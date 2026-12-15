import { forwardRef } from "react";
import { X } from "lucide-react";
import styles from "./RackOverview.module.css";

const OverviewLocationFloater = forwardRef<HTMLDivElement, {
  itemCode: string;
  itemName?: string;
  location: string;
  onClose: () => void;
}>(({ itemCode, itemName, location, onClose }, ref) => (
  <div className={styles.locationFocusCard} ref={ref}>
    <button type="button" onClick={onClose} aria-label="Close item location" title="Close location">
      <X size={15} aria-hidden="true" />
    </button>
    <span>ITEM FOUND</span>
    <strong>{itemCode}</strong>
    {itemName && <small>{itemName}</small>}
    <b>{location}</b>
  </div>
));

OverviewLocationFloater.displayName = "OverviewLocationFloater";
export default OverviewLocationFloater;
