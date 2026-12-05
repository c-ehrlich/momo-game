import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RAPIER } from "../../../engine/physics";
import { geo, glows, mat, part, group, m4 } from "../../../engine/kit";
import type { GameCtx, GiftInfo } from "../../context";
import { m4yx } from "./layout";
import { squirtTargets } from "./squirt";
import { t } from "../../../i18n";

/** Instanced kinds used by the Bangkok props. Call once per build, before any prop. */
export function defineInstances(ctx: GameCtx) {
  const { inst } = ctx;
  inst.define("bkPalmTrunk", geo.cyl(0.1, 0.14, 1, 7), mat("#a3825f"));
  const frond = new THREE.IcosahedronGeometry(1, 1);
  frond.scale(0.28, 0.05, 1.15);
  frond.translate(0, 0, 1.1);
  inst.define("bkFrond", frond, mat("#ffffff", { rough: 0.9 }));
  inst.define("bkPot", geo.cyl(0.32, 0.22, 0.55, 12), mat("#c8693f"));
  inst.define("bkBush", new THREE.IcosahedronGeometry(1, 1), mat("#ffffff", { rough: 0.9 }));
  inst.define("bkStool", stoolGeo(), mat("#ffffff", { rough: 0.45 }));
  inst.define("bkTable", tableGeo(), mat("#d9dde2", { rough: 0.5 }));
  inst.define(
    "bkBulb",
    geo.sphere(0.055, 8, 6),
    glows(mat("#fff3c4", { emissive: "#ffd98a", emissiveIntensity: 0.5 }), 3),
    false,
  );
  inst.define("bkTeaBag", teaBagGeo(), mat("#f08a2c"), false);
  for (const [k, a, b] of UMBRELLAS) inst.define(`bkUmbrella${k}`, umbrellaGeo(a, b), umbrellaMat(), true);
  inst.define("bkPole", geo.cyl(0.035, 0.035, 2.3, 6), mat("#f6f2ea"));
}

const UMBRELLAS = [
  [0, "#e84a4a", "#ffffff"],
  [1, "#2fa86a", "#ffffff"],
  [2, "#2f6fd6", "#ffd23f"],
  [3, "#ff8a3c", "#fff3d6"],
] as const;

let uMat: THREE.MeshStandardMaterial | null = null;
const umbrellaMat = () =>
  (uMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));

/** Striped umbrella canopy: a low cone whose segments alternate between two colors. */
function umbrellaGeo(a: string, b: string) {
  const g = new THREE.ConeGeometry(1.35, 0.45, 12, 1, true).toNonIndexed();
  g.translate(0, 2.35, 0);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const seg = Math.floor(((Math.atan2(cz, cx) + Math.PI) / (Math.PI * 2)) * 12 + 0.5);
    const c = seg % 2 ? ca : cb;
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.deleteAttribute("uv");
  return g;
}

export function stoolGeo() {
  const top = new THREE.CylinderGeometry(0.17, 0.17, 0.04, 12).translate(0, 0.43, 0);
  const body = new THREE.CylinderGeometry(0.13, 0.18, 0.41, 12, 1, true).translate(0, 0.205, 0);
  return mergeGeometries([top, body])!;
}

function tableGeo() {
  const parts: THREE.BufferGeometry[] = [new THREE.BoxGeometry(0.9, 0.04, 0.62).translate(0, 0.72, 0)];
  for (const [x, z] of [
    [0.4, 0.26],
    [-0.4, 0.26],
    [0.4, -0.26],
    [-0.4, -0.26],
  ])
    parts.push(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 5).translate(x, 0.36, z));
  return mergeGeometries(parts)!;
}

/** Thai iced tea in a plastic bag, tied with a straw sticking out. */
function teaBagGeo() {
  const bag = new THREE.SphereGeometry(0.09, 10, 8).scale(1, 1.3, 1);
  const knot = new THREE.CylinderGeometry(0.015, 0.03, 0.06, 6).translate(0, 0.13, 0);
  return mergeGeometries([bag, knot])!;
}

const GREENS = ["#4f9e3f", "#5cad46", "#3f8f3a", "#6bb84e"];

