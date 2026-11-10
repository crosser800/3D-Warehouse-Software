import * as THREE from "three";

export const createSlotSticker = (text: string, slotWidth: number, slotHeight: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 220;
  const context = canvas.getContext("2d");
  if (!context) return new THREE.Mesh();
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#ffd43b";
  context.font = "800 92px Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  const displayed = text.length > 25 ? `${text.slice(0, 23)}…` : text;
  context.fillText(displayed, canvas.width / 2, canvas.height / 2, canvas.width - 24);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const stickerWidth = Math.max(0.18, Math.min(slotWidth * 0.94, slotHeight * 3.4));
  const stickerHeight = Math.max(0.09, Math.min(slotHeight * 0.46, stickerWidth * 0.29));
  const sticker = new THREE.Mesh(
    new THREE.PlaneGeometry(stickerWidth, stickerHeight),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: true,
      polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  sticker.name = "selectedSlotSticker";
  sticker.renderOrder = 25;
  return sticker;
};

export const disposeSlotSticker = (sticker: THREE.Mesh) => {
  sticker.geometry.dispose();
  const material = sticker.material as THREE.MeshBasicMaterial;
  material.map?.dispose();
  material.dispose();
};
