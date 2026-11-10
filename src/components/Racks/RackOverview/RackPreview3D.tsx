import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createSlotSticker } from "./slotLabel";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Eye, EyeOff, RotateCcw } from "lucide-react";
import {
  getSlotAxis,
  getSlotKey,
  getSlotLabel,
  getSlotPartCount,
  getShelfSides,
  getSideSlotCount,
  type RackConfig,
} from "./constants";
import styles from "./RackOverview.module.css";
import { useSlotColors } from "../../../data/SlotColorContext";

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

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    resetRequestedRef.current = false;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x181b1a);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    const largest = Math.max(rack.length, rack.width, rack.height);
    camera.position.set(largest * 1.35, largest * 1.05, largest * 1.5);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    host.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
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
    const material = new THREE.MeshStandardMaterial({
      color: 0x3f9dcc,
      roughness: 0.55,
      transparent: transparentRack,
      opacity: transparentRack ? 0.16 : 1,
      depthWrite: !transparentRack,
    });
    const slotMaterial = new THREE.MeshStandardMaterial({
      color: slotColors.empty,
      roughness: 0.75,
    });
    const post = new THREE.BoxGeometry(0.07, rack.height, 0.07);
    const halfLength = rack.length / 2 - 0.05;
    const halfWidth = rack.width / 2 - 0.05;
    [-halfLength, halfLength].forEach((x) =>
      [-halfWidth, halfWidth].forEach((z) => {
        const mesh = new THREE.Mesh(post, material);
        mesh.position.set(x, rack.height / 2, z);
        scene.add(mesh);
      }),
    );
    for (let index = 1; index <= (rack.separators ?? 0); index++) {
      const divider = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, Math.max(0.1, rack.height - 0.14), Math.max(0.1, rack.width - 0.1)),
        material,
      );
      divider.position.set(-rack.length / 2 + rack.length * index / (rack.separators + 1), rack.height / 2, 0);
      scene.add(divider);
    }
    let nextShelfPosition = 0.08;
    const shelfPositions = rack.shelves.map((shelf) => {
      const position = Math.min(rack.height - 0.08, nextShelfPosition);
      nextShelfPosition += Math.max(0.65, shelf.height);
      return position;
    });
    rack.shelves.forEach((shelf, shelfIndex) => {
      const shelfY = shelfPositions[shelfIndex];
      const nextBoundary = shelfPositions[shelfIndex + 1] ?? rack.height;
      const fittedLevelHeight = Math.max(
        0.12,
        nextBoundary - shelfY,
      );
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(rack.length, 0.07, rack.width),
        material,
      );
      board.position.y = shelfY;
      scene.add(board);
      const usableLength = rack.length - 0.12;
      const usableDepth = rack.width - 0.12;
      if (shelf.depthSplit) {
        const partitionHeight = Math.max(0.05, fittedLevelHeight - 0.07);
        const partition = new THREE.Mesh(
          new THREE.BoxGeometry(
            usableLength,
            partitionHeight,
            0.05,
          ),
          material,
        );
        partition.position.set(
          0,
          shelfY + 0.035 + partitionHeight / 2,
          0,
        );
        scene.add(partition);
      }
      getShelfSides(shelf).forEach((side) => {
        const slotCount = getSideSlotCount(shelf, side);
        if (slotCount <= 0) return;
        const baseWidth = usableLength / slotCount;
        const sideDepth = shelf.depthSplit
          ? (usableDepth - 0.06) / 2
          : usableDepth;
        const sideCenter = shelf.depthSplit
          ? ((side === "front" ? 1 : -1) * (usableDepth - sideDepth)) / 2
          : 0;
        Array.from({ length: slotCount }, (_, baseSlot) =>
          Array.from(
            { length: getSlotPartCount(shelf, baseSlot, side) },
            (_, division) => {
              const axis = getSlotAxis(shelf, baseSlot, side);
              const divisions = axis ? 2 : 1;
              const cellWidth =
                axis === "X" ? baseWidth / divisions : baseWidth;
              const availableHeight = Math.max(
                0.08,
                fittedLevelHeight - 0.12,
              );
              const cellHeight =
                axis === "Y" ? availableHeight / divisions : availableHeight;
              const cellDepth =
                axis === "Z" ? sideDepth / divisions : sideDepth;
              const slotKey = getSlotKey(shelf.id, baseSlot, division, side);
              const isSelected = selectedSlot === slotKey;
              const isAssigned = Boolean(rack.assignments[slotKey]);
              const slotGeometry = new THREE.BoxGeometry(
                Math.max(0.04, cellWidth - 0.025),
                Math.max(0.05, cellHeight - 0.025),
                Math.max(0.04, cellDepth - 0.025),
              );
              const slot = new THREE.Mesh(slotGeometry, slotMaterial.clone());
              slot.position.set(
                -usableLength / 2 +
                  baseWidth / 2 +
                  baseSlot * baseWidth +
                  (axis === "X"
                    ? -baseWidth / 2 + cellWidth / 2 + division * cellWidth
                    : 0),
                shelfY +
                  0.05 +
                  cellHeight / 2 +
                  (axis === "Y" ? division * cellHeight : 0),
                sideCenter +
                  (axis === "Z"
                    ? sideDepth / 2 - cellDepth / 2 - division * cellDepth
                    : 0),
              );
              slot.userData.slotKey = slotKey;
              const slotMeshMaterial =
                slot.material as THREE.MeshStandardMaterial;
              slotMeshMaterial.color.set(
                isSelected
                  ? slotColors.selected
                  : isAssigned
                    ? slotColors.occupied
                    : slotColors.empty,
              );
              slotMeshMaterial.transparent = true;
              slotMeshMaterial.opacity = isAssigned ? 0.88 : 0.24;
              slotMeshMaterial.depthWrite = isAssigned;
              const sticker = createSlotSticker(
                rack.assignments[slotKey] ?? getSlotLabel(rack.name, shelf, baseSlot, division, side),
                cellWidth,
                cellHeight,
              );
              const outward = side === "front" ? 1 : -1;
              sticker.position.set(0, 0, outward * (cellDepth / 2 + 0.006));
              if (side === "back") sticker.rotation.y = Math.PI;
              slot.add(sticker);
              if (!shelf.depthSplit) {
                const rearSticker = createSlotSticker(
                  rack.assignments[slotKey] ?? getSlotLabel(rack.name, shelf, baseSlot, division, side),
                  cellWidth,
                  cellHeight,
                );
                rearSticker.position.set(0, 0, -cellDepth / 2 - 0.006);
                rearSticker.rotation.y = Math.PI;
                slot.add(rearSticker);
              }
              scene.add(slot);
              if (axis) {
                const partitionEdges = new THREE.LineSegments(
                  new THREE.EdgesGeometry(slotGeometry),
                  new THREE.LineBasicMaterial({
                    color: 0x65bde8,
                    transparent: true,
                    opacity: 0.55,
                    depthTest: false,
                  }),
                );
                partitionEdges.position.copy(slot.position);
                partitionEdges.renderOrder = 10;
                scene.add(partitionEdges);
              }
              if (isSelected) {
                const selectedOutline = new THREE.LineSegments(
                  new THREE.EdgesGeometry(slotGeometry),
                  new THREE.LineDashedMaterial({
                    color: slotColors.selected,
                    dashSize: 0.08,
                    gapSize: 0.045,
                    linewidth: 2,
                    depthTest: false,
                  }),
                );
                selectedOutline.position.copy(slot.position);
                selectedOutline.scale.setScalar(1.055);
                selectedOutline.renderOrder = 20;
                selectedOutline.computeLineDistances();
                scene.add(selectedOutline);
              }
            },
          ),
        );
      });
      if (shelf.id === selectedShelfId) {
        const shelfHighlightGeometry = new THREE.BoxGeometry(
          usableLength + 0.06,
          Math.max(0.1, fittedLevelHeight - 0.02),
          usableDepth + 0.06,
        );
        const shelfHighlight = new THREE.LineSegments(
          new THREE.EdgesGeometry(shelfHighlightGeometry),
          new THREE.LineDashedMaterial({
            color: 0x65bde8,
            dashSize: 0.1,
            gapSize: 0.065,
            transparent: true,
            opacity: 0.95,
            depthTest: false,
          }),
        );
        shelfHighlight.position.set(
          0,
          shelfY + fittedLevelHeight / 2,
          0,
        );
        shelfHighlight.renderOrder = 18;
        shelfHighlight.computeLineDistances();
        scene.add(shelfHighlight);
        shelfHighlightGeometry.dispose();
      }
    });
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(rack.length, 0.07, rack.width),
      material,
    );
    top.position.y = rack.height;
    scene.add(top);
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onClick = (event: PointerEvent) => {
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
  }, [rack, selectedSlot, selectedShelfId, onSelectSlot, transparentRack, resetView, slotColors]);

  return (
    <div className={styles.preview3d} ref={hostRef}>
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
        {transparentRack ? <EyeOff size={19} /> : <Eye size={19} />}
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
        <RotateCcw size={18} />
      </button>
    </div>
  );
}