/** Coconut-style palm: a gently leaning trunk and a crown of drooping fronds. */
export function palm(ctx: GameCtx, x: number, z: number, h: number, rnd: () => number, y = 0) {
  const segs = 4;
  const lean = (rnd() - 0.5) * 0.35;
  const dir = rnd() * Math.PI * 2;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < segs; i++) {
    const len = h / segs;
    const a = lean * (i + 1) * 0.5;
    const dx = Math.sin(a) * Math.cos(dir) * len;
    const dz = Math.sin(a) * Math.sin(dir) * len;
    const dy = Math.cos(a) * len;
    const v = new THREE.Vector3(dx, dy, dz).normalize();
    const qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
    const s = 1 - i * 0.12;
    ctx.inst.add(
      "bkPalmTrunk",
      new THREE.Matrix4().compose(
        new THREE.Vector3(px + dx / 2, py + dy / 2, pz + dz / 2),
        qq,
        new THREE.Vector3(s * (h / 5), len, s * (h / 5)),
      ),
    );
    px += dx;
    py += dy;
    pz += dz;
  }
  const n = 8;
  const k = h / 5;
  for (let i = 0; i < n; i++) {
    const yaw = (i / n) * Math.PI * 2 + rnd() * 0.4;
    ctx.inst.add(
      "bkFrond",
      m4yx(px, py, pz, yaw, 0.35 + rnd() * 0.5, k * (0.9 + rnd() * 0.3)),
      GREENS[Math.floor(rnd() * GREENS.length)],
    );
  }
  for (let i = 0; i < 3; i++)
    ctx.inst.add(
      "bkBush",
      m4(px + Math.cos(i * 2.1) * 0.12 * k, py - 0.15 * k, pz + Math.sin(i * 2.1) * 0.12 * k, 0, 0.13 * k),
      "#8a6a3a",
    );
  if (y === 0) {
    ctx.physics.cylinder(x, h / 2, z, h / 2, 0.15 * k);
    ctx.blocked.push({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 });
  }
}

/** Banana plant: a short trunk and big broad leaves. */
export function banana(ctx: GameCtx, x: number, z: number, s: number, rnd: () => number) {
  ctx.inst.add("bkPalmTrunk", m4(x, 0.6 * s, z, 0, 0.25 * s, 1.2 * s, 0.25 * s));
  for (let i = 0; i < 6; i++) {
    const yaw = (i / 6) * Math.PI * 2 + rnd() * 0.5;
    ctx.inst.add(
      "bkFrond",
      m4yx(x, 1.15 * s, z, yaw, -0.85 + rnd() * 0.4, 2.0 * s, s, 0.85 * s),
      ["#7cc24f", "#8fd05a", "#6bb447"][i % 3],
    );
  }
  ctx.physics.cylinder(x, 0.6 * s, z, 0.6 * s, 0.15 * s);
  ctx.blocked.push({ x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6 });
}

/** Terracotta pot with a small palm or a leafy bush. */
export function pottedPlant(
  ctx: GameCtx,
  x: number,
  z: number,
  rnd: () => number,
  y = 0,
  kind: "palm" | "bush" = "palm",
) {
  ctx.inst.add("bkPot", m4(x, y + 0.275, z, 0));
  if (kind === "palm") palm(ctx, x, z, 1.4 + rnd() * 0.5, rnd, y + 0.5);
  else {
    for (let i = 0; i < 3; i++)
      ctx.inst.add(
        "bkBush",
        m4(x + (rnd() - 0.5) * 0.25, y + 0.75 + rnd() * 0.2, z + (rnd() - 0.5) * 0.25, 0, 0.3 + rnd() * 0.1),
        GREENS[i % 4],
      );
    if (rnd() < 0.6)
      for (let i = 0; i < 4; i++)
        ctx.inst.add(
          "bkBush",
          m4(x + (rnd() - 0.5) * 0.5, y + 0.85 + rnd() * 0.25, z + (rnd() - 0.5) * 0.5, 0, 0.09),
          "#ff4fa3",
        );
  }
  if (y === 0) ctx.physics.cylinder(x, 0.3, z, 0.3, 0.32);
  ctx.blocked.push({ x0: x - 0.4, x1: x + 0.4, z0: z - 0.4, z1: z + 0.4 });
}

/** Bougainvillea: a cascade of magenta blossoms. */
export function bougainvillea(ctx: GameCtx, x: number, y: number, z: number, w: number, rnd: () => number) {
  for (let i = 0; i < 14; i++) {
    const t = rnd();
    ctx.inst.add(
      "bkBush",
      m4(x + (t - 0.5) * w, y - rnd() * 1.2 * (1 - Math.abs(t - 0.5)), z + rnd() * 0.25, 0, 0.18 + rnd() * 0.16),
      rnd() < 0.75 ? "#ff3d9a" : "#5cad46",
    );
  }
}

const STOOL_COLORS = ["#e84a4a", "#2f6fd6", "#ff8fb8", "#3fbf6a", "#ffcc33"];

/**
 * A street-food table: folding table, plastic stools around it, sometimes a striped umbrella.
 * Stools can be sat on.
 */
