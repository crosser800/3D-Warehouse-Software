import * as THREE from "three";
import {
  getShelfSides,
  getSlotAxis,
  getSlotKey,
  getSlotLabel,
  getSlotPartCount,
  getSideSlotCount,
  type RackConfig,
} from "./constants";
import { createSlotSticker } from "./slotLabel";
import { defaultSlotColors, type SlotColors } from "./slotColors";

type RackModelOptions = {
  selected?: boolean;
  transparent?: boolean;
  preview?: boolean;
  selectionOpacity?: number;
};

export function createRackModel(
  rack: Pick<RackConfig, "name" | "length" | "width" | "height" | "shelves" | "separators" | "assignments" | "showRoof" | "showFloor">,
  slotColors: SlotColors = defaultSlotColors,
  { selected = false, transparent = false, preview = false, selectionOpacity = 0.55 }: RackModelOptions = {},
) {
  const group = new THREE.Group();
  group.userData.zone = rack.name;
  group.userData.isRack = true;
  const dimensions = { length: rack.length, width: rack.width, height: rack.height };
  const rackHeight = Math.max(1, dimensions.height);
  const metal = new THREE.MeshStandardMaterial({
    color: 0x3f9dcc,
    metalness: 0.3,
    roughness: 0.5,
    transparent,
    opacity: transparent ? 0.16 : 1,
    depthWrite: !transparent,
  });

  if (!preview) {
    const outline = new THREE.Group();
    outline.name = "selectionOutline";
    outline.visible = false;
    const selectionBox = new THREE.Mesh(
      new THREE.BoxGeometry(dimensions.length + 0.04, rackHeight + 0.04, dimensions.width + 0.04),
      new THREE.MeshBasicMaterial({ color: 0xf28c28, transparent: true, opacity: selectionOpacity, depthWrite: false, side: THREE.DoubleSide }),
    );
    selectionBox.position.y = rackHeight / 2;
    selectionBox.renderOrder = 5;
    outline.add(selectionBox);
    group.add(outline);
    const pickVolume = new THREE.Mesh(
      new THREE.BoxGeometry(dimensions.length * 0.94, rackHeight * 0.92, dimensions.width * 0.94),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    pickVolume.position.y = rackHeight / 2;
    pickVolume.userData.rackPickVolume = true;
    group.add(pickVolume);
  }

  const selectedMaterial = new THREE.MeshStandardMaterial({ color: slotColors.selected, roughness: 0.65 });
  const slotMaterial = new THREE.MeshStandardMaterial({
    color: slotColors.empty,
    transparent: true,
    opacity: preview ? 0.24 : 0.28,
    roughness: 0.7,
    depthWrite: false,
  });
  const postSize = 0.12;
  const postGeometry = new THREE.BoxGeometry(postSize, rackHeight, postSize);
  const shelfGeometry = new THREE.BoxGeometry(dimensions.length, 0.1, dimensions.width);
  const xEdge = dimensions.length / 2 - postSize / 2;
  const zEdge = dimensions.width / 2 - postSize / 2;
  [-xEdge, xEdge].forEach((x) => [-zEdge, zEdge].forEach((z) => {
    const post = new THREE.Mesh(postGeometry, metal);
    post.position.set(x, rackHeight / 2, z);
    group.add(post);
  }));
  for (let index = 1; index <= rack.separators; index++) {
    const divider = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, Math.max(0.1, rackHeight - 0.16), Math.max(0.1, dimensions.width - 0.12)),
      metal,
    );
    divider.position.set(-dimensions.length / 2 + dimensions.length * index / (rack.separators + 1), rackHeight / 2, 0);
    group.add(divider);
  }

  let nextShelfPosition = 0.25;
  const shelfPositions = rack.shelves.map((shelf) => {
    const position = Math.min(rackHeight - 0.12, nextShelfPosition);
    nextShelfPosition += Math.max(0.65, shelf.height);
    return position;
  });
  rack.shelves.forEach((shelfConfig, level) => {
    const y = shelfPositions[level];
    const nextBoundary = shelfPositions[level + 1] ?? rackHeight;
    const fittedLevelHeight = Math.max(0.12, nextBoundary - y);
    const shelf = new THREE.Mesh(shelfGeometry, metal);
    shelf.position.y = y;
    if (level !== 0 || rack.showFloor !== false) group.add(shelf);
    const usableLength = dimensions.length - 0.2;
    const usableDepth = dimensions.width - 0.16;
    if (shelfConfig.depthSplit) {
      const partitionHeight = Math.max(0.05, fittedLevelHeight - 0.1);
      const partition = new THREE.Mesh(new THREE.BoxGeometry(usableLength, partitionHeight, 0.05), metal);
      partition.position.set(0, y + 0.05 + partitionHeight / 2, 0);
      group.add(partition);
    }
    getShelfSides(shelfConfig).forEach((side) => {
      const slotCount = getSideSlotCount(shelfConfig, side);
      if (slotCount <= 0) return;
      const slotWidth = usableLength / slotCount;
      const sideDepth = shelfConfig.depthSplit ? (usableDepth - 0.06) / 2 : usableDepth;
      const sideCenter = shelfConfig.depthSplit ? ((side === "front" ? 1 : -1) * (usableDepth - sideDepth)) / 2 : 0;
      Array.from({ length: slotCount }, (_, baseSlot) =>
        Array.from({ length: getSlotPartCount(shelfConfig, baseSlot, side) }, (_, division) => {
          const axis = getSlotAxis(shelfConfig, baseSlot, side);
          const divisions = axis ? 2 : 1;
          const cellWidth = axis === "X" ? slotWidth / divisions : slotWidth;
          const cellHeight = Math.max(0.08, fittedLevelHeight - 0.12) / (axis === "Y" ? divisions : 1);
          const cellDepth = axis === "Z" ? sideDepth / divisions : sideDepth;
          const isSelected = selected && level === 1 && side === "front" && baseSlot === 0 && division === 0;
          const slotKey = getSlotKey(shelfConfig.id, baseSlot, division, side);
          const location = new THREE.Mesh(
            new THREE.BoxGeometry(Math.max(0.05, cellWidth - 0.04), Math.max(0.06, cellHeight - 0.03), Math.max(0.05, cellDepth - 0.04)),
            isSelected ? selectedMaterial : slotMaterial.clone(),
          );
          location.position.set(
            -usableLength / 2 + slotWidth / 2 + baseSlot * slotWidth + (axis === "X" ? -slotWidth / 2 + cellWidth / 2 + division * cellWidth : 0),
            y + 0.06 + cellHeight / 2 + (axis === "Y" ? division * cellHeight : 0),
            sideCenter + (axis === "Z" ? sideDepth / 2 - cellDepth / 2 - division * cellDepth : 0),
          );
          location.userData.storageSlot = true;
          location.userData.slotKey = slotKey;
          location.userData.locationCode = getSlotLabel(rack.name, shelfConfig, baseSlot, division, side);
          location.userData.assignedCode = rack.assignments[slotKey] ?? null;
          location.userData.slotWidth = cellWidth;
          location.userData.slotHeight = cellHeight;
          location.userData.slotDepth = cellDepth;
          location.userData.slotSide = side;
          location.userData.selected = isSelected;
          const slotMat = location.material as THREE.MeshStandardMaterial;
          slotMat.color.set(isSelected ? slotColors.selected : location.userData.assignedCode ? slotColors.occupied : slotColors.empty);
          slotMat.opacity = location.userData.assignedCode ? 0.88 : preview ? 0.24 : 0.28;
          slotMat.depthWrite = Boolean(location.userData.assignedCode);
          const sticker = createSlotSticker(rack.assignments[slotKey] || "Blank", cellWidth, cellHeight, "#ffffff");
          const outward = side === "front" ? 1 : -1;
          sticker.position.set(0, 0, outward * (cellDepth / 2 + 0.006));
          if (side === "back") sticker.rotation.y = Math.PI;
          location.add(sticker);
          if (!shelfConfig.depthSplit) {
            const rearSticker = createSlotSticker(rack.assignments[slotKey] || "Blank", cellWidth, cellHeight, "#ffffff");
            rearSticker.position.set(0, 0, -cellDepth / 2 - 0.006);
            rearSticker.rotation.y = Math.PI;
            location.add(rearSticker);
          }
          group.add(location);
        }));
    });
  });

  if (rack.showRoof !== false) {
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(dimensions.length + 0.12, 0.1, dimensions.width + 0.12),
    new THREE.MeshStandardMaterial({
      color: 0xf28c28,
      metalness: 0.25,
      roughness: 0.55,
      transparent,
      opacity: transparent ? 0.16 : 1,
      depthWrite: !transparent,
    }),
  );
  roof.position.y = rackHeight;
  group.add(roof);
  }
  return group;
}
