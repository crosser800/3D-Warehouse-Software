import styles from "./RackOverview.module.css";

type Props = {
  point: { x: number; y: number };
  name: string;
  count: number;
  deleting: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
  onMove: () => void;
  onAssign?: () => void;
  onDelete: () => void;
};

export default function RackSelectionActions({
  point, name, count, deleting, onEdit, onDuplicate, onMove, onAssign, onDelete,
}: Props) {
  return (
    <div
      className={styles.selectionActions}
      role="group"
      aria-label="Selected rack actions"
      style={{
        left: `clamp(8px, ${point.x}px, 100% - 208px)`,
        top: `clamp(8px, ${point.y}px, 100% - var(--menu-height) - 8px)`,
      }}
    >
      <strong title={name}>{count > 1 ? `${count} selected` : name}</strong>
      <button type="button" onClick={onEdit} disabled={count !== 1}>Edit</button>
      <button type="button" onClick={onDuplicate}>Duplicate beside</button>
      <button type="button" onClick={onMove}>Move</button>
      {onAssign && (
        <button type="button" onClick={onAssign} disabled={count !== 1}>Assign item</button>
      )}
      <button type="button" onClick={onDelete} disabled={deleting}>Delete</button>
    </div>
  );
}