export function foodTable(ctx: GameCtx, x: number, z: number, rnd: () => number, umbrella: number | null) {
  ctx.inst.add("bkTable", m4(x, 0, z, 0));
  ctx.physics.box(x, 0.37, z, 0.45, 0.37, 0.31);
  const seats: [number, number][] = [
    [x - 0.75, z],
    [x + 0.75, z],
    [x, z - 0.6],
    [x, z + 0.6],
  ];
  for (const [i, [sx, sz]] of seats.entries()) {
    if (rnd() < 0.15) continue;
    ctx.inst.add("bkStool", m4(sx, 0, sz, 0), STOOL_COLORS[Math.floor(rnd() * STOOL_COLORS.length)]);
    if (i < 2) {
      const yaw = Math.atan2(x - sx, z - sz);
      const seat = new THREE.Vector3(sx, 0.45, sz);
      ctx.interactables.push({
        onUse: { bread: null, squirtGun: null, snowball: null },
        pos: () => seat,
        radius: 0.7,
        icon: "🪑",
        label: t("act.sit"),
        enabled: () => !ctx.isSeated?.(),
        act: () => ctx.sitPlayer?.(seat, yaw),
      });
    }
  }
  // Stools are low enough to bump; only the table blocks.
  if (umbrella !== null) {
    ctx.inst.add(`bkUmbrella${umbrella}`, m4(x, 0, z, rnd()));
    ctx.inst.add("bkPole", m4(x, 1.15, z, 0));
  }
  ctx.blocked.push({ x0: x - 1, x1: x + 1, z0: z - 0.8, z1: z + 0.8 });
}

/** A stack of spare stools. */
export function stoolStack(ctx: GameCtx, x: number, z: number, n: number, color: string) {
  for (let i = 0; i < n; i++) ctx.inst.add("bkStool", m4(x, i * 0.09, z, 0), color);
  ctx.physics.cylinder(x, 0.3, z, 0.3, 0.18);
}

/** Parked scooter. Returns the seat top (for a napping cat). */
export function motorbike(ctx: GameCtx, x: number, z: number, rot: number, color: string) {
  const g = group(ctx.scene, x, 0, z, rot);
  const body = mat(color, { rough: 0.4 });
  const dark = mat("#2b2a30", { rough: 0.6 });
  for (const wz of [0.55, -0.5]) part(g, geo.cyl(0.22, 0.22, 0.1, 14), dark, 0, 0.22, wz, { rz: Math.PI / 2 });
  part(g, geo.rbox(0.36, 0.32, 0.95, 0.12), body, 0, 0.5, -0.12);
  part(g, geo.rbox(0.34, 0.1, 0.62, 0.05), dark, 0, 0.72, -0.18);
  part(g, geo.rbox(0.36, 0.75, 0.16, 0.08), body, 0, 0.62, 0.42, { rx: -0.25 });
  part(g, geo.box(0.62, 0.04, 0.04), dark, 0, 1.05, 0.5);
  part(
    g,
    geo.sphere(0.07, 10, 8),
    glows(mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 0.3 }), 1.5),
    0,
    0.92,
    0.55,
    { sz: 0.5 },
  );
  ctx.physics.box(
    x,
    0.45,
    z,
    0.25 * Math.abs(Math.cos(rot)) + 0.6 * Math.abs(Math.sin(rot)),
    0.3,
    0.6 * Math.abs(Math.cos(rot)) + 0.25 * Math.abs(Math.sin(rot)),
  );
  return 0.77;
}

/** Street lamp with a curved arm over the road. Faces +z before rotation. */
export function streetLamp(ctx: GameCtx, x: number, z: number, rot: number) {
  const g = group(ctx.scene, x, 0, z, rot);
  const grey = mat("#8e98a3");
  part(g, geo.cyl(0.07, 0.1, 6, 8), grey, 0, 3, 0);
  part(g, geo.box(0.08, 0.08, 1.4), grey, 0, 6, 0.65);
  part(g, geo.rbox(0.3, 0.14, 0.5, 0.05), grey, 0, 5.95, 1.35);
  part(
    g,
    geo.box(0.24, 0.04, 0.42),
    glows(mat("#fff4d0", { emissive: "#ffd890", emissiveIntensity: 0.4 }), 3.5),
    0,
    5.87,
    1.35,
    { shadow: false },
  );
  ctx.physics.cylinder(x, 3, z, 3, 0.1);
}

