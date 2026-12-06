import * as THREE from "three";
import type { GameCtx } from "../../context";

/** Gentle snowfall in a box that follows her around. */
export function snowfall(ctx: GameCtx, count = 700) {
  const S = 34;
  const H = 18;
  const pos = new Float32Array(count * 3);
  const speed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([(Math.random() - 0.5) * S, Math.random() * H, (Math.random() - 0.5) * S], i * 3);
    speed[i] = 0.5 + Math.random() * 0.5;
  }
  const g = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(pos, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("position", attr);
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const cg = c.getContext("2d")!;
  const grad = cg.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.8)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  cg.fillStyle = grad;
  cg.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.PointsMaterial({ size: 0.11, map: tex, transparent: true, depthWrite: false, color: "#ffffff" });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.userData.dynamic = true;
  ctx.scene.add(pts);
  // Flakes live in world space; any that drift too far from her wrap to the other side.
  const center = ctx.playerPos;
  ctx.updaters.push((dt, t) => {
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      pos[k] += Math.sin(t * 0.6 + i) * 0.25 * dt;
      pos[k + 1] -= speed[i] * dt;
      pos[k + 2] += Math.cos(t * 0.5 + i * 1.3) * 0.2 * dt;
      if (pos[k + 1] < 0) pos[k + 1] += H;
      // Wrap around her as she walks.
      if (pos[k] - center.x > S / 2) pos[k] -= S;
      else if (pos[k] - center.x < -S / 2) pos[k] += S;
      if (pos[k + 2] - center.z > S / 2) pos[k + 2] -= S;
      else if (pos[k + 2] - center.z < -S / 2) pos[k + 2] += S;
    }
    attr.needsUpdate = true;
  });
}
