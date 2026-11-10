import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import styles from "./RackOverview.module.css";
import {
  createDefaultShelves,
  getShelfLocations,
  getShelfSides,
  getSideSlotCount,
  getSlotAxis,
  getSlotKey,
  getSlotLabel,
  getSlotPartCount,
  viewDescriptions,
  type DivisionAxis,
  type RackConfig,
  type ShelfConfig,
  type ShelfSide,
  type RackView,
} from "./constants";
import ROHeader, { type ItemCodeMatch } from "./ROHeader";
import OverviewFloatingCard from "./OverviewFloatingCard";
import OverviewLocationFloater from "./OverviewLocationFloater";
import { useSlotColors } from "../../../data/SlotColorContext";
import { defaultSlotColors, type SlotColors } from "./slotColors";
import RackConfiguration from "./RackConfiguration";
import NumericField from "./NumericField";
import { ClipboardPaste, Copy, Lock, MousePointer2, Move3d, Pencil, RotateCw, Trash2, Undo2, Unlock } from "lucide-react";
import { useDeletionConfirmation } from "../../common/DeletionConfirmation";
import { createSlotSticker } from "./slotLabel";
import { useAuth } from "../../../auth/AuthContext";
import {
  deleteRackRecords,
  loadRacks,
  loadWarehouses,
  saveRackRecord,
  type RackLocationFocus,
  type WarehouseOption,
} from "../../../data/rackStorage";

const pruneAssignments = (
  shelves: ShelfConfig[],
  assignments: Record<string, string>,
) => {
  const validKeys = new Set(
    shelves.flatMap((shelf) =>
      getShelfLocations(shelf).map(({ side, baseSlot, division }) =>
        getSlotKey(shelf.id, baseSlot, division, side),
      ),
    ),
  );
  return Object.fromEntries(
    Object.entries(assignments).filter(([key]) => validKeys.has(key)),
  );
};

type GridBounds = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

const makeGridGeometry = ({ minX, maxX, minZ, maxZ }: GridBounds) => {
  const vertices: number[] = [];
  for (let x = minX; x <= maxX; x++) {
    vertices.push(x, 0.01, minZ, x, 0.01, maxZ);
  }
  for (let z = minZ; z <= maxZ; z++) {
    vertices.push(minX, 0.01, z, maxX, 0.01, z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  return geometry;
};

function createRack(
  zone: string,
  selected = false,
  shelves: ShelfConfig[] = createDefaultShelves(),
  dimensions = { length: 2.8, width: 1.05, height: 3.6 },
  separators = 0,
  assignments: Record<string, string> = {},
  slotColors: SlotColors = defaultSlotColors,
) {
  const group = new THREE.Group();
  group.userData.zone = zone;
  group.userData.isRack = true;
  const outline = new THREE.Group();
  outline.name = 'selectionOutline';
  outline.visible = false;
  const halfX = dimensions.length / 2 + 0.12;
  const halfZ = dimensions.width / 2 + 0.12;
  const lowY = -0.12;
  const highY = dimensions.height + 0.12;
  const segments: number[] = [];
  const add = (a: number[], b: number[]) => segments.push(...a, ...b);
  for (const x of [-halfX, halfX]) for (const z of [-halfZ, halfZ]) {
    for (const y of [lowY, highY]) {
      const sx = Math.sign(x), sz = Math.sign(z), sy = y === lowY ? 1 : -1;
      add([x, y, z], [x - sx * Math.min(0.42, halfX * 0.55), y, z]);
      add([x, y, z], [x, y, z - sz * Math.min(0.3, halfZ * 0.55)]);
      add([x, y, z], [x, y + sy * Math.min(0.42, (highY - lowY) * 0.2), z]);
    }
  }
  const edges = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(segments, 3)),
    new THREE.LineBasicMaterial({ color: 0x349dff, depthTest: false, transparent: true, opacity: 0.95 }),
  );
  edges.renderOrder = 10;
  outline.add(edges);
  group.add(outline);
  const metal = new THREE.MeshStandardMaterial({
    color: 0x3f9dcc,
    metalness: 0.3,
    roughness: 0.5,
  });
  const selectedMaterial = new THREE.MeshStandardMaterial({
    color: slotColors.selected,
    roughness: 0.65,
  });
  const slotMaterial = new THREE.MeshStandardMaterial({
    color: slotColors.empty,
    transparent: true,
    opacity: 0.28,
    roughness: 0.7,
    depthWrite: false,
  });
  const rackHeight = Math.max(1, dimensions.height);
  // The frame has large empty spaces. This invisible volume lets a click
  // anywhere inside the rack select it without enlarging the visible model.
  const pickVolume = new THREE.Mesh(
    new THREE.BoxGeometry(dimensions.length * 0.94, rackHeight * 0.92, dimensions.width * 0.94),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  pickVolume.position.y = rackHeight / 2;
  pickVolume.userData.rackPickVolume = true;
  group.add(pickVolume);
  const postGeometry = new THREE.BoxGeometry(0.12, rackHeight, 0.12);
  const shelfGeometry = new THREE.BoxGeometry(
    dimensions.length,
    0.1,
    dimensions.width,
  );
  const xEdge = dimensions.length / 2 - 0.06;
  const zEdge = dimensions.width / 2 - 0.06;
  [-xEdge, xEdge].forEach((x) =>
    [-zEdge, zEdge].forEach((z) => {
      const post = new THREE.Mesh(postGeometry, metal);
      post.position.set(x, rackHeight / 2, z);
      group.add(post);
    }),
  );
  for (let index = 1; index <= separators; index++) {
    const divider = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, Math.max(0.1, rackHeight - 0.16), Math.max(0.1, dimensions.width - 0.12)),
      metal,
    );
    divider.position.set(-dimensions.length / 2 + dimensions.length * index / (separators + 1), rackHeight / 2, 0);
    group.add(divider);
  }
  let nextShelfPosition = 0.25;
  const shelfPositions = shelves.map((shelfConfig) => {
    const position = Math.min(rackHeight - 0.12, nextShelfPosition);
    nextShelfPosition += Math.max(0.65, shelfConfig.height);
    return position;
  });
  shelves.forEach((shelfConfig, level) => {
    const y = shelfPositions[level];
    const nextBoundary = shelfPositions[level + 1] ?? rackHeight;
    const fittedLevelHeight = Math.max(
      0.12,
      nextBoundary - y,
    );
    const shelf = new THREE.Mesh(shelfGeometry, metal);
    shelf.position.y = y;
    group.add(shelf);
    const usableLength = dimensions.length - 0.2;
    const usableDepth = dimensions.width - 0.16;
    if (shelfConfig.depthSplit) {
      const partitionHeight = Math.max(0.05, fittedLevelHeight - 0.1);
      const partition = new THREE.Mesh(
        new THREE.BoxGeometry(
          usableLength,
          partitionHeight,
          0.05,
        ),
        metal,
      );
      partition.position.set(0, y + 0.05 + partitionHeight / 2, 0);
      group.add(partition);
    }
    getShelfSides(shelfConfig).forEach((side) => {
      const slotCount = getSideSlotCount(shelfConfig, side);
      if (slotCount <= 0) return;
      const slotWidth = usableLength / slotCount;
      const sideDepth = shelfConfig.depthSplit
        ? (usableDepth - 0.06) / 2
        : usableDepth;
      const sideCenter = shelfConfig.depthSplit
        ? ((side === "front" ? 1 : -1) * (usableDepth - sideDepth)) / 2
        : 0;
      Array.from({ length: slotCount }, (_, baseSlot) =>
        Array.from(
          { length: getSlotPartCount(shelfConfig, baseSlot, side) },
          (_, division) => {
            const axis = getSlotAxis(shelfConfig, baseSlot, side);
            const divisions = axis ? 2 : 1;
            const cellWidth = axis === "X" ? slotWidth / divisions : slotWidth;
            const cellHeight =
              Math.max(0.08, fittedLevelHeight - 0.12) /
              (axis === "Y" ? divisions : 1);
            const cellDepth = axis === "Z" ? sideDepth / divisions : sideDepth;
            const isSelected =
              selected &&
              level === 1 &&
              side === "front" &&
              baseSlot === 0 &&
              division === 0;
            const location = new THREE.Mesh(
              new THREE.BoxGeometry(
                Math.max(0.05, cellWidth - 0.04),
                Math.max(0.06, cellHeight - 0.03),
                Math.max(0.05, cellDepth - 0.04),
              ),
              isSelected ? selectedMaterial : slotMaterial.clone(),
            );
            location.position.set(
              -usableLength / 2 +
                slotWidth / 2 +
                baseSlot * slotWidth +
                (axis === "X"
                  ? -slotWidth / 2 + cellWidth / 2 + division * cellWidth
                  : 0),
              y +
                0.06 +
                cellHeight / 2 +
                (axis === "Y" ? division * cellHeight : 0),
              sideCenter +
                (axis === "Z"
                  ? sideDepth / 2 - cellDepth / 2 - division * cellDepth
                  : 0),
            );
            location.userData.storageSlot = true;
            const slotKey = getSlotKey(shelfConfig.id, baseSlot, division, side);
            location.userData.slotKey = slotKey;
            location.userData.locationCode = getSlotLabel(
              zone,
              shelfConfig,
              baseSlot,
              division,
              side,
            );
            location.userData.assignedCode = assignments[slotKey] ?? null;
            if (location.userData.assignedCode && !isSelected) {
              const occupiedMaterial = location.material as THREE.MeshStandardMaterial;
              occupiedMaterial.color.set(slotColors.occupied);
              occupiedMaterial.opacity = 0.88;
              occupiedMaterial.depthWrite = true;
            }
            location.userData.slotWidth = cellWidth;
            location.userData.slotHeight = cellHeight;
            location.userData.slotDepth = cellDepth;
            location.userData.slotSide = side;
            location.userData.selected = isSelected;
            const sticker = createSlotSticker(
              assignments[slotKey] ?? location.userData.locationCode,
              cellWidth,
              cellHeight,
            );
            const outward = side === "front" ? 1 : -1;
            sticker.position.set(0, 0, outward * (cellDepth / 2 + 0.006));
            if (side === "back") sticker.rotation.y = Math.PI;
            location.add(sticker);
            if (!shelfConfig.depthSplit) {
              const rearSticker = createSlotSticker(
                assignments[slotKey] ?? location.userData.locationCode,
                cellWidth,
                cellHeight,
              );
              rearSticker.position.set(0, 0, -cellDepth / 2 - 0.006);
              rearSticker.rotation.y = Math.PI;
              location.add(rearSticker);
            }
            group.add(location);
          },
        ),
      );
    });
  });
  const top = new THREE.Mesh(shelfGeometry, metal);
  top.position.y = rackHeight;
  group.add(top);
  return group;
}

