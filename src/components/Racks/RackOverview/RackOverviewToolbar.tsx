import { ClipboardPaste, Copy, Lock, MousePointer2, Move3d, Pencil, Redo2, RotateCw, Trash2, Undo2, Unlock } from "lucide-react";
import styles from "./RackOverview.module.css";
import NumericField from "./NumericField";
import type { RackConfig } from "./constants";

export default function RackOverviewToolbar({
  fpsRef, editMode, selectedRack, undoCount, redoCount, onUndo, onRedo, transformMode, onTransformMode, onEditRack,
  multiSelectMode, onToggleMultiSelect, angleLocked, onToggleAngle, onCopy, onPaste,
  copiedRackCount, onDelete, opacity, onOpacityChange, rackConfig, onRecordUndo, onTransformChange,
}: {
  fpsRef: { current: HTMLDivElement | null };
  editMode: boolean; selectedRack: boolean; undoCount: number; redoCount: number; onUndo: () => void; onRedo: () => void;
  transformMode: "translate" | "rotate"; onTransformMode: (mode: "translate" | "rotate") => void;
  onEditRack: () => void;
  multiSelectMode: boolean; onToggleMultiSelect: () => void;
  angleLocked: boolean; onToggleAngle: () => void; onCopy: () => void; onPaste: () => void;
  copiedRackCount: number; onDelete: () => void; opacity: number; onOpacityChange: (value: number) => void;
  rackConfig: RackConfig | null; onRecordUndo: () => void;
  onTransformChange: (field: "x" | "y" | "z" | "rotationY", value: number) => void;
}) {
  return <div className={`${styles.overviewToolbar} ${editMode ? styles.overviewToolbarEditing : ""}`} aria-label="Rack overview tools">
    <button disabled={!editMode || !undoCount} onClick={onUndo} title="Undo" aria-label="Undo"><Undo2 size={15} aria-hidden="true" /></button>
    <button disabled={!editMode || !redoCount} onClick={onRedo} title="Redo" aria-label="Redo"><Redo2 size={15} aria-hidden="true" /></button>
    <button disabled={!editMode || !selectedRack} className={transformMode === "translate" ? styles.transformModeActive : ""} onClick={() => onTransformMode("translate")} title="Move" aria-label="Move racks"><Move3d size={15} aria-hidden="true" /></button>
    <button disabled={!editMode || !selectedRack} className={transformMode === "rotate" ? styles.transformModeActive : ""} onClick={() => onTransformMode("rotate")} title="Rotate" aria-label="Rotate racks"><RotateCw size={15} aria-hidden="true" /></button>
    <button disabled={!editMode || !selectedRack} onClick={onEditRack} title="Edit rack" aria-label="Edit rack"><Pencil size={15} aria-hidden="true" /></button>
    <button disabled={!editMode} className={multiSelectMode ? styles.quickToolActive : ""} aria-pressed={multiSelectMode} onClick={onToggleMultiSelect} title="Multi-select (or hold Shift)" aria-label="Toggle multi-selection"><MousePointer2 size={15} aria-hidden="true" /></button>
    <button disabled={!editMode} className={angleLocked ? styles.toolbarActive : ""} aria-pressed={angleLocked} onClick={onToggleAngle} title="Lock camera" aria-label="Lock camera">{angleLocked ? <Lock size={15} aria-hidden="true" /> : <Unlock size={15} aria-hidden="true" />}</button>
    <button disabled={!editMode || !selectedRack} onClick={onCopy} title="Copy" aria-label="Copy racks"><Copy size={15} aria-hidden="true" /></button>
    <button disabled={!editMode || !copiedRackCount} onClick={onPaste} title="Paste" aria-label="Paste racks"><ClipboardPaste size={15} aria-hidden="true" /></button>
    <button disabled={!editMode || !selectedRack} className={styles.deleteSelectedRacks} onClick={onDelete} title="Delete" aria-label="Delete racks"><Trash2 size={15} aria-hidden="true" /></button>
    <label className={styles.opacityControl}><span>Opacity</span><input type="range" min="0.25" max="0.9" step="0.05" value={opacity} disabled={!editMode} onChange={(event) => onOpacityChange(Number(event.target.value))} aria-label="Selected rack opacity"/><small>{Math.round(opacity * 100)}%</small></label>
    <fieldset className={styles.toolbarTransform} disabled={!editMode || !selectedRack}>
      <label><span>X</span><NumericField step={0.1} value={rackConfig?.x ?? 0} ariaLabel="Position X (m)" onFocus={onRecordUndo} onValueChange={(value) => onTransformChange("x", value)} /></label>
      <label><span>Y</span><NumericField step={0.1} value={rackConfig?.y ?? 0} ariaLabel="Position Y (m)" onFocus={onRecordUndo} onValueChange={(value) => onTransformChange("y", value)} /></label>
      <label><span>Z</span><NumericField step={0.1} value={rackConfig?.z ?? 0} ariaLabel="Position Z (m)" onFocus={onRecordUndo} onValueChange={(value) => onTransformChange("z", value)} /></label>
      <label className={styles.rotationField}><RotateCw size={12} aria-hidden="true" /><NumericField integer min={0} max={359} step={1} value={rackConfig?.rotationY ?? 0} ariaLabel="Rotation Y (degrees)" onFocus={onRecordUndo} onValueChange={(value) => onTransformChange("rotationY", ((value % 360) + 360) % 360)} /></label>
    </fieldset>
    <div className={styles.fpsCounter} ref={fpsRef}>-- FPS</div>
  </div>;
}
