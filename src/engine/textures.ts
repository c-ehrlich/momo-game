import * as THREE from "three";

/** Small procedural canvas textures. Tiled in world units: 1 texture repeat = 1 meter unless noted. */

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = true) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

let roofTex: THREE.Texture | null = null;
/** Japanese kawara roof tiles: ribs running down the slope, faint courses across. One repeat = 1 m. */
export function roofTiles() {
  return (roofTex ??= canvasTex(128, (g, s) => {
    g.fillStyle = "#6f7784";
    g.fillRect(0, 0, s, s);
    const ribs = 4;
    for (let i = 0; i < ribs; i++) {
      const x0 = (i / ribs) * s;
      const w = s / ribs;
      const grad = g.createLinearGradient(x0, 0, x0 + w, 0);
      grad.addColorStop(0, "#545b67");
      grad.addColorStop(0.35, "#8a93a1");
      grad.addColorStop(0.6, "#7a828f");
      grad.addColorStop(1, "#4d535e");
      g.fillStyle = grad;
      g.fillRect(x0, 0, w, s);
    }
    g.fillStyle = "rgba(40,44,52,0.45)";
    for (let k = 0; k < 4; k++) g.fillRect(0, (k / 4) * s, s, 3);
  }));
}

let blockTex: THREE.Texture | null = null;
/** Concrete block wall (ブロック塀): 0.4 × 0.2 m blocks. One repeat = 0.8 × 0.8 m. */
export function concreteBlocks() {
  return (blockTex ??= canvasTex(128, (g, s) => {
    g.fillStyle = "#c9c6bf";
    g.fillRect(0, 0, s, s);
    // Speckle.
    for (let i = 0; i < 500; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.12)" : "rgba(60,60,60,0.08)";
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    g.fillStyle = "#a8a49c";
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      const y = (r / rows) * s;
      g.fillRect(0, y, s, 2);
      const off = r % 2 === 0 ? 0 : s / 4;
      for (let k = 0; k < 2; k++) g.fillRect(off + (k * s) / 2, y, 2, s / rows);
    }
  }));
}

let stripeTex: THREE.Texture | null = null;
/** Diagonal yellow/black hazard stripes (pole guards, crossing barriers). */
export function hazardStripes() {
  return (stripeTex ??= canvasTex(64, (g, s) => {
    g.fillStyle = "#f2c230";
    g.fillRect(0, 0, s, s);
    g.fillStyle = "#26232a";
    for (let i = -2; i < 4; i++) {
      g.beginPath();
      g.moveTo(i * (s / 2), 0);
      g.lineTo(i * (s / 2) + s / 4, 0);
      g.lineTo(i * (s / 2) + s / 4 + s, s);
      g.lineTo(i * (s / 2) + s, s);
      g.closePath();
      g.fill();
    }
  }));
}

/** Rescale a BoxGeometry's UVs so textures tile in world units (`unit` meters per repeat). */
export function worldUVBox(w: number, h: number, d: number, unit = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // Face order: +x, -x, +y, -y, +z, -z (4 vertices each).
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / unit, (uv.getY(i) * dims[f][1]) / unit);
    }
  }
  return g;
}