/** Fairy lights strung between points, sagging, with glowing bulbs. Returns the wire geometry. */
export function stringLights(
  ctx: GameCtx,
  a: THREE.Vector3,
  b: THREE.Vector3,
  sag: number,
  wires: THREE.BufferGeometry[],
) {
  const mid = a.clone().lerp(b, 0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  wires.push(new THREE.TubeGeometry(curve, 14, 0.012, 3, false));
  const n = Math.max(3, Math.round(a.distanceTo(b) / 0.7));
  for (let i = 1; i < n; i++) {
    const p = curve.getPoint(i / n);
    ctx.inst.add("bkBulb", m4(p.x, p.y - 0.06, p.z, 0));
  }
}

/**
 * Utility poles with a tangle of sagging cables, coils and loose loops, and drops to the houses:
 * the most Bangkok thing there is. All cables end up in one mesh.
 */
export function tangledWires(
  ctx: GameCtx,
  poles: [number, number][],
  drops: THREE.Vector3[],
  rnd: () => number,
  wires: THREE.BufferGeometry[],
) {
  const concrete = mat("#c9c2b5");
  for (const [x, z] of poles) {
    const g = group(ctx.scene, x, 0, z);
    part(g, geo.cyl(0.12, 0.17, 8.2, 10), concrete, 0, 4.1, 0);
    part(g, geo.box(0.12, 0.1, 1.6), concrete, 0, 7.4, 0);
    part(g, geo.box(0.12, 0.1, 1.2), concrete, 0, 6.6, 0);
    if (rnd() < 0.6) part(g, geo.cyl(0.22, 0.22, 0.6, 10), mat("#8e98a3"), 0.28, 5.9, 0);
    ctx.physics.cylinder(x, 4.1, z, 4.1, 0.17);
    ctx.blocked.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 });
    // Coils of spare cable hanging on the pole.
    for (let k = 0; k < 1 + Math.floor(rnd() * 3); k++) {
      const coil = new THREE.TorusGeometry(0.28 + rnd() * 0.15, 0.04 + rnd() * 0.03, 5, 14);
      coil.rotateY(rnd() * Math.PI);
      coil.translate(x + (rnd() - 0.5) * 0.3, 4.6 + rnd() * 1.8, z + (rnd() - 0.5) * 0.3);
      wires.push(coil);
    }
    // A messy wad of cable loops near the top.
    for (let k = 0; k < 5; k++) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 5; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 0.15 + rnd() * 0.45;
        pts.push(new THREE.Vector3(x + Math.cos(a) * r, 6.2 + rnd() * 0.9 - i * 0.05, z + Math.sin(a) * r));
      }
      wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 20, 0.018 + rnd() * 0.012, 3, true));
    }
  }
  for (let i = 0; i < poles.length - 1; i++) {
    const [ax, az] = poles[i];
    const [bx, bz] = poles[i + 1];
    const n = 9 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) {
      const a = new THREE.Vector3(ax, 5.4 + rnd() * 2.2, az + (rnd() - 0.5) * 1.4);
      const b = new THREE.Vector3(bx, 5.4 + rnd() * 2.2, bz + (rnd() - 0.5) * 1.4);
      const mid = a.clone().lerp(b, 0.4 + rnd() * 0.2);
      mid.y -= 0.4 + rnd() * 1.3;
      mid.z += (rnd() - 0.5) * 0.6;
      wires.push(
        new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 14, 0.014 + rnd() * 0.016, 3, false),
      );
    }
  }
  // Drops from the nearest pole to each house.
  for (const d of drops) {
    let best = poles[0];
    for (const p of poles) if (Math.abs(p[0] - d.x) < Math.abs(best[0] - d.x)) best = p;
    const a = new THREE.Vector3(best[0], 6.3 + rnd() * 0.8, best[1]);
    const mid = a.clone().lerp(d, 0.5);
    mid.y -= 0.5;
    wires.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, d), 10, 0.014, 3, false));
  }
}

/** Merge all collected wire geometries into one dark mesh. */
export function flushWires(ctx: GameCtx, wires: THREE.BufferGeometry[]) {
  const clean = wires.map((w) => {
    const g = w.index ? w.toNonIndexed() : w;
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    return g;
  });
  const merged = mergeGeometries(clean);
  for (const w of wires) w.dispose();
  if (!merged) return;
  const m = new THREE.Mesh(merged, mat("#2b2830", { rough: 0.7 }));
  m.castShadow = true;
  ctx.scene.add(m);
}

