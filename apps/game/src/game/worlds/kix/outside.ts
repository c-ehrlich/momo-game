import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, glows, mat, part, group, m4, textTexture } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { lamp, tree } from "../../props";
import { bakeLocal } from "./planes";

/** The man-made island: x ∈ [X0, X1], z ∈ [Z0, Z1], with straight seawalls. */
export const X0 = -42;
export const X1 = 42;
export const Z0 = -34;
export const Z1 = 30;
export const SEA = -0.6;

/** Concrete seawall faces, a ring of foam and tetrapods piled at the foot. */
export function seawall(ctx: GameCtx) {
  const concrete = mat("#c9c6bf", { rough: 0.95 });
  const W = X1 - X0;
  const D = Z1 - Z0;
  const cx = (X0 + X1) / 2;
  const cz = (Z0 + Z1) / 2;
  for (const [x, z, w, d] of [
    [cx, Z0 - 0.3, W + 1.2, 0.6],
    [cx, Z1 + 0.3, W + 1.2, 0.6],
    [X0 - 0.3, cz, 0.6, D],
    [X1 + 0.3, cz, 0.6, D],
  ])
    part(ctx.scene, geo.box(w, 4, d), concrete, x, -1.75, z, { shadow: false });
  // Low parapet along the top.
  for (const [x, z, w, d] of [
    [cx, Z0 + 0.15, W, 0.3],
    [cx, Z1 - 0.15, W, 0.3],
    [X0 + 0.15, cz, 0.3, D],
    [X1 - 0.15, cz, 0.3, D],
  ])
    part(ctx.scene, geo.box(w, 0.5, d), mat("#d8d4cc"), x, 0.25, z);
  // Foam where the waves hit the wall.
  const foamM = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6, depthWrite: false });
  const fg: THREE.BufferGeometry[] = [];
  for (const [x, z, w, d] of [
    [cx, Z0 - 1.6, W + 5, 1.2],
    [cx, Z1 + 1.6, W + 5, 1.2],
    [X0 - 1.6, cz, 1.2, D + 2],
    [X1 + 1.6, cz, 1.2, D + 2],
  ]) {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    g.translate(x, SEA + 0.05, z);
    fg.push(g);
  }
  const foam = new THREE.Mesh(mergeGeometries(fg)!, foamM);
  foam.userData.dynamic = true;
  ctx.scene.add(foam);
  ctx.updaters.push((_dt, t) => (foamM.opacity = 0.35 + Math.sin(t * 0.9) * 0.2));
  // Tetrapods: four stubby legs pointing out from a center.
  const legs: THREE.BufferGeometry[] = [];
  const dirs = [
    [0, 1, 0],
    [0.94, -0.33, 0],
    [-0.47, -0.33, 0.82],
    [-0.47, -0.33, -0.82],
  ];
  for (const d of dirs) {
    const c = new THREE.CylinderGeometry(0.16, 0.3, 0.75, 7).translate(0, 0.38, 0);
    c.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(...(d as [number, number, number])),
      ),
    );
    legs.push(c);
  }
  ctx.inst.define("tetrapod", mergeGeometries(legs)!, mat("#bdb9b0", { rough: 0.95 }), false);
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const place = (x: number, z: number) =>
    ctx.inst.add(
      "tetrapod",
      m4(x, SEA - 0.1 + r() * 0.3, z, r() * 6, 0.9 + r() * 0.4, undefined, undefined, r() * 2, r() * 2),
    );
  for (let x = X0; x <= X1; x += 1.6) {
    place(x + r(), Z0 - 1.2 - r());
    place(x + r(), Z1 + 1.2 + r());
  }
  for (let z = Z0; z <= Z1; z += 1.6) {
    place(X0 - 1.2 - r(), z + r());
    place(X1 + 1.2 + r(), z + r());
  }
}

