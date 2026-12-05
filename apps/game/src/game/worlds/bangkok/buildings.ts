import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, glows, mat, part, group, m4 } from "../../../engine/kit";
import type { GameCtx, GiftInfo } from "../../context";
import { stampPodium } from "../../props";
import { DECK_TOP, PLAT, SHOP_BACK, SHOP_FRONT, STAIRS, STORE, TRACK_Z, HALL, TEMPLE, type WallSpot } from "./layout";
import { SIGN_BTS, SIGN_STORE, bougainvillea, pottedPlant, signPlane } from "./props";
import { t } from "../../../i18n";

const glass = () => glows(mat("#9fb4c2", { rough: 0.25, emissive: "#ffd98f", emissiveIntensity: 0.04 }), 1.5);
const TRIM = "#f6f2ea";

let shutterMatCache: THREE.MeshStandardMaterial | null = null;
function shutterMat() {
  if (shutterMatCache) return shutterMatCache;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b9bec4";
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    g.fillStyle = "#9097a0";
    g.fillRect(0, y, 64, 2);
    g.fillStyle = "#d3d8dd";
    g.fillRect(0, y + 3, 64, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  shutterMatCache = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
  return shutterMatCache;
}

const WALLS = ["#f4d58d", "#9fd6c2", "#f7a9a0", "#a8c8f0", "#f6f2ea", "#e8b86a", "#c9e39a", "#f6c1d9"];
const AWNINGS = ["#e8423c", "#2f6fd6", "#2fa86a", "#ff8a3c", "#7a3fc4"];
const GOODS = ["#ffd23f", "#e8423c", "#2f6fd6", "#3fbf6a", "#ff8fb8", "#ffffff", "#f08a2c"];

/**
 * A Thai shophouse (ตึกแถว): shop on the ground floor (open with goods, or shuttered), a signboard,
 * windows with grilles, sometimes a balcony with plants, AC units and a blue water tank.
 * Front faces +z at SHOP_FRONT.
 */
export function shophouse(
  ctx: GameCtx,
  x0: number,
  w: number,
  floors: number,
  sign: number,
  kind: "open" | "shutter" | "half",
  rnd: () => number,
  geckos: WallSpot[],
  drops: THREE.Vector3[],
) {
  const s = ctx.scene;
  const D = SHOP_FRONT - SHOP_BACK;
  const cz = (SHOP_FRONT + SHOP_BACK) / 2;
  const cx = x0 + w / 2;
  const F = 3.1;
  const H = floors * F + 0.3;
  const fz = SHOP_FRONT;
  const wall = mat(WALLS[Math.floor(rnd() * WALLS.length)]);
  const trim = mat(TRIM);
  part(s, geo.box(w - 0.04, H, D), wall, cx, H / 2, cz);
  for (const px of [x0 + 0.12, x0 + w - 0.12]) part(s, geo.box(0.24, H, 0.18), trim, px, H / 2, fz + 0.09);
  for (let k = 1; k < floors; k++) part(s, geo.box(w, 0.16, 0.24), trim, cx, k * F, fz + 0.1);
  part(s, geo.box(w, 0.6, 0.26), wall, cx, H + 0.3, fz - 0.05);
  part(s, geo.box(w + 0.05, 0.1, 0.36), trim, cx, H + 0.62, fz - 0.05);

  // Ground floor shop.
  const dark = mat("#3b302c");
  const ow = w - 0.7;
  part(s, geo.box(ow, 2.55, 0.06), dark, cx, 1.3, fz + 0.02, { shadow: false });
  if (kind !== "shutter") {
    part(
      s,
      geo.box(ow - 0.1, 0.08, 0.06),
      glows(mat("#fff2cc", { emissive: "#ffe0a0", emissiveIntensity: 0.6 }), 2.5),
      cx,
      2.5,
      fz + 0.06,
      { shadow: false },
    );
    for (const y of [0.5, 1.1, 1.7]) {
      if (kind === "half" && y > 1.5) continue;
      for (let i = 0; i < 5; i++)
        part(
          s,
          geo.box(0.32, 0.36, 0.22),
          mat(GOODS[Math.floor(rnd() * GOODS.length)]),
          cx - ow / 2 + 0.35 + (i * (ow - 0.7)) / 4,
          y,
          fz + 0.14,
          { shadow: false },
        );
    }
  }
  if (kind === "shutter") part(s, geo.box(ow, 2.55, 0.08), shutterMat(), cx, 1.3, fz + 0.06);
  if (kind === "half") part(s, geo.box(ow, 0.9, 0.08), shutterMat(), cx, 2.15, fz + 0.06);
  if (rnd() < 0.65)
    part(s, geo.box(w - 0.2, 0.06, 1.15), mat(AWNINGS[Math.floor(rnd() * AWNINGS.length)]), cx, 2.9, fz + 0.52, {
      rx: 0.28,
    });
  // Signboard.
  part(s, geo.box(w - 0.4, 0.78, 0.1), trim, cx, 3.62, fz + 0.06);
  const sp = signPlane(sign, w - 0.55, 0.66);
  sp.position.set(cx, 3.62, fz + 0.12);
  s.add(sp);

  // Upper floors: windows with grilles, AC units, a balcony on top.
  const frame = mat("#f6f2ea");
  const grille = mat("#5a6068");
  for (let k = 1; k < floors; k++) {
    for (const sx of [-1, 1]) {
      const wx = cx + sx * w * 0.22;
      const wy = k * F + 1.75;
      part(s, geo.box(1.1, 1.45, 0.08), frame, wx, wy, fz + 0.04);
      part(s, geo.box(0.92, 1.25, 0.1), glass(), wx, wy, fz + 0.05, { shadow: false });
      if ((k + sx + Math.floor(x0)) % 3 === 0)
        for (let i = -1; i <= 1; i++)
          part(s, geo.box(0.03, 1.25, 0.03), grille, wx + i * 0.3, wy, fz + 0.12, { shadow: false });
      if (rnd() < 0.3) {
        part(s, geo.box(0.75, 0.5, 0.36), mat("#f6f2ea"), wx + sx * 0.95, k * F + 0.75, fz + 0.18);
        part(s, geo.cyl(0.17, 0.17, 0.02, 12), grille, wx + sx * 0.95, k * F + 0.75, fz + 0.37, {
          rx: Math.PI / 2,
          shadow: false,
        });
      }
    }
    if (k === floors - 1 && floors > 2 && rnd() < 0.6) {
      const by = k * F + 0.06;
      part(s, geo.box(w - 0.4, 0.12, 0.9), trim, cx, by, fz + 0.45);
      part(s, geo.box(w - 0.4, 0.75, 0.05), mat("#8e98a3"), cx, by + 0.42, fz + 0.88);
      pottedPlant(ctx, cx - w * 0.3, fz + 0.5, rnd, by + 0.06, "bush");
      if (rnd() < 0.6) bougainvillea(ctx, cx + w * 0.2, by + 0.6, fz + 0.95, 1.6, rnd);
    }
  }
  if (rnd() < 0.45)
    part(
      s,
      geo.cyl(0.45, 0.45, 1.0, 12),
      mat("#3f8fd6", { rough: 0.4 }),
      cx + (rnd() - 0.5) * w * 0.5,
      H + 0.5,
      cz - 1.5,
    );
  ctx.physics.box(cx, H / 2, cz, w / 2, H / 2, D / 2);
  ctx.blocked.push({ x0, x1: x0 + w, z0: SHOP_BACK - 0.2, z1: fz + 0.6 });
  geckos.push({ x: cx + (rnd() - 0.5) * w * 0.5, y: F + 1.4 + rnd() * 1.4, z: fz + 0.12 });
  drops.push(new THREE.Vector3(cx + (rnd() - 0.5) * 1.5, 5.4 + rnd() * 0.8, fz + 0.12));
}

/** Thai roof profile: concave slopes that flare at the eaves, extruded along z. */
const roofCache = new Map<string, THREE.BufferGeometry>();
function thaiRoof(w: number, len: number, h: number) {
  const key = `${w},${len},${h}`;
  let g = roofCache.get(key);
  if (g) return g;
  const s = new THREE.Shape();
  const N = 6;
  s.moveTo(-w / 2 - 0.3, 0.22);
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    s.lineTo(-w / 2 + (t * w) / 2, h * Math.pow(t, 1.6));
  }
  for (let i = N - 1; i >= 0; i--) {
    const t = i / N;
    s.lineTo(w / 2 - (t * w) / 2, h * Math.pow(t, 1.6));
  }
  s.lineTo(w / 2 + 0.3, 0.22);
  s.lineTo(w / 2 - 0.2, -0.05);
  s.lineTo(-w / 2 + 0.2, -0.05);
  s.closePath();
  g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  roofCache.set(key, g);
  return g;
}

