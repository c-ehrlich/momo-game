import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, mat, part, group, SHADOW_ONLY } from "../engine/kit";
import type { GameCtx } from "./context";

// Shopkeepers differ in color, but these six rigid shapes are shared across outfits.
type ShadowShape = "legs" | "apron" | "arm" | "chef" | "cap" | "none";
const shadows = new Map<ShadowShape, THREE.BufferGeometry>();

/** One depth draw for the opaque parts fixed to this joint. Leave child joints and facial details alone. */
function castTogether(joint: THREE.Group, shape: ShadowShape) {
  const parts = joint.children.filter((m): m is THREE.Mesh => m instanceof THREE.Mesh && m.castShadow);
  if (parts.length < 2) return;

  let geometry = shadows.get(shape);
  if (!geometry) {
    const pieces = parts.map((m) => {
      m.updateMatrix();
      const g = new THREE.BufferGeometry();
      const position = m.geometry.attributes.position.clone();
      g.setAttribute("position", position);
      g.applyMatrix4(m.matrix);
      // Rounded boxes are non-indexed. Give them sequential indices to join the other primitives.
      g.setIndex(m.geometry.index ?? Array.from({ length: position.count }, (_, i) => i));
      return g;
    });
    geometry = mergeGeometries(pieces);
    shadows.set(shape, geometry);
  }
  const caster = new THREE.Mesh(geometry, parts[0].material);
  caster.layers.set(SHADOW_ONLY);
  caster.matrixAutoUpdate = false;
  caster.castShadow = true;
  joint.add(caster);
  for (const m of parts) m.castShadow = false;
}

/**
 * Stationary people behind counters (bakers, vendors). They stay put: walking people come later.
 * They bob, blink and wave when she comes close.
 */
export function shopkeeper(
  ctx: GameCtx,
  x: number,
  y: number,
  z: number,
  rot: number,
  o: {
    skin?: string;
    hair?: string;
    shirt?: string;
    apron?: string;
    hat?: "chef" | "cap" | "none";
    hatColor?: string;
  } = {},
) {
  const root = group(ctx.scene, x, y, z, rot);
  root.userData.dynamic = true;
  const skin = mat(o.skin ?? "#f2c6a6", { rough: 0.7 });
  const shirt = mat(o.shirt ?? "#ffffff");
  const hipHeight = 0.51;
  const trousers = mat("#394457");
  const shoes = mat("#353238");
  for (const side of [-1, 1]) {
    part(root, geo.cyl(0.096, 0.085, hipHeight, 12), trousers, side * 0.12, 0.31, 0);
    part(root, geo.rbox(0.19, 0.12, 0.28, 0.04), shoes, side * 0.12, 0.06, 0.035);
  }
  const body = group(root, 0, hipHeight, 0);
  part(body, geo.cyl(0.2, 0.28, 0.7, 16), shirt, 0, 0.35, 0);
  if (o.apron !== undefined || o.hat === "chef")
    part(body, geo.cyl(0.205, 0.285, 0.5, 16), mat(o.apron ?? "#f6efe4"), 0, 0.27, 0.012, { sx: 1.02, sz: 1.02 });
  const head = group(body, 0, 0.92, 0);
  part(head, geo.sphere(0.24, 18, 14), skin);
  part(head, geo.sphere(0.25, 18, 12), mat(o.hair ?? "#3b2a24", { rough: 0.6 }), 0, 0.05, -0.04, {
    sy: 0.85,
    sz: 0.95,
  });
  const eyes = [1, -1].map((s) =>
    part(head, geo.sphere(0.025, 8, 6), mat("#2b1d1b", { rough: 0.3 }), s * 0.08, 0.02, 0.22, {
      sy: 1.3,
      shadow: false,
    }),
  );
  for (const s of [1, -1])
    part(head, geo.sphere(0.035, 8, 6), mat("#ff9fae", { rough: 0.9 }), s * 0.14, -0.05, 0.19, {
      sz: 0.4,
      shadow: false,
    });
  part(head, geo.torus(0.045, 0.012, Math.PI), mat("#7a3b3b"), 0, -0.07, 0.225, { rz: Math.PI, shadow: false });
  if (o.hat === "chef") {
    part(head, geo.cyl(0.2, 0.2, 0.16, 16), mat("#ffffff"), 0, 0.24, 0);
    part(head, geo.sphere(0.24, 14, 10), mat("#ffffff"), 0, 0.38, 0, { sy: 0.7 });
  } else if (o.hat === "cap") {
    part(head, geo.sphere(0.255, 16, 10), mat(o.hatColor ?? "#e0526b"), 0, 0.08, 0, { sy: 0.6 });
    part(head, geo.rbox(0.3, 0.03, 0.18, 0.01), mat(o.hatColor ?? "#e0526b"), 0, 0.1, 0.24);
  }
  const arms = [1, -1].map((s) => {
    const a = group(body, s * 0.24, 0.62, 0);
    part(a, geo.capsule(0.06, 0.3), shirt, 0, -0.2, 0);
    part(a, geo.sphere(0.065, 10, 8), skin, 0, -0.42, 0);
    a.rotation.z = s * 0.15;
    return a;
  });

  castTogether(root, "legs");
  castTogether(body, "apron");
  castTogether(head, o.hat ?? "none");
  for (const arm of arms) castTogether(arm, "arm");

  let wave = 0;
  let blink = 2;
  const near = new THREE.Vector3();
  ctx.updaters.push((dt, t) => {
    body.position.y = hipHeight + Math.sin(t * 2) * 0.012;
    head.rotation.z = Math.sin(t * 0.9) * 0.06;
    root.getWorldPosition(near);
    const d = Math.hypot(ctx.playerPos.x - near.x, ctx.playerPos.z - near.z);
    wave = Math.max(0, wave - dt);
    if (d < 3.5 && wave === 0 && Math.random() < dt * 0.5) wave = 1.6;
    arms[1].rotation.z = -0.15 - (wave > 0 ? 2.3 + Math.sin(t * 12) * 0.35 : 0);
    blink -= dt;
    for (const e of eyes) e.scale.y = blink < 0.12 ? 0.15 : 1.3;
    if (blink < 0) blink = 2 + Math.random() * 3;
  });
  return {
    root,
    /** Wave right now (when handing something over). */
    wave: () => (wave = 1.6),
  };
}