/** Hazy mainland hills far away to the east and south. */
export function mainland(ctx: GameCtx) {
  const haze = new THREE.Color("#cfe2ee");
  const parts: THREE.BufferGeometry[] = [];
  let seed = 3;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 14; i++) {
    const a = -0.4 + (i / 14) * 2.3 + (r() - 0.5) * 0.2;
    const R = 260 + r() * 50;
    const h = 18 + r() * 26;
    const w = h * (3 + r() * 1.5);
    const g = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(w, h, w * 0.5);
    g.rotateY(-a + Math.PI / 2);
    g.translate(Math.cos(a) * R, -1, Math.sin(a) * R);
    g.deleteAttribute("uv");
    const c = new THREE.Color("#7fa3a0").lerp(haze, 0.35 + r() * 0.25);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < g.attributes.position.count; k++) col.set([c.r, c.g, c.b], k * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    parts.push(g);
  }
  const m = new THREE.Mesh(
    mergeGeometries(parts)!,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false }),
  );
  m.userData.dynamic = true;
  ctx.scene.add(m);
}

/** A simple car: body, cabin, wheels. Faces +x before rotation. */
function car(ctx: GameCtx, x: number, z: number, ry: number, color: string, taxi = false) {
  const g = group(ctx.scene, x, 0, z, ry);
  part(g, geo.rbox(3.0, 0.75, 1.5, 0.2), mat(color, { rough: 0.4 }), 0, 0.6, 0);
  part(g, geo.rbox(1.7, 0.6, 1.36, 0.18), mat("#cdeaf2", { rough: 0.15 }), -0.15, 1.2, 0);
  if (taxi)
    part(
      g,
      geo.rbox(0.5, 0.2, 0.3, 0.05),
      glows(mat("#fff6d8", { emissive: "#ffe6a0", emissiveIntensity: 0.3 }), 2),
      -0.15,
      1.6,
      0,
    );
  for (const sx of [-1, 1])
    for (const sz of [-0.68, 0.68])
      part(g, geo.cyl(0.3, 0.3, 0.2, 12), mat("#2b2d33"), sx * 0.95, 0.3, sz, { rx: Math.PI / 2 });
  ctx.physics.box(
    x,
    0.7,
    z,
    1.5 * Math.abs(Math.cos(ry)) + 0.75 * Math.abs(Math.sin(ry)),
    0.7,
    1.5 * Math.abs(Math.sin(ry)) + 0.75 * Math.abs(Math.cos(ry)),
  );
}

/** Airport limousine bus: white with a sky-blue stripe. */
function bus(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, 0, z);
  part(g, geo.rbox(9, 2.8, 2.5, 0.3), mat("#f7f9fb", { rough: 0.4 }), 0, 1.75, 0);
  part(g, geo.box(9.02, 0.3, 2.52), mat("#3fa0e0"), 0, 1.0, 0);
  part(
    g,
    geo.box(8.2, 0.85, 2.54),
    glows(mat("#3b5577", { rough: 0.2, emissive: "#ffe6a8", emissiveIntensity: 0.06 }), 1.4),
    -0.2,
    2.4,
    0,
  );
  part(g, geo.box(0.06, 1.4, 2.2), mat("#3b5577", { rough: 0.2 }), 4.5, 2.1, 0);
  for (const sx of [-3, 3])
    for (const sz of [-1.15, 1.15])
      part(g, geo.cyl(0.5, 0.5, 0.3, 14), mat("#2b2d33"), sx, 0.5, sz, { rx: Math.PI / 2 });
  ctx.physics.box(x, 1.6, z, 4.5, 1.6, 1.25);
}

/**
 * Landside: the curb, the road with a bus and taxis, a grass median with trees and lamps, a car
 * park, the railway station where the bridge to the mainland starts, and an observation deck.
 */