function gableFace(w: number, h: number) {
  const s = new THREE.Shape();
  const N = 6;
  s.moveTo(-w / 2, 0);
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    s.lineTo(-w / 2 + (t * w) / 2, h * Math.pow(t, 1.6));
  }
  for (let i = N - 1; i >= 0; i--) {
    const t = i / N;
    s.lineTo(w / 2 - (t * w) / 2, h * Math.pow(t, 1.6));
  }
  return new THREE.ShapeGeometry(s);
}

/** One roof tier: orange tiles over a green border, a gold gable, chofa finials and eave hooks. */
function roofTier(parent: THREE.Object3D, w: number, len: number, h: number, y: number) {
  const orange = mat("#e8742a");
  const green = mat("#2f9a5a", { rough: 0.5 });
  const gold = mat("#f2c23a");
  part(parent, thaiRoof(w + 0.35, len + 0.3, h), green, 0, y - 0.14, 0);
  part(parent, thaiRoof(w, len, h), orange, 0, y, 0);
  for (const sz of [1, -1]) {
    const face = new THREE.Mesh(gableFace(w * 0.72, h * 0.72), mat("#b8322a"));
    face.position.set(0, y + 0.15, sz * (len / 2 + 0.02));
    if (sz < 0) face.rotation.y = Math.PI;
    parent.add(face);
    const inner = new THREE.Mesh(gableFace(w * 0.5, h * 0.5), gold);
    inner.position.set(0, y + 0.3, sz * (len / 2 + 0.04));
    if (sz < 0) inner.rotation.y = Math.PI;
    parent.add(inner);
    // Gold edge boards along the slopes, a chofa on top and hooks at the eaves.
    const ang = Math.atan2(h, w / 2) * 0.9;
    const L = Math.hypot(h, w / 2);
    for (const sx of [1, -1]) {
      part(parent, geo.box(L, 0.14, 0.12), gold, (sx * w) / 4, y + h / 2 + 0.05, sz * (len / 2 + 0.08), {
        rz: -sx * ang,
      });
      part(parent, geo.cone(0.09, 0.6, 6), gold, sx * (w / 2 + 0.25), y + 0.5, sz * (len / 2 + 0.08), { rz: sx * 0.5 });
    }
    part(parent, geo.cone(0.13, 1.1, 6), gold, 0, y + h + 0.45, sz * (len / 2 + 0.1), { rx: -sz * 0.45 });
    part(parent, geo.sphere(0.14, 8, 6), gold, 0, y + h + 0.05, sz * (len / 2 + 0.1));
  }
}

