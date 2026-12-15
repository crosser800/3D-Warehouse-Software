import styles from "./RackOverview.module.css";
import type { ShelfConfig } from "./constants";

type Props = {
  shelves: ShelfConfig[];
  rackHeight: number;
  activeShelfId?: string | null;
  onHoverShelfId?: (id: string | null) => void;
};

/**
 * A compact vertical bar that shows each shelf's proportional height and
 * position inside the rack. Shelves are stacked bottom-to-top.
 */
export default function ShelfHeightVisualizer({
  shelves,
  rackHeight,
  activeShelfId,
  onHoverShelfId,
}: Props) {
  const totalUsed = shelves.reduce((s, sh) => s + sh.height, 0);
  const scale = rackHeight > 0 ? rackHeight : totalUsed || 1;
  const overflow = totalUsed > rackHeight + 0.001;

  return (
    <div className={styles.shelfViz} aria-hidden="true" title="Shelf height distribution (bottom to top)">
      {/* Shelves rendered top-to-bottom in JSX = highest shelf first, Shelf 1 at bottom */}
      {[...shelves].reverse().map((shelf) => {
        const pct = (shelf.height / scale) * 100;
        const isActive = shelf.id === activeShelfId;
        return (
          <div
            key={shelf.id}
            className={`${styles.shelfVizSegment} ${isActive ? styles.shelfVizActive : ""} ${overflow ? styles.shelfVizOver : ""}`}
            style={{ height: `${Math.min(pct, 100)}%` }}
            onMouseEnter={() => onHoverShelfId?.(shelf.id)}
            onMouseLeave={() => onHoverShelfId?.(null)}
          >
            <span className={styles.shelfVizLabel}>{shelf.name}</span>
            <span className={styles.shelfVizHeight}>{shelf.height.toFixed(2)}m</span>
          </div>
        );
      })}
    </div>
  );
}
