import { X } from "lucide-react";
import styles from "./RackOverview.module.css";

export default function OverviewFloatingCard({
  label,
  value,
  detail,
  prominent = false,
  onClose,
}: {
  label: string;
  value: string;
  detail?: string;
  prominent?: boolean;
  onClose?: () => void;
}) {
  return (
    <div className={`${styles.hoverLabel} ${prominent ? styles.selectedSlotSummary : ""}`}>
      {onClose && (
        <button type="button" className={styles.floatingCardClose} onClick={onClose} aria-label="Close floating card">
          <X size={15} />
        </button>
      )}
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