/** Temple courtyard: white walls with a gate toward the soi, the ordination hall with its tiered roof, a golden chedi, elephants and bells. */
export function temple(ctx: GameCtx, rnd: () => number, geckos: WallSpot[], elephantGift: THREE.Vector3) {
  const s = ctx.scene;
  const { x0, x1, z0, z1 } = TEMPLE;
  const white = mat("#f6f2ea");
  const gold = mat("#f2c23a");
  // Walls (gate on the south side at x in [-5.5, -2.5]).
  const wallSeg = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az);
    const alongX = Math.abs(bz - az) < 0.01;
    part(s, geo.box(alongX ? L : 0.4, 2.2, alongX ? 0.4 : L), white, (ax + bx) / 2, 1.1, (az + bz) / 2);
    part(
      s,
      geo.box(alongX ? L + 0.1 : 0.55, 0.15, alongX ? 0.55 : L + 0.1),
      mat("#e8742a"),
      (ax + bx) / 2,
      2.27,
      (az + bz) / 2,
    );
    ctx.physics.box((ax + bx) / 2, 1.1, (az + bz) / 2, alongX ? L / 2 : 0.2, 1.1, alongX ? 0.2 : L / 2);
    ctx.blocked.push({
      x0: Math.min(ax, bx) - 0.4,
      x1: Math.max(ax, bx) + 0.4,
      z0: Math.min(az, bz) - 0.4,
      z1: Math.max(az, bz) + 0.4,
    });
  };
  wallSeg(x0, z1, -5.6, z1);
  wallSeg(-2.4, z1, x1, z1);
  wallSeg(x0, z0, x1, z0);
  wallSeg(x0, z0, x0, z1);
  wallSeg(x1, z0, x1, z1);
  for (const gx of [-5.8, -2.2]) {
    part(s, geo.box(0.7, 3.4, 0.7), white, gx, 1.7, z1);
    part(s, geo.cone(0.45, 1.2, 4), gold, gx, 3.95, z1, { ry: Math.PI / 4 });
    ctx.physics.box(gx, 1.7, z1, 0.35, 1.7, 0.35);
  }
  part(s, geo.box(4.3, 0.35, 0.5), mat("#b8322a"), -4, 3.4, z1);
  // Courtyard paving.
  part(s, geo.box(x1 - x0 - 0.4, 0.03, z1 - z0 - 0.4), mat("#e9dfcc"), (x0 + x1) / 2, 0.015, (z0 + z1) / 2, {
    shadow: false,
  });

  // Ordination hall on a plinth, steps up from the south.
  const hall = group(s, HALL.x, 0, HALL.z);
  const PL = 1.2;
  part(hall, geo.box(HALL.w + 2.4, PL, HALL.d + 2.6), white, 0, PL / 2, 0);
  part(hall, geo.box(HALL.w + 2.6, 0.12, HALL.d + 2.8), mat("#e8742a"), 0, PL, 0);
  ctx.physics.box(HALL.x, PL / 2, HALL.z, (HALL.w + 2.4) / 2, PL / 2, (HALL.d + 2.6) / 2);
  for (let k = 0; k < 4; k++) {
    const top = (k + 1) * (PL / 5);
    const z = HALL.z + (HALL.d + 2.6) / 2 + (4 - k - 0.5) * 0.38;
    part(s, geo.box(3.2, top, 0.4), white, HALL.x, top / 2, z);
    ctx.physics.box(HALL.x, top / 2, z, 1.6, top / 2, 0.2);
  }
  const WH = 4.0;
  part(hall, geo.box(HALL.w, WH, HALL.d), white, 0, PL + WH / 2, 0);
  ctx.physics.box(HALL.x, PL + WH / 2, HALL.z, HALL.w / 2, WH / 2, HALL.d / 2);
  const red = mat("#b8322a");
  // Doors and shuttered windows with gold frames.
  for (const dx of [-0.7, 0.7]) part(hall, geo.box(1.2, 2.6, 0.08), red, dx, PL + 1.3, HALL.d / 2 + 0.04);
  part(hall, geo.box(2.9, 3.0, 0.06), gold, 0, PL + 1.45, HALL.d / 2 + 0.01);
  for (let i = 0; i < 4; i++) {
    const wz = -HALL.d / 2 + 1.4 + i * 2.4;
    for (const sx of [1, -1]) {
      part(hall, geo.box(0.08, 1.4, 0.9), red, sx * (HALL.w / 2 + 0.04), PL + 2.1, wz);
      part(hall, geo.box(0.06, 1.6, 1.1), gold, sx * (HALL.w / 2 + 0.01), PL + 2.1, wz);
    }
  }
  // Columns along the sides.
  for (let i = 0; i < 6; i++) {
    const cz = -HALL.d / 2 - 0.6 + i * ((HALL.d + 1.2) / 5);
    for (const sx of [1, -1]) {
      part(hall, geo.cyl(0.18, 0.2, WH + 0.6, 10), white, sx * (HALL.w / 2 + 0.75), PL + (WH + 0.6) / 2, cz);
      part(hall, geo.cone(0.26, 0.4, 8), gold, sx * (HALL.w / 2 + 0.75), PL + WH + 0.5, cz, { rx: Math.PI });
    }
  }
  const base = PL + WH;
  roofTier(hall, 10.5, 12.2, 4.2, base);
  roofTier(hall, 8.4, 9, 4.6, base + 0.42);
  roofTier(hall, 6.4, 6, 5.2, base + 0.97);
  ctx.blocked.push({ x0: HALL.x - 7, x1: HALL.x + 7, z0: HALL.z - 7.5, z1: HALL.z + 9 });

  // Golden chedi.
  const cx = 4.5;
  const cz = -25.5;
  const ch = group(s, cx, 0, cz);
  part(ch, geo.box(5.4, 1.0, 5.4), white, 0, 0.5, 0);
  part(ch, geo.box(4.4, 0.8, 4.4), white, 0, 1.4, 0);
  part(ch, geo.cyl(1.9, 2.1, 0.6, 20), gold, 0, 2.1, 0);
  part(ch, geo.cyl(1.6, 1.8, 0.5, 20), gold, 0, 2.65, 0);
  part(ch, geo.sphere(1.8, 22, 14), gold, 0, 3.5, 0, { sy: 1.25 });
  part(ch, geo.box(1.2, 0.6, 1.2), gold, 0, 5.85, 0);
  for (let i = 0; i < 6; i++)
    part(ch, geo.torus(0.55 - i * 0.07, 0.12, Math.PI * 2), gold, 0, 6.3 + i * 0.32, 0, { rx: Math.PI / 2 });
  part(ch, geo.cone(0.3, 5.5, 10), gold, 0, 11, 0);
  part(ch, geo.sphere(0.18, 8, 6), gold, 0, 13.8, 0);
  ctx.physics.box(cx, 0.9, cz, 2.7, 0.9, 2.7);
  ctx.physics.cylinder(cx, 3.5, cz, 2.6, 1.9);
  ctx.blocked.push({ x0: cx - 3.2, x1: cx + 3.2, z0: cz - 3.2, z1: cz + 3.2 });

  // Elephants guarding the steps.
  for (const sx of [-1, 1]) elephant(ctx, HALL.x + sx * 2.6, HALL.z + 8.3, sx > 0 ? -0.4 : 0.4);
  elephant(ctx, -12.2, -20.2, 0.6, 0.8);
  elephantGift.set(-11.2, 0, -21.6);

  // A row of little bells to ring.
  bellRow(ctx, 7.6, -22, rnd);
  // Lamps in the courtyard.
  for (const [lx, lz] of [
    [-12, -18.5],
    [3.5, -18.5],
    [-12, -29.5],
    [6, -29.5],
  ]) {
    const g = group(s, lx, 0, lz);
    part(g, geo.cyl(0.08, 0.12, 2.0, 8), white, 0, 1.0, 0);
    part(
      g,
      geo.rbox(0.36, 0.42, 0.36, 0.06),
      glows(mat("#fff3d0", { emissive: "#ffcf80", emissiveIntensity: 0.3 }), 3),
      0,
      2.2,
      0,
    );
    part(g, geo.cone(0.32, 0.35, 4), mat("#e8742a"), 0, 2.58, 0, { ry: Math.PI / 4 });
    ctx.physics.cylinder(lx, 1.2, lz, 1.2, 0.15);
  }
  for (let i = 0; i < 3; i++)
    geckos.push({ x: HALL.x - 2.5 + i * 2.5, y: PL + 3.2 + rnd() * 0.4, z: HALL.z + HALL.d / 2 + 0.06 });
}