/** City towers on the far shore, merged into one vertex-colored mesh. */
export function skyline(ctx: GameCtx, rnd: () => number) {
  const haze = new THREE.Color("#e9d8c2");
  const cols = ["#c9b8a8", "#b7c2c9", "#d6c7b0", "#a9b4bf", "#c2a99a"];
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2;
    if (Math.abs(Math.sin(a) - 0.9) < 0.12 && rnd() < 0.7) continue;
    const r = 150 + rnd() * 110;
    const h = 18 + rnd() * rnd() * 85;
    const w = 8 + rnd() * 14;
    const g = new THREE.BoxGeometry(w, h, w * (0.6 + rnd() * 0.6));
    const fade = 0.35 + ((r - 150) / 110) * 0.4;
    c.set(cols[Math.floor(rnd() * cols.length)]).lerp(haze, fade);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      const shade = p.getY(k) > 0 ? 1.0 : 0.82;
      col.set([c.r * shade, c.g * shade, c.b * shade], k * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.deleteAttribute("uv");
    g.rotateY(rnd() * Math.PI);
    g.translate(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r);
    parts.push(g);
    if (h > 60 && rnd() < 0.5) {
      const s = new THREE.ConeGeometry(w * 0.3, 10, 4);
      const sp = s.attributes.position;
      const sc = new Float32Array(sp.count * 3);
      for (let k = 0; k < sp.count; k++) sc.set([c.r, c.g, c.b], k * 3);
      s.setAttribute("color", new THREE.BufferAttribute(sc, 3));
      s.deleteAttribute("uv");
      s.translate(Math.cos(a) * r, h + 4, Math.sin(a) * r);
      parts.push(s);
    }
  }
  // Low hazy mainland under the towers, so they don't stand in the sea.
  const land = new THREE.RingGeometry(135, 340, 48, 1);
  land.rotateX(-Math.PI / 2);
  land.translate(0, -0.25, 0);
  land.deleteAttribute("uv");
  const lc = new Float32Array(land.attributes.position.count * 3);
  c.set("#a3bd80").lerp(haze, 0.35);
  for (let k = 0; k < land.attributes.position.count; k++) lc.set([c.r, c.g, c.b], k * 3);
  land.setAttribute("color", new THREE.BufferAttribute(lc, 3));
  parts.push(land);
  const mesh = new THREE.Mesh(
    mergeGeometries(parts)!,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false }),
  );
  mesh.userData.dynamic = true;
  ctx.scene.add(mesh);
}

/** Signboards drawn into one canvas (an atlas), so every sign shares one material and draw call. */
export const SIGNS = [
  { bg: "#e8423c", fg: "#ffffff", icon: "🍜", text: "ก๋วยเตี๋ยว" },
  { bg: "#2f6fd6", fg: "#ffffff", icon: "📱", text: "มือถือ" },
  { bg: "#ffd23f", fg: "#7a2e12", icon: "🥭", text: "ผลไม้" },
  { bg: "#2fa86a", fg: "#ffffff", icon: "💊", text: "ร้านยา" },
  { bg: "#ff8fb8", fg: "#6a1f3a", icon: "✂️", text: "ตัดผม" },
  { bg: "#7a3fc4", fg: "#ffffff", icon: "☕", text: "กาแฟ" },
  { bg: "#f07c2a", fg: "#ffffff", icon: "🍗", text: "ไก่ทอด" },
  { bg: "#c9302c", fg: "#ffe38a", icon: "💍", text: "ร้านทอง" },
  { bg: "#1f9db0", fg: "#ffffff", icon: "🧺", text: "ซักผ้า" },
  { bg: "#ffffff", fg: "#e8423c", icon: "🍚", text: "ข้าวมันไก่" },
  { bg: "#3a3a48", fg: "#ffd23f", icon: "🛵", text: "อะไหล่" },
  { bg: "#ffe9b0", fg: "#a0441c", icon: "🍞", text: "ขนมปัง" },
  { bg: "#ffffff", fg: "#ff7a1a", icon: "", text: "24" }, // convenience store
  { bg: "#ffd23f", fg: "#7a2e12", icon: "🥭", text: "ข้าวเหนียวมะม่วง" }, // mango cart
  { bg: "#f08a2c", fg: "#ffffff", icon: "🧋", text: "ชาเย็น" }, // tea stall
  { bg: "#1f5fbf", fg: "#ffffff", icon: "🚝", text: "BTS" },
];
export const SIGN_STORE = 12;
export const SIGN_MANGO = 13;
export const SIGN_TEA = 14;
export const SIGN_BTS = 15;

let signMat: THREE.MeshStandardMaterial | null = null;
const COLS = 4;
const ROWS = 4;

