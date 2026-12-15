import { trackCameraTap } from "./trackCameraTap";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Eye, EyeOff, RotateCcw } from "lucide-react";
import type { RackConfig, RackView } from "./constants";
import styles from "./RackOverview.module.css";
import { useSlotColors } from "../../../data/SlotColorContext";
import { createRackModel } from "./createRackModel";

export default function RackPreview3D({
  rack,
  selectedSlot,
  selectedShelfId,
  onSelectSlot,
}: {
  rack: RackConfig;
  selectedSlot: string | null;
  selectedShelfId: string | null;
  onSelectSlot: (key: string) => void;
}) {
  const { colors: slotColors } = useSlotColors();
  const hostRef = useRef<HTMLDivElement>(null);
  const cameraStateRef = useRef<{
    position: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);
  const resetRequestedRef = useRef(false);
  const [transparentRack, setTransparentRack] = useState(false);
  const [resetView, setResetView] = useState(0);
  const [namedView, setNamedView] = useState<RackView>("Isometric");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    resetRequestedRef.current = false;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x181b1a);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    const largest = Math.max(rack.length, rack.width, rack.height);
    const distance = Math.max(largest * 1.8, rack.height * 1.8);
    camera.position.set(distance, rack.height / 2 + distance * 0.65, distance);
    camera.up.set(0, 1, 0);
    if (namedView === "Front") camera.position.set(0, rack.height / 2, distance);
    if (namedView === "Side") camera.position.set(distance, rack.height / 2, 0);
    if (namedView === "Top") {
      camera.position.set(0, rack.height / 2 + distance, 0);
      camera.up.set(0, 0, -1);
    }
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    host.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = true;
    controls.touches.ONE = THREE.TOUCH.ROTATE;
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    controls.enablePan = true;
    controls.minDistance = Math.max(2.5, largest * 0.9);
    controls.maxDistance = largest * 4;
    controls.target.set(0, rack.height / 2, 0);
    if (cameraStateRef.current) {
      camera.position.copy(cameraStateRef.current.position);
      controls.target.copy(cameraStateRef.current.target);
      controls.update();
    }
    scene.add(new THREE.HemisphereLight(0xffffff, 0x292929, 2.4));
    const model = createRackModel(rack, slotColors, { preview: true, transparent: transparentRack });
    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !object.userData.slotKey) return;
      const slotKey = object.userData.slotKey as string;
      if (object.geometry instanceof THREE.BoxGeometry) {
        if (selectedSlot === slotKey) {
          const edge = new THREE.LineSegments(
            new THREE.EdgesGeometry(object.geometry),
            new THREE.LineDashedMaterial({ color: slotColors.selected, dashSize: 0.08, gapSize: 0.045, depthTest: false }),
          );
          edge.position.copy(object.position);
          edge.scale.setScalar(1.055);
          edge.renderOrder = 20;
          edge.computeLineDistances();
          model.add(edge);
        }
      }
    });
    if (selectedShelfId) {
      const shelfIndex = rack.shelves.findIndex((shelf) => shelf.id === selectedShelfId);
      if (shelfIndex >= 0) {
        const y = Math.min(rack.height - 0.12, 0.25 + rack.shelves.slice(0, shelfIndex).reduce((sum, shelf) => sum + Math.max(0.65, shelf.height), 0));
        const nextY = rack.shelves[shelfIndex + 1]
          ? Math.min(rack.height - 0.12, y + Math.max(0.65, rack.shelves[shelfIndex].height))
          : rack.height;
        const height = Math.max(0.12, nextY - y);
        const geometry = new THREE.BoxGeometry(rack.length - 0.14, Math.max(0.1, height - 0.02), rack.width - 0.1);
        const outline = new THREE.LineSegments(
          new THREE.EdgesGeometry(geometry),
          new THREE.LineDashedMaterial({ color: 0x65bde8, dashSize: 0.1, gapSize: 0.065, depthTest: false }),
        );
        outline.position.set(0, y + height / 2, 0);
        outline.renderOrder = 18;
        outline.computeLineDistances();
        model.add(outline);
        if (rack.shelves[shelfIndex + 1]) {
          const divider = new THREE.Mesh(
            new THREE.BoxGeometry(rack.length - 0.08, 0.05, rack.width - 0.04),
            new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.75, depthTest: false }),
          );
          divider.position.set(0, nextY, 0);
          divider.renderOrder = 19;
          model.add(divider);
        }
      }
    }
    scene.add(model);
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const tap = trackCameraTap(renderer.domElement);
    const onClick = (event: PointerEvent) => {
      if (!tap.isTap()) return;
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster
        .intersectObjects(scene.children, true)
        .find((result) => result.object.userData.slotKey);
      if (hit) onSelectSlot(hit.object.userData.slotKey);
    };
    renderer.domElement.addEventListener("click", onClick);
    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    let frame = 0;
    const animate = () => {
      controls.update();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    animate();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (!resetRequestedRef.current) {
        cameraStateRef.current = {
          position: camera.position.clone(),
          target: controls.target.clone(),
        };
      }
      tap.dispose();
      controls.dispose();
      renderer.domElement.removeEventListener("click", onClick);
      scene.traverse((object) => {
        if (
          object instanceof THREE.Mesh ||
          object instanceof THREE.LineSegments
        ) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          materials.forEach((item) => item.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [rack, selectedSlot, selectedShelfId, onSelectSlot, transparentRack, resetView, namedView, slotColors]);

  return (
    <div className={styles.preview3d} ref={hostRef}>
      <div className={styles.previewViews} aria-label="Preview camera views">
        {(["Front", "Side", "Top", "Isometric"] as const).map((next) => <button type="button" key={next} aria-pressed={namedView === next} onClick={() => { resetRequestedRef.current = true; cameraStateRef.current = null; setNamedView(next); setResetView((current) => current + 1); }}>{next === "Isometric" ? "Fit rack" : next}</button>)}
      </div>
      <button
        type="button"
        className={`${styles.previewTransparency} ${transparentRack ? styles.previewTransparencyActive : ""}`}
        onClick={() => setTransparentRack((current) => !current)}
        aria-pressed={transparentRack}
        aria-label={
          transparentRack
            ? "Restore solid rack and shelves"
            : "Make rack and shelves transparent"
        }
        title={
          transparentRack
            ? "Restore solid rack and shelves"
            : "Make rack and shelves transparent (preview only)"
        }
      >
        {transparentRack ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
      </button>
      <button
        type="button"
        className={styles.previewResetView}
        onClick={() => {
          resetRequestedRef.current = true;
          cameraStateRef.current = null;
          setResetView((current) => current + 1);
        }}
        aria-label="Reset preview view"
        title="Reset preview view"
      >
        <RotateCcw size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