export function landside(ctx: GameCtx, rnd: () => number, o: { curbZ: number; deckGiftY: number }) {
  const curb0 = o.curbZ;
  const road0 = curb0 + 2.2;
  const road1 = road0 + 6.6;
  const med1 = road1 + 1.6;
  // Sidewalk (slightly raised) and road.
  part(
    ctx.scene,
    geo.box(X1 - X0 - 1, 0.1, road0 - curb0),
    mat("#dcd8d0", { rough: 0.8 }),
    0,
    0.05,
    (curb0 + road0) / 2,
    { shadow: false },
  );
  ctx.physics.box(0, 0.05, (curb0 + road0) / 2, (X1 - X0 - 1) / 2, 0.05, (road0 - curb0) / 2);
  part(
    ctx.scene,
    geo.box(X1 - X0 - 1, 0.03, road1 - road0),
    mat("#6e737c", { rough: 0.95 }),
    0,
    0.015,
    (road0 + road1) / 2,
    { shadow: false },
  );
  ctx.inst.define("dash", geo.box(2, 0.01, 0.14), mat("#f2efe6"), false);
  for (let x = X0 + 2; x < X1 - 2; x += 4) ctx.inst.add("dash", m4(x, 0.035, (road0 + road1) / 2));
  // Grass median with trees and lamps.
  part(ctx.scene, geo.box(X1 - X0 - 1, 0.18, med1 - road1), mat("#9fd27a", { rough: 1 }), 0, 0.09, (road1 + med1) / 2, {
    shadow: false,
  });
  ctx.physics.box(0, 0.09, (road1 + med1) / 2, (X1 - X0 - 1) / 2, 0.09, (med1 - road1) / 2);
  for (let x = X0 + 4; x < X1 - 3; x += 7) {
    tree(ctx, x, (road1 + med1) / 2, 0.75 + rnd() * 0.2, "green", rnd, 0.18);
    if (x + 3.5 < X1 - 3) lamp(ctx, x + 3.5, (road1 + med1) / 2);
  }
  bus(ctx, -16, road0 + 1.5);
  car(ctx, 2, road0 + 1.2, 0, "#2f6b4f", true);
  car(ctx, 6, road0 + 1.2, 0, "#f2f2ee", true);
  car(ctx, -4, road1 - 1.4, Math.PI, "#ff8a5c");

  // Car park on the west side.
  const lot0 = med1 + 0.6;
  const cols = ["#ff6b6b", "#ffffff", "#7aa6ff", "#ffd166", "#5d6470", "#a0e57c", "#ff9fd2"];
  for (let i = 0; i < 7; i++) {
    for (let row = 0; row < 2; row++) {
      if (rnd() < 0.3) continue;
      car(
        ctx,
        -38 + i * 3.6,
        lot0 + 2 + row * 4.5,
        Math.PI / 2 + (row ? Math.PI : 0),
        cols[(i + row * 3) % cols.length],
      );
    }
  }
  ctx.inst.define("bay", geo.box(0.1, 0.01, 3.4), mat("#f2efe6"), false);
  for (let i = 0; i <= 7; i++)
    for (let row = 0; row < 2; row++) ctx.inst.add("bay", m4(-39.8 + i * 3.6, 0.02, lot0 + 2 + row * 4.5));

  // Railway station at the bridgehead.
  const sx = 15;
  const sz0 = lot0 + 0.5;
  const sz1 = Z1 - 0.4;
  const SH = 7;
  const sd = sz1 - sz0;
  part(ctx.scene, geo.rbox(14, SH, sd, 0.2), mat("#eef2f5", { rough: 0.4 }), sx, SH / 2, (sz0 + sz1) / 2);
  part(
    ctx.scene,
    geo.box(12, 2.2, 0.08),
    glows(mat("#9fd2ee", { rough: 0.15, emissive: "#fff2d0", emissiveIntensity: 0.06 }), 1.6),
    sx,
    4.4,
    sz0 - 0.03,
    { shadow: false },
  );
  part(
    ctx.scene,
    geo.box(4, 2.6, 0.08),
    glows(mat("#9fd2ee", { rough: 0.15, emissive: "#fff2d0", emissiveIntensity: 0.06 }), 1.6),
    sx,
    1.3,
    sz0 - 0.03,
    { shadow: false },
  );
  part(ctx.scene, geo.rbox(14.6, 0.4, sd + 0.6, 0.1), mat("#3fa0e0"), sx, SH + 0.1, (sz0 + sz1) / 2);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.9),
    glows(
      new THREE.MeshStandardMaterial({
        map: textTexture("🚆 えき", { bg: "#3fa0e0", fg: "#ffffff", w: 384, h: 108 }),
        emissive: "#ffffff",
        emissiveIntensity: 0.15,
        roughness: 0.5,
      }),
      0.7,
    ),
  );
  sign.position.set(sx, 6.2, sz0 - 0.06);
  sign.rotation.y = Math.PI;
  ctx.scene.add(sign);
  ctx.physics.box(sx, SH / 2, (sz0 + sz1) / 2, 7, SH / 2, sd / 2);

  bridge(ctx, sx, Z1);
  observationDeck(ctx, 33, (lot0 + Z1) / 2, o.deckGiftY);
  return { lot0 };
}

