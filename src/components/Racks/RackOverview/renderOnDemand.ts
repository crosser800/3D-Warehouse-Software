import type { Camera, Scene, WebGLRenderer } from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export function renderOnDemand(
  host: HTMLElement, controls: OrbitControls, renderer: WebGLRenderer,
  scene: Scene, camera: Camera, fps?: { current: HTMLElement | null },
) {
  let frame = 0;
  let visible = false;
  let disposed = false;
  let count = 0;
  let started = 0;
  let idleTimer = 0;

  function invalidate() {
    if (!disposed && visible && !document.hidden && !frame) {
      frame = requestAnimationFrame(draw);
    }
  }

  function draw(now: number) {
    frame = 0;
    if (!visible || document.hidden) return;
    // Damping emits another change until the camera comes to rest.
    controls.update();
    renderer.render(scene, camera);
    if (!fps?.current) return;
    if (!count) {
      started = now;
      fps.current.textContent = "…";
    }
    count++;
    if (now - started >= 500) {
      fps.current.textContent = Math.round((count - 1) * 1000 / (now - started)) + " FPS";
      count = 1;
      started = now;
    }
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      count = 0;
      if (fps.current) fps.current.textContent = "Idle";
    }, 500);
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    invalidate();
  });
  observer.observe(host);
  controls.addEventListener("change", invalidate);
  document.addEventListener("visibilitychange", invalidate);
  renderer.domElement.addEventListener("webglcontextrestored", invalidate);
  return {
    invalidate,
    dispose() {
      disposed = true;
      observer.disconnect();
      controls.removeEventListener("change", invalidate);
      document.removeEventListener("visibilitychange", invalidate);
      renderer.domElement.removeEventListener("webglcontextrestored", invalidate);
      cancelAnimationFrame(frame);
      window.clearTimeout(idleTimer);
    },
  };
}
