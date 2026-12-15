import * as THREE from "three";

export type GridBounds = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

/**
 * Builds a 1m-spaced Three.js floor grid geometry for the given world bounds.
 */
export const makeGridGeometry = ({ minX, maxX, minZ, maxZ }: GridBounds) => {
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
