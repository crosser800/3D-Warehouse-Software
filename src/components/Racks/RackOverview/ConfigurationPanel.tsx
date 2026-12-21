import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import styles from "./RackOverview.module.css";

export default function ConfigurationPanel({ children, summary, onClose, desktopInspector, minimized }: {
  children: ReactNode;
  desktopInspector: boolean;
  minimized: boolean;
  summary: string;
  onClose: () => void;
}) {
  const [size, setSize] = useState(1);
  const panel = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(0);
  const [requestedWidth, setRequestedWidth] = useState(0);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const minimum = desktopInspector
    ? Math.min(410, stageWidth * 0.55)
    : Math.min(390, Math.max(262, stageWidth * 0.39));
  // Leave space for the toolbar and the 3D canvas, even in landscape on phones.
  const maximum = Math.max(minimum, Math.min(680, stageWidth * 0.65, stageWidth - 260));
  const limit = (value: number) => Math.max(minimum, Math.min(maximum, value));
  const width = limit(requestedWidth);

  useLayoutEffect(() => {
    const stage = panel.current!.parentElement!;
    const measure = () => setStageWidth(stage.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage, { box: "border-box" });
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const stage = panel.current!.parentElement!;
    stage.style.setProperty("--panel-width", minimized ? "42px" : width + "px");
    return () => { stage.style.removeProperty("--panel-width"); };
  }, [minimized, width]);

  const start = useRef<{ y: number; height: number } | null>(null);
  const collapsed = size === 0;
  const resize = (step: number) => setSize(current => Math.max(0, Math.min(2, current + step)));

  return (
    <div ref={panel} className={styles.configurationPanel} data-size={size}>
      {!minimized && maximum > minimum && (
        <div className={styles.panelResize} role="separator" tabIndex={0}
          aria-label="Resize configuration panel" aria-orientation="vertical"
          aria-valuemin={Math.round(minimum)} aria-valuemax={Math.round(maximum)}
          aria-valuenow={Math.round(width)} aria-valuetext={Math.round(width) + " pixels"}
          title="Drag to resize. Double-click to reset."
          onDoubleClick={() => setRequestedWidth(0)}
          onKeyDown={event => {
            const step = event.shiftKey ? 40 : 16;
            switch (event.key) {
              case "ArrowLeft": setRequestedWidth(limit(width + step)); break;
              case "ArrowRight": setRequestedWidth(limit(width - step)); break;
              case "Home": setRequestedWidth(0); break;
              case "End": setRequestedWidth(maximum); break;
              default: return;
            }
            event.preventDefault();
            event.stopPropagation();
          }}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            drag.current = { x: event.clientX, width };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => {
            if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
            setRequestedWidth(limit(drag.current.width + drag.current.x - event.clientX));
          }}
          onLostPointerCapture={() => { drag.current = null; }}
        />
      )}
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
