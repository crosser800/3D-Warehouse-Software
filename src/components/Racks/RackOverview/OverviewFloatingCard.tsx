import { X } from "lucide-react";
import styles from "./RackOverview.module.css";

export default function OverviewFloatingCard({
  label,
  value,
  detail,
  prominent = false,
  variant = "default",
  onClose,
}: {
  label: string;
  value: string;
  detail?: string;
  prominent?: boolean;
  variant?: "default" | "error";
  onClose?: () => void;
}) {
  return (
    <div
      className={`${variant === "error" ? styles.floatingErrorBanner : styles.hoverLabel} ${prominent ? styles.selectedSlotSummary : ""}`}
      role={variant === "error" ? "alert" : undefined}
    >
      {onClose && (
        <button type="button" className={styles.floatingCardClose} onClick={onClose} aria-label="Close floating card">
          <X size={15} aria-hidden="true" />
        </button>
      )}
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