function elephant(ctx: GameCtx, x: number, z: number, rot: number, s = 1) {
  const g = group(ctx.scene, x, 0, z, rot);
  g.scale.setScalar(s);
  const grey = mat("#a7a3a8");
  part(g, geo.box(1.1, 0.5, 1.4), mat("#f6f2ea"), 0, 0.25, 0);
  part(g, geo.sphere(0.5, 16, 12), grey, 0, 1.15, -0.1, { sx: 0.95, sz: 1.3 });
  for (const [lx, lz] of [
    [0.28, 0.35],
    [-0.28, 0.35],
    [0.28, -0.5],
    [-0.28, -0.5],
  ])
    part(g, geo.cyl(0.13, 0.14, 0.6, 10), grey, lx, 0.75, lz);
  part(g, geo.sphere(0.36, 14, 10), grey, 0, 1.45, 0.6);
  for (const sx of [1, -1]) {
    part(g, geo.sphere(0.32, 12, 8), mat("#c9a3a8", { rough: 0.8 }), sx * 0.34, 1.45, 0.48, {
      sx: 0.25,
      sy: 1.0,
      sz: 0.9,
      ry: sx * 0.3,
    });
    part(g, geo.sphere(0.04, 6, 4), mat("#2b1d1b"), sx * 0.17, 1.55, 0.9, { shadow: false });
  }
  part(g, geo.cyl(0.08, 0.13, 0.75, 8), grey, 0, 1.12, 0.95, { rx: 0.35 });
  part(g, geo.torus(0.12, 0.06, Math.PI), grey, 0, 0.77, 1.1, { ry: Math.PI / 2 });
  part(g, geo.box(0.9, 0.06, 0.9), mat("#e8423c"), 0, 1.6, -0.15);
  ctx.physics.box(x, 0.8 * s, z, 0.6 * s, 0.8 * s, 0.8 * s, rot);
}

