import { renderOnDemand } from "./renderOnDemand";
import { trackCameraTap } from "./trackCameraTap";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import styles from "./RackOverview.module.css";
import {
  createDefaultShelves,
  getShelfLocations,
  getSlotKey,
  getSlotLabel,
  viewDescriptions,
  type RackConfig,
  type ShelfSide,
  type RackView,
} from "./constants";
import { applyLayoutChanges, pruneAssignments } from "./rackLayoutUtils";
import ROHeader, { type ItemCodeMatch } from "./ROHeader";
import OverviewFloatingCard from "./OverviewFloatingCard";
import OverviewLocationFloater from "./OverviewLocationFloater";
import { useSlotColors } from "../../../data/SlotColorContext";
import { createRackModel } from "./createRackModel";
import ConfigurationPanel from "./ConfigurationPanel";
import { useCompactEditor } from "./useCompactEditor";
import RackConfiguration from "./RackConfiguration";
import SceneObjectConfiguration from "./SceneObjectConfiguration";
import { createWarehouseSceneObject, disposeWarehouseSceneObject, type WarehouseSceneObject } from "./warehouseSceneObjects";
import { ClipboardPaste, Copy, Lock, MousePointer2, Move3d, Redo2, RotateCw, Trash2, Undo2, Unlock } from "lucide-react";
import RackOverviewToolbar from "./RackOverviewToolbar";
import RackViewCube from "./RackViewCube";
import { useDeletionConfirmation } from "../../common/DeletionConfirmation";
import { useAuth } from "../../../auth/AuthContext";
import PageHeading from "../../common/PageHeading";
import {
  loadWarehouseLayout,
  saveWarehouseLayout,
  loadWarehouses,
  type RackLocationFocus,
  type WarehouseOption,
} from "../../../data/rackStorage";
import { makeGridGeometry, type GridBounds } from "./gridGeometry";
import { useShelfDraftActions } from "./useShelfDraftActions";
import QuickSlotAssignment from "./QuickSlotAssignment";

const highlightSelectedSlot = (slot: THREE.Mesh, color: string) => {
  const material = slot.material as THREE.MeshStandardMaterial;
  slot.userData.selected = true;
  slot.renderOrder = 6;
  material.color.set(color);
  material.opacity = 0.95;
  material.depthTest = false;
  material.depthWrite = false;
  material.emissive.set(color).multiplyScalar(0.2);
};