export default function Racks({ focusTarget, onClearFocus }: {
  focusTarget: RackLocationFocus | null;
  onClearFocus: () => void;
}) {
  const confirmDelete = useDeletionConfirmation();
  const { session } = useAuth();
  const { colors: slotColors } = useSlotColors();
  const hostRef = useRef<HTMLDivElement>(null);
  const fpsRef = useRef<HTMLDivElement>(null);
  const focusCardRef = useRef<HTMLDivElement>(null);
  const cameraViewRef = useRef<{ position: THREE.Vector3; target: THREE.Vector3; up: THREE.Vector3 } | null>(null);
  const movedRackPositionsRef = useRef<
    Record<string, { x: number; y: number; z: number; rotationY: number }>
  >({});
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const gizmoPositionRef = useRef<THREE.Vector3 | null>(null);
  const selectedRackNameRef = useRef<string | null>(null);
  const selectedRackNamesRef = useRef<Set<string>>(new Set());
  const editModeRef = useRef(false);
  const [view, setView] = useState<RackView>("Isometric");
  const [angleLocked, setAngleLocked] = useState(false);
  const angleLockedRef = useRef(angleLocked);
  angleLockedRef.current = angleLocked;
  const [hoveredLocation, setHoveredLocation] = useState<string | null>(null);
  const [selectedLocation, setSelectedLocation] = useState("");
  const [selectedItemCode, setSelectedItemCode] = useState<string | null>(null);
  const [itemSearch, setItemSearch] = useState("");
  const [overviewFocus, setOverviewFocus] = useState<ItemCodeMatch | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [transformMode, setTransformMode] = useState<"translate" | "rotate">("translate");
  const [selectedRack, setSelectedRack] = useState<string | null>(null);
  const [selectedRackCount, setSelectedRackCount] = useState(0);
  const [deletingRacks, setDeletingRacks] = useState(false);
  const [selectedRackConfig, setSelectedRackConfig] =
    useState<RackConfig | null>(null);
  const copiedRacksRef = useRef<RackConfig[]>([]);
  const [copiedRackCount, setCopiedRackCount] = useState(0);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const multiSelectModeRef = useRef(false);
  multiSelectModeRef.current = multiSelectMode;

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.enabled = !angleLocked;
  }, [angleLocked]);
  const [showRackEditor, setShowRackEditor] = useState(false);
  const [customRacks, setCustomRacks] = useState<RackConfig[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState("");
  const [rackStorageError, setRackStorageError] = useState<string | null>(null);
  const [savingLayout, setSavingLayout] = useState(false);
  const [layoutSaved, setLayoutSaved] = useState(false);
  const [layoutDirty, setLayoutDirty] = useState(false);
  const [rackOverrides, setRackOverrides] = useState<
    Record<string, RackConfig>
  >({});
  const rackStateRef = useRef({ customRacks, rackOverrides });
  rackStateRef.current = { customRacks, rackOverrides };
  const itemMatches: ItemCodeMatch[] = itemSearch.trim()
    ? [...customRacks, ...Object.values(rackOverrides)].flatMap((rack) =>
        rack.shelves.flatMap((shelf) =>
          getShelfLocations(shelf).flatMap(({ side, baseSlot, division }) => {
            const slotKey = getSlotKey(shelf.id, baseSlot, division, side);
            const itemCode = rack.assignments[slotKey];
            if (!itemCode?.toLowerCase().includes(itemSearch.trim().toLowerCase())) return [];
            return [{
              key: `${rack.name}:${slotKey}`,
              slotKey,
              itemCode,
              rackName: rack.name,
              shelfName: shelf.name,
              slotLabel: getSlotLabel(rack.name, shelf, baseSlot, division, side),
            }];
          }),
        ),
      ).sort((a, b) => a.itemCode.localeCompare(b.itemCode) || a.slotLabel.localeCompare(b.slotLabel))
    : [];
  const selectItemMatch = (match: ItemCodeMatch) => {
    setItemSearch("");
    setOverviewFocus(match);
    setSelectedLocation(match.slotLabel);
    setSelectedItemCode(match.itemCode);
  };
  type UndoSnapshot = {
    racks: RackConfig[];
    overrides: Record<string, RackConfig>;
    moved: Record<string, { x: number; y: number; z: number; rotationY: number }>;
  };
  const undoStackRef = useRef<UndoSnapshot[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const recordUndo = () => {
    const { customRacks: racks, rackOverrides: overrides } = rackStateRef.current;
    undoStackRef.current.push({ racks: structuredClone(racks), overrides: structuredClone(overrides),
      moved: structuredClone(movedRackPositionsRef.current) });
    if (undoStackRef.current.length > 10) undoStackRef.current.shift();
    setUndoCount(undoStackRef.current.length);
  };
  const undo = () => {
    const snapshot = undoStackRef.current.pop();
    if (!snapshot) return;
    movedRackPositionsRef.current = snapshot.moved;
    selectedRackNamesRef.current.clear();
    setSelectedRackCount(0);
    selectedRackNameRef.current = null;
    transformRef.current?.detach();
    setSelectedRack(null);
    setSelectedRackConfig(null);
    setCustomRacks(snapshot.racks);
    setRackOverrides(snapshot.overrides);
    setLayoutDirty(true);
    setUndoCount(undoStackRef.current.length);
  };
  const [editingRackName, setEditingRackName] = useState<string | null>(null);
  const [selectedEditorSlot, setSelectedEditorSlot] = useState<string | null>(
    null,
  );
  const [selectedShelfForSlots, setSelectedShelfForSlots] = useState<
    string | null
  >(null);
  const [selectedSide, setSelectedSide] = useState<ShelfSide>("front");
  const [draftRack, setDraftRack] = useState<RackConfig>({
    name: "Rack E1",
    length: 2.8,
    width: 1.05,
    height: 3.6,
    separators: 0,
    shelves: createDefaultShelves(1),
    x: 0,
    y: 0,
    z: 7,
    rotationY: 0,
    assignments: {},
  });

  useEffect(() => {
    if (!session?.access_token) return;
    let active = true;
    loadWarehouses(session.access_token)
      .then((options) => {
        if (!active) return;
        setWarehouses(options);
        setSelectedWarehouseId((current) =>
          focusTarget && options.some((warehouse) => warehouse.id === focusTarget.warehouseId)
            ? focusTarget.warehouseId
            : options.some((warehouse) => warehouse.id === current)
            ? current
            : (options[0]?.id ?? ""),
        );
        setRackStorageError(null);
      })
      .catch((error: unknown) => {
        if (active) setRackStorageError(error instanceof Error ? error.message : "Could not load warehouses.");
      });
    return () => { active = false; };
  }, [session?.access_token, focusTarget]);

  useEffect(() => {
    if (!session?.access_token || !selectedWarehouseId) {
      setCustomRacks([]);
      return;
    }
    let active = true;
    setCustomRacks([]);
    loadRacks(session.access_token, selectedWarehouseId)
      .then((racks) => {
        if (!active) return;
        setCustomRacks(racks);
        setLayoutDirty(false);
        setRackStorageError(null);
      })
      .catch((error: unknown) => {
        if (active) setRackStorageError(error instanceof Error ? error.message : "Could not load racks.");
      });
    return () => { active = false; };
  }, [session?.access_token, selectedWarehouseId]);

  const changeWarehouse = (warehouseId: string) => {
    setItemSearch("");
    setOverviewFocus(null);
    setSelectedLocation("");
    setSelectedItemCode(null);
    selectedRackNamesRef.current.clear();
    selectedRackNameRef.current = null;
    movedRackPositionsRef.current = {};
    undoStackRef.current = [];
    transformRef.current?.detach();
    setUndoCount(0);
    setSelectedRackCount(0);
    setSelectedRack(null);
    setSelectedRackConfig(null);
    setRackOverrides({});
    setLayoutSaved(false);
    setLayoutDirty(false);
    setSelectedWarehouseId(warehouseId);
  };

  const queueRackSave = (_rack: RackConfig) => {
    setLayoutSaved(false);
    setLayoutDirty(true);
  };

  const saveLayout = async () => {
    if (!session?.access_token || !selectedWarehouseId) return;
    const racks = [...customRacks, ...Object.values(rackOverrides)].map((rack) => ({
      ...rack,
      warehouseId: selectedWarehouseId,
      ...(movedRackPositionsRef.current[rack.name] ?? {}),
    }));
    setSavingLayout(true);
    setLayoutSaved(false);
    setRackStorageError(null);
    try {
      const saved = await Promise.all(
        racks.map((rack) => saveRackRecord(rack, session.access_token)),
      );
      const byName = new Map(saved.map((rack) => [rack.name, rack]));
      setCustomRacks((current) => current.map((rack) => byName.get(rack.name) ?? rack));
      setRackOverrides((current) => Object.fromEntries(
        Object.entries(current).map(([key, rack]) => [key, byName.get(rack.name) ?? rack]),
      ));
      movedRackPositionsRef.current = {};
      setLayoutDirty(false);
      setLayoutSaved(true);
      window.setTimeout(() => setLayoutSaved(false), 2500);
    } catch (error) {
      setRackStorageError(error instanceof Error ? error.message : "Could not save the layout.");
    } finally {
      setSavingLayout(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement &&
          (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      if (showRackEditor) return;
      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        if (undoStackRef.current.length) { event.preventDefault(); undo(); }
        return;
      }
      if (event.key.toLowerCase() === 'c' && selectedRackNamesRef.current.size) {
        const all = [...customRacks, ...Object.values(rackOverrides)];
        copiedRacksRef.current = [...selectedRackNamesRef.current]
          .map((name) => all.find((rack) => rack.name === name) ??
            (selectedRackConfig?.name === name ? selectedRackConfig : null))
          .filter((rack): rack is RackConfig => rack !== null)
          .map((rack) => ({ ...structuredClone(rack),
            ...(movedRackPositionsRef.current[rack.name] ?? {}),
          }));
        setCopiedRackCount(copiedRacksRef.current.length);
        event.preventDefault();
      }
      if (event.key.toLowerCase() === 'v' && copiedRacksRef.current.length) {
        event.preventDefault();
        recordUndo();
        const names = new Set([...customRacks, ...Object.values(rackOverrides)].map((rack) => rack.name));
        const copies = copiedRacksRef.current.map((source) => {
          let index = 1;
          while (names.has(`${source.name} Copy ${index}`)) index++;
          const name = `${source.name} Copy ${index}`;
          names.add(name);
          const shelves = source.shelves.map((shelf) => ({ ...structuredClone(shelf), id: crypto.randomUUID() }));
          const assignments: Record<string, string> = {};
          source.shelves.forEach((shelf, shelfIndex) => {
            for (const [key, item] of Object.entries(source.assignments)) {
              if (key.startsWith(`${shelf.id}:`)) assignments[`${shelves[shelfIndex].id}:${key.slice(shelf.id.length + 1)}`] = item;
            }
          });
          const copy = structuredClone(source);
          delete copy.databaseId;
          return { ...copy, name, shelves, assignments };
        });
        selectedRackNamesRef.current = new Set(copies.map((rack) => rack.name));
        setSelectedRackCount(copies.length);
        selectedRackNameRef.current = copies[0].name;
        setCustomRacks((current) => [...current, ...copies]);
        setSelectedRack(copies[0].name);
        setSelectedRackConfig(copies[0]);
        copies.forEach(queueRackSave);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRackConfig, customRacks, rackOverrides, showRackEditor, session?.access_token]);

  const updateShelf = (
    id: string,
    key: "name" | "height",
    value: string | number,
  ) => {
    setDraftRack((current) => {
      const shelves = current.shelves.map((shelf) =>
        shelf.id === id ? { ...shelf, [key]: value } : shelf,
      );
      return {
        ...current,
        shelves,
        assignments: pruneAssignments(shelves, current.assignments),
      };
    });
  };

  const addShelf = () => {
    const newShelfId = crypto.randomUUID();
    setSelectedShelfForSlots(newShelfId);
    setSelectedSide("front");
    setSelectedEditorSlot(null);
    setDraftRack((current) => ({
      ...current,
      shelves: [
        ...current.shelves,
        {
          id: newShelfId,
          name: `Shelf ${current.shelves.length + 1}`,
          slots: 0,
          slotSplits: {},
          depthSplit: false,
          backSlots: 0,
          backSlotSplits: {},
          height: 0.9,
        },
      ],
    }));
  };

  const setShelfDepthSplit = (id: string, split: boolean) => {
    const shelf = draftRack.shelves.find((entry) => entry.id === id);
    if (!shelf) return;
    if (split && Object.values(shelf.slotSplits).includes("Z")) return;
    if (!split && (shelf.backSlots ?? 0) > 0) return;
    setSelectedShelfForSlots(id);
    setSelectedSide("front");
    setSelectedEditorSlot(null);
    setDraftRack((current) => ({
      ...current,
      shelves: current.shelves.map((entry) =>
        entry.id === id ? { ...entry, depthSplit: split } : entry,
      ),
    }));
  };

  const addSlotToSelectedShelf = () => {
    if (!selectedShelfForSlots) return;
    const shelf = draftRack.shelves.find(
      (entry) => entry.id === selectedShelfForSlots,
    );
    if (!shelf || getSideSlotCount(shelf, selectedSide) >= 24) return;
    setSelectedEditorSlot(
      getSlotKey(
        shelf.id,
        getSideSlotCount(shelf, selectedSide),
        0,
        selectedSide,
      ),
    );
    setDraftRack((current) => ({
      ...current,
      shelves: current.shelves.map((shelf) =>
        shelf.id === selectedShelfForSlots
          ? selectedSide === "back"
            ? { ...shelf, backSlots: Math.min(24, (shelf.backSlots ?? 0) + 1) }
            : { ...shelf, slots: Math.min(24, shelf.slots + 1) }
          : shelf,
      ),
    }));
  };

  const removeSlotFromSelectedShelf = (index: number) => {
    if (!selectedShelfForSlots) return;
    setSelectedEditorSlot(null);
    setDraftRack((current) => {
      const selectedShelf = current.shelves.find(
        (shelf) => shelf.id === selectedShelfForSlots,
      );
      if (
        !selectedShelf ||
        index >= getSideSlotCount(selectedShelf, selectedSide)
      )
        return current;
      const slotSplits = Object.fromEntries(
        Object.entries(
          selectedSide === "back"
            ? selectedShelf.backSlotSplits
            : selectedShelf.slotSplits,
        )
          .map(([slot, axis]) => [Number(slot), axis] as const)
          .filter(([slot]) => slot !== index)
          .map(([slot, axis]) => [slot > index ? slot - 1 : slot, axis]),
      );
      const shelves = current.shelves.map((shelf) =>
        shelf.id !== selectedShelfForSlots
          ? shelf
          : selectedSide === "back"
            ? {
                ...shelf,
                backSlots: (shelf.backSlots ?? 0) - 1,
                backSlotSplits: slotSplits,
              }
            : { ...shelf, slots: shelf.slots - 1, slotSplits },
      );
      const assignments = { ...current.assignments };
      for (
        let slot = index;
        slot < getSideSlotCount(selectedShelf, selectedSide);
        slot++
      ) {
        for (let part = 0; part < 2; part++) {
          const fromKey = getSlotKey(
            selectedShelfForSlots,
            slot + 1,
            part,
            selectedSide,
          );
          const toKey = getSlotKey(
            selectedShelfForSlots,
            slot,
            part,
            selectedSide,
          );
          delete assignments[toKey];
          if (assignments[fromKey]) assignments[toKey] = assignments[fromKey];
          delete assignments[fromKey];
        }
      }
      return {
        ...current,
        shelves,
        assignments: pruneAssignments(shelves, assignments),
      };
    });
  };

  const setSlotSplit = (
    shelfId: string,
    side: ShelfSide,
    slotIndex: number,
    axis: DivisionAxis | null,
  ) => {
    setSelectedShelfForSlots(shelfId);
    setSelectedSide(side);
    if (
      axis === "Z" &&
      draftRack.shelves.find((shelf) => shelf.id === shelfId)?.depthSplit
    )
      return;
    if (
      !axis &&
      draftRack.assignments[getSlotKey(shelfId, slotIndex, 0, side)] &&
      draftRack.assignments[getSlotKey(shelfId, slotIndex, 1, side)]
    )
      return;
    setSelectedEditorSlot(getSlotKey(shelfId, slotIndex, 0, side));
    setDraftRack((current) => {
      const shelves = current.shelves.map((shelf) => {
        if (shelf.id !== shelfId) return shelf;
        const slotSplits = {
          ...(side === "back" ? shelf.backSlotSplits : shelf.slotSplits),
        };
        if (axis) slotSplits[slotIndex] = axis;
        else delete slotSplits[slotIndex];
        return side === "back"
          ? { ...shelf, backSlotSplits: slotSplits }
          : { ...shelf, slotSplits };
      });
      const assignments = { ...current.assignments };
      if (!axis) {
        const wholeKey = getSlotKey(shelfId, slotIndex, 0, side);
        const secondKey = getSlotKey(shelfId, slotIndex, 1, side);
        if (!assignments[wholeKey] && assignments[secondKey]) {
          assignments[wholeKey] = assignments[secondKey];
        }
      }
      return {
        ...current,
        shelves,
        assignments: pruneAssignments(shelves, assignments),
      };
    });
  };

  const removeShelf = (id: string) => {
    if (selectedShelfForSlots === id) {
      setSelectedShelfForSlots(
        draftRack.shelves.find((shelf) => shelf.id !== id)?.id ?? null,
      );
    }
    if (selectedEditorSlot?.startsWith(`${id}:`)) setSelectedEditorSlot(null);
    setDraftRack((current) => {
      const shelves =
        current.shelves.length > 1
          ? current.shelves.filter((shelf) => shelf.id !== id)
          : current.shelves;
      return {
        ...current,
        shelves,
        assignments: pruneAssignments(shelves, current.assignments),
      };
    });
  };

  const saveRack = () => {
    const name = draftRack.name.trim();
    if (!name) return;
    recordUndo();
    const shelves = draftRack.shelves.map((shelf) => ({
      ...shelf,
      slots: Math.min(24, Math.max(0, shelf.slots)),
      backSlots: Math.min(24, Math.max(0, shelf.backSlots ?? 0)),
      slotSplits: Object.fromEntries(
        Object.entries(shelf.slotSplits ?? {}).filter(
          ([slot]) => Number(slot) < shelf.slots,
        ),
      ),
      backSlotSplits: Object.fromEntries(
        Object.entries(shelf.backSlotSplits ?? {}).filter(
          ([slot]) => Number(slot) < (shelf.backSlots ?? 0),
        ),
      ),
      height: Math.max(0.65, shelf.height),
    }));
    const savedRack: RackConfig = {
      ...draftRack,
      warehouseId: selectedWarehouseId,
      name,
      length: Math.max(0.8, draftRack.length),
      width: Math.max(0.5, draftRack.width),
      height: Math.max(1, draftRack.height),
      separators: Math.min(12, Math.max(0, Math.floor(draftRack.separators ?? 0))),
      shelves,
      assignments: pruneAssignments(shelves, draftRack.assignments),
    };
    if (editingRackName) {
      delete movedRackPositionsRef.current[editingRackName];
      const customExists = customRacks.some(
        (rack) => rack.name === editingRackName,
      );
      if (customExists) {
        setCustomRacks((current) =>
          current.map((rack) =>
            rack.name === editingRackName ? savedRack : rack,
          ),
        );
      } else {
        setRackOverrides((current) => ({
          ...current,
          [editingRackName]: savedRack,
        }));
      }
      setSelectedRack(savedRack.name);
      setSelectedRackConfig(savedRack);
    } else {
      setCustomRacks((current) => [...current, savedRack]);
    }
    setLayoutSaved(false);
    setLayoutDirty(true);
    setDraftRack((current) => ({
      ...current,
      name: `Rack E${customRacks.length + 2}`,
      x: current.x + 3.25,
      shelves: createDefaultShelves(1),
      assignments: {},
    }));
    setEditingRackName(null);
    setShowRackEditor(false);
  };

  const openNewRackEditor = () => {
    setEditingRackName(null);
    setSelectedEditorSlot(null);
    setSelectedShelfForSlots(draftRack.shelves[0]?.id ?? null);
    setSelectedSide("front");
    setShowRackEditor(true);
  };

  const openSelectedRackEditor = () => {
    if (!selectedRack || !selectedRackConfig) return;
    setEditingRackName(selectedRack);
    setDraftRack(structuredClone(selectedRackConfig));
    setSelectedEditorSlot(null);
    setSelectedShelfForSlots(selectedRackConfig.shelves[0]?.id ?? null);
    setSelectedSide("front");
    setShowRackEditor(true);
  };

  useEffect(() => {
    editModeRef.current = editMode;
    const transform = transformRef.current;
    if (!transform) return;
    transform.enabled = editMode;
    transform.setMode(transformMode);
    transform.showX = transformMode === "translate";
    transform.showY = true;
    transform.showZ = transformMode === "translate";
    transform.getHelper().visible = editMode && Boolean(transform.object);
    if (!editMode) {
      transform.object?.parent?.children.forEach((object) => {
        if (object.userData.isRack) object.getObjectByName('selectionOutline')!.visible = false;
      });
      transform.detach();
      selectedRackNameRef.current = null;
      selectedRackNamesRef.current.clear();
      setSelectedRackCount(0);
      setSelectedRack(null);
      setSelectedRackConfig(null);
    }
  }, [editMode, transformMode]);

  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const positions: Record<RackView, [number, number, number]> = {
      Isometric: [12, 11, 15],
      Top: [0.01, 22, 0.01],
      Front: [0, 5.5, 22],
      Side: [22, 5.5, 0],
    };
    camera.position.set(...positions[view]);
    camera.up.set(0, 1, 0);
    if (view === "Top") camera.up.set(0, 0, -1);
    controls.target.set(0, 1.5, 0);
    controls.update();
  }, [view]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x202322);
    scene.fog = new THREE.Fog(0x202322, 18, 40);
    const camera = new THREE.PerspectiveCamera(
      48,
      host.clientWidth / host.clientHeight,
      0.1,
      100,
    );
    camera.position.set(12, 11, 15);
    if (cameraViewRef.current) {
      camera.position.copy(cameraViewRef.current.position);
      camera.up.copy(cameraViewRef.current.up);
    }
    cameraRef.current = camera;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.enableDamping = true;
    controls.enabled = !angleLocked;
    controls.target.set(0, 1.3, 0);
    if (cameraViewRef.current) controls.target.copy(cameraViewRef.current.target);
    controls.update();
    controls.minDistance = 7;
    controls.maxDistance = 28;
    controls.maxPolarAngle = Math.PI / 2.08;
    const transform = new TransformControls(camera, renderer.domElement);
    transform.setMode("translate");
    transform.setTranslationSnap(0.25);
    transform.enabled = false;
    transform.getHelper().visible = false;
    transform.addEventListener("dragging-changed", (event) => {
      controls.enabled = !event.value && !angleLockedRef.current;
      if (event.value) recordUndo();
    });
    scene.add(transform.getHelper());
    transformRef.current = transform;
    scene.add(new THREE.HemisphereLight(0xf4e9bd, 0x202020, 2.1));
    const light = new THREE.DirectionalLight(0xffffff, 2.8);
    light.position.set(8, 14, 7);
    scene.add(light);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 20),
      new THREE.MeshStandardMaterial({ color: 0x343837, roughness: 0.92 }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const grid = new THREE.LineSegments(
      makeGridGeometry({ minX: -14, maxX: 14, minZ: -10, maxZ: 10 }),
      new THREE.LineBasicMaterial({ color: 0x4a4d4c }),
    );
    scene.add(grid);
    Object.values(rackOverrides).forEach((configuredRack) => {
      const model = createRack(configuredRack.name, false, configuredRack.shelves, {
        length: configuredRack.length,
        width: configuredRack.width,
        height: configuredRack.height,
      }, configuredRack.separators ?? 0, configuredRack.assignments, slotColors);
      const moved = movedRackPositionsRef.current[configuredRack.name];
      model.position.set(moved?.x ?? configuredRack.x, moved?.y ?? configuredRack.y ?? 0, moved?.z ?? configuredRack.z);
      model.rotation.y = moved?.rotationY != null ? (moved.rotationY * Math.PI) / 180 : ((configuredRack.rotationY ?? 0) * Math.PI) / 180;
      model.userData.rackConfig = configuredRack;
      model.getObjectByName('selectionOutline')!.visible = editModeRef.current && selectedRackNamesRef.current.has(configuredRack.name);
      scene.add(model);
    });
    customRacks.forEach((rack) => {
      const model = createRack(rack.name, false, rack.shelves, {
        length: rack.length,
        width: rack.width,
        height: rack.height,
      }, rack.separators ?? 0, rack.assignments, slotColors);
      const moved = movedRackPositionsRef.current[rack.name];
      model.position.set(moved?.x ?? rack.x, moved?.y ?? rack.y ?? 0, moved?.z ?? rack.z);
      model.rotation.y = moved?.rotationY != null ? (moved.rotationY * Math.PI) / 180 : ((rack.rotationY ?? 0) * Math.PI) / 180;
      model.userData.rackConfig = rack;
      model.getObjectByName('selectionOutline')!.visible = editModeRef.current && selectedRackNamesRef.current.has(rack.name);
      scene.add(model);
    });
    let focusedSlot: THREE.Mesh | null = null;
    const activeFocus = overviewFocus ??
      (focusTarget?.warehouseId === selectedWarehouseId ? focusTarget : null);
    if (activeFocus) {
      const focusedRack = scene.children.find((object) =>
        object.userData.isRack && object.userData.zone === activeFocus.rackName);
      const matchingSlots: THREE.Mesh[] = [];
      focusedRack?.traverse((object) => {
        if (object instanceof THREE.Mesh && object.userData.slotKey === activeFocus.slotKey) {
          matchingSlots.push(object);
        }
      });
      focusedSlot = matchingSlots[0] ?? null;
      if (focusedSlot) {
        focusedSlot.userData.searchFocused = true;
        const material = focusedSlot.material as THREE.MeshStandardMaterial;
        material.color.set(slotColors.search);
        material.opacity = 0.95;
        material.depthWrite = true;
        material.emissive.set(0x5a4300);
        const worldPosition = focusedSlot.getWorldPosition(new THREE.Vector3());
        controls.target.copy(worldPosition);
        camera.position.set(worldPosition.x + 4.6, worldPosition.y + 3.2, worldPosition.z + 5.5);
        camera.lookAt(worldPosition);
        controls.update();
        setSelectedLocation(activeFocus.slotLabel);
        setSelectedItemCode(activeFocus.itemCode);
      }
    }
    const highlightedRack = scene.children.find((object) =>
      object.userData.isRack && object.userData.zone === selectedRackNameRef.current);
    if (highlightedRack && editModeRef.current) {
      transform.attach(highlightedRack);
      transform.enabled = true;
      transform.getHelper().visible = true;
    }
    let currentGridBounds: GridBounds | null = null;
    const updateGridBounds = () => {
      let minX = -14;
      let maxX = 14;
      let minZ = -10;
      let maxZ = 10;
      scene.children.forEach((object) => {
        if (!object.userData.isRack) return;
        const rack = object.userData.rackConfig as RackConfig;
        const halfLength = rack.length / 2;
        const halfWidth = rack.width / 2;
        minX = Math.min(minX, object.position.x - halfLength - 2);
        maxX = Math.max(maxX, object.position.x + halfLength + 2);
        minZ = Math.min(minZ, object.position.z - halfWidth - 2);
        maxZ = Math.max(maxZ, object.position.z + halfWidth + 2);
      });
      const next: GridBounds = {
        minX: Math.floor(minX),
        maxX: Math.ceil(maxX),
        minZ: Math.floor(minZ),
        maxZ: Math.ceil(maxZ),
      };
      if (
        currentGridBounds &&
        next.minX === currentGridBounds.minX &&
        next.maxX === currentGridBounds.maxX &&
        next.minZ === currentGridBounds.minZ &&
        next.maxZ === currentGridBounds.maxZ
      )
        return;
      currentGridBounds = next;
      floor.geometry.dispose();
      floor.geometry = new THREE.PlaneGeometry(
        next.maxX - next.minX,
        next.maxZ - next.minZ,
      );
      floor.position.set(
        (next.minX + next.maxX) / 2,
        0,
        (next.minZ + next.maxZ) / 2,
      );
      grid.geometry.dispose();
      grid.geometry = makeGridGeometry(next);
      const reach = Math.max(
        Math.abs(next.minX),
        Math.abs(next.maxX),
        Math.abs(next.minZ),
        Math.abs(next.maxZ),
      );
      controls.maxDistance = Math.max(28, reach * 2.5);
      camera.far = Math.max(100, reach * 4 + 30);
      camera.updateProjectionMatrix();
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.far = Math.max(40, reach * 2 + 20);
      }
    };
    updateGridBounds();
    gizmoPositionRef.current = transform.object?.position.clone() ?? null;
    const onRackMove = () => {
      const rack = transform.object;
      if (!rack) return;
      const delta = gizmoPositionRef.current
        ? rack.position.clone().sub(gizmoPositionRef.current)
        : new THREE.Vector3();
      gizmoPositionRef.current = rack.position.clone();
      if (transform.mode === 'translate' && delta.lengthSq() > 0) {
        scene.children.forEach((other) => {
          if (other === rack || !other.userData.isRack ||
              !selectedRackNamesRef.current.has(other.userData.zone)) return;
          other.position.add(delta);
          const otherRotation = (other.rotation.y * 180) / Math.PI;
          movedRackPositionsRef.current[other.userData.zone] = {
            x: other.position.x, y: other.position.y, z: other.position.z,
            rotationY: otherRotation,
          };
          other.userData.rackConfig = {
            ...other.userData.rackConfig,
            x: other.position.x, y: other.position.y, z: other.position.z,
            rotationY: otherRotation,
          };
        });
      }
      const rotationY = (rack.rotation.y * 180) / Math.PI;
      movedRackPositionsRef.current[rack.userData.zone] = {
        x: rack.position.x,
        y: rack.position.y,
        z: rack.position.z,
        rotationY,
      };
      rack.userData.rackConfig = {
        ...rack.userData.rackConfig,
        x: rack.position.x,
        y: rack.position.y,
        z: rack.position.z,
        rotationY,
      };
      queueRackSave(rack.userData.rackConfig as RackConfig);
      updateGridBounds();
      setSelectedRackConfig((current) =>
        current
          ? { ...current, x: rack.position.x, y: rack.position.y, z: rack.position.z, rotationY }
          : current,
      );
    };
    transform.addEventListener("objectChange", onRackMove);
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hoveredMesh: THREE.Mesh | null = null;
    let selectedMesh: THREE.Mesh | null = null;
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh && object.userData.selected) {
        selectedMesh = object;
      }
    });
    const restoreMesh = (mesh: THREE.Mesh) => {
      const material = mesh.material as THREE.MeshStandardMaterial;
      const highlighted = mesh === selectedMesh || Boolean(mesh.userData.assignedCode);
      material.color.set(
        mesh.userData.searchFocused
          ? slotColors.search
          : mesh === selectedMesh
          ? slotColors.selected
          : mesh.userData.assignedCode
            ? slotColors.occupied
            : slotColors.empty,
      );
      material.opacity = highlighted ? 0.88 : 0.28;
      material.depthWrite = highlighted;
      material.emissive.set(0x000000);
    };
    const findSlot = (event: PointerEvent) => {
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster
        .intersectObjects(scene.children, true)
        .find((item) => item.object.userData.storageSlot);
      return hit?.object as THREE.Mesh | undefined;
    };
    const findRack = (event: PointerEvent) => {
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster
        .intersectObjects(scene.children, true)
        .find((item) => {
          if (!(item.object instanceof THREE.Mesh)) return false;
          let object: THREE.Object3D | null = item.object;
          while (object && !object.userData.isRack) object = object.parent;
          return Boolean(object?.userData.isRack);
        });
      let rack: THREE.Object3D | null = hit?.object ?? null;
      while (rack && !rack.userData.isRack) rack = rack.parent;
      return rack;
    };
    let pointerStart: { x: number; y: number } | null = null;
    const onPointerDown = (event: PointerEvent) => {
      pointerStart = { x: event.clientX, y: event.clientY };
    };
    const onPointerMove = (event: PointerEvent) => {
      const slot = findSlot(event);
      if (hoveredMesh && hoveredMesh !== slot) restoreMesh(hoveredMesh);
      hoveredMesh = slot ?? null;
      if (!slot) {
        renderer.domElement.style.cursor = "grab";
        setHoveredLocation(null);
        return;
      }
      const material = slot.material as THREE.MeshStandardMaterial;
      const highlighted = slot === selectedMesh || Boolean(slot.userData.assignedCode) || Boolean(slot.userData.searchFocused);
      material.color.set(
        slot.userData.searchFocused
          ? slotColors.search
          : highlighted
            ? (slot === selectedMesh ? slotColors.selected : slotColors.occupied)
            : slotColors.selected,
      );
      material.opacity = highlighted ? 0.88 : 0.28;
      material.depthWrite = highlighted;
      material.emissive.set(highlighted ? 0x5a4300 : 0x102f40);
      renderer.domElement.style.cursor = "pointer";
      setHoveredLocation(slot.userData.locationCode);
    };
    const onPointerLeave = () => {
      if (hoveredMesh) restoreMesh(hoveredMesh);
      hoveredMesh = null;
      setHoveredLocation(null);
    };
    const onClick = (event: PointerEvent) => {
      if (pointerStart && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 5) return;
      if (editModeRef.current) {
        const rack = findRack(event);
        if (!rack) return;
        const name = rack.userData.zone as string;
        if (event.shiftKey || multiSelectModeRef.current) {
          if (selectedRackNamesRef.current.has(name) && selectedRackNamesRef.current.size > 1)
            selectedRackNamesRef.current.delete(name);
          else selectedRackNamesRef.current.add(name);
        } else selectedRackNamesRef.current = new Set([name]);
        setSelectedRackCount(selectedRackNamesRef.current.size);
        const primaryName = selectedRackNamesRef.current.has(name)
          ? name : [...selectedRackNamesRef.current][0];
        const primaryRack = scene.children.find((object) => object.userData.isRack && object.userData.zone === primaryName);
        if (!primaryRack) return;
        transform.attach(primaryRack);
        gizmoPositionRef.current = primaryRack.position.clone();
        selectedRackNameRef.current = primaryName;
        scene.children.forEach((object) => {
          if (object.userData.isRack) object.getObjectByName('selectionOutline')!.visible = selectedRackNamesRef.current.has(object.userData.zone);
        });
        transform.enabled = true;
        transform.getHelper().visible = true;
        setSelectedRack(primaryName);
        setSelectedRackConfig({
          ...structuredClone(primaryRack.userData.rackConfig),
          x: primaryRack.position.x,
          y: primaryRack.position.y,
          z: primaryRack.position.z,
          rotationY: (primaryRack.rotation.y * 180) / Math.PI,
        });
        return;
      }
      const slot = findSlot(event);
      if (!slot) return;
      if (selectedMesh && selectedMesh !== slot) {
        selectedMesh.userData.selected = false;
        restoreMesh(selectedMesh);
      }
      selectedMesh = slot;
      slot.userData.selected = true;
      (slot.material as THREE.MeshStandardMaterial).color.set(slotColors.selected);
      setSelectedLocation(slot.userData.locationCode);
      setSelectedItemCode(slot.userData.assignedCode ?? null);
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);
    renderer.domElement.addEventListener("click", onClick);
    const resize = () => {
      if (!host.clientWidth || !host.clientHeight) return;
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    let animation = 0;
    let fpsFrames = 0;
    let fpsStartedAt = performance.now();
    const render = () => {
      controls.update();
      renderer.render(scene, camera);
      if (focusedSlot && focusCardRef.current) {
        const screenPosition = focusedSlot.getWorldPosition(new THREE.Vector3()).project(camera);
        focusCardRef.current.style.left = `${host.offsetLeft + (screenPosition.x + 1) * host.clientWidth / 2}px`;
        focusCardRef.current.style.top = `${host.offsetTop + (-screenPosition.y + 1) * host.clientHeight / 2 - 18}px`;
        focusCardRef.current.style.visibility = screenPosition.z >= -1 && screenPosition.z <= 1 ? "visible" : "hidden";
      }
      fpsFrames += 1;
      const now = performance.now();
      const elapsed = now - fpsStartedAt;
      if (elapsed >= 500) {
        if (fpsRef.current) fpsRef.current.textContent = `${Math.round((fpsFrames * 1000) / elapsed)} FPS`;
        fpsFrames = 0;
        fpsStartedAt = now;
      }
      animation = requestAnimationFrame(render);
    };
    render();
    return () => {
      cameraViewRef.current = {
        position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone(),
      };
      cancelAnimationFrame(animation);
      observer.disconnect();
      controls.dispose();
      transform.detach();
      transform.removeEventListener("objectChange", onRackMove);
      transform.dispose();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      renderer.domElement.removeEventListener("click", onClick);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      renderer.dispose();
      renderer.domElement.remove();
      cameraRef.current = null;
      sceneRef.current = null;
      controlsRef.current = null;
      transformRef.current = null;
    };
  }, [customRacks, rackOverrides, focusTarget, overviewFocus, selectedWarehouseId, slotColors]);

  const selectEditorLocation = (key: string) => {
    setSelectedEditorSlot(key);
    const shelf = draftRack.shelves.find((entry) =>
      key.startsWith(`${entry.id}:`),
    );
    if (shelf) {
      setSelectedShelfForSlots(shelf.id);
      setSelectedSide(key.startsWith(`${shelf.id}:back:`) ? "back" : "front");
    }
  };
  const updateSelectedTransform = (field: "x" | "y" | "z" | "rotationY", value: number) => {
    const object = transformRef.current?.object;
    if (!object) return;
    if (field === "rotationY") object.rotation.y = (value * Math.PI) / 180;
    else {
      const delta = value - object.position[field];
      object.position[field] = value;
      object.parent?.children.forEach((other) => {
        if (other === object || !other.userData.isRack ||
            !selectedRackNamesRef.current.has(other.userData.zone)) return;
        other.position[field] += delta;
        movedRackPositionsRef.current[other.userData.zone] = {
          x: other.position.x, y: other.position.y, z: other.position.z,
          rotationY: (other.rotation.y * 180) / Math.PI,
        };
        other.userData.rackConfig = { ...other.userData.rackConfig,
          x: other.position.x, y: other.position.y, z: other.position.z };
        queueRackSave(other.userData.rackConfig as RackConfig);
      });
      gizmoPositionRef.current = object.position.clone();
    }
    object.userData.rackConfig = { ...object.userData.rackConfig, [field]: value };
    movedRackPositionsRef.current[object.userData.zone] = {
      x: object.position.x, y: object.position.y, z: object.position.z,
      rotationY: (object.rotation.y * 180) / Math.PI,
    };
    queueRackSave(object.userData.rackConfig as RackConfig);
    setSelectedRackConfig((current) => current ? { ...current, [field]: value } : current);
  };

  const deleteSelectedRacks = async () => {
    const names = [...selectedRackNamesRef.current];
    if (!names.length || !session?.access_token) return;
    const allRacks = [...customRacks, ...Object.values(rackOverrides)];
    const racks = names
      .map((name) => allRacks.find((rack) => rack.name === name))
      .filter((rack): rack is RackConfig => Boolean(rack));
    if (!racks.length) return;
    const label = racks.length === 1 ? `rack “${racks[0].name}”` : `${racks.length} selected racks`;
    if (!await confirmDelete({
      title: racks.length === 1 ? "Delete rack?" : "Delete selected racks?",
      message: `Delete ${label}? This will permanently remove ${racks.length === 1 ? "it" : "them"} from the database.`,
      confirmLabel: racks.length === 1 ? "Delete rack" : `Delete ${racks.length} racks`,
    })) return;
    setDeletingRacks(true);
    try {
      await deleteRackRecords(racks, session.access_token);
      const deletedNames = new Set(racks.map((rack) => rack.name));
      setCustomRacks((current) => current.filter((rack) => !deletedNames.has(rack.name)));
      setRackOverrides((current) => Object.fromEntries(
        Object.entries(current).filter(([name]) => !deletedNames.has(name)),
      ));
      deletedNames.forEach((name) => delete movedRackPositionsRef.current[name]);
      selectedRackNamesRef.current.clear();
      selectedRackNameRef.current = null;
      transformRef.current?.detach();
      setSelectedRackCount(0);
      setSelectedRack(null);
      setSelectedRackConfig(null);
      setRackStorageError(null);
    } catch (error) {
      setRackStorageError(error instanceof Error ? error.message : "Could not delete racks.");
    } finally {
      setDeletingRacks(false);
    }
  };
  return (
    <div className={styles.racksPage}>
      <section className={styles.viewer}>
        <ROHeader
          view={view}
          editMode={editMode}
          onViewChange={setView}
          onToggleEdit={() => setEditMode((current) => !current)}
          onAddRack={openNewRackEditor}
          warehouses={warehouses}
          selectedWarehouseId={selectedWarehouseId}
          onWarehouseChange={changeWarehouse}
          onSaveLayout={() => void saveLayout()}
          savingLayout={savingLayout}
          layoutSaved={layoutSaved}
          layoutDirty={layoutDirty}
          itemSearch={itemSearch}
          onItemSearchChange={setItemSearch}
          itemMatches={itemMatches}
          onSelectItemMatch={selectItemMatch}
        />
        <div className={styles.canvas} ref={hostRef}>
          <div className={styles.fpsCounter} ref={fpsRef}>-- FPS</div>
        </div>
        {overviewFocus && (
          <OverviewLocationFloater
            ref={focusCardRef}
            itemCode={overviewFocus.itemCode}
            location={`${overviewFocus.rackName} / ${overviewFocus.shelfName} / ${overviewFocus.slotLabel}`}
            onClose={() => {
              setOverviewFocus(null);
              setSelectedLocation("");
              setSelectedItemCode(null);
            }}
          />
        )}
        {!overviewFocus && focusTarget && focusTarget.warehouseId === selectedWarehouseId && (
          <div className={styles.locationFocusCard} ref={focusCardRef}>
            <button type="button" onClick={() => {
              setSelectedLocation("");
              setSelectedItemCode(null);
              onClearFocus();
            }} aria-label="Close item location search" title="Close search">×</button>
            <span>ITEM FOUND</span>
            <strong>{focusTarget.itemCode}</strong>
            <small>{focusTarget.itemName}</small>
            <b>{focusTarget.rackName} / {focusTarget.shelfName} / {focusTarget.slotLabel}</b>
          </div>
        )}
        {rackStorageError && <OverviewFloatingCard label="Rack storage" value={rackStorageError} />}
        {editMode && selectedRack && selectedRackConfig && (
          <div className={styles.transformInspector}>
            <span>TRANSFORM INSPECTOR</span>
            <strong>{selectedRack}</strong>
            <label>Position X<NumericField step={0.1} value={selectedRackConfig.x} onFocus={recordUndo} onValueChange={(value) => updateSelectedTransform("x", value)} /></label>
            <label>Position Y<NumericField step={0.1} value={selectedRackConfig.y ?? 0} onFocus={recordUndo} onValueChange={(value) => updateSelectedTransform("y", value)} /></label>
            <label>Position Z<NumericField step={0.1} value={selectedRackConfig.z} onFocus={recordUndo} onValueChange={(value) => updateSelectedTransform("z", value)} /></label>
            <label>Rotation Y (degrees)<NumericField integer min={0} max={359} step={1} value={selectedRackConfig.rotationY ?? 0} onFocus={recordUndo} onValueChange={(value) => updateSelectedTransform("rotationY", ((value % 360) + 360) % 360)} /></label>
          </div>
        )}
        {editMode && (
          <div className={styles.editorNotice}>
            <strong>
              {selectedRack
                ? selectedRackCount > 1
                  ? `${selectedRackCount} racks selected`
                  : `Editing rack ${selectedRack}`
                : "Select a rack"}
            </strong>
            <span>
              {selectedRack
                ? "Drag the red or blue handle to move it"
                : "Click any rack to show the move gizmo"}
            </span>
            {selectedRack && (
              <>
                <div className={styles.editToolGrid}>
                    <button disabled={!undoCount} onClick={undo} title={`Undo (${undoCount}/10)`} aria-label={`Undo (${undoCount} available)`}><Undo2 size={19} /></button>
                    <button className={transformMode === "translate" ? styles.transformModeActive : ""} onClick={() => setTransformMode("translate")} title="Move by coordinates" aria-label="Move rack by coordinates"><Move3d size={19} /></button>
                    <button className={transformMode === "rotate" ? styles.transformModeActive : ""} onClick={() => setTransformMode("rotate")} title="Rotate left or right" aria-label="Rotate rack left or right"><RotateCw size={19} /></button>
                    <button onClick={openSelectedRackEditor} title="Edit rack configuration" aria-label="Edit rack configuration"><Pencil size={19} /></button>
                    <button className={multiSelectMode ? styles.quickToolActive : ""} onClick={() => setMultiSelectMode((active) => !active)} title="Toggle multi-selection" aria-label="Toggle multi-selection"><MousePointer2 size={18} /></button>
                    <button type="button" className={angleLocked ? styles.transformModeActive : ""} onClick={() => setAngleLocked((locked) => !locked)} aria-pressed={angleLocked} aria-label={angleLocked ? "Unlock overview camera angle" : "Lock overview camera angle"} title={angleLocked ? "Unlock overview camera angle" : "Lock current overview angle"}>{angleLocked ? <Lock size={18} /> : <Unlock size={18} />}</button>
                    <button onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", ctrlKey: true }))} title="Copy selected racks" aria-label="Copy selected racks"><Copy size={18} /></button>
                    <button disabled={!copiedRackCount} onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "v", ctrlKey: true }))} title={`Paste copied racks${copiedRackCount ? ` (${copiedRackCount})` : ""}`} aria-label="Paste copied racks"><ClipboardPaste size={18} /></button>
                    <button className={styles.deleteSelectedRacks} disabled={deletingRacks} onClick={deleteSelectedRacks} title={`Delete selected${selectedRackCount > 1 ? ` (${selectedRackCount})` : ""}`} aria-label="Delete selected racks"><Trash2 size={18} /></button>
                  </div>
              </>
            )}
          </div>
        )}
        {showRackEditor && (
          <RackConfiguration
            editingRackName={editingRackName}
            draftRack={draftRack}
            setDraftRack={setDraftRack}
            selectedEditorSlot={selectedEditorSlot}
            setSelectedEditorSlot={setSelectedEditorSlot}
            selectedShelfForSlots={selectedShelfForSlots}
            setSelectedShelfForSlots={setSelectedShelfForSlots}
            selectedSide={selectedSide}
            setSelectedSide={setSelectedSide}
            onClose={() => setShowRackEditor(false)}
            saveRack={saveRack}
            updateShelf={updateShelf}
            addShelf={addShelf}
            removeShelf={removeShelf}
            setShelfDepthSplit={setShelfDepthSplit}
            addSlotToSelectedShelf={addSlotToSelectedShelf}
            removeSlotFromSelectedShelf={removeSlotFromSelectedShelf}
            setSlotSplit={setSlotSplit}
            selectEditorLocation={selectEditorLocation}
          />
        )}
        {!overviewFocus && !(focusTarget && focusTarget.warehouseId === selectedWarehouseId) && (selectedLocation || hoveredLocation) && (
          <OverviewFloatingCard
            label={selectedLocation ? "ITEM CODE" : "Storage location"}
            value={selectedLocation ? (selectedItemCode ?? "UNASSIGNED") : (hoveredLocation ?? "")}
            detail={selectedLocation || "Click to select"}
            prominent={Boolean(selectedLocation)}
            onClose={selectedLocation ? () => {
              setSelectedLocation("");
              setSelectedItemCode(null);
            } : undefined}
          />
        )}
        <div className={styles.selectionLegend}>
          <i /> Selected storage location <strong>{selectedLocation}</strong>
        </div>
        <div className={styles.viewDescription}>{viewDescriptions[view]}</div>
        <div className={styles.controls}>
          Drag to rotate / Scroll to zoom / Right-drag to pan
        </div>
      </section>
    </div>
  );
}