/** The long bridge to the mainland: a deck with truss sides on piers, and a train shuttling across. */
function bridge(ctx: GameCtx, x: number, z0: number) {
  const L = 560;
  const DY = 3.8;
  const zc = z0 + L / 2;
  part(ctx.scene, geo.box(7, 0.7, L), mat("#d8dde3", { rough: 0.6 }), x, DY, zc, { shadow: false });
  part(ctx.scene, geo.box(7.2, 0.15, L), mat("#9aa3ad"), x, DY - 0.42, zc, { shadow: false });
  ctx.inst.define("pier", geo.cyl(0.7, 0.9, 1, 10), mat("#c9c6bf", { rough: 0.9 }), false);
  for (let z = z0 + 14; z < z0 + L; z += 28)
    for (const s of [-1, 1]) ctx.inst.add("pier", m4(x + s * 2.4, (DY - 0.4 + SEA - 2) / 2, z, 0, 1, DY + 2.4, 1));
  // Truss: top chords and X bracing on both sides.
  const steel = mat("#e8edf2", { rough: 0.4 });
  const TH = 4;
  for (const s of [-1, 1]) part(ctx.scene, geo.box(0.3, 0.3, L), steel, x + s * 3.4, DY + TH, zc, { shadow: false });
  ctx.inst.define("brace", geo.box(0.18, 1, 0.18), steel, false);
  const bay = 7;
  const diag = Math.hypot(bay, TH);
  const ang = Math.atan2(bay, TH);
  for (let z = z0 + bay / 2; z < z0 + L; z += bay) {
    for (const s of [-1, 1]) {
      ctx.inst.add("brace", m4(x + s * 3.4, DY + TH / 2, z, 0, 1, diag, 1, ang));
      ctx.inst.add("brace", m4(x + s * 3.4, DY + TH / 2, z, 0, 1, diag, 1, -ang));
    }
    ctx.inst.add("brace", m4(x, DY + TH, z, 0, 1, 6.8, 1, 0, Math.PI / 2));
  }
  // The airport express: navy blue with round noses on both ends.
  const train = group(ctx.scene, x - 1.6, DY + 0.35, z0 + 200);
  train.userData.dynamic = true;
  const navy = mat("#2a3d8f", { rough: 0.35 });
  const win = glows(mat("#9fd2ee", { rough: 0.2, emissive: "#ffe6a8", emissiveIntensity: 0.05 }), 1.6);
  for (let c = 0; c < 3; c++) {
    const cz = (c - 1) * 9.2;
    part(train, geo.rbox(2.6, 2.7, 9, 0.5), navy, 0, 1.45, cz);
    part(train, geo.box(2.64, 0.6, 7.8), win, 0, 2.0, cz, { shadow: false });
    part(train, geo.box(2.64, 0.15, 9), mat("#ffd166"), 0, 0.9, cz, { shadow: false });
  }
  for (const s of [-1, 1]) {
    part(train, geo.sphere(1.3, 16, 12), navy, 0, 1.45, s * 13.8, { sz: 1.6, sy: 1.0 });
    part(
      train,
      geo.sphere(0.12, 8, 6),
      glows(mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 1 }), 2),
      s * 0.8,
      1.0,
      s * 15.5,
      { shadow: false },
    );
  }
  bakeLocal(train);
  const STOP = z0 + 16; // nose just reaching the station
  let tz = z0 + 520;
  let dir = -1;
  let wait = 0;
  ctx.updaters.push((dt) => {
    if (wait > 0) {
      wait -= dt;
      return;
    }
    const target = dir < 0 ? STOP : z0 + 560;
    const dist = Math.abs(target - tz);
    const v = Math.min(16, 1 + Math.sqrt(2 * 1.2 * dist));
    tz += dir * Math.min(v * dt, dist);
    if (dist < 0.02) {
      dir = -dir;
      wait = dir > 0 ? 8 : 14;
    }
    train.position.z = tz;
  });
}