function bellRow(ctx: GameCtx, x: number, z: number, rnd: () => number) {
  const g = group(ctx.scene, x, 0, z, -Math.PI / 2);
  const red = mat("#b8322a");
  for (const sx of [-2, 2]) part(g, geo.box(0.16, 2.6, 0.16), red, sx, 1.3, 0);
  part(g, geo.box(4.4, 0.16, 0.2), red, 0, 2.55, 0);
  part(g, geo.box(4.8, 0.08, 0.6), mat("#e8742a"), 0, 2.7, 0);
  const pivots: THREE.Group[] = [];
  const brass = mat("#f2c23a");
  const bellGeo = mergeGeometries(
    [
      new THREE.CylinderGeometry(0.012, 0.012, 0.4, 4).translate(0, -0.2, 0),
      new THREE.ConeGeometry(0.14, 0.25, 12).translate(0, -0.48, 0),
      new THREE.SphereGeometry(0.035, 6, 4).translate(0, -0.62, 0),
    ].map((x) => x.toNonIndexed()),
  )!;
  for (let i = 0; i < 6; i++) {
    const p = group(g, -1.6 + i * 0.64, 2.45, 0);
    p.userData.dynamic = true;
    p.add(new THREE.Mesh(bellGeo, brass));
    pivots.push(p);
  }
  ctx.physics.box(x, 1.3, z - 2, 0.1, 1.3, 0.1);
  ctx.physics.box(x, 1.3, z + 2, 0.1, 1.3, 0.1);
  const swing = pivots.map(() => ({ a: 0, v: 0 }));
  ctx.updaters.push((dt) => {
    swing.forEach((s, i) => {
      s.v += (-s.a * 35 - s.v * 1.4) * dt;
      s.a += s.v * dt;
      pivots[i].rotation.x = s.a;
    });
  });
  const at = new THREE.Vector3(x - 0.9, 0, z);
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: 2.0,
    icon: "🔔",
    label: t("act.ring"),
    enabled: () => true,
    act: () => {
      swing.forEach((s, i) => setTimeout(() => (s.v += 3 + rnd()), i * 90));
      [0, 1, 2].forEach((k) => setTimeout(() => ctx.sfx.bell(), k * 260));
      for (let i = 0; i < 10; i++)
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(x, 2.1, z + (Math.random() - 0.5) * 3.5),
          new THREE.Vector3((Math.random() - 0.5) * 1.5, 1 + Math.random(), (Math.random() - 0.5) * 1.5),
          {
            life: 0.9,
            size: 0.08,
            drag: 2,
            color: "#ffe680",
          },
        );
    },
  });
}

/**
 * A glowing 24-hour convenience store with sliding doors (ding-dong!), shelves, a drinks fridge and
 * a counter that hands out a snack. Front faces north (−z), toward the road.
 */