export default function Racks({ focusTarget, onClearFocus, onLayoutDirtyChange, onRequestTransition }: {
  focusTarget: RackLocationFocus | null;
  onClearFocus: () => void;
  onLayoutDirtyChange: (dirty: boolean) => void;
  onRequestTransition: (continueTransition: () => void) => void;
}) {
  const confirmDelete = useDeletionConfirmation();
  const { session, canEditLayout } = useAuth();
  const redraw = useRef<(() => void) | null>(null);
  // React effects also mutate existing scene objects without rebuilding the scene.
  useEffect(() => { redraw.current?.(); });
  const { colors: slotColors } = useSlotColors();
  const hostRef = useRef<HTMLDivElement>(null);
  const fpsRef = useRef<HTMLDivElement>(null);
  const focusCardRef = useRef<HTMLDivElement>(null);
  const cameraViewRef = useRef<{ position: THREE.Vector3; target: THREE.Vector3; up: THREE.Vector3 } | null>(null);
  const movedRackPositionsRef = useRef<
    Record<string, { x: number; y: number; z: number; rotationY: number }>
  >({});
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const cameraAnimationRef = useRef<number | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const updateGridBoundsRef = useRef<(() => void) | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const gizmoPositionRef = useRef<THREE.Vector3 | null>(null);
  const selectedRackNameRef = useRef<string | null>(null);
  const selectedRackNamesRef = useRef<Set<string>>(new Set());
  const selectedSlotRef = useRef<{ rackName: string; slotKey: string } | null>(null);
  const editModeRef = useRef(false);
  const [view, setView] = useState<RackView>("Isometric");
  const [overviewFullscreen, setOverviewFullscreen] = useState(false);
  useEffect(() => {
    if (!overviewFullscreen) return;
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOverviewFullscreen(false);
    };
    window.addEventListener("keydown", exitOnEscape);
    return () => window.removeEventListener("keydown", exitOnEscape);
  }, [overviewFullscreen]);
  const [angleLocked, setAngleLocked] = useState(false);
  const angleLockedRef = useRef(angleLocked);
  angleLockedRef.current = angleLocked;
  const [hoveredLocation, setHoveredLocation] = useState<string | null>(null);
  const [rackHoverStyle, setRackHoverStyle] = useState(() => ({ enabled: localStorage.getItem("wms-rack-hover-highlight") !== "false", color: localStorage.getItem("wms-rack-hover-color") || "#f28c28" }));
  const [selectedLocation, setSelectedLocation] = useState("");
  const [selectedItemCode, setSelectedItemCode] = useState<string | null>(null);
  const [assignment, setAssignment] = useState<{ rack: string; key: string | null; label: string } | null>(null);
  const [selectionPoint, setSelectionPoint] = useState<{
    x: number; y: number; slot?: { key: string; label: string };
  } | null>(null);
  const [objectEditor, setObjectEditor] = useState<"edit" | "assign" | null>(null);
  const [itemSearch, setItemSearch] = useState("");
  const [overviewFocus, setOverviewFocus] = useState<ItemCodeMatch | null>(null);
  const [editing, setEditMode] = useState(false);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState("");
  const [layoutLoad, setLayoutLoad] = useState<{ id: string; status: "ready" | "failed" } | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const layoutStatus = layoutLoad?.id === selectedWarehouseId ? layoutLoad.status : "loading";
  const editMode = canEditLayout && layoutStatus === "ready" && editing;
  const [transformMode, setTransformMode] = useState<"translate" | "rotate">("translate");
  const [selectedRack, setSelectedRack] = useState<string | null>(null);
  const [selectedRackCount, setSelectedRackCount] = useState(0);
  const [deletingRacks, setDeletingRacks] = useState(false);
  const [selectedRackConfig, setSelectedRackConfig] =
    useState<RackConfig | null>(null);
  const copiedRacksRef = useRef<RackConfig[]>([]);
  const copiedSceneObjectRef = useRef<WarehouseSceneObject[]>([]);
  const [copiedRackCount, setCopiedRackCount] = useState(0);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [shiftMultiSelectHeld, setShiftMultiSelectHeld] = useState(false);
  const [selectionOpacity, setSelectionOpacity] = useState(0.72);
  const multiSelectModeRef = useRef(false);
  multiSelectModeRef.current = multiSelectMode;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (editMode && event.key === "Shift") setShiftMultiSelectHeld(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Shift") setShiftMultiSelectHeld(false);
    };
    const onBlur = () => setShiftMultiSelectHeld(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    if (!editMode) setShiftMultiSelectHeld(false);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [editMode]);

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.enabled = !angleLocked;
  }, [angleLocked]);
  const compactEditor = useCompactEditor();
  const [showRackEditor, setShowRackEditor] = useState(false);
  const [rackEditorMode, setRackEditorMode] = useState<"inspector" | "modal">("modal");
  const [rackInspectorCollapsed, setRackInspectorCollapsed] = useState(false);
  useEffect(() => {
    const update = (event: Event) => setRackHoverStyle((event as CustomEvent<{ enabled: boolean; color: string }>).detail);
    window.addEventListener("wms-rack-hover-highlight", update);
    return () => window.removeEventListener("wms-rack-hover-highlight", update);
  }, []);
  const rackEditorModeRef = useRef(rackEditorMode);
  rackEditorModeRef.current = rackEditorMode;
  const showRackEditorRef = useRef(showRackEditor);
  showRackEditorRef.current = showRackEditor;
  const rackEditBaselineRef = useRef<RackConfig | null>(null);
  const inspectorUndoRecordedRef = useRef(false);
  const previewReturnToInspectorRef = useRef(false);
  const previewDraftBaselineRef = useRef<RackConfig | null>(null);
  const rackInspectorLiveConfigsRef = useRef(new Map<string, RackConfig>());
  const rackInspectorBaseConfigsRef = useRef(new Map<string, RackConfig>());
  const rackInspectorTouchedFieldsRef = useRef(new Set<string>());
  const [customRacks, setCustomRacks] = useState<RackConfig[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [rackStorageError, setRackStorageError] = useState<string | null>(null);
  const [rackNameError, setRackNameError] = useState<string | null>(null);
  const [savingLayout, setSavingLayout] = useState(false);
  const [layoutSaved, setLayoutSaved] = useState(false);
  const [layoutDirty, setLayoutDirty] = useState(false);
  const unsaved = layoutDirty || (showRackEditor && rackEditorMode === "modal");
  useEffect(() => onLayoutDirtyChange(unsaved), [unsaved, onLayoutDirtyChange]);
  const layoutRevisionRef = useRef<string | null>(null);
  const layoutRequestRef = useRef({ payload: "", id: "" });
  const [sceneObjects, setSceneObjects] = useState<WarehouseSceneObject[]>([]);
  const [activeSceneObjectId, setActiveSceneObjectId] = useState<string | null>(null);
  const activeSceneObject = sceneObjects.find((object) => object.id === activeSceneObjectId) ?? null;
  const addSceneObject = (kind: "wall" | "stairs" | "stillage") => {
    const index = sceneObjects.filter((object) => object.kind === kind).length + 1;
    const label = kind === "wall" ? "Wall" : kind === "stairs" ? "Stairs" : "Stillage";
    const object: WarehouseSceneObject = { id: crypto.randomUUID(), kind, name: `${label} ${index}`, x: 0, y: 0, z: 0, rotationY: 0, width: kind === "wall" ? 5 : kind === "stairs" ? 2 : 1.2, height: kind === "wall" ? 3 : kind === "stairs" ? 0.18 : 1.5, depth: kind === "wall" ? 0.2 : kind === "stairs" ? 0.3 : 1.2, runGap: 0.28, riseGap: 0.18, steps: 6, stackSlots: 0, assignments: {} };
    setSceneObjects((current) => [...current, object]);
    setLayoutDirty(true);
    setShowRackEditor(false);
    setSelectedEditorSlot(null);
    setAssignment(null);
    setSelectionPoint(null);
    setObjectEditor("edit");
    setActiveSceneObjectId(object.id);
    if (sceneRef.current) {
      sceneRef.current.add(createWarehouseSceneObject(object, selectionOpacity));
      updateGridBoundsRef.current?.();
    }
  };
  const updateSceneObject = (next: WarehouseSceneObject) => {
    setSceneObjects((current) => current.map((object) => object.id === next.id ? next : object));
    setLayoutDirty(true);
    const scene = sceneRef.current;
    const old = scene?.children.find((object) => object.userData.sceneObject && object.name === next.name);
    if (scene && old) {
      scene.remove(old);
      disposeWarehouseSceneObject(old);
      const replacement = createWarehouseSceneObject(next, selectionOpacity);
      replacement.getObjectByName("selectionOutline")!.visible = selectedRackNamesRef.current.has(next.name);
      scene.add(replacement);
      if (transformRef.current?.object === old) transformRef.current.attach(replacement);
      updateGridBoundsRef.current?.();
    }
  };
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
      ).concat(sceneObjects.flatMap((object) => Array.from({ length: object.stackSlots ?? 0 }, (_, index) => {
        const slotKey = `${object.id}:stack:${index}`;
        const itemCode = object.assignments?.[slotKey];
        return itemCode?.toLowerCase().includes(itemSearch.trim().toLowerCase()) ? [{
          key: `${object.name}:${slotKey}`, slotKey, itemCode, rackName: object.name, shelfName: "Stillage", slotLabel: `${object.name}-S${index + 1}`,
        }] : [];
      }).flat())).sort((a, b) => a.itemCode.localeCompare(b.itemCode) || a.slotLabel.localeCompare(b.slotLabel))
    : [];
  const approachObject = (name: string, sceneObjectId?: string) => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const target = scene?.children.find(({ userData }) => sceneObjectId
      ? userData.sceneObjectConfig?.id === sceneObjectId
      : (userData.isRack || userData.sceneObject) && userData.zone === name);
    if (!target || !camera || !controls) return;
    const bounds = new THREE.Box3().setFromObject(target);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const direction = camera.position.clone().sub(controls.target).normalize();
    const distance = Math.max(size.x, size.y, size.z) * 2.2 + 2;
    const fromPosition = camera.position.clone();
    const fromTarget = controls.target.clone();
    if (cameraAnimationRef.current !== null) cancelAnimationFrame(cameraAnimationRef.current);
    const started = performance.now();
    const animate = (now: number) => {
      const raw = Math.min(1, (now - started) / 700);
      const t = raw * raw * (3 - 2 * raw);
      camera.position.lerpVectors(fromPosition, center.clone().addScaledVector(direction, distance), t);
      controls.target.lerpVectors(fromTarget, center, t);
      controls.update();
      if (raw < 1) cameraAnimationRef.current = requestAnimationFrame(animate);
      else cameraAnimationRef.current = null;
    };
    cameraAnimationRef.current = requestAnimationFrame(animate);
  };
  const selectItemMatch = (match: ItemCodeMatch) => {
    setItemSearch("");
    setOverviewFocus(match);
    approachObject(match.rackName);
    setSelectedLocation(match.slotLabel);
    setSelectedItemCode(match.itemCode);
  };
  type UndoSnapshot = {
    racks: RackConfig[];
    overrides: Record<string, RackConfig>;
    moved: Record<string, { x: number; y: number; z: number; rotationY: number }>;
    sceneObjects: WarehouseSceneObject[];
  };
  const undoStackRef = useRef<UndoSnapshot[]>([]);
  const redoStackRef = useRef<UndoSnapshot[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const captureUndoSnapshot = (includeInspectorDraft = false): UndoSnapshot => {
    let racks = structuredClone(rackStateRef.current.customRacks);
    let overrides = structuredClone(rackStateRef.current.rackOverrides);
    if (includeInspectorDraft && showRackEditor && rackEditorMode === "inspector") {
      const configs = new Map(rackInspectorLiveConfigsRef.current);
      if (editingRackName) configs.set(editingRackName, { ...draftRack, name: editingRackName, warehouseId: selectedWarehouseId });
      racks = racks.map((rack) => configs.get(rack.name) ?? rack);
      overrides = Object.fromEntries(Object.entries(overrides).map(([key, rack]) => [key, configs.get(rack.name) ?? rack]));
    }
    return { racks, overrides, moved: structuredClone(movedRackPositionsRef.current), sceneObjects: structuredClone(sceneObjects) };
  };
  const restoreUndoSnapshot = (snapshot: UndoSnapshot) => {
    movedRackPositionsRef.current = snapshot.moved;
    selectedRackNamesRef.current.clear();
    setSelectedRackCount(0);
    selectedRackNameRef.current = null;
    transformRef.current?.detach();
    setSelectedRack(null);
    setSelectedRackConfig(null);
    rackInspectorLiveConfigsRef.current.clear();
    rackInspectorBaseConfigsRef.current.clear();
    rackInspectorTouchedFieldsRef.current.clear();
    rackEditBaselineRef.current = null;
    inspectorUndoRecordedRef.current = false;
    if (showRackEditor && rackEditorMode === "inspector") {
      previewReturnToInspectorRef.current = false;
      setShowRackEditor(false);
      setEditingRackName(null);
    }
    setCustomRacks(snapshot.racks);
    setRackOverrides(snapshot.overrides);
    setSceneObjects(snapshot.sceneObjects);
    const scene = sceneRef.current;
    if (scene) {
      scene.children.filter((object) => object.userData.sceneObject).forEach((object) => { scene.remove(object); disposeWarehouseSceneObject(object); });
      snapshot.sceneObjects.forEach((object) => scene.add(createWarehouseSceneObject(object, selectionOpacity)));
      updateGridBoundsRef.current?.();
    }
    setLayoutDirty(true);
  };
  const recordUndo = () => {
    undoStackRef.current.push(captureUndoSnapshot());
    if (undoStackRef.current.length > 10) undoStackRef.current.shift();
    setUndoCount(undoStackRef.current.length);
    redoStackRef.current = [];
    setRedoCount(0);
    if (showRackEditor && rackEditorMode === "inspector") inspectorUndoRecordedRef.current = true;
  };
  const undo = () => {
    const snapshot = undoStackRef.current.pop();
    if (!snapshot) return;
    redoStackRef.current.push(captureUndoSnapshot(true));
    if (redoStackRef.current.length > 10) redoStackRef.current.shift();
    restoreUndoSnapshot(snapshot);
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
  };
  const redo = () => {
    const snapshot = redoStackRef.current.pop();
    if (!snapshot) return;
    undoStackRef.current.push(captureUndoSnapshot());
    if (undoStackRef.current.length > 10) undoStackRef.current.shift();
    restoreUndoSnapshot(snapshot);
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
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
    showRoof: true,
    showFloor: true,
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

  const loadLayoutEffect = useEffectEvent(() => {
    setLayoutLoad(null);
    setEditMode(false);
    layoutRevisionRef.current = null;
    setSceneObjects([]);
    if (!session?.access_token || !selectedWarehouseId) {
      setCustomRacks([]);
      return;
    }
    let active = true;
    setCustomRacks([]);
    loadWarehouseLayout(session.access_token, selectedWarehouseId)
      .then(({ racks, objects, revision }) => {
        if (!active) return;
        if (!revision) throw new Error("Missing warehouse layout revision.");
        layoutRevisionRef.current = revision;
        setCustomRacks(racks);
        setSceneObjects(objects);
        setLayoutDirty(false);
        setLayoutLoad({ id: selectedWarehouseId, status: "ready" });
        setRackStorageError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLayoutLoad({ id: selectedWarehouseId, status: "failed" });
        setRackStorageError(error instanceof Error ? error.message : "Could not load racks.");
      });
    return () => { active = false; };
  });
  useEffect(() => loadLayoutEffect(), [session?.user.id, selectedWarehouseId, retryCount]);

  const changeWarehouse = (warehouseId: string) => {
    if (warehouseId === selectedWarehouseId) return;
    onRequestTransition(() => {
      setShowRackEditor(false);
      setEditingRackName(null);
      setItemSearch("");
      setOverviewFocus(null);
      setSelectedLocation("");
      setSelectedItemCode(null);
      setAssignment(null);
      selectedSlotRef.current = null;
      selectedRackNamesRef.current.clear();
      selectedRackNameRef.current = null;
      movedRackPositionsRef.current = {};
      undoStackRef.current = [];
      redoStackRef.current = [];
      transformRef.current?.detach();
      setUndoCount(0);
      setRedoCount(0);
      setSelectedRackCount(0);
      setSelectedRack(null);
      setSelectedRackConfig(null);
      setRackOverrides({});
      setSceneObjects([]);
      setActiveSceneObjectId(null);
      setLayoutSaved(false);
      setLayoutDirty(false);
      setSelectedWarehouseId(warehouseId);
    });
  };

  const queueRackSave = (_rack: RackConfig) => {
    setLayoutSaved(false);
    setLayoutDirty(true);
  };
  const persistRackTransform = (object: THREE.Object3D) => {
    const rotationY = ((object.rotation.y * 180 / Math.PI) % 360 + 360) % 360;
    const rack = object.userData.rackConfig as RackConfig;
    const config = { ...rack, x: object.position.x, y: object.position.y, z: object.position.z, rotationY };
    object.userData.rackConfig = config;
    movedRackPositionsRef.current[object.userData.zone] = { x: config.x, y: config.y, z: config.z, rotationY };
    queueRackSave(config);
  };

  const saveLayout = async () => {
    if (!editMode || savingLayout) return;
    if (!session?.access_token || !selectedWarehouseId) return;
    const inspectorDraft = showRackEditor && rackEditorMode === "inspector" && editingRackName && selectedRackNamesRef.current.size <= 1
      ? { ...draftRack, name: draftRack.name.trim(), warehouseId: selectedWarehouseId }
      : null;
    const currentRacks = [...customRacks, ...Object.values(rackOverrides)];
    if (inspectorDraft && !inspectorDraft.name) {
      setRackNameError("Rack name is required.");
      return;
    }
    if (inspectorDraft && currentRacks.some((rack) =>
      rack.name.toLocaleLowerCase() === inspectorDraft.name.toLocaleLowerCase() && rack.name !== editingRackName,
    )) {
      setRackNameError(`A rack named ${inspectorDraft.name} already exists in this warehouse.`);
      return;
    }
    setRackNameError(null);
    const inspectorConfigs = new Map(rackInspectorLiveConfigsRef.current);
    if (inspectorDraft && editingRackName) inspectorConfigs.set(editingRackName, inspectorDraft);
    const racks = currentRacks.map((rack) => ({
      ...(inspectorConfigs.get(rack.name) ?? rack),
      warehouseId: selectedWarehouseId,
      ...(movedRackPositionsRef.current[rack.name] ?? {}),
    }));
    const seenRackNames = new Set<string>();
    const duplicateRack = racks.find((rack) => {
      const normalizedName = rack.name.trim().toLocaleLowerCase();
      if (seenRackNames.has(normalizedName)) return true;
      seenRackNames.add(normalizedName);
      return false;
    });
    if (duplicateRack) {
      setRackStorageError(`More than one rack is named “${duplicateRack.name}”. Rename the duplicate before saving.`);
      return;
    }
    if (!layoutRevisionRef.current) { setRackStorageError("Reload the warehouse before saving."); return; }
    const payload = JSON.stringify([selectedWarehouseId, layoutRevisionRef.current, racks, sceneObjects]);
    if (layoutRequestRef.current.payload !== payload) layoutRequestRef.current = { payload, id: crypto.randomUUID() };
    setSavingLayout(true);
    setLayoutSaved(false);
    setRackStorageError(null);
    try {
      const result = await saveWarehouseLayout(selectedWarehouseId, layoutRevisionRef.current, racks, sceneObjects, layoutRequestRef.current.id, session.access_token);
      layoutRevisionRef.current = result.revision;
      const saved = result.racks;
      const savedSceneObjects = result.objects;
      setSceneObjects(savedSceneObjects);
      const byName = new Map(saved.map((rack) => [rack.name, rack]));
      const savedByOriginalName = new Map([...inspectorConfigs].map(([oldName, config]) => [oldName, byName.get(config.name) ?? config]));
      setCustomRacks((current) => current.map((rack) => savedByOriginalName.get(rack.name) ?? byName.get(rack.name) ?? rack));
      setRackOverrides((current) => Object.fromEntries(Object.values(current).map((rack) => {
        const config = savedByOriginalName.get(rack.name) ?? byName.get(rack.name) ?? rack;
        return [config.name, config];
      })));
      rackInspectorLiveConfigsRef.current = new Map(
        [...savedByOriginalName.values()].map((config) => [config.name, config]),
      );
      if (inspectorDraft) {
        const savedDraft = byName.get(inspectorDraft.name);
        if (savedDraft) {
          rackEditBaselineRef.current = structuredClone(savedDraft);
          setDraftRack(structuredClone(savedDraft));
          setSelectedRackConfig(savedDraft);
          if (editingRackName !== savedDraft.name) {
            selectedRackNamesRef.current.delete(editingRackName!);
            selectedRackNamesRef.current.add(savedDraft.name);
            selectedRackNameRef.current = savedDraft.name;
            setSelectedRack(savedDraft.name);
            setEditingRackName(savedDraft.name);
          }
        }
        rackInspectorBaseConfigsRef.current = new Map(rackInspectorLiveConfigsRef.current);
        rackInspectorTouchedFieldsRef.current.clear();
      }
      movedRackPositionsRef.current = {};
      setLayoutDirty(false);
      setLayoutSaved(true);
      setAssignment(null);
      setEditMode(false);
      window.setTimeout(() => setLayoutSaved(false), 2500);
    } catch (error) {
      setRackStorageError(error instanceof Error ? error.message : "Could not save the layout.");
    } finally {
      setSavingLayout(false);
    }
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!editModeRef.current || document.querySelector('.mobile-navigation-open, [aria-modal="true"]')) return;
      if (event.key === "Escape") setSelectionPoint(null);
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement &&
          (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      if (showRackEditor && rackEditorMode === "modal") return;
      if (event.key.toLowerCase() === 'z') {
        if (event.shiftKey && redoStackRef.current.length) { event.preventDefault(); redo(); }
        else if (!event.shiftKey && undoStackRef.current.length) { event.preventDefault(); undo(); }
        return;
      }
      if (event.key.toLowerCase() === 'c' && selectedRackNamesRef.current.size) {
        if (activeSceneObjectId) {
          const source = sceneObjects.find((object) => object.id === activeSceneObjectId);
          copiedSceneObjectRef.current = source ? [structuredClone(source)] : [];
          copiedRacksRef.current = [];
          setCopiedRackCount(copiedSceneObjectRef.current.length);
          event.preventDefault();
          return;
        }
        const all = [...customRacks, ...Object.values(rackOverrides)];
        copiedRacksRef.current = [...selectedRackNamesRef.current]
          .map((name) => all.find((rack) => rack.name === name) ??
            (selectedRackConfig?.name === name ? selectedRackConfig : null))
          .filter((rack): rack is RackConfig => rack !== null)
          .map((rack) => ({ ...structuredClone(rack),
            ...(movedRackPositionsRef.current[rack.name] ?? {}),
          }));
        setCopiedRackCount(copiedRacksRef.current.length);
        copiedSceneObjectRef.current = [];
        event.preventDefault();
      }
      if (event.key.toLowerCase() === 'v' && copiedSceneObjectRef.current.length) {
        event.preventDefault();
        recordUndo();
        const pasted = copiedSceneObjectRef.current.map((source) => ({ ...structuredClone(source), id: crypto.randomUUID(), name: `${source.name} Copy`, x: source.x + 2, z: source.z + 2 }));
        setSceneObjects((current) => [...current, ...pasted]);
        pasted.forEach((object) => sceneRef.current?.add(createWarehouseSceneObject(object, selectionOpacity)));
        updateGridBoundsRef.current?.();
        selectedRackNamesRef.current = new Set(pasted.map((object) => object.name));
        setSelectedRack(pasted[0].name);
        setSelectedRackCount(pasted.length);
        setSelectionPoint(null);
        setObjectEditor("edit");
        setActiveSceneObjectId(pasted[0].id);
        setSelectedRackConfig({ name: pasted[0].name, x: pasted[0].x, y: pasted[0].y, z: pasted[0].z, rotationY: pasted[0].rotationY } as RackConfig);
        return;
      }
      if (event.key.toLowerCase() === 'v' && copiedRacksRef.current.length) {
        setSelectionPoint(null);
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
          const angle = source.rotationY * Math.PI / 180;
          return { ...copy, name, shelves, assignments, x: source.x + Math.cos(angle) * (source.length + 0.5), z: source.z - Math.sin(angle) * (source.length + 0.5) };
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
  }, [selectedRackConfig, customRacks, rackOverrides, showRackEditor, rackEditorMode, session?.access_token, activeSceneObjectId, sceneObjects]);

  const {
    updateShelf,
    addShelf,
    setShelfDepthSplit,
    addSlotToSelectedShelf,
    removeSlotFromSelectedShelf,
    setSlotSplit,
    removeShelf,
  } = useShelfDraftActions({
    draftRack,
    setDraftRack,
    selectedShelfForSlots,
    setSelectedShelfForSlots,
    selectedSide,
    setSelectedSide,
    selectedEditorSlot,
    setSelectedEditorSlot,
  });

  const saveRack = () => {
    const name = draftRack.name.trim();
    if (!name) {
      setRackNameError("Rack name is required.");
      return false;
    }
    if (!inspectorUndoRecordedRef.current) recordUndo();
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
      showRoof: draftRack.showRoof !== false,
      showFloor: draftRack.showFloor !== false,
      shelves,
      assignments: pruneAssignments(shelves, draftRack.assignments),
    };
    if (editingRackName) {
      delete movedRackPositionsRef.current[editingRackName];
      const duplicate = [...customRacks, ...Object.values(rackOverrides)].some(
        (rack) => rack.name.toLocaleLowerCase() === name.toLocaleLowerCase() && rack.name !== editingRackName,
      );
      if (duplicate) {
        setRackNameError(`A rack named ${name} already exists in this warehouse.`);
        return false;
      }
      setRackNameError(null);
      const customExists = customRacks.some(
        (rack) => rack.name === editingRackName,
      );
      const inspectorConfigs = new Map(rackInspectorLiveConfigsRef.current);
      if (rackEditorMode === "inspector") inspectorConfigs.set(editingRackName, savedRack);
      if (rackEditorMode === "inspector") {
        setCustomRacks((current) => current.map((rack) =>
          rack.name === editingRackName ? savedRack : inspectorConfigs.get(rack.name) ?? rack,
        ));
        setRackOverrides((current) => Object.fromEntries(Object.values(current).map((rack) => {
          const config = rack.name === editingRackName ? savedRack : inspectorConfigs.get(rack.name) ?? rack;
          return [config.name, config];
        })));
      } else if (customExists) {
        setCustomRacks((current) => current.map((rack) =>
          rack.name === editingRackName ? savedRack : inspectorConfigs.get(rack.name) ?? rack,
        ));
      } else {
        setRackOverrides((current) => {
          const next = { ...current };
          delete next[editingRackName];
          next[name] = savedRack;
          return next;
        });
      }
      rackInspectorLiveConfigsRef.current = inspectorConfigs;
      if (selectedRackNamesRef.current.delete(editingRackName)) selectedRackNamesRef.current.add(name);
      selectedRackNameRef.current = name;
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
      showRoof: true,
      showFloor: true,
      assignments: {},
    }));
    setEditingRackName(null);
    setShowRackEditor(false);
    if (previewReturnToInspectorRef.current && editingRackName) {
      previewReturnToInspectorRef.current = false;
      inspectorUndoRecordedRef.current = true;
      rackEditBaselineRef.current = structuredClone(savedRack);
      rackInspectorLiveConfigsRef.current.clear();
      rackInspectorLiveConfigsRef.current.set(savedRack.name, structuredClone(savedRack));
      rackInspectorBaseConfigsRef.current.clear();
      rackInspectorBaseConfigsRef.current.set(savedRack.name, structuredClone(savedRack));
      rackInspectorTouchedFieldsRef.current.clear();
      setDraftRack(structuredClone(savedRack));
      setEditingRackName(savedRack.name);
      setRackEditorMode("inspector");
      setRackInspectorCollapsed(false);
      setShowRackEditor(true);
    } else {
      inspectorUndoRecordedRef.current = false;
      rackInspectorLiveConfigsRef.current.clear();
      rackInspectorBaseConfigsRef.current.clear();
      rackInspectorTouchedFieldsRef.current.clear();
    }
    return true;
  };

  const finishInspector = useEffectEvent(() =>
    !showRackEditor || rackEditorMode !== "inspector" || saveRack()
  );

  const openNewRackEditor = () => {
    if (!editModeRef.current) return;
    setAssignment(null);
    setRackNameError(null);
    setRackEditorMode("modal");
    setActiveSceneObjectId(null);
    setEditingRackName(null);
    setSelectedEditorSlot(null);
    setSelectedShelfForSlots(draftRack.shelves[0]?.id ?? null);
    setSelectedSide("front");
    setShowRackEditor(true);
  };

  const openSelectedRackEditor = () => {
    if (!selectedRack || !selectedRackConfig) return;
    setAssignment(null);
    if (activeSceneObjectId) {
      setObjectEditor("edit");
      return;
    }
    if (!selectedRackConfig.shelves) return;
    setRackNameError(null);
    setRackEditorMode("inspector");
    setRackInspectorCollapsed(false);
    inspectorUndoRecordedRef.current = false;
    rackEditBaselineRef.current = structuredClone(selectedRackConfig);
    rackInspectorLiveConfigsRef.current.clear();
    rackInspectorBaseConfigsRef.current.clear();
    rackInspectorTouchedFieldsRef.current.clear();
    sceneRef.current?.children.forEach((object) => {
      if (object.userData.isRack && selectedRackNamesRef.current.has(object.userData.zone)) {
        const config = structuredClone(object.userData.rackConfig) as RackConfig;
        rackInspectorLiveConfigsRef.current.set(object.userData.zone, config);
        rackInspectorBaseConfigsRef.current.set(object.userData.zone, config);
      }
    });
    setEditingRackName(selectedRack);
    setDraftRack(structuredClone(selectedRackConfig));
    setSelectedEditorSlot(null);
    setSelectedShelfForSlots(selectedRackConfig.shelves[0]?.id ?? null);
    setSelectedSide("front");
    setShowRackEditor(true);
  };

  const openRackPreview = () => {
    if (selectedRackCount !== 1 || !editingRackName || rackEditorMode !== "inspector") return;
    previewDraftBaselineRef.current = structuredClone(draftRack);
    previewReturnToInspectorRef.current = true;
    setRackEditorMode("modal");
  };

  const closeRackEditor = () => {
    setRackNameError(null);
    if (rackEditorMode === "inspector") {
      saveRack();
      return;
    }
    if (previewReturnToInspectorRef.current) {
      if (previewDraftBaselineRef.current) setDraftRack(structuredClone(previewDraftBaselineRef.current));
      previewDraftBaselineRef.current = null;
      previewReturnToInspectorRef.current = false;
      setRackEditorMode("inspector");
      setRackInspectorCollapsed(false);
      return;
    }
    setShowRackEditor(false);
  };

  useEffect(() => {
    if (!showRackEditor || rackEditorMode !== "inspector" || !editingRackName) return;
    const scene = sceneRef.current;
    const baseline = rackEditBaselineRef.current;
    if (!scene || !baseline) return;
    const sharedFields = ["length", "width", "height", "separators", "showRoof", "showFloor", "rotationY"] as const;
    sharedFields.forEach((field) => {
      if (draftRack[field] !== baseline[field]) rackInspectorTouchedFieldsRef.current.add(field);
    });
    if (JSON.stringify(draftRack.shelves) !== JSON.stringify(baseline.shelves)) {
      rackInspectorTouchedFieldsRef.current.add("shelves");
    }
    baseline.shelves.forEach((shelf, index) => {
      const edited = draftRack.shelves.find((entry) => entry.id === shelf.id);
      if (edited?.height !== undefined && edited.height !== shelf.height) rackInspectorTouchedFieldsRef.current.add(`shelfHeight:${index}`);
      if (edited?.name !== undefined && edited.name !== shelf.name) rackInspectorTouchedFieldsRef.current.add(`shelfName:${index}`);
    });
    const targetNames = selectedRackNamesRef.current.size
      ? [...selectedRackNamesRef.current]
      : [editingRackName];
    if (!targetNames.includes(editingRackName)) targetNames.push(editingRackName);
    const liveConfigs = new Map(rackInspectorLiveConfigsRef.current);
    let primaryConfig: RackConfig | null = null;
    let hasChanges = false;
    targetNames.forEach((name) => {
      const model = scene.children.find((object) => object.userData.isRack && object.userData.zone === name);
      if (!model) return;
      const original = model.userData.rackConfig as RackConfig;
      const targetBaseline = rackInspectorBaseConfigsRef.current.get(name) ?? original;
      const liveConfig = applyLayoutChanges(targetBaseline, draftRack, baseline, rackInspectorTouchedFieldsRef.current);
      liveConfig.name = selectedRackNamesRef.current.size <= 1 && name === editingRackName
        ? draftRack.name.trim() || name
        : rackInspectorLiveConfigsRef.current.get(name)?.name ?? name;
      liveConfig.warehouseId = selectedWarehouseId;
      const nextModel = createRackModel(liveConfig, slotColors, { selectionOpacity });
      nextModel.userData.zone = name;
      nextModel.position.copy(model.position);
      nextModel.rotation.copy(model.rotation);
      if (rackInspectorTouchedFieldsRef.current.has("rotationY")) nextModel.rotation.y = ((draftRack.rotationY ?? 0) * Math.PI) / 180;
      liveConfig.x = nextModel.position.x;
      liveConfig.y = nextModel.position.y;
      liveConfig.z = nextModel.position.z;
      liveConfig.rotationY = (nextModel.rotation.y * 180) / Math.PI;
      nextModel.userData.rackConfig = liveConfig;
      nextModel.getObjectByName("selectionOutline")!.visible = selectedRackNamesRef.current.has(name);
      if (selectedSlotRef.current?.rackName === name) nextModel.traverse((object) => {
        if (object instanceof THREE.Mesh && object.userData.slotKey === selectedSlotRef.current?.slotKey) highlightSelectedSlot(object, slotColors.selected);
      });
      scene.remove(model);
      scene.add(nextModel);
      if (transformRef.current?.object === model) transformRef.current.attach(nextModel);
      model.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => {
            if ("map" in material) material.map?.dispose();
            material.dispose();
          });
        }
      });
      liveConfigs.set(name, {
        ...liveConfig,
        x: nextModel.position.x,
        y: nextModel.position.y,
        z: nextModel.position.z,
        rotationY: (nextModel.rotation.y * 180) / Math.PI,
      });
      if (name === editingRackName) primaryConfig = liveConfigs.get(name)!;
      if (JSON.stringify(liveConfig) !== JSON.stringify(original)) hasChanges = true;
    });
    rackInspectorLiveConfigsRef.current = liveConfigs;
    if (primaryConfig) setSelectedRackConfig(primaryConfig);
    if (hasChanges) {
      if (!inspectorUndoRecordedRef.current) {
        recordUndo();
        inspectorUndoRecordedRef.current = true;
      }
      setLayoutDirty(true);
      setLayoutSaved(false);
    }
  }, [draftRack, editingRackName, rackEditorMode, selectionOpacity, selectedWarehouseId, showRackEditor, slotColors]);

  useEffect(() => {
    editModeRef.current = editMode;
    const transform = transformRef.current;
    if (!transform) return;
    transform.enabled = editMode;
    transform.setMode(transformMode);
    transform.showX = transformMode === "rotate" ? false : true;
    transform.showY = true;
    transform.showZ = transformMode === "rotate" ? false : true;
    transform.setSpace("world");
    transform.getHelper().visible = editMode && Boolean(transform.object);
    if (!editMode) {
      transform.object?.parent?.children.forEach((object) => {
        if (object.userData.isRack || object.userData.sceneObject) object.getObjectByName('selectionOutline')!.visible = false;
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
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = true;
    controls.touches.ONE = THREE.TOUCH.ROTATE;
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    controls.enabled = !angleLocked;
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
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
      if (event.value) {
        recordUndo();
      }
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
      const model = createRackModel(configuredRack, slotColors, { selectionOpacity });
      const moved = movedRackPositionsRef.current[configuredRack.name];
      model.position.set(moved?.x ?? configuredRack.x, moved?.y ?? configuredRack.y ?? 0, moved?.z ?? configuredRack.z);
      model.rotation.y = moved?.rotationY != null ? (moved.rotationY * Math.PI) / 180 : ((configuredRack.rotationY ?? 0) * Math.PI) / 180;
      model.userData.rackConfig = configuredRack;
      model.getObjectByName('selectionOutline')!.visible = editModeRef.current && selectedRackNamesRef.current.has(configuredRack.name);
      scene.add(model);
    });
    customRacks.forEach((rack) => {
      const model = createRackModel(rack, slotColors, { selectionOpacity });
      const moved = movedRackPositionsRef.current[rack.name];
      model.position.set(moved?.x ?? rack.x, moved?.y ?? rack.y ?? 0, moved?.z ?? rack.z);
      model.rotation.y = moved?.rotationY != null ? (moved.rotationY * Math.PI) / 180 : ((rack.rotationY ?? 0) * Math.PI) / 180;
      model.userData.rackConfig = rack;
      model.getObjectByName('selectionOutline')!.visible = editModeRef.current && selectedRackNamesRef.current.has(rack.name);
      scene.add(model);
    });
    sceneObjects.forEach((object) => {
      const model = createWarehouseSceneObject(object, selectionOpacity);
      model.getObjectByName("selectionOutline")!.visible = selectedRackNamesRef.current.has(object.name);
      scene.add(model);
    });
    if (selectedSlotRef.current) {
      const { rackName, slotKey } = selectedSlotRef.current;
      scene.children.find((object) => object.userData.isRack && object.userData.zone === rackName)
        ?.traverse((object) => {
          if (object instanceof THREE.Mesh && object.userData.slotKey === slotKey) highlightSelectedSlot(object, slotColors.selected);
        });
    }
    let focusedSlot: THREE.Mesh | null = null;
    const activeFocus = overviewFocus ??
      (focusTarget?.warehouseId === selectedWarehouseId ? focusTarget : null);
    if (activeFocus) {
      const focusedRack = scene.children.find((object) =>
        (object.userData.isRack || object.userData.sceneObject) && object.userData.zone === activeFocus.rackName);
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
        if (!cameraViewRef.current) {
          controls.target.copy(worldPosition);
          camera.position.set(worldPosition.x + 4.6, worldPosition.y + 3.2, worldPosition.z + 5.5);
          camera.lookAt(worldPosition);
          controls.update();
        }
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
        if (object.userData.sceneObject) {
          const bounds = new THREE.Box3().setFromObject(object);
          minX = Math.min(minX, bounds.min.x - 2);
          maxX = Math.max(maxX, bounds.max.x + 2);
          minZ = Math.min(minZ, bounds.min.z - 2);
          maxZ = Math.max(maxZ, bounds.max.z + 2);
          return;
        }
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
    updateGridBoundsRef.current = updateGridBounds;
    updateGridBounds();
    gizmoPositionRef.current = transform.object?.position.clone() ?? null;
    const onRackMove = () => {
      const rack = transform.object;
      if (!rack) return;
      if (rack.userData.sceneObject) {
        const data = rack.userData.sceneObjectConfig as WarehouseSceneObject;
        const next = { ...data, x: rack.position.x, y: rack.position.y, z: rack.position.z, rotationY: rack.rotation.y * 180 / Math.PI };
        rack.userData.sceneObjectConfig = next;
        setSceneObjects((items) => items.map((item) => item.id === next.id ? next : item));
        setLayoutDirty(true);
        setLayoutSaved(false);
        setSelectedRackConfig({ name: next.name, x: next.x, y: next.y, z: next.z, rotationY: next.rotationY } as RackConfig);
        updateGridBounds();
        return;
      }
      if (transform.mode === "rotate" && rack.userData.isRack) {
        persistRackTransform(rack);
        const config = rack.userData.rackConfig as RackConfig;
        setSelectedRackConfig((current) => current ? { ...current, x: config.x, y: config.y, z: config.z, rotationY: config.rotationY } : current);
        return;
      }
      const delta = gizmoPositionRef.current
        ? rack.position.clone().sub(gizmoPositionRef.current)
        : new THREE.Vector3();
      gizmoPositionRef.current = rack.position.clone();
      if (transform.mode === 'translate' && delta.lengthSq() > 0) {
        scene.children.forEach((other) => {
          if (other === rack || !other.userData.isRack ||
              !selectedRackNamesRef.current.has(other.userData.zone)) return;
          other.position.add(delta);
          persistRackTransform(other);
        });
      }
      if (!rack.userData.isRack) return;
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
    let hoveredRack: THREE.Object3D | null = null;
    let selectedMesh: THREE.Mesh | null = null;
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh && object.userData.selected) {
        selectedMesh = object;
      }
    });
    const restoreMesh = (mesh: THREE.Mesh) => {
      const material = mesh.material as THREE.MeshStandardMaterial;
      const selected = Boolean(mesh.userData.selected);
      const highlighted = selected || Boolean(mesh.userData.assignedCode);
      material.color.set(
        mesh.userData.searchFocused
          ? slotColors.search
          : selected
          ? slotColors.selected
          : mesh.userData.assignedCode
            ? slotColors.occupied
            : slotColors.empty,
      );
      material.opacity = selected ? 0.95 : highlighted ? 0.88 : 0.28;
      material.depthTest = !selected;
      material.depthWrite = highlighted && !selected;
      material.emissive.set(selected ? slotColors.selected : 0x000000).multiplyScalar(selected ? 0.2 : 1);
      mesh.renderOrder = selected ? 6 : 0;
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
      const intersections = raycaster.intersectObjects(scene.children, true);
      const getRackRoot = (object: THREE.Object3D) => {
        let rack: THREE.Object3D | null = object;
        while (rack && !rack.userData.isRack && !rack.userData.sceneObject) {
          if (rack.name === "selectionOutline") return null;
          rack = rack.parent;
        }
        return rack;
      };
      const visibleHit = intersections.find((item) =>
        !item.object.userData.rackPickVolume && !item.object.userData.storageSlot && getRackRoot(item.object),
      );
      const hit = visibleHit ?? intersections.find((item) => item.object.userData.rackPickVolume);
      return hit ? getRackRoot(hit.object) : null;
    };
    const updateRackSelection = (rack: THREE.Object3D, toggle: boolean) => {
      const name = rack.userData.zone as string;
      setObjectEditor(null);
      setAssignment(null);
      if (rack.userData.sceneObject) {
        if (showRackEditorRef.current) setShowRackEditor(false);
        if (toggle) {
          selectedRackNamesRef.current.forEach((selectedName) => {
            if (scene.children.some((object) => object.userData.isRack && object.userData.zone === selectedName)) selectedRackNamesRef.current.delete(selectedName);
          });
          if (selectedRackNamesRef.current.has(name)) selectedRackNamesRef.current.delete(name);
          else selectedRackNamesRef.current.add(name);
        } else selectedRackNamesRef.current = new Set([name]);
        const primaryName = selectedRackNamesRef.current.has(name) ? name : [...selectedRackNamesRef.current][0] ?? null;
        const primary = scene.children.find((object) => object.userData.sceneObject && object.userData.zone === primaryName);
        selectedRackNameRef.current = primaryName;
        setSelectedRackCount(selectedRackNamesRef.current.size);
        setSelectedRack(primaryName);
        setActiveSceneObjectId((primary?.userData.sceneObjectConfig as WarehouseSceneObject | undefined)?.id ?? null);
        setSelectedRackConfig(primary ? { name: primaryName!, x: primary.position.x, y: primary.position.y, z: primary.position.z, rotationY: primary.rotation.y * 180 / Math.PI } as RackConfig : null);
        if (primary && editModeRef.current) transform.attach(primary);
        else transform.detach();
        transform.enabled = Boolean(primary) && editModeRef.current;
        transform.getHelper().visible = Boolean(primary) && editModeRef.current;
        scene.children.filter((object) => object.userData.isRack || object.userData.sceneObject).forEach((object) => {
          object.getObjectByName("selectionOutline")!.visible = selectedRackNamesRef.current.has(object.userData.zone);
          ((object.getObjectByName("selectionOutline")!.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(0xf28c28);
        });
        return;
      }
      setActiveSceneObjectId(null);
      if (toggle) {
        selectedRackNamesRef.current.forEach((selectedName) => {
          if (scene.children.some((object) => object.userData.sceneObject && object.userData.zone === selectedName)) selectedRackNamesRef.current.delete(selectedName);
        });
        if (selectedRackNamesRef.current.has(name)) selectedRackNamesRef.current.delete(name);
        else selectedRackNamesRef.current.add(name);
      } else selectedRackNamesRef.current = new Set([name]);
      const primaryName = selectedRackNamesRef.current.has(name) ? name : [...selectedRackNamesRef.current][0] ?? null;
      const primaryRack = scene.children.find((object) => (object.userData.isRack || object.userData.sceneObject) && object.userData.zone === primaryName);
      selectedRackNameRef.current = primaryName;
      setSelectedRackCount(selectedRackNamesRef.current.size);
      setSelectedRack(primaryName);
      if (primaryRack) {
        transform.attach(primaryRack);
        gizmoPositionRef.current = primaryRack.position.clone();
        const config = { ...structuredClone(primaryRack.userData.rackConfig), x: primaryRack.position.x, y: primaryRack.position.y, z: primaryRack.position.z, rotationY: (primaryRack.rotation.y * 180) / Math.PI } as RackConfig;
        setSelectedRackConfig(config);
        if (editModeRef.current) {
          setEditingRackName(primaryName);
          setDraftRack(config);
          if (showRackEditorRef.current && rackEditorModeRef.current === "inspector") {
            if (!rackInspectorBaseConfigsRef.current.has(primaryName)) {
              rackInspectorBaseConfigsRef.current.set(primaryName, structuredClone(config));
            }
            rackEditBaselineRef.current = structuredClone(rackInspectorBaseConfigsRef.current.get(primaryName)!);
          }
          setSelectedEditorSlot(null);
          setSelectedShelfForSlots(config.shelves[0]?.id ?? null);
          setSelectedSide("front");
        }
      } else {
        transform.detach();
        setSelectedRackConfig(null);
      }
      transform.enabled = Boolean(primaryRack) && editModeRef.current;
      transform.getHelper().visible = Boolean(primaryRack) && editModeRef.current;
      scene.children.filter((object) => object.userData.isRack || object.userData.sceneObject).forEach((object) => {
        const outline = object.getObjectByName('selectionOutline')!;
        outline.visible = selectedRackNamesRef.current.has(object.userData.zone);
        ((outline.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(0xf28c28);
      });
    };
    const clearRackSelection = () => {
      selectedRackNamesRef.current.clear();
      selectedRackNameRef.current = null;
      setSelectionPoint(null);
      setSelectedRackCount(0);
      setSelectedRack(null);
      setSelectedRackConfig(null);
      transform.detach();
      transform.enabled = false;
      transform.getHelper().visible = false;
      scene.children.filter((object) => object.userData.isRack || object.userData.sceneObject).forEach((object) => {
        object.getObjectByName('selectionOutline')!.visible = false;
      });
    };
    const selectRack = (event: { clientX: number; clientY: number }, toggle: boolean, preferredRack?: THREE.Object3D | null, slot?: { key: string; label: string }) => {
      const rack = preferredRack ?? findRack(event as PointerEvent);
      if (!rack) {
        if (!toggle) clearRackSelection();
        return;
      }
      if (editModeRef.current && !finishInspector()) return false;
      updateRackSelection(rack, toggle);
      const bounds = host.parentElement!.getBoundingClientRect();
      if (editModeRef.current) setSelectionPoint({
        x: event.clientX - bounds.left + 10,
        y: event.clientY - bounds.top + 10,
        slot,
      });
    };
    const selectionBox = document.createElement("div");
    selectionBox.className = styles.selectionBox;
    selectionBox.style.display = "none";
    host.appendChild(selectionBox);
    let areaDrag: { pointerId: number; startX: number; startY: number; moved: boolean } | null = null;
    let suppressClickAfterArea = false;
    const updateAreaBox = (event: PointerEvent) => {
      if (!areaDrag) return;
      const bounds = renderer.domElement.getBoundingClientRect();
      const left = Math.min(areaDrag.startX, event.clientX) - bounds.left;
      const top = Math.min(areaDrag.startY, event.clientY) - bounds.top;
      selectionBox.style.left = `${left}px`;
      selectionBox.style.top = `${top}px`;
      selectionBox.style.width = `${Math.abs(event.clientX - areaDrag.startX)}px`;
      selectionBox.style.height = `${Math.abs(event.clientY - areaDrag.startY)}px`;
    };
    const onAreaPointerDown = (event: PointerEvent) => {
      if (showRackEditorRef.current && rackEditorModeRef.current === "modal") return;
      if (event.button !== 0 || (!event.shiftKey && !multiSelectModeRef.current) ||
          !editModeRef.current || transform.dragging) return;
      areaDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false };
      controls.enabled = false;
      renderer.domElement.style.cursor = "crosshair";
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const selectRacksInArea = (event: PointerEvent) => {
      if (!areaDrag?.moved) return;
      const bounds = renderer.domElement.getBoundingClientRect();
      const left = Math.min(areaDrag.startX, event.clientX) - bounds.left;
      const right = Math.max(areaDrag.startX, event.clientX) - bounds.left;
      const top = Math.min(areaDrag.startY, event.clientY) - bounds.top;
      const bottom = Math.max(areaDrag.startY, event.clientY) - bounds.top;
      const candidates = scene.children.filter((object) => object.userData.isRack);
      candidates.forEach((rack) => {
        const box = new THREE.Box3().setFromObject(rack);
        if (box.isEmpty()) return;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        let inView = false;
        for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
          const projected = new THREE.Vector3(x, y, z).project(camera);
          if (projected.z < -1 || projected.z > 1) continue;
          inView = true;
          const px = (projected.x + 1) * bounds.width / 2;
          const py = (1 - projected.y) * bounds.height / 2;
          minX = Math.min(minX, px); maxX = Math.max(maxX, px);
          minY = Math.min(minY, py); maxY = Math.max(maxY, py);
        }
        if (inView && maxX >= left && minX <= right && maxY >= top && minY <= bottom &&
            !selectedRackNamesRef.current.has(rack.userData.zone)) {
          updateRackSelection(rack, true);
        }
      });
    };
    const onAreaPointerUp = (event: PointerEvent) => {
      if (!areaDrag || areaDrag.pointerId !== event.pointerId) return;
      selectRacksInArea(event);
      suppressClickAfterArea = areaDrag.moved;
      areaDrag = null;
      selectionBox.style.display = "none";
      controls.enabled = !angleLockedRef.current && !transform.dragging;
      renderer.domElement.style.cursor = "grab";
    };
    const onAreaPointerMove = (event: PointerEvent) => {
      if (!areaDrag || areaDrag.pointerId !== event.pointerId) return;
      if (Math.hypot(event.clientX - areaDrag.startX, event.clientY - areaDrag.startY) >= 5) {
        areaDrag.moved = true;
        selectionBox.style.display = "block";
      }
      if (areaDrag.moved) updateAreaBox(event);
    };
    const onPointerMove = (event: PointerEvent) => {
      onAreaPointerMove(event);
      if (areaDrag?.moved) return;
      const rackUnderPointer = findRack(event);
      if (hoveredRack !== rackUnderPointer) invalidate();
      if (hoveredRack && hoveredRack !== rackUnderPointer) {
        const outline = hoveredRack.getObjectByName("selectionOutline")!;
        outline.visible = selectedRackNamesRef.current.has(hoveredRack.userData.zone);
        ((outline.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(0xf28c28);
      }
      hoveredRack = rackUnderPointer;
      if (hoveredRack && rackHoverStyle.enabled) {
        const outline = hoveredRack.getObjectByName("selectionOutline")!;
        outline.visible = true;
        if (!selectedRackNamesRef.current.has(hoveredRack.userData.zone)) {
          const mesh = outline.children[0] as THREE.Mesh;
          (mesh.material as THREE.MeshBasicMaterial).color.set(rackHoverStyle.color);
        }
      }
      const slot = findSlot(event);
      if (hoveredMesh !== (slot ?? null)) invalidate();
      if (hoveredMesh && hoveredMesh !== slot) restoreMesh(hoveredMesh);
      hoveredMesh = slot ?? null;
      if (!slot) {
        renderer.domElement.style.cursor = rackUnderPointer ? "pointer" : "grab";
        setHoveredLocation(null);
        return;
      }
      const material = slot.material as THREE.MeshStandardMaterial;
      const selected = Boolean(slot.userData.selected);
      const highlighted = selected || Boolean(slot.userData.assignedCode) || Boolean(slot.userData.searchFocused);
      material.color.set(
        slot.userData.searchFocused
          ? slotColors.search
          : highlighted
            ? (selected ? slotColors.selected : slotColors.occupied)
            : slotColors.selected,
      );
      material.opacity = selected ? 0.95 : highlighted ? 0.88 : 0.28;
      material.depthWrite = highlighted && !selected;
      material.emissive.set(selected ? slotColors.selected : highlighted ? 0x5a4300 : 0x102f40).multiplyScalar(selected ? 0.2 : 1);
      renderer.domElement.style.cursor = "pointer";
      setHoveredLocation(slot.userData.locationCode);
    };
    const onPointerLeave = () => {
      invalidate();
      if (hoveredMesh) restoreMesh(hoveredMesh);
      if (hoveredRack) {
        const outline = hoveredRack.getObjectByName("selectionOutline")!;
        outline.visible = selectedRackNamesRef.current.has(hoveredRack.userData.zone);
        ((outline.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(0xf28c28);
      }
      hoveredRack = null;
      hoveredMesh = null;
      renderer.domElement.style.cursor = "grab";
      setHoveredLocation(null);
    };
    const tap = trackCameraTap(renderer.domElement);
    const onClick = (event: PointerEvent) => {
      if (suppressClickAfterArea) { suppressClickAfterArea = false; return; }
      if (showRackEditorRef.current && rackEditorModeRef.current === "modal") return;
      if (!tap.isTap()) return;
      if (event.button !== 0) return;
      if (editModeRef.current) {
        if (transform.dragging) return;
        const toggleSelection = event.shiftKey || multiSelectModeRef.current;
        if (toggleSelection) {
          selectRack(event, true);
          return;
        }
        const slot = findSlot(event);
        if (slot) {
          if (selectRack(event, false, slot.parent, {
            key: slot.userData.slotKey, label: slot.userData.locationCode,
          }) === false) return;
          if (selectedMesh && selectedMesh !== slot) {
            selectedMesh.userData.selected = false;
            restoreMesh(selectedMesh);
          }
          selectedMesh = slot;
          selectedSlotRef.current = { rackName: slot.parent!.userData.zone, slotKey: slot.userData.slotKey };
          highlightSelectedSlot(slot, slotColors.selected);
          const slotKey = slot.userData.slotKey as string;
          setSelectedEditorSlot(slotKey);
          setActiveSceneObjectId(slot.parent?.userData.sceneObjectConfig?.id ?? null);
          const config = slot.parent?.userData.rackConfig as RackConfig | undefined;
          const shelf = config?.shelves.find((entry) => slotKey.startsWith(`${entry.id}:`));
          if (shelf) {
            setSelectedShelfForSlots(shelf.id);
            setSelectedSide(slotKey.startsWith(`${shelf.id}:back:`) ? "back" : "front");
          }
          setSelectedLocation(slot.userData.locationCode);
          setSelectedItemCode(slot.userData.assignedCode ?? null);
          return;
        }
        if (selectRack(event, false) === false) return;
        if (selectedMesh) { selectedMesh.userData.selected = false; restoreMesh(selectedMesh); selectedMesh = null; }
        selectedSlotRef.current = null;
        setAssignment(null);
        return;
      }
      const slot = findSlot(event);
      if (slot) {
        selectRack(event, false, slot.parent);
        if (selectedMesh && selectedMesh !== slot) {
          selectedMesh.userData.selected = false;
          restoreMesh(selectedMesh);
        }
        selectedMesh = slot;
        selectedSlotRef.current = { rackName: slot.parent!.userData.zone, slotKey: slot.userData.slotKey };
        highlightSelectedSlot(slot, slotColors.selected);
        setSelectedLocation(slot.userData.locationCode);
        setAssignment(null);
        setSelectedItemCode(slot.userData.assignedCode ?? null);
        return;
      }
      const rack = findRack(event);
      if (selectedMesh) { selectedMesh.userData.selected = false; restoreMesh(selectedMesh); selectedMesh = null; }
      selectedSlotRef.current = null;
      if (!rack) {
        selectedRackNamesRef.current.clear();
        selectedRackNameRef.current = null;
        setSelectedRackCount(0);
        setSelectedRack(null);
        setSelectedRackConfig(null);
        setSelectedLocation("");
        setAssignment(null);
        setSelectedItemCode(null);
        scene.children.filter((object) => object.userData.isRack || object.userData.sceneObject).forEach((object) => {
          object.getObjectByName("selectionOutline")!.visible = false;
        });
        return;
      }
      selectRack(event, false, rack);
      setSelectedLocation("");
      setAssignment(null);
      setSelectedItemCode(null);
      return;
    };
    const preventPageZoom = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) event.preventDefault();
    };
    renderer.domElement.addEventListener("wheel", preventPageZoom, { capture: true, passive: false });
    renderer.domElement.addEventListener("pointerdown", onAreaPointerDown, true);
    renderer.domElement.addEventListener("pointerup", onAreaPointerUp, true);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);
    renderer.domElement.addEventListener("click", onClick);
    const resize = () => {
      if (!host.clientWidth || !host.clientHeight) return;
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight, false);
      invalidate();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const { invalidate, dispose } = renderOnDemand(host, controls, renderer, scene, camera, fpsRef);
    redraw.current = invalidate;
    transform.addEventListener("change", invalidate);
    renderer.domElement.addEventListener("click", invalidate);
    invalidate();
    return () => {
      cameraViewRef.current = {
        position: camera.position.clone(), target: controls.target.clone(), up: camera.up.clone(),
      };
      redraw.current = null;
      transform.removeEventListener("change", invalidate);
      renderer.domElement.removeEventListener("click", invalidate);
      dispose();
      observer.disconnect();
      tap.dispose();
      controls.dispose();
      transform.detach();
      transform.removeEventListener("objectChange", onRackMove);
      transform.dispose();
      renderer.domElement.removeEventListener("wheel", preventPageZoom, true);
      renderer.domElement.removeEventListener("pointerdown", onAreaPointerDown, true);
      renderer.domElement.removeEventListener("pointerup", onAreaPointerUp, true);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      renderer.domElement.removeEventListener("click", onClick);
      selectionBox.remove();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          materials.forEach((material) => {
            if ("map" in material) material.map?.dispose();
            material.dispose();
          });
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
      updateGridBoundsRef.current = null;
    };
  }, [customRacks, rackOverrides, focusTarget, overviewFocus, selectedWarehouseId, slotColors, selectionOpacity, rackHoverStyle]);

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
    if (object?.userData.sceneObject) {
      const data = object.userData.sceneObjectConfig as WarehouseSceneObject;
      updateSceneObject({ ...data, [field]: value });
      return;
    }
    if (!object?.userData.isRack) return;
    if (field === "rotationY") {
      const nextAngle = (value * Math.PI) / 180;
      object.rotation.y = nextAngle;
    } else {
      const delta = value - object.position[field];
      object.position[field] = value;
      object.parent?.children.forEach((other) => {
        if (other === object || !other.userData.isRack || !selectedRackNamesRef.current.has(other.userData.zone)) return;
        other.position[field] += delta;
        persistRackTransform(other);
      });
    }
    object.updateMatrixWorld(true);
    persistRackTransform(object);
    const config = object.userData.rackConfig as RackConfig;
    setSelectedRackConfig((current) => current ? { ...current, x: config.x, y: config.y, z: config.z, rotationY: config.rotationY } : current);
    if (showRackEditor && rackEditorMode === "inspector") {
      setDraftRack((current) => ({ ...current, x: config.x, y: config.y, z: config.z, rotationY: config.rotationY }));
    }
    gizmoPositionRef.current = object.position.clone();
  };

  const deleteSelectedRacks = async () => {
    const names = [...selectedRackNamesRef.current];
    if (activeSceneObjectId) {
      const deleting = sceneObjects.filter((object) => names.includes(object.name));
      if (!deleting.length) return;
      const label = deleting.length === 1 ? `object “${deleting[0].name}”` : `${deleting.length} selected objects`;
      if (!await confirmDelete({
        title: deleting.length === 1 ? "Delete object?" : "Delete selected objects?",
        message: `Remove ${label} from this warehouse layout?`,
        confirmLabel: deleting.length === 1 ? "Delete object" : `Delete ${deleting.length} objects`,
      })) return;
      recordUndo();
      setSceneObjects((current) => current.filter((object) => !deleting.some((item) => item.id === object.id)));
      setLayoutDirty(true);
      setLayoutSaved(false);
      deleting.forEach((object) => {
        const model = sceneRef.current?.children.find((child) => child.userData.sceneObjectConfig?.id === object.id);
        if (model) { sceneRef.current?.remove(model); disposeWarehouseSceneObject(model); }
      });
      updateGridBoundsRef.current?.();
      selectedRackNamesRef.current.clear();
      selectedRackNameRef.current = null;
      setSelectedRackCount(0);
      setSelectedRack(null);
      setSelectedRackConfig(null);
      setActiveSceneObjectId(null);
      transformRef.current?.detach();
      return;
    }
    if (!names.length || !session?.access_token) return;
    const allRacks = [...customRacks, ...Object.values(rackOverrides)];
    const racks = names
      .map((name) => allRacks.find((rack) => rack.name === name))
      .filter((rack): rack is RackConfig => Boolean(rack));
    if (!racks.length) return;
    const label = racks.length === 1 ? `rack “${racks[0].name}”` : `${racks.length} selected racks`;
    if (!await confirmDelete({
      title: racks.length === 1 ? "Delete rack?" : "Delete selected racks?",
      message: `Delete ${label}? Save the layout to permanently remove ${racks.length === 1 ? "it" : "them"}.`,
      confirmLabel: racks.length === 1 ? "Delete rack" : `Delete ${racks.length} racks`,
    })) return;
    setDeletingRacks(true);
    try {
      setLayoutDirty(true);
      recordUndo();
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
  const toggleEditMode = () => {
    if (!canEditLayout || layoutStatus !== "ready") return;
    setAssignment(null);
    setSelectionPoint(null);
    setObjectEditor(null);
    setEditMode((current) => !current);
  };
  const slotPanel = editMode && !activeSceneObjectId && selectedRackConfig?.shelves
    && assignment?.rack === selectedRackConfig.name ? assignment : null;
  const sceneSlotKey = slotPanel?.key;
  const assignSceneSlot = (sku: string | null) => {
    if (!sceneSlotKey || !selectedRackConfig) return;
    recordUndo();
    const update = (rack: RackConfig) => {
      if (rack.name !== selectedRackConfig.name) return rack;
      const assignments = { ...rack.assignments };
      if (sku) assignments[sceneSlotKey] = sku;
      else delete assignments[sceneSlotKey];
      return { ...rack, assignments };
    };
    setCustomRacks((current) => current.map(update));
    setRackOverrides((current) => Object.fromEntries(Object.entries(current).map(([key, rack]) => [key, update(rack)])));
    setSelectedRackConfig((current) => current ? update(current) : current);
    if (showRackEditor && rackEditorMode === "inspector" && editingRackName === selectedRackConfig.name) setDraftRack(update);
    setSelectedItemCode(sku);
    setLayoutDirty(true);
    setLayoutSaved(false);
  };
  const editor = slotPanel && selectedRackConfig ? (
    <QuickSlotAssignment rack={selectedRackConfig} slotKey={slotPanel.key} slotLabel={slotPanel.label}
      onSelect={(key, label) => {
        setAssignment({ rack: selectedRackConfig.name, key, label });
        setSelectedLocation(label);
        setSelectedItemCode(selectedRackConfig.assignments[key] ?? null);
      }}
      onAssign={assignSceneSlot} onClose={() => setAssignment(null)} />
  ) : showRackEditor ? (
    <RackConfiguration
      compact={compactEditor}
      selectedRackCount={rackEditorMode === "inspector" ? selectedRackCount : 1}
      onOpenPreview={openRackPreview}
      onApproachRack={() => editingRackName && approachObject(editingRackName)}
      mode={rackEditorMode}
      collapsed={!compactEditor && rackEditorMode === "inspector" && rackInspectorCollapsed}
      onCollapsedChange={setRackInspectorCollapsed}
      editingRackName={editingRackName}
      draftRack={draftRack}
      setDraftRack={(updater) => {
        setRackNameError(null);
        setDraftRack(updater);
      }}
      validationError={rackNameError}
      selectedEditorSlot={selectedEditorSlot}
      setSelectedEditorSlot={setSelectedEditorSlot}
      selectedShelfForSlots={selectedShelfForSlots}
      setSelectedShelfForSlots={setSelectedShelfForSlots}
      selectedSide={selectedSide}
      setSelectedSide={setSelectedSide}
      onClose={closeRackEditor}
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
  ) : activeSceneObject && objectEditor ? (
    <SceneObjectConfiguration
      object={activeSceneObject}
      onApproach={() => approachObject(activeSceneObject.name, activeSceneObject.id)}
      assigning={objectEditor === "assign"}
      onChange={updateSceneObject}
      onClose={() => setObjectEditor(null)}
      selectedSlot={selectedEditorSlot}
      onSelectSlot={setSelectedEditorSlot}
    />
  ) : null;
  const objectName = showRackEditor ? draftRack.name || "New rack" : activeSceneObject?.name;
  const assignedCode = selectedEditorSlot
    ? (showRackEditor ? draftRack : activeSceneObject)?.assignments?.[selectedEditorSlot]
    : null;
  const slotPrefix = activeSceneObject?.id + ":stack:";
  const slotLocation = activeSceneObject && selectedEditorSlot?.startsWith(slotPrefix)
    ? `${objectName}-S${Number(selectedEditorSlot.slice(slotPrefix.length)) + 1}`
    : objectName;
  const desktopInspector = !slotPanel && !compactEditor && showRackEditor && rackEditorMode === "inspector";
  const summary = slotPanel
    ? [sceneSlotKey && selectedRackConfig?.assignments[sceneSlotKey], slotPanel.label].filter(Boolean).join(" / ")
    : [assignedCode, slotLocation].filter(Boolean).join(" / ");

  return (
    <div inert={savingLayout} aria-busy={savingLayout} className={`${styles.racksPage} ${overviewFullscreen ? styles.racksPageFullscreen : ""}`}>
      {!overviewFullscreen && <PageHeading eyebrow="LIVE WAREHOUSE MAP" title="Rack overview" description="View and manage warehouse storage layouts." />}
      <section className={styles.viewer}>
        <ROHeader
          layoutStatus={layoutStatus}
          onRetry={() => {
            setRackStorageError(null);
            setRetryCount(count => count + 1);
          }}
          canEditLayout={canEditLayout}
          rackDraftOpen={showRackEditor && rackEditorMode === "modal"}
          editMode={editMode}
          onToggleEdit={toggleEditMode}
          onAddRack={openNewRackEditor}
          onAddObject={addSceneObject}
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
          overviewFullscreen={overviewFullscreen}
          onToggleOverviewFullscreen={() => setOverviewFullscreen((fullscreen) => !fullscreen)}
        />
        <div className={styles.sceneStage}>
        <div className={styles.canvas} ref={hostRef}>
          <RackViewCube view={view} onChange={setView} />
        </div>
        <RackOverviewToolbar fpsRef={fpsRef} editMode={editMode && !(showRackEditor && rackEditorMode === "modal")} selectedRack={Boolean(selectedRack)} undoCount={undoCount} redoCount={redoCount} onUndo={undo} onRedo={redo} transformMode={transformMode} onTransformMode={setTransformMode} onEditRack={openSelectedRackEditor} multiSelectMode={multiSelectMode || (editMode && shiftMultiSelectHeld)} onToggleMultiSelect={() => setMultiSelectMode((active) => !active)} angleLocked={angleLocked} onToggleAngle={() => setAngleLocked((locked) => !locked)} onCopy={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", ctrlKey: true }))} onPaste={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "v", ctrlKey: true }))} copiedRackCount={copiedRackCount} onDelete={deleteSelectedRacks} opacity={selectionOpacity} onOpacityChange={setSelectionOpacity} rackConfig={selectedRackConfig} onRecordUndo={recordUndo} onTransformChange={updateSelectedTransform} />
        {editMode && selectedRack && selectionPoint && !editor && (
          <div className={styles.selectionActions} role="group" aria-label="Selected rack actions"
            style={{ left: `clamp(8px, ${selectionPoint.x}px, 100% - 208px)`, top: `clamp(8px, ${selectionPoint.y}px, 100% - var(--menu-height) - 8px)` }}>
            <strong title={selectedRack}>{selectedRackCount > 1 ? `${selectedRackCount} selected` : selectedRack}</strong>
            <button type="button" onClick={openSelectedRackEditor} disabled={selectedRackCount !== 1}>Edit</button>
            <button type="button" onClick={() => {
              setSelectionPoint(null);
              window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", ctrlKey: true }));
              window.dispatchEvent(new KeyboardEvent("keydown", { key: "v", ctrlKey: true }));
            }}>Duplicate beside</button>
            <button type="button" onClick={() => { setSelectionPoint(null); setTransformMode("translate"); }}>Move</button>
            {(!activeSceneObject || activeSceneObject.kind === "stillage") && (
              <button type="button" disabled={selectedRackCount !== 1} onClick={() => {
                if (activeSceneObject) {
                  setObjectEditor("assign");
                } else {
                  setAssignment({ rack: selectedRack, key: selectionPoint.slot?.key ?? null, label: selectionPoint.slot?.label ?? selectedRack });
                  setSelectionPoint({ ...selectionPoint, slot: undefined });
                }
              }}>Assign item</button>
            )}
            <button type="button" onClick={() => void deleteSelectedRacks()} disabled={deletingRacks}>Delete</button>
          </div>
        )}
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
        {rackStorageError && <OverviewFloatingCard label="Rack storage" value={rackStorageError} variant="error" onClose={() => setRackStorageError(null)} />}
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
                    <button disabled={!redoCount} onClick={redo} title={`Redo (${redoCount}/10)`} aria-label={`Redo (${redoCount} available)`}><Redo2 size={19} /></button>
                    <button className={transformMode === "translate" ? styles.transformModeActive : ""} onClick={() => setTransformMode("translate")} title="Move by coordinates" aria-label="Move rack by coordinates"><Move3d size={19} /></button>
                    <button className={transformMode === "rotate" ? styles.transformModeActive : ""} onClick={() => setTransformMode("rotate")} title="Rotate left or right" aria-label="Rotate rack left or right"><RotateCw size={19} /></button>
                    <button className={multiSelectMode || shiftMultiSelectHeld ? styles.quickToolActive : ""} aria-pressed={multiSelectMode || shiftMultiSelectHeld} onClick={() => setMultiSelectMode((active) => !active)} title="Toggle multi-selection (or hold Shift)" aria-label="Toggle multi-selection"><MousePointer2 size={18} /></button>
                    <button type="button" className={angleLocked ? styles.transformModeActive : ""} onClick={() => setAngleLocked((locked) => !locked)} aria-pressed={angleLocked} aria-label={angleLocked ? "Unlock overview camera angle" : "Lock overview camera angle"} title={angleLocked ? "Unlock overview camera angle" : "Lock current overview angle"}>{angleLocked ? <Lock size={18} /> : <Unlock size={18} />}</button>
                    <button onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", ctrlKey: true }))} title="Copy selected racks" aria-label="Copy selected racks"><Copy size={18} /></button>
                    <button disabled={!copiedRackCount} onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "v", ctrlKey: true }))} title={`Paste copied racks${copiedRackCount ? ` (${copiedRackCount})` : ""}`} aria-label="Paste copied racks"><ClipboardPaste size={18} /></button>
                    <button className={styles.deleteSelectedRacks} disabled={deletingRacks} onClick={deleteSelectedRacks} title={`Delete selected${selectedRackCount > 1 ? ` (${selectedRackCount})` : ""}`} aria-label="Delete selected racks"><Trash2 size={18} /></button>
                  </div>
              </>
            )}
          </div>
        )}
        {editor && (
          <ConfigurationPanel
            key={slotPanel ? `assignment:${slotPanel.rack}` : showRackEditor ? rackEditorMode : activeSceneObject?.id}
            desktopInspector={desktopInspector}
            minimized={desktopInspector && rackInspectorCollapsed}
            summary={summary}
            onClose={slotPanel ? () => setAssignment(null) : showRackEditor ? closeRackEditor : () => setObjectEditor(null)}
          >
            {editor}
          </ConfigurationPanel>
        )}
        {!(editMode && selectionPoint) && !slotPanel && !overviewFocus && !(focusTarget && focusTarget.warehouseId === selectedWarehouseId) && (selectedLocation || hoveredLocation || (selectedRackCount === 1 && selectedRack)) && (
          <OverviewFloatingCard
            label={selectedLocation || selectedRack ? "ITEM CODE" : "Storage location"}
            value={selectedLocation ? (selectedItemCode || "-") : selectedRack ? "-" : (hoveredLocation ?? "")}
            detail={selectedLocation || selectedRack || "Click to select"}
            prominent={Boolean(selectedLocation || selectedRack)}
            onClose={selectedLocation ? () => {
              setSelectedLocation("");
              setSelectedItemCode(null);
            } : undefined}
          />
        )}
        <div className={styles.viewDescription}>{viewDescriptions[view]}</div>
        </div>
      </section>
    </div>
  );
}