export function signMaterial() {
  if (signMat) return signMat;
  const W = 1024;
  const H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const cw = W / COLS;
  const ch = H / ROWS;
  SIGNS.forEach((s, i) => {
    const x = (i % COLS) * cw;
    const y = Math.floor(i / COLS) * ch;
    g.fillStyle = s.bg;
    g.fillRect(x, y, cw, ch);
    g.strokeStyle = "rgba(0,0,0,0.18)";
    g.lineWidth = 6;
    g.strokeRect(x + 3, y + 3, cw - 6, ch - 6);
    g.textBaseline = "middle";
    let tx = x + cw / 2;
    if (s.icon) {
      g.font = `${ch * 0.55}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      g.textAlign = "center";
      g.fillText(s.icon, x + ch * 0.5, y + ch / 2 + 4);
      tx = x + ch * 0.95 + (cw - ch * 0.95) / 2;
    }
    g.fillStyle = s.fg;
    g.textAlign = "center";
    const big = s.text === "24";
    let px = big ? ch * 0.8 : ch * 0.42;
    const maxW = s.icon ? cw - ch * 1.05 : cw - 16;
    g.font = `900 ${px}px "Thonburi", "Sukhumvit Set", "Noto Sans Thai", "Zen Maru Gothic", sans-serif`;
    while (g.measureText(s.text).width > maxW && px > 14) {
      px -= 2;
      g.font = `900 ${px}px "Thonburi", "Sukhumvit Set", "Noto Sans Thai", "Zen Maru Gothic", sans-serif`;
    }
    g.fillText(s.text, tx, y + ch / 2 + 3);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  signMat = glows(
    new THREE.MeshStandardMaterial({
      map: t,
      roughness: 0.6,
      emissive: "#ffffff",
      emissiveMap: t,
      emissiveIntensity: 0.08,
    }),
    0.7,
  );
  return signMat;
}

/** A sign face from the atlas, `w`×`h` meters, facing +z. */
export function signPlane(i: number, w: number, h: number) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  const u0 = (i % COLS) / COLS;
  const v0 = 1 - (Math.floor(i / COLS) + 1) / ROWS;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) / COLS, v0 + uv.getY(k) / ROWS);
  return new THREE.Mesh(g, signMaterial());
}

/** A gift with a few "yum" sparkles; buys again just make her happy. */
function treat(ctx: GameCtx, gift: GiftInfo, at: THREE.Vector3, color: string) {
  if (!ctx.progress.giveGift(gift)) {
    ctx.sfx.yum();
    for (let i = 0; i < 6; i++)
      ctx.fx.hearts.spawn(
        new THREE.Vector3(at.x, at.y + 1.3, at.z),
        new THREE.Vector3((Math.random() - 0.5) * 0.8, 1 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8),
        {
          life: 1,
          size: 0.1,
          color,
        },
      );
  }
}

/** Mango sticky rice cart under a striped umbrella. Faces +z before rotation. */
export function mangoCart(ctx: GameCtx, x: number, z: number, rot: number, gift: GiftInfo) {
  const g = group(ctx.scene, x, 0, z, rot);
  const wood = mat("#c98a55");
  part(g, geo.rbox(1.6, 0.8, 0.8, 0.06), mat("#2fa86a"), 0, 0.75, 0);
  part(g, geo.rbox(1.7, 0.06, 0.9, 0.03), wood, 0, 1.18, 0);
  for (const s of [-1, 1])
    part(g, geo.cyl(0.3, 0.3, 0.06, 16), mat("#3a3a40"), s * 0.65, 0.3, 0.42, { rx: Math.PI / 2 });
  // Glass case with mangoes and mounds of sticky rice.
  part(
    g,
    geo.rbox(1.4, 0.45, 0.6, 0.04),
    glows(mat("#dff4ff", { rough: 0.1, emissive: "#fff6dc", emissiveIntensity: 0.15 }), 1.2),
    0,
    1.45,
    -0.05,
  );
  for (let i = 0; i < 7; i++)
    part(
      g,
      geo.sphere(0.09, 10, 8),
      mat(i % 2 ? "#ffc23a" : "#ffb02e", { rough: 0.5 }),
      -0.55 + i * 0.18,
      1.29,
      -0.15,
      { sx: 0.8, sz: 1.3, shadow: false },
    );
  for (let i = 0; i < 4; i++)
    part(g, geo.sphere(0.1, 10, 6), mat("#f6f2ea"), -0.45 + i * 0.3, 1.27, 0.08, { sy: 0.6, shadow: false });
  part(g, geo.cyl(0.03, 0.03, 2.1, 6), mat("#f6f2ea"), 0.7, 1.9, 0.3);
  const um = group(g, 0.7, 0, 0.3);
  part(um, new THREE.ConeGeometry(1.0, 0.35, 12, 1, true), mat("#ffd23f"), 0, 2.95, 0);
  part(um, new THREE.ConeGeometry(1.02, 0.36, 12, 1, true, 0, Math.PI / 3), mat("#e8423c"), 0, 2.95, 0);
  part(um, new THREE.ConeGeometry(1.02, 0.36, 12, 1, true, Math.PI, Math.PI / 3), mat("#e8423c"), 0, 2.95, 0);
  const sign = signPlane(SIGN_MANGO, 1.5, 0.38);
  sign.position.set(0, 0.75, 0.41);
  g.add(sign);
  ctx.physics.box(
    x,
    0.7,
    z,
    0.85 * Math.abs(Math.cos(rot)) + 0.45 * Math.abs(Math.sin(rot)),
    0.7,
    0.45 * Math.abs(Math.cos(rot)) + 0.85 * Math.abs(Math.sin(rot)),
  );
  ctx.blocked.push({ x0: x - 1.2, x1: x + 1.2, z0: z - 1.2, z1: z + 1.2 });
  const at = new THREE.Vector3(x + Math.sin(rot) * 1.0, 0, z + Math.cos(rot) * 1.0);
  ctx.interactables.push({
    pos: () => at,
    radius: 1.2,
    icon: "🥭",
    label: t("act.buy"),
    enabled: () => true,
    act: () => treat(ctx, gift, at, "#ffb02e"),
    onUse: { bread: null, squirtGun: null, snowball: null },
  });
}

/**
 * Thai iced tea stall: a counter with a big orange jug and a rack of tea bags. Buying one drops a
 * bag that bounces around (the first one is a gift). Faces +z before rotation.
 */
export function teaStall(ctx: GameCtx, x: number, z: number, rot: number, gift: GiftInfo) {
  const g = group(ctx.scene, x, 0, z, rot);
  part(g, geo.rbox(1.8, 0.95, 0.7, 0.05), mat("#f6f2ea"), 0, 0.48, 0);
  part(g, geo.box(1.82, 0.12, 0.72), mat("#f08a2c"), 0, 0.9, 0);
  part(
    g,
    geo.cyl(0.18, 0.18, 0.5, 14),
    glows(mat("#f08a2c", { rough: 0.2, emissive: "#ff9a3c", emissiveIntensity: 0.1 }), 0.8),
    -0.5,
    1.21,
    -0.05,
  );
  part(g, geo.cyl(0.12, 0.12, 0.3, 12), mat("#f6f2ea"), 0.1, 1.11, -0.05);
  for (const s of [-1, 1]) part(g, geo.cyl(0.03, 0.03, 1.5, 6), mat("#8e98a3"), s * 0.85, 1.7, -0.3);
  part(g, geo.box(1.8, 0.04, 0.04), mat("#8e98a3"), 0, 2.2, -0.3);
  // Bags hanging on strings from the rail.
  const wx = new THREE.Vector3();
  for (let i = 0; i < 7; i++) {
    const lx = -0.75 + i * 0.25;
    wx.set(lx, 1.85 + (i % 2) * 0.08, -0.3)
      .applyEuler(new THREE.Euler(0, rot, 0))
      .add(new THREE.Vector3(x, 0, z));
    ctx.inst.add("bkTeaBag", m4(wx.x, wx.y, wx.z, rot));
    part(g, geo.box(0.01, 0.2, 0.01), mat("#f6f2ea"), lx, 2.1 - (i % 2) * 0.04, -0.3, { shadow: false });
  }
  part(g, geo.rbox(2.0, 0.08, 1.1, 0.03), mat("#f08a2c"), 0, 2.5, 0.05, { rx: 0.12 });
  for (const s of [-1, 1]) part(g, geo.cyl(0.03, 0.03, 2.5, 6), mat("#8e98a3"), s * 0.95, 1.25, 0.5);
  const sign = signPlane(SIGN_TEA, 1.3, 0.34);
  sign.position.set(0, 0.5, 0.36);
  g.add(sign);
  ctx.physics.box(
    x,
    0.5,
    z,
    0.9 * Math.abs(Math.cos(rot)) + 0.35 * Math.abs(Math.sin(rot)),
    0.5,
    0.35 * Math.abs(Math.cos(rot)) + 0.9 * Math.abs(Math.sin(rot)),
  );
  ctx.blocked.push({ x0: x - 1.2, x1: x + 1.2, z0: z - 1, z1: z + 1 });

  const front = new THREE.Vector3(Math.sin(rot), 0, Math.cos(rot));
  const at = new THREE.Vector3(x, 0, z).addScaledVector(front, 0.95);
  const drop = new THREE.Vector3(x, 1.1, z).addScaledVector(front, 0.45);
  const bags: { body: RAPIER.RigidBody; mesh: THREE.Object3D }[] = [];
  const bagGeo = teaBagGeo();
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: 1.1,
    icon: "🧋",
    label: t("act.buy"),
    enabled: () => true,
    act: () => {
      ctx.sfx.pop();
      if (ctx.progress.giveGift(gift)) return;
      if (bags.length >= 6) {
        const old = bags.shift()!;
        ctx.physics.world.removeRigidBody(old.body);
        old.mesh.removeFromParent();
        ctx.dynamics.splice(
          ctx.dynamics.findIndex((d) => d.body === old.body),
          1,
        );
      }
      const mesh = new THREE.Group();
      part(mesh, bagGeo, mat("#f08a2c"));
      part(mesh, geo.cyl(0.008, 0.008, 0.22, 4), mat("#ffffff"), 0.03, 0.17, 0, { rz: 0.3 });
      ctx.scene.add(mesh);
      const body = ctx.physics.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(drop.x, drop.y, drop.z)
          .setLinvel(front.x * 1.8, 1.5, front.z * 1.8)
          .setAngvel({ x: Math.random() * 3, y: 0, z: 4 }),
      );
      ctx.physics.world.createCollider(
        RAPIER.ColliderDesc.ball(0.1).setDensity(0.6).setRestitution(0.5).setFriction(0.7),
        body,
      );
      const entry = { body, mesh };
      bags.push(entry);
      ctx.dynamics.push(entry);
    },
  });
}

/** Noodle cart with a steaming pot. */
export function noodleCart(ctx: GameCtx, x: number, z: number, rot: number) {
  const g = group(ctx.scene, x, 0, z, rot);
  part(g, geo.rbox(1.5, 0.85, 0.75, 0.05), mat("#e8423c"), 0, 0.75, 0);
  part(g, geo.box(1.6, 0.05, 0.85), mat("#cfd4d9"), 0, 1.2, 0);
  part(g, geo.cyl(0.25, 0.22, 0.35, 16), mat("#cfd4d9"), -0.35, 1.4, 0);
  for (let i = 0; i < 4; i++)
    part(
      g,
      geo.cyl(0.08, 0.06, 0.08, 10),
      mat(["#ffffff", "#ffd23f", "#e8a03c", "#3fbf6a"][i]),
      0.15 + i * 0.16,
      1.27,
      0.1,
    );
  for (const s of [-1, 1])
    part(g, geo.cyl(0.25, 0.25, 0.05, 14), mat("#3a3a40"), s * 0.6, 0.27, 0.4, { rx: Math.PI / 2 });
  part(g, geo.box(1.5, 0.05, 0.05), mat("#8e98a3"), 0, 2.1, -0.3);
  for (const s of [-1, 1]) part(g, geo.cyl(0.025, 0.025, 1.0, 6), mat("#8e98a3"), s * 0.72, 1.65, -0.3);
  const sign = signPlane(0, 1.4, 0.36);
  sign.position.set(0, 0.75, 0.38);
  g.add(sign);
  ctx.physics.box(
    x,
    0.7,
    z,
    0.8 * Math.abs(Math.cos(rot)) + 0.4 * Math.abs(Math.sin(rot)),
    0.7,
    0.4 * Math.abs(Math.cos(rot)) + 0.8 * Math.abs(Math.sin(rot)),
  );
  ctx.blocked.push({ x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 });
  const pot = new THREE.Vector3(-0.35, 1.6, 0).applyEuler(new THREE.Euler(0, rot, 0)).add(new THREE.Vector3(x, 0, z));
  squirtTargets.push({
    pos: pot,
    r: 0.5,
    hit: () => {
      // Water on a hot pot: a big hiss of steam.
      ctx.sfx.noise(0.7, { vol: 0.12, freq: 3500, q: 0.6 });
      for (let i = 0; i < 18; i++)
        ctx.fx.dust.spawn(
          pot.clone(),
          new THREE.Vector3((Math.random() - 0.5) * 1.6, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 1.6),
          {
            life: 1.6,
            size: 0.16,
            drag: 1.5,
            color: "#ffffff",
          },
        );
    },
  });
  let t0 = 0;
  ctx.updaters.push((dt) => {
    t0 -= dt;
    if (t0 > 0) return;
    t0 = 0.12;
    const p = ctx.playerPos;
    if (Math.hypot(p.x - x, p.z - z) > 25) return;
    ctx.fx.dust.spawn(
      pot.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0, (Math.random() - 0.5) * 0.2)),
      new THREE.Vector3(0.05, 0.5, 0),
      {
        life: 1.4,
        size: 0.09,
        drag: 0.5,
        color: "#ffffff",
      },
    );
  });
}