/** Observation deck on stilts with stairs, coin binoculars and a view of the bridge. */
function observationDeck(ctx: GameCtx, cx: number, cz: number, H: number) {
  const W = 9;
  const D = 6;
  const wood = mat("#c98a55");
  part(ctx.scene, geo.rbox(W, 0.2, D, 0.05), wood, cx, H - 0.1, cz);
  ctx.physics.box(cx, H - 0.1, cz, W / 2, 0.1, D / 2);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      part(
        ctx.scene,
        geo.cyl(0.14, 0.14, H, 8),
        mat("#9aa3ad"),
        cx + sx * (W / 2 - 0.4),
        H / 2 - 0.1,
        cz + sz * (D / 2 - 0.4),
      );
  // Stairs up from the west.
  const steps = 8;
  const rise = H / steps;
  for (let k = 0; k < steps; k++) {
    const top = (k + 1) * rise;
    const x = cx - W / 2 - (steps - k - 0.5) * 0.5;
    part(ctx.scene, geo.box(0.5, top, 2), wood, x, top / 2, cz - D / 2 + 1.2);
    ctx.physics.box(x, top / 2, cz - D / 2 + 1.2, 0.25, top / 2, 1);
  }
  // Railings (open at the stair).
  const railM = mat("#e8edf2", { rough: 0.4 });
  const rails: [number, number, number, number][] = [
    [cx - W / 2, cz + D / 2, cx + W / 2, cz + D / 2],
    [cx - W / 2, cz - D / 2, cx + W / 2, cz - D / 2],
    [cx + W / 2, cz - D / 2, cx + W / 2, cz + D / 2],
    [cx - W / 2, cz - D / 2 + 2.4, cx - W / 2, cz + D / 2],
  ];
  for (const [ax, az, bx, bz] of rails) {
    const L = Math.hypot(bx - ax, bz - az);
    const alongX = Math.abs(bz - az) < 0.01;
    part(ctx.scene, geo.box(alongX ? L : 0.08, 0.08, alongX ? 0.08 : L), railM, (ax + bx) / 2, H + 1.0, (az + bz) / 2);
    part(
      ctx.scene,
      geo.box(alongX ? L : 0.03, 0.8, alongX ? 0.03 : L),
      mat("#cfeaf6", { rough: 0.15 }),
      (ax + bx) / 2,
      H + 0.55,
      (az + bz) / 2,
      { shadow: false },
    );
    ctx.physics.box((ax + bx) / 2, H + 0.75, (az + bz) / 2, alongX ? L / 2 : 0.08, 0.75, alongX ? 0.08 : L / 2);
  }
  // Coin binoculars pointing at the bridge.
  for (const dx of [-2, 2]) {
    const b = group(ctx.scene, cx + dx, H, cz + D / 2 - 0.7);
    part(b, geo.cyl(0.06, 0.1, 1.0, 8), mat("#3fa0e0"), 0, 0.5, 0);
    part(b, geo.rbox(0.5, 0.3, 0.4, 0.08), mat("#3fa0e0"), 0, 1.15, 0, { rx: -0.2 });
    for (const s of [-1, 1])
      part(b, geo.cyl(0.08, 0.08, 0.2, 10), mat("#2b3440"), s * 0.12, 1.2, 0.25, { rx: Math.PI / 2 - 0.2 });
    ctx.physics.cylinder(cx + dx, H + 0.5, cz + D / 2 - 0.7, 0.5, 0.12);
  }
  return { x0: cx - W / 2, x1: cx + W / 2, z0: cz - D / 2, z1: cz + D / 2, stairX0: cx - W / 2 - steps * 0.5 };
}

export const DECK = { cx: 33, H: 2.4 };
