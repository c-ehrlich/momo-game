import * as THREE from "three";

let glow: THREE.CanvasTexture | null = null;

/** A soft round spot, white in the middle, to tint. Drawn once. */
function glowTexture() {
  if (glow) return glow;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "#ffffff");
  r.addColorStop(0.4, "#8f8f8f");
  r.addColorStop(1, "#000000");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return (glow = new THREE.CanvasTexture(c));
}

/** Only adds light (a lantern's glow on the ground): no depth, no outline, alpha left alone. */
export function addsLight() {
  return new THREE.MeshBasicMaterial({
    map: glowTexture(),
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}