export function convenienceStore(ctx: GameCtx, gift: GiftInfo, geckos: WallSpot[]) {
  const s = ctx.scene;
  const { x0, x1, z0, z1, h } = STORE;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const W = x1 - x0;
  const D = z1 - z0;
  const white = mat("#f6f2ea");
  const doorX = -22;
  // Floor, walls, roof.
  // The inside is lit: floor and inner wall faces glow a little, more at night.
  const lit = glows(mat("#f4f8fa", { emissive: "#f4fbff", emissiveIntensity: 0.06 }), 4);
  part(s, geo.box(W, 0.12, D), lit, cx, 0.06, cz, { shadow: false });
  ctx.physics.box(cx, 0.06, cz, W / 2, 0.06, D / 2);
  part(s, geo.box(W - 0.4, h - 0.2, 0.02), lit, cx, h / 2, z1 - 0.21, { shadow: false });
  for (const sx of [x0 + 0.21, x1 - 0.21])
    part(s, geo.box(0.02, h - 0.2, D - 0.4), lit, sx, h / 2, cz, { shadow: false });
  part(s, geo.box(W, h, 0.2), white, cx, h / 2, z1 - 0.1);
  for (const sx of [x0 + 0.1, x1 - 0.1]) part(s, geo.box(0.2, h, D), white, sx, h / 2, cz);
  part(s, geo.box(W, 1.0, 0.24), white, cx, h - 0.5, z0 + 0.1);
  part(s, geo.box(W + 0.3, 0.22, D + 0.3), white, cx, h + 0.1, cz);
  for (const [i, c] of ["#ff7a1a", "#2fbf8f", "#ff7a1a"].entries())
    part(s, geo.box(W + 0.02, 0.17, 0.05), mat(c, { rough: 0.5 }), cx, h - 0.25 - i * 0.28, z0 - 0.04);
  for (const [px, pw] of [
    [(x0 + doorX - 1.05) / 2, doorX - 1.05 - x0],
    [(doorX + 1.05 + x1) / 2, x1 - doorX - 1.05],
  ])
    part(s, geo.box(pw, 0.35, 0.22), white, px, 0.29, z0 + 0.1);
  ctx.physics.box(cx, h / 2, z1 - 0.1, W / 2, h / 2, 0.1);
  ctx.physics.box(x0 + 0.1, h / 2, cz, 0.1, h / 2, D / 2);
  ctx.physics.box(x1 - 0.1, h / 2, cz, 0.1, h / 2, D / 2);
  ctx.physics.box(cx, h + 0.1, cz, W / 2, 0.11, D / 2);
  ctx.physics.box((x0 + doorX - 1.05) / 2, h / 2, z0 + 0.1, (doorX - 1.05 - x0) / 2, h / 2, 0.12);
  ctx.physics.box((doorX + 1.05 + x1) / 2, h / 2, z0 + 0.1, (x1 - doorX - 1.05) / 2, h / 2, 0.12);
  ctx.blocked.push({ x0: x0 - 0.5, x1: x1 + 0.5, z0: z0 - 0.6, z1: z1 + 0.5 });
  // Big windows (see-through) and the sliding doors.
  const pane = new THREE.MeshStandardMaterial({ color: "#d8f0ff", roughness: 0.1, transparent: true, opacity: 0.28 });
  for (const [px, pw] of [
    [(x0 + doorX - 1.05) / 2, doorX - 1.05 - x0 - 0.3],
    [(doorX + 1.05 + x1) / 2, x1 - doorX - 1.05 - 0.3],
  ]) {
    const m = new THREE.Mesh(geo.box(pw, 2.2, 0.04), pane);
    m.position.set(px, 1.55, z0 + 0.1);
    s.add(m);
  }
  const doors = group(s, doorX, 0, z0 + 0.06);
  doors.userData.dynamic = true;
  const leaves = [-1, 1].map((sx) => {
    const leaf = group(doors, sx * 0.5, 0, 0);
    const gl = new THREE.Mesh(geo.box(0.98, 2.5, 0.04), pane);
    gl.position.y = 1.37;
    leaf.add(gl);
    part(leaf, geo.box(1.0, 0.06, 0.06), mat("#8e98a3"), 0, 2.63, 0);
    part(leaf, geo.box(0.04, 2.5, 0.06), mat("#8e98a3"), sx * 0.48, 1.37, 0);
    return leaf;
  });
  part(s, geo.box(2.3, 0.1, 0.3), mat("#8e98a3"), doorX, 2.68, z0 + 0.06);
  // Lights, fridge, shelves, counter.
  const panel = glows(mat("#ffffff", { emissive: "#f4fbff", emissiveIntensity: 0.9 }), 2.5);
  for (const lx of [-25, -22, -19])
    for (const lz of [10.2, 12.8]) part(s, geo.box(1.6, 0.05, 0.5), panel, lx, h - 0.05, lz, { shadow: false });
  part(
    s,
    geo.box(W - 1.2, 2.3, 0.5),
    glows(mat("#eef7ff", { emissive: "#e8f6ff", emissiveIntensity: 0.6 }), 2.5),
    cx,
    1.27,
    z1 - 0.45,
  );
  const drinks = ["#e84a4a", "#ffd23f", "#3fbf6a", "#2f6fd6", "#ff8fb8", "#f08a2c"];
  // Bottles, snacks and boxes are one instanced batch with a color each.
  ctx.inst.define("bkGood", geo.box(1, 1, 1), mat("#ffffff", { rough: 0.4 }), false);
  const good = (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string) =>
    ctx.inst.add("bkGood", m4(x, y, z, 0, sx, sy, sz), c);
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 6; i++)
      good(x0 + 1.4 + i * 1.45, 0.5 + r * 0.5, z1 - 0.72, 1.25, 0.28, 0.06, drinks[(r + i) % 6]);
  ctx.physics.box(cx, 1.27, z1 - 0.45, (W - 1.2) / 2, 1.2, 0.25);
  for (const sx of [-25.2, -23.4]) {
    part(s, geo.box(0.6, 1.5, 3.2), white, sx, 0.87, 11.6);
    for (const side of [-1, 1])
      for (let r = 0; r < 3; r++)
        good(
          sx + side * 0.32,
          0.5 + r * 0.45,
          11.6,
          0.06,
          0.26,
          3.0,
          drinks[(r * 2 + (side > 0 ? 1 : 0) + Math.round(sx) + 60) % 6],
        );
    ctx.physics.box(sx, 0.87, 11.6, 0.3, 0.75, 1.6);
  }
  part(s, geo.box(1.2, 1.0, 3.0), mat("#2fbf8f", { rough: 0.5 }), -18, 0.62, 11.6);
  part(s, geo.box(1.3, 0.06, 3.1), white, -18, 1.15, 11.6);
  part(s, geo.box(0.4, 0.3, 0.35), mat("#3a3a40"), -18, 1.33, 11.0);
  for (let i = 0; i < 5; i++) good(-18.2, 1.24, 11.6 + i * 0.25, 0.18, 0.12, 0.18, drinks[i]);
  ctx.physics.box(-18, 0.6, 11.6, 0.6, 0.6, 1.5);
  // 24 sign on a pole at the corner.
  part(s, geo.cyl(0.1, 0.1, 5, 8), mat("#8e98a3"), x1 + 0.6, 2.5, z0 - 0.6);
  part(s, geo.box(1.3, 1.3, 0.3), white, x1 + 0.6, 5.2, z0 - 0.6);
  for (const sz of [1, -1]) {
    const p = signPlane(SIGN_STORE, 1.2, 1.2);
    p.position.set(x1 + 0.6, 5.2, z0 - 0.6 + sz * 0.16);
    if (sz < 0) p.rotation.y = Math.PI;
    s.add(p);
  }
  ctx.physics.cylinder(x1 + 0.6, 2.5, z0 - 0.6, 2.5, 0.12);
  pottedPlant(ctx, x0 + 0.6, z0 - 0.7, Math.random, 0, "bush");
  geckos.push({ x: x0 + 2, y: h - 0.4, z: z0 - 0.02, n: -1 }, { x: x1 - 2, y: h - 0.4, z: z0 - 0.02, n: -1 });

  // Doors slide open when she comes close; ding-dong when she walks through.
  let open = 0;
  let inside = false;
  let chimeCd = 0;
  let wasNear = false;
  const frost = ["#ffffff", "#e6f6ff", "#c8ecff", "#aee0ff"];
  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    const near = Math.hypot(p.x - doorX, p.z - z0) < 2.4;
    if (near && !wasNear) {
      // A blast of frosty air-conditioned air puffs out of the doorway.
      ctx.sfx.noise(0.6, { vol: 0.08, freq: 2400, q: 0.4, attack: 0.05 });
      for (let i = 0; i < 26; i++) {
        const v = new THREE.Vector3((Math.random() - 0.5) * 2.2, 0.2 + Math.random() * 0.9, -1.4 - Math.random() * 1.8);
        const at = new THREE.Vector3(doorX + (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 1.8, z0 + 0.15);
        (i % 2 ? ctx.fx.sparkle : ctx.fx.dust).spawn(at, v, {
          life: 1.1 + Math.random() * 0.6,
          size: 0.05 + Math.random() * 0.05,
          drag: 1.6,
          grav: -0.3,
          color: frost[i % 4],
        });
      }
    }
    wasNear = near;
    open += ((near ? 1 : 0) - open) * (1 - Math.exp(-dt * 8));
    leaves[0].position.x = -0.5 - open * 0.95;
    leaves[1].position.x = 0.5 + open * 0.95;
    chimeCd -= dt;
    const nowInside = p.x > x0 && p.x < x1 && p.z > z0 + 0.1 && p.z < z1;
    if (nowInside !== inside) {
      inside = nowInside;
      if (chimeCd <= 0 && Math.abs(p.x - doorX) < 1.6) {
        ctx.sfx.dingDong();
        chimeCd = 1.2;
      }
    }
  });
  const at = new THREE.Vector3(-19.1, 0.12, 11.6);
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: 1.2,
    icon: "🍙",
    label: t("act.buy"),
    enabled: () => true,
    act: () => {
      if (!ctx.progress.giveGift(gift)) {
        ctx.sfx.yum();
        for (let i = 0; i < 5; i++)
          ctx.fx.hearts.spawn(
            new THREE.Vector3(at.x, 1.4, at.z),
            new THREE.Vector3((Math.random() - 0.5) * 0.6, 1, (Math.random() - 0.5) * 0.6),
            { life: 1, size: 0.1, color: "#ff7a1a" },
          );
      }
    },
  });
}

