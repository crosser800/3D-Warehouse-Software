import { useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import styles from "./RackOverview.module.css";

export default function ConfigurationPanel({ children, summary, onClose }: {
  children: ReactNode;
  summary: string;
  onClose: () => void;
}) {
  const [size, setSize] = useState(1);
  const panel = useRef<HTMLDivElement>(null);
  const start = useRef<{ y: number; height: number } | null>(null);
  const collapsed = size === 0;
  const resize = (step: number) => setSize(current => Math.max(0, Math.min(2, current + step)));

  return (
    <div ref={panel} className={styles.configurationPanel} data-size={size}>
      <div className={styles.sheetBar}>
        <button type="button" className={styles.sheetHandle}
          aria-label={collapsed ? "Expand configuration" : size === 1 ? "Maximize configuration" : "Reduce configuration"}
          aria-expanded={!collapsed}
          onKeyDown={event => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            resize(event.key === "ArrowUp" ? 1 : -1);
          }}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            start.current = { y: event.clientY, height: panel.current!.offsetHeight };
          }}
          onPointerMove={event => {
            if (!start.current || !event.isPrimary) return;
            const height = start.current.height + start.current.y - event.clientY;
            panel.current!.style.setProperty("--drag-height", height + "px");
          }}
          onLostPointerCapture={() => {
            start.current = null;
            panel.current?.style.removeProperty("--drag-height");
          }}
          onPointerUp={event => {
            if (!event.isPrimary || start.current === null) return;
            const delta = start.current.y - event.clientY;
            panel.current?.style.removeProperty("--drag-height");
            start.current = null;
            if (Math.abs(delta) > 20) resize(Math.sign(delta));
            else resize(size === 2 ? -1 : 1);
          }}
          onClick={event => { if (event.detail === 0) resize(size === 2 ? -1 : 1); }}
        >
          {collapsed ? <><span>{summary}</span><ChevronUp size={18} /></> : <i />}
        </button>
        <button type="button" aria-label={collapsed ? "Close configuration panel" : "Collapse configuration"}
          onClick={() => collapsed ? onClose() : setSize(0)}>
          {collapsed ? <X size={18} /> : <ChevronDown size={18} />}
        </button>
      </div>
      {children}
    </div>
  );
}
