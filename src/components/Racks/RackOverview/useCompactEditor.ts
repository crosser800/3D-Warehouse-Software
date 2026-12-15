import { useSyncExternalStore } from "react";

const compact = window.matchMedia("(max-width: 950px), (pointer: coarse) and (max-width: 1400px)");
function subscribe(update: () => void) {
  compact.addEventListener("change", update);
  return () => compact.removeEventListener("change", update);
}
export function useCompactEditor() {
  return useSyncExternalStore(subscribe, () => compact.matches);
}