/**
 * The Skytrain viaduct over the road (out over the water to the horizon) and the station: a
 * platform with screen doors, a curved roof, long stairs down to the sidewalk and the stamp.
 */
export function skytrainLine(
  ctx: GameCtx,
  landHalf: number,
  onStamp: () => boolean,
  stamped: boolean,
  platformGift: THREE.Vector3,
) {
  const s = ctx.scene;
  const concrete = mat("#d4cfc6");
  const deckZ = (-1.0 + PLAT.z0) / 2;
  const deckW = PLAT.z0 + 1.0;
  part(s, geo.box(600, 0.8, deckW), concrete, 0, DECK_TOP - 0.4, deckZ);
  part(s, geo.box(600, 0.6, 0.18), concrete, 0, DECK_TOP + 0.3, -0.95);
  for (const dz of [-0.55, 0.55]) part(s, geo.box(600, 0.12, 0.09), mat("#8e98a3"), 0, DECK_TOP + 0.08, TRACK_Z + dz);
  part(s, geo.box(600, 0.06, 1.8), mat("#8b7b6a"), 0, DECK_TOP + 0.02, TRACK_Z, { shadow: false });
  ctx.physics.box(0, DECK_TOP - 0.4, deckZ, landHalf, 0.4, deckW / 2);
  // T-piers in the median, and out in the water.
  for (let x = -300; x <= 300; x += 12) {
    const land = Math.abs(x) < landHalf;
    const h = land ? DECK_TOP - 1.4 : DECK_TOP + 1.2;
    part(s, geo.cyl(0.55, 0.65, h, 12), concrete, x, DECK_TOP - 1.0 - h / 2 + 0.2, TRACK_Z);
    part(s, geo.box(1.4, 0.7, deckW + 0.4), concrete, x, DECK_TOP - 1.05, deckZ);
    if (land) ctx.physics.cylinder(x, (DECK_TOP - 1.2) / 2, TRACK_Z, (DECK_TOP - 1.2) / 2, 0.65);
  }

  // Platform.
  const px = (PLAT.x0 + PLAT.x1) / 2;
  const pz = (PLAT.z0 + PLAT.z1) / 2;
  const PW = PLAT.x1 - PLAT.x0;
  const PD = PLAT.z1 - PLAT.z0;
  part(s, geo.box(PW, 0.5, PD), concrete, px, PLAT.y - 0.25, pz);
  part(s, geo.box(PW - 0.2, 0.02, PD - 0.2), mat("#f6f2ea"), px, PLAT.y + 0.005, pz, { shadow: false });
  part(s, geo.box(PW - 0.2, 0.02, 0.3), mat("#f2c94c"), px, PLAT.y + 0.015, PLAT.z0 + 0.7, { shadow: false });
  ctx.physics.box(px, PLAT.y - 0.25, pz, PW / 2, 0.25, PD / 2);
  part(
    s,
    geo.box(PW - 0.4, 0.04, 0.3),
    glows(mat("#fff6dc", { emissive: "#ffe0a0", emissiveIntensity: 0.3 }), 2.5),
    px,
    PLAT.y - 0.52,
    PLAT.z1 - 1.5,
    { shadow: false },
  );
  // Columns down to the street.
  for (let x = PLAT.x0 + 1; x <= PLAT.x1 - 0.5; x += 5) {
    for (const z of [4.9, PLAT.z1 - 0.4]) {
      part(s, geo.cyl(0.32, 0.36, PLAT.y - 0.5, 10), concrete, x, (PLAT.y - 0.5) / 2, z);
      ctx.physics.cylinder(x, (PLAT.y - 0.5) / 2, z, (PLAT.y - 0.5) / 2, 0.36);
      ctx.blocked.push({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 });
    }
  }
  // Platform screen doors on the track side, railings elsewhere. Colliders are tall so she can't hop over.
  const pane = new THREE.MeshStandardMaterial({ color: "#cfeaf6", roughness: 0.1, transparent: true, opacity: 0.35 });
  const psd = new THREE.Mesh(geo.box(PW, 1.45, 0.05), pane);
  psd.position.set(px, PLAT.y + 0.75, PLAT.z0 + 0.12);
  s.add(psd);
  const steel = mat("#8e98a3");
  part(s, geo.box(PW, 0.12, 0.12), steel, px, PLAT.y + 1.52, PLAT.z0 + 0.12);
  for (let x = PLAT.x0; x <= PLAT.x1 + 0.01; x += 2)
    part(s, geo.box(0.1, 1.5, 0.12), steel, x, PLAT.y + 0.75, PLAT.z0 + 0.12);
  ctx.physics.box(px, PLAT.y + 1.6, PLAT.z0 + 0.12, PW / 2, 1.6, 0.08);
  const rail = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az);
    const alongX = Math.abs(bz - az) < 0.01;
    part(s, geo.box(alongX ? L : 0.07, 0.07, alongX ? 0.07 : L), steel, (ax + bx) / 2, PLAT.y + 1.1, (az + bz) / 2);
    part(s, geo.box(alongX ? L : 0.03, 0.9, alongX ? 0.03 : L), pane, (ax + bx) / 2, PLAT.y + 0.6, (az + bz) / 2);
    ctx.physics.box((ax + bx) / 2, PLAT.y + 1.6, (az + bz) / 2, alongX ? L / 2 : 0.06, 1.6, alongX ? 0.06 : L / 2);
  };
  rail(PLAT.x0, PLAT.z1 - 0.05, PLAT.x1, PLAT.z1 - 0.05);
  rail(PLAT.x0 + 0.05, PLAT.z0, PLAT.x0 + 0.05, PLAT.z1);
  rail(PLAT.x1 - 0.05, PLAT.z0, PLAT.x1 - 0.05, STAIRS.z0);

  // Curved roof over the middle of the platform; the ends (and the stamp) are open to the sky.
  const half = 0.75;
  const RR = 8;
  const RL = 12;
  const roofGeo = new THREE.CylinderGeometry(RR, RR, RL, 28, 1, true, Math.PI / 2 - half, half * 2);
  roofGeo.rotateZ(Math.PI / 2);
  const roofMat = new THREE.MeshStandardMaterial({ color: "#e4ecf2", roughness: 0.4, side: THREE.DoubleSide });
  const roofTop = 13.6;
  const roofCz = (-1.6 + 9.0) / 2;
  part(s, roofGeo, roofMat, px, roofTop - RR, roofCz);
  const edgeY = roofTop - RR + RR * Math.cos(half);
  for (let x = px - RL / 2 + 0.5; x <= px + RL / 2 - 0.4; x += (RL - 1) / 2) {
    part(s, geo.cyl(0.12, 0.12, edgeY - DECK_TOP, 8), steel, x, (edgeY + DECK_TOP) / 2, -0.8);
    part(s, geo.cyl(0.12, 0.12, edgeY - PLAT.y, 8), steel, x, (edgeY + PLAT.y) / 2, PLAT.z1 - 0.3);
    ctx.physics.cylinder(x, (edgeY + PLAT.y) / 2, PLAT.z1 - 0.3, (edgeY - PLAT.y) / 2, 0.14);
  }
  for (const lx of [-4, 0, 4])
    part(
      s,
      geo.box(2.4, 0.06, 0.4),
      glows(mat("#ffffff", { emissive: "#fff6e0", emissiveIntensity: 0.5 }), 2.5),
      px + lx,
      edgeY + 0.3,
      5,
      { shadow: false },
    );

  // Stairs down to the sidewalk, rising toward the west.
  const st = STAIRS;
  const run = (st.x1 - st.x0) / st.steps;
  const rise = PLAT.y / st.steps;
  const scz = (st.z0 + st.z1) / 2;
  const SW = st.z1 - st.z0;
  const stepMat = mat("#c9c2b5");
  for (let k = 0; k < st.steps; k++) {
    const top = (k + 1) * rise;
    const x = st.x1 - (k + 0.5) * run;
    const th = Math.min(top, 0.4);
    part(s, geo.box(run + 0.01, th, SW), stepMat, x, top - th / 2, scz, { shadow: k % 3 === 0 });
    ctx.physics.box(x, top - th / 2, scz, run / 2, th / 2, SW / 2);
    for (const z of [st.z0 - 0.06, st.z1 + 0.06]) ctx.physics.box(x, top + 0.8, z, run / 2 + 0.01, 1.0, 0.06);
  }
  const L = Math.hypot(st.x1 - st.x0, PLAT.y);
  const ang = Math.atan2(PLAT.y, st.x1 - st.x0);
  for (const z of [st.z0 - 0.08, st.z1 + 0.08]) {
    part(s, geo.box(L, 0.55, 0.14), concrete, (st.x0 + st.x1) / 2, PLAT.y / 2 - 0.15, z, { rz: -ang });
    part(s, geo.box(L, 0.07, 0.07), steel, (st.x0 + st.x1) / 2, PLAT.y / 2 + 0.95, z, { rz: -ang });
  }
  for (const x of [20, 24.5]) {
    const top = (st.x1 - x) * (PLAT.y / (st.x1 - st.x0));
    part(s, geo.cyl(0.25, 0.28, top - 0.4, 10), concrete, x, (top - 0.4) / 2, scz);
  }
  ctx.blocked.push({ x0: st.x0, x1: st.x1 + 0.6, z0: st.z0 - 0.4, z1: st.z1 + 0.4 });
  // BTS sign at the bottom of the stairs.
  part(s, geo.cyl(0.06, 0.06, 3.2, 8), steel, st.x1 + 0.8, 1.6, st.z0 - 0.3);
  part(s, geo.box(1.4, 0.5, 0.12), mat("#1f5fbf"), st.x1 + 0.8, 3.1, st.z0 - 0.3);
  for (const sz of [1, -1]) {
    const p = signPlane(SIGN_BTS, 1.3, 0.42);
    p.position.set(st.x1 + 0.8, 3.1, st.z0 - 0.3 + sz * 0.065);
    if (sz < 0) p.rotation.y = Math.PI;
    s.add(p);
  }
  ctx.physics.cylinder(st.x1 + 0.8, 1.6, st.z0 - 0.3, 1.6, 0.08);

  stampPodium(ctx, PLAT.x0 + 2.2, PLAT.y, PLAT.z1 - 1.4, Math.PI, onStamp, stamped, "📕");
  platformGift.set(PLAT.x0 + 9, PLAT.y, PLAT.z1 - 1.0);
  pottedPlant(ctx, PLAT.x0 + 0.7, PLAT.z1 - 0.7, Math.random, PLAT.y, "palm");
  pottedPlant(ctx, PLAT.x1 - 0.8, PLAT.z0 + 1.2, Math.random, PLAT.y, "bush");
}
