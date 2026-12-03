import * as THREE from "three";

export const createSlotSticker = (text: string, slotWidth: number, slotHeight: number, textColor = "#ffd43b") => {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 220;
  const context = canvas.getContext("2d");
  if (!context) return new THREE.Mesh();
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = textColor;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const displayed = text.length > 32 ? `${text.slice(0, 30)}…` : text;
  const maxTextWidth = canvas.width - 40;
  let fontSize = 92;
  context.font = `800 ${fontSize}px Arial, sans-serif`;
  while (fontSize > 26 && context.measureText(displayed).width > maxTextWidth) {
    fontSize -= 2;
    context.font = `800 ${fontSize}px Arial, sans-serif`;
  }
  if (textColor === "#ffffff") {
    context.strokeStyle = "#17232a";
    context.lineWidth = 8;
    context.strokeText(displayed, canvas.width / 2, canvas.height / 2);
  }
  context.fillText(displayed, canvas.width / 2, canvas.height / 2);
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
