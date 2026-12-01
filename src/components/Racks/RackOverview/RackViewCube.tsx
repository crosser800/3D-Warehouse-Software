import styles from "./RackOverview.module.css";
import type { RackView } from "./constants";

export default function RackViewCube({ view, onChange }: { view: RackView; onChange: (view: RackView) => void }) {
  return <div className={styles.viewCube} role="group" aria-label="Camera view">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <line x1="50" y1="50" x2="22" y2="61" className={styles.axisX} />
      <line x1="50" y1="50" x2="50" y2="18" className={styles.axisY} />
      <line x1="50" y1="50" x2="78" y2="61" className={styles.axisZ} />
      <polygon points="50,39 61,45 61,56 50,62 39,56 39,45" className={styles.axisCenter} />
    </svg>
    <button className={`${styles.axisButton} ${styles.axisXButton} ${view === "Side" ? styles.axisActive : ""}`} onClick={() => onChange("Side")} aria-label="Side view">X</button>
    <button className={`${styles.axisButton} ${styles.axisYButton} ${view === "Top" ? styles.axisActive : ""}`} onClick={() => onChange("Top")} aria-label="Top view">Y</button>
    <button className={`${styles.axisButton} ${styles.axisZButton} ${view === "Front" ? styles.axisActive : ""}`} onClick={() => onChange("Front")} aria-label="Front view">Z</button>
    <button className={`${styles.axisButton} ${styles.axisCenterButton} ${view === "Isometric" ? styles.axisActive : ""}`} onClick={() => onChange("Isometric")} aria-label="Isometric view">ISO</button>
    <span className={styles.viewCubePerspective}>Persp</span>
  </div>;
}
