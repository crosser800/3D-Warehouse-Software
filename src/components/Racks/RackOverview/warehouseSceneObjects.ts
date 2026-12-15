import * as THREE from "three";
import { createSlotSticker, disposeSlotSticker } from "./slotLabel";

export type WarehouseSceneObject = {
  id: string;
  kind: "wall" | "stairs" | "stillage";
  name: string;
  x: number; y: number; z: number; rotationY: number;
  width: number; height: number; depth: number;
  runGap: number; riseGap: number; steps: number;
  stackSlots?: number;
  assignments?: Record<string, string>;
};

export const createWarehouseSceneObject = (data: WarehouseSceneObject, selectionOpacity = 0.72) => {
  const group = new THREE.Group();
  group.name = data.name;
  group.userData.sceneObject = true;
  group.userData.zone = data.name;
  group.userData.sceneObjectConfig = data;
  group.position.set(data.x, data.y, data.z);
  group.rotation.y = data.rotationY * Math.PI / 180;
  const material = new THREE.MeshStandardMaterial({ color: data.kind === "wall" ? 0x858b8d : 0x3289d1, roughness: 0.72 });
  if (data.kind === "wall") {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(data.width, data.height, data.depth), material);
    mesh.position.y = data.height / 2;
    group.add(mesh);
  } else if (data.kind === "stairs") {
    const steps = Math.max(1, Math.floor(data.steps));
    for (let index = 0; index < steps; index++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(data.width, data.riseGap, data.depth), material);
      mesh.position.set(0, data.riseGap * (index + 0.5), -data.runGap * (index + 0.5));
      group.add(mesh);
    }
  } else {
    const rail = 0.06;
    const addBox = (width: number, height: number, depth: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
      mesh.position.set(x, y, z);
      group.add(mesh);
    };
    addBox(data.width, rail, data.depth, 0, rail / 2, 0);
    for (const x of [-data.width / 2 + rail / 2, data.width / 2 - rail / 2]) {
      for (const z of [-data.depth / 2 + rail / 2, data.depth / 2 - rail / 2]) {
        addBox(rail, data.height, rail, x, data.height / 2, z);
      }
    }
    addBox(data.width, rail, rail, 0, data.height - rail / 2, -data.depth / 2 + rail / 2);
    addBox(data.width, rail, rail, 0, data.height - rail / 2, data.depth / 2 - rail / 2);
    addBox(rail, rail, data.depth, -data.width / 2 + rail / 2, data.height - rail / 2, 0);
    addBox(rail, rail, data.depth, data.width / 2 - rail / 2, data.height - rail / 2, 0);
    for (let index = 1; index < 4; index++) {
      const z = -data.depth / 2 + data.depth * index / 4;
      addBox(rail / 2, data.height - rail * 2, rail / 2, -data.width / 2, data.height / 2, z);
      addBox(rail / 2, data.height - rail * 2, rail / 2, data.width / 2, data.height / 2, z);
    }
    const slotCount = Math.max(0, Math.floor(data.stackSlots ?? 0));
    const slotHeight = slotCount ? (data.height - rail * 2) / slotCount : 0;
    for (let index = 1; index < slotCount; index++) {
      addBox(data.width - rail * 2, 0.025, data.depth - rail * 2, 0, rail + slotHeight * index, 0);
    }
    for (let index = 0; index < slotCount; index++) {
      const slotKey = `${data.id}:stack:${index}`;
      const locationCode = `${data.name}-S${index + 1}`;
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(data.width - rail * 2, Math.max(0.04, slotHeight - 0.025), data.depth - rail * 2),
        new THREE.MeshStandardMaterial({ color: data.assignments?.[slotKey] ? 0xd7ad35 : 0x3289d1, transparent: true, opacity: data.assignments?.[slotKey] ? 0.76 : 0.32, roughness: 0.72, depthWrite: false }),
      );
      slot.position.y = rail + slotHeight * (index + 0.5);
      slot.userData.storageSlot = true;
      slot.userData.slotKey = slotKey;
      slot.userData.locationCode = locationCode;
      slot.userData.assignedCode = data.assignments?.[slotKey] ?? null;
      const sticker = createSlotSticker(data.assignments?.[slotKey] || locationCode, data.width - rail * 2, slotHeight);
      sticker.position.set(0, 0, (data.depth - rail * 2) / 2 + 0.006);
      slot.add(sticker);
      group.add(slot);
    }
  }
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3()).addScalar(0.06);
  const outline = new THREE.Group();
  outline.name = "selectionOutline";
  outline.visible = false;
  const selectionBox = new THREE.Mesh(
    new THREE.BoxGeometry(size.x, size.y, size.z),
    new THREE.MeshBasicMaterial({ color: 0xf28c28, transparent: true, opacity: selectionOpacity, depthWrite: false, side: THREE.DoubleSide }),
  );
  selectionBox.position.copy(box.getCenter(new THREE.Vector3())).sub(group.position);
  selectionBox.renderOrder = 5;
  outline.add(selectionBox);
  group.add(outline);
  return group;
};

export const disposeWarehouseSceneObject = (object: THREE.Object3D) => {
  object.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    if (part.name === "selectedSlotSticker") {
      disposeSlotSticker(part);
      return;
    }
    part.geometry.dispose();
    const materials = Array.isArray(part.material) ? part.material : [part.material];
    materials.forEach((material) => material.dispose());
  });
};
