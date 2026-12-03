// A camera gesture must not also activate the rack beneath the final pointer.
export function trackCameraTap(canvas: HTMLCanvasElement) {
  const pointers = new Set<number>();
  let origin = { x: 0, y: 0 };
  let moved = false;
  const down = (event: PointerEvent) => {
    if (!pointers.size) {
      origin = { x: event.clientX, y: event.clientY };
      moved = false;
    }
    pointers.add(event.pointerId);
    if (pointers.size > 1) moved = true;
  };
  const move = (event: PointerEvent) => {
    if (pointers.has(event.pointerId) && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 6) moved = true;
  };
  const up = (event: PointerEvent) => { pointers.delete(event.pointerId); };
  const cancel = (event: PointerEvent) => { moved = true; up(event); };
  canvas.addEventListener("pointerdown", down, true);
  canvas.addEventListener("pointermove", move, true);
  canvas.addEventListener("pointerup", up, true);
  canvas.addEventListener("pointercancel", cancel, true);
  return {
    isTap: () => !moved,
    dispose() {
      canvas.removeEventListener("pointerdown", down, true);
      canvas.removeEventListener("pointermove", move, true);
      canvas.removeEventListener("pointerup", up, true);
      canvas.removeEventListener("pointercancel", cancel, true);
    },
  };
}