/**
 * The card of a picture speech bubble on a W×H canvas: a rounded box over the top H - 56 pixels
 * with a tail down to the bottom middle, outlined as one shape so the tail joins the box cleanly.
 */
export function drawBubble(g: CanvasRenderingContext2D, W: number, H: number) {
  const x0 = 14,
    y0 = 14,
    x1 = W - 14,
    y1 = H - 56;
  const r = 60;
  const tail = 30;
  const cx = W / 2;
  g.beginPath();
  g.moveTo(x0 + r, y0);
  g.arcTo(x1, y0, x1, y1, r);
  g.arcTo(x1, y1, x0, y1, r);
  g.lineTo(cx + tail, y1);
  g.lineTo(cx, H - 16);
  g.lineTo(cx - tail, y1);
  g.arcTo(x0, y1, x0, y0, r);
  g.arcTo(x0, y0, x1, y0, r);
  g.closePath();
  g.fillStyle = "#fffaf0";
  g.fill();
  g.strokeStyle = "#4a3b36";
  g.lineWidth = 10;
  g.lineJoin = "round";
  g.stroke();
}

/**
 * A floating picture speech bubble: `[ 🥐 ]` for what someone offers, or `[ A ] → [ B ]` for a trade.
 * A sprite, so it always faces the camera; it bobs gently. It writes depth (alpha-tested, so the
 * clear corners don't) so the ink-outline pass sees a flat card instead of the edges behind it.
 */
export function pictureBubble(ctx: GameCtx, x: number, y: number, z: number, items: string[]) {
  const W = items.length > 1 ? 512 : 256;
  const H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  drawBubble(g, W, H);
  g.font = `120px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const cy = (H - 56) / 2 + 10;
  if (items.length > 1) {
    g.fillText(items[0], W * 0.24, cy);
    g.fillStyle = "#4a3b36";
    g.font = `900 90px "Zen Maru Gothic", sans-serif`;
    g.fillText("→", W / 2, cy);
    g.font = `120px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    g.fillText(items[1], W * 0.76, cy);
  } else g.fillText(items[0], W / 2, cy);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, alphaTest: 0.5 }));
  const s = 0.75;
  sprite.scale.set((s * W) / H, s, 1);
  sprite.position.set(x, y, z);
  sprite.userData.dynamic = true;
  ctx.scene.add(sprite);
  ctx.updaters.push((_dt, t) => {
    sprite.position.y = y + Math.sin(t * 2.2) * 0.06;
  });
  return sprite;
}
