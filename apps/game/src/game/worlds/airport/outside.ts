import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, glows, mat, part, group, m4 } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { buildTerrain, buildWater, buildClouds } from "../../scenery";
import { plantTree } from "../../trees";
import { STATION, X1, Z0, Z1 } from "./layout";
import type { AirportTheme } from "./themes";

/**
 * The world outside the glass. She can't walk out there (the building's walls and bounds keep her
 * in), so nothing here has colliders: it only has to look right from inside. The apron is to the
 * north (−z), landside to the south (+z): a drop-off curb with a bus and taxis, a car park, and
 * the train's track running away beside the road.
 *
 * - sea (Kansai): a man-made island with seawalls in the sea, the track and road leaving over a
 *   long low bridge, hazy hills on the mainland.
 * - tropical (Bangkok): flat green land with palms and a skyline far away; the track climbs onto a
 *   viaduct like a skytrain.
 * - fields (Vienna): fields in stripes, rows of trees, wind turbines turning on the horizon.
 */
export function outside(ctx: GameCtx, th: AirportTheme, rnd: () => number) {
  const sea = th.outside === "sea";
  buildTerrain(ctx, {
    half: 180,
    step: 6,
    extraX: [ISLAND.x0, ISLAND.x0 - 0.05, ISLAND.x1, ISLAND.x1 + 0.05],
    extraZ: [ISLAND.z0, ISLAND.z0 - 0.05, ISLAND.z1, ISLAND.z1 + 0.05],
    height: (x, z) => (!sea || onIsland(x, z) ? 0 : -3.5),
    color: (x, z, y, out) => {
      if (y < -1) out.set("#6f8a8c");
      else if (z < Z0 + 0.5 && onIsland(x, z)) out.set("#c4c8cc"); // apron concrete
      else if (sea) out.set("#d5d7d6");
      else if (th.outside === "tropical")
        out.set(Math.sin(x * 0.05) + Math.cos(z * 0.07) > 0.6 ? "#7fc25e" : "#8fcf6a");
      else out.set(FIELDS[Math.abs(Math.floor((x + z * 0.35) / 22)) % FIELDS.length]);
    },
  });
  if (sea) {
    buildWater(ctx, { y: SEA, foamR: null, color: "#4fb8d8" });
    seawall(ctx);
    hills(ctx, { col: "#7fa3a0", haze: "#cfe2ee", from: 0.2, to: 2.6, n: 14, r: 260, h: [18, 44] });
  } else {
    // Ground beyond the terrain grid, out to the horizon.
    part(
      ctx.scene,
      new THREE.CircleGeometry(700, 48),
      mat(th.outside === "tropical" ? "#86c763" : "#9cc56e", { rough: 1 }),
      0,
      -0.1,
      0,
      { rx: -Math.PI / 2, shadow: false },
    );
  }
  buildClouds(ctx, rnd);
  track(ctx, th);
  landside(ctx, th, rnd);
  if (th.outside === "tropical") {
    skyline(ctx, rnd);
    palms(ctx, rnd);
  }
  if (th.outside === "fields") {
    hills(ctx, { col: "#6f9a62", haze: "#d6e6ea", from: 1.9, to: 4.3, n: 10, r: 240, h: [16, 34] });
    for (let x = -150; x <= 160; x += 9)
      for (const z of [-78, 64]) if (rnd() < 0.8) farTree(ctx, x + rnd() * 3, z + rnd() * 3, 1.2 + rnd() * 0.5, rnd);
    for (let z = 52; z < 170; z += 10) if (rnd() < 0.8) farTree(ctx, -14 + rnd() * 2, z, 1.1 + rnd() * 0.4, rnd);
    turbines(ctx);
  }
}

/** Where the paved ground ends (and, at Kansai, the island and its seawalls). */
const ISLAND = { x0: -74, x1: 84, z0: -66, z1: 46 };
const onIsland = (x: number, z: number) => x >= ISLAND.x0 && x <= ISLAND.x1 && z >= ISLAND.z0 && z <= ISLAND.z1;
const SEA = -0.6;
const FIELDS = ["#a9cf6a", "#d9c66a", "#8fbf5e", "#c7d47a", "#9fc66a", "#e0cf86"];
/** How far the track runs out before it disappears. */
const TRACK_END = Z1 + 230;

/** The skytrain climbs onto a viaduct once it's outside: the track's height along z. */
export function trackY(th: AirportTheme, z: number) {
  if (th.outside !== "tropical") return 0;
  return Math.min(7, Math.max(0, (z - (Z1 + 10)) * 0.07));
}

/** The track bed, sleepers and rails from the glass out to the horizon, with catenary masts. */
function track(ctx: GameCtx, th: AirportTheme) {
  const tx = STATION.track;
  const bed = mat("#8d8a82", { rough: 0.95 });
  const rail = mat("#c3ccd5", { rough: 0.3 });
  ctx.inst.define("outSleeper", geo.box(2.2, 0.06, 0.24), mat("#9a8a76", { rough: 0.9 }), false);
  ctx.inst.define("mast", geo.box(0.16, 6, 0.16), mat("#8e9aa6"), false);
  ctx.inst.define("mastArm", geo.box(2.2, 0.1, 0.1), mat("#8e9aa6"), false);
  // Straight runs between bends, each one box: flat, then (Bangkok) up the ramp, then flat again.
  const knots = th.outside === "tropical" ? [Z1, Z1 + 10, Z1 + 10 + 7 / 0.07, TRACK_END] : [Z1, TRACK_END];
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[i];
    const b = knots[i + 1];
    const ya = trackY(th, a);
    const yb = trackY(th, b);
    const len = Math.hypot(b - a, yb - ya);
    const tilt = -Math.atan2(yb - ya, b - a);
    const g = group(ctx.scene, tx, (ya + yb) / 2, (a + b) / 2);
    g.rotation.x = tilt;
    part(g, geo.box(STATION.edge * 2, 0.04, len), bed, 0, 0.07, 0, { shadow: false });
    for (const s of [-1, 1]) part(g, geo.box(0.08, 0.1, len), rail, s * 0.72, 0.17, 0, { shadow: false });
    if (ya > 0 || yb > 0)
      part(g, geo.box(STATION.edge * 2 + 0.4, 1.0, len), mat("#cfcac0", { rough: 0.8 }), 0, -0.45, 0);
  }
  for (let z = Z1 + 0.4; z < TRACK_END; z += 0.7) ctx.inst.add("outSleeper", m4(tx, trackY(th, z) + 0.1, z));
  for (let z = Z1 + 8; z < TRACK_END; z += 16) {
    const y = trackY(th, z);
    ctx.inst.add("mast", m4(tx + STATION.edge + 0.5, y + 3, z));
    ctx.inst.add("mastArm", m4(tx + 0.6, y + 5.4, z));
    // The viaduct's pillars.
    if (y > 0.5) part(ctx.scene, geo.box(1.4, y - 0.95, 1.4), mat("#cfcac0", { rough: 0.8 }), tx, (y - 0.95) / 2, z);
  }
  if (th.outside === "sea") {
    // The long low bridge to the mainland carries the track and the road side by side.
    const z0 = ISLAND.z1;
    const L = TRACK_END - z0;
    part(ctx.scene, geo.box(15, 0.5, L - 0.02), mat("#d8dde3", { rough: 0.6 }), 4, -0.2, z0 + L / 2, { shadow: false });
    ctx.inst.define("pier", geo.cyl(0.6, 0.8, 1, 10), mat("#c9c6bf", { rough: 0.9 }), false);
    for (let z = z0 + 12; z < TRACK_END; z += 24)
      for (const x of [-1.5, 9.5]) ctx.inst.add("pier", m4(x, (SEA - 2 - 0.4) / 2, z, 0, 1, 2.4 - SEA, 1));
    for (const x of [-3.41, 11.41])
      part(ctx.scene, geo.box(0.2, 0.9, L - 0.04), mat("#eef2f5", { rough: 0.5 }), x, 0.45, z0 + L / 2, {
        shadow: false,
      });
  }
}

/**
 * Landside: a drop-off curb along the glass east of the track with a bus and taxis, the road out
 * beside the track, lamp posts, and a car park to the west.
 */
function landside(ctx: GameCtx, th: AirportTheme, rnd: () => number) {
  const asphalt = mat("#6e737c", { rough: 0.95 });
  const curbZ = Z1 + 1.8;
  part(
    ctx.scene,
    geo.box(X1 + 6 - 3, 0.1, curbZ - Z1),
    mat("#dcd8d0", { rough: 0.8 }),
    (3 + X1 + 6) / 2,
    0.05,
    (Z1 + curbZ) / 2,
    { shadow: false },
  );
  part(ctx.scene, geo.box(X1 + 6 - 3, 0.03, 6), asphalt, (3 + X1 + 6) / 2, 0.02, curbZ + 3, { shadow: false });
  part(ctx.scene, geo.box(6, 0.03, TRACK_END - curbZ - 0.04), asphalt, 7, 0.02, (curbZ + TRACK_END) / 2, {
    shadow: false,
  });
  ctx.inst.define("dash", geo.box(2, 0.01, 0.14), mat("#f2efe6"), false);
  for (let x = 12; x < X1 + 4; x += 4) ctx.inst.add("dash", m4(x, 0.04, curbZ + 3));
  for (let z = curbZ + 8; z < TRACK_END; z += 4) ctx.inst.add("dash", m4(7, 0.04, z, Math.PI / 2));
  ctx.inst.define("pole", geo.cyl(0.07, 0.09, 5, 8), mat("#8e9aa6"), false);
  ctx.inst.define(
    "poleLamp",
    geo.box(0.9, 0.16, 0.3),
    glows(mat("#fff6dc", { emissive: "#fff0c0", emissiveIntensity: 0.4 }), 3),
    false,
  );
  for (let z = curbZ + 10; z < TRACK_END; z += 18) {
    ctx.inst.add("pole", m4(10.6, 2.5, z));
    ctx.inst.add("poleLamp", m4(10.2, 5.0, z));
  }
  bus(ctx, th, 24, curbZ + 1.6);
  car(ctx, 13.5, curbZ + 1.4, 0, th.id === "kix" ? "#2f6b4f" : th.id === "bkk" ? "#ff6fa8" : "#f2f2ee", true);
  car(ctx, 17, curbZ + 1.4, 0, th.id === "bkk" ? "#5fd06a" : "#f2f2ee", true);
  car(ctx, 7.0 - 1.4, curbZ + 26, Math.PI / 2, "#ff8a5c");
  car(ctx, 7.0 + 1.4, curbZ + 48, -Math.PI / 2, "#7aa6ff");
  // Car park west of the track.
  const cols = ["#ff6b6b", "#ffffff", "#7aa6ff", "#ffd166", "#5d6470", "#a0e57c", "#ff9fd2"];
  part(ctx.scene, geo.box(26, 0.03, 16), asphalt, -17, 0.02, Z1 + 10, { shadow: false });
  ctx.inst.define("bay", geo.box(0.1, 0.01, 3.4), mat("#f2efe6"), false);
  for (let i = 0; i < 7; i++) {
    for (let row = 0; row < 2; row++) {
      ctx.inst.add("bay", m4(-28.8 + i * 3.6, 0.04, Z1 + 6 + row * 8));
      if (rnd() < 0.3) continue;
      car(ctx, -27 + i * 3.6, Z1 + 6 + row * 8, Math.PI / 2 + (row ? Math.PI : 0), cols[(i + row * 3) % cols.length]);
    }
  }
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
}

/** Airport bus: white with a stripe in the airport's color. */
function bus(ctx: GameCtx, th: AirportTheme, x: number, z: number) {
  const g = group(ctx.scene, x, 0, z);
  part(g, geo.rbox(9, 2.8, 2.5, 0.3), mat("#f7f9fb", { rough: 0.4 }), 0, 1.75, 0);
  part(g, geo.box(9.02, 0.3, 2.52), mat(th.colors.accent), 0, 1.0, 0);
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
}

/** Concrete seawalls around the island, foam where the waves hit and tetrapods at the foot. */
function seawall(ctx: GameCtx) {
  const { x0, x1, z0, z1 } = ISLAND;
  const concrete = mat("#c9c6bf", { rough: 0.95 });
  const W = x1 - x0;
  const D = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  for (const [x, z, w, d] of [
    [cx, z0 - 0.3, W + 1.2, 0.6],
    [cx, z1 + 0.3, W + 1.2, 0.6],
    [x0 - 0.3, cz, 0.6, D],
    [x1 + 0.3, cz, 0.6, D],
  ])
    part(ctx.scene, geo.box(w, 4, d), concrete, x, -1.75, z, { shadow: false });
  // A low parapet along the top, open where the bridge leaves.
  const parapet = mat("#d8d4cc");
  for (const [x, z, w, d] of [
    [cx, z0 + 0.15, W, 0.3],
    [(x0 - 3.6) / 2, z1 - 0.15, -3.6 - x0, 0.3],
    [(x1 + 11.6) / 2, z1 - 0.15, x1 - 11.6, 0.3],
    [x0 + 0.15, cz, 0.3, D],
    [x1 - 0.15, cz, 0.3, D],
  ])
    part(ctx.scene, geo.box(w, 0.5, d), parapet, x, 0.25, z);
  const foamM = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6, depthWrite: false });
  const fg: THREE.BufferGeometry[] = [];
  for (const [x, z, w, d] of [
    [cx, z0 - 1.6, W + 5, 1.2],
    [cx, z1 + 1.6, W + 5, 1.2],
    [x0 - 1.6, cz, 1.2, D + 2],
    [x1 + 1.6, cz, 1.2, D + 2],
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
  for (const d of [
    [0, 1, 0],
    [0.94, -0.33, 0],
    [-0.47, -0.33, 0.82],
    [-0.47, -0.33, -0.82],
  ] as [number, number, number][]) {
    const c = new THREE.CylinderGeometry(0.16, 0.3, 0.75, 7).translate(0, 0.38, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d)));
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
  for (let x = x0; x <= x1; x += 2) {
    place(x + r(), z0 - 1.2 - r());
    if (x < -4 || x > 12) place(x + r(), z1 + 1.2 + r());
  }
  for (let z = z0; z <= z1; z += 2) {
    place(x0 - 1.2 - r(), z + r());
    place(x1 + 1.2 + r(), z + r());
  }
}

/** Hazy hills far away on an arc (angles in radians, 0 = +x, π/2 = +z). */
function hills(
  ctx: GameCtx,
  o: { col: string; haze: string; from: number; to: number; n: number; r: number; h: [number, number] },
) {
  const haze = new THREE.Color(o.haze);
  const parts: THREE.BufferGeometry[] = [];
  let seed = 3;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < o.n; i++) {
    const a = o.from + (i / o.n) * (o.to - o.from) + (r() - 0.5) * 0.2;
    const R = o.r + r() * 50;
    const h = o.h[0] + r() * (o.h[1] - o.h[0]);
    const w = h * (3 + r() * 1.5);
    const g = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(w, h, w * 0.5);
    g.rotateY(-a + Math.PI / 2);
    g.translate(Math.cos(a) * R, -1, Math.sin(a) * R);
    g.deleteAttribute("uv");
    const c = new THREE.Color(o.col).lerp(haze, 0.35 + r() * 0.25);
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

/** Towers of the city far away to the south and east, faded into the haze. One mesh. */
function skyline(ctx: GameCtx, rnd: () => number) {
  const haze = new THREE.Color("#e6dccb");
  const pal = ["#e8e4dc", "#c9d6e0", "#f0d9b8", "#b8c4cc", "#e2c7c0", "#d0dccf"];
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, c: THREE.Color) => {
    g.deleteAttribute("uv");
    g.deleteAttribute("normal");
    const ng = g.index ? g.toNonIndexed() : g;
    ng.computeVertexNormals();
    const col = new Float32Array(ng.attributes.position.count * 3);
    for (let k = 0; k < ng.attributes.position.count; k++) col.set([c.r, c.g, c.b], k * 3);
    ng.setAttribute("color", new THREE.BufferAttribute(col, 3));
    parts.push(ng);
  };
  for (let i = 0; i < 46; i++) {
    const a = 0.5 + (i / 46) * 1.6 + (rnd() - 0.5) * 0.06;
    const R = 200 + rnd() * 70;
    const h = 18 + rnd() * rnd() * 70;
    const w = 7 + rnd() * 9;
    const c = new THREE.Color(pal[Math.floor(rnd() * pal.length)]).lerp(haze, 0.35 + ((R - 200) / 70) * 0.25);
    const x = Math.cos(a) * R;
    const z = Math.sin(a) * R;
    add(new THREE.BoxGeometry(w, h, w).translate(x, h / 2, z), c);
    if (rnd() < 0.3)
      add(
        new THREE.BoxGeometry(w * 0.6, h * 0.15, w * 0.6).translate(x, h + h * 0.075, z),
        c.clone().multiplyScalar(0.94),
      );
  }
  const m = new THREE.Mesh(
    mergeGeometries(parts)!,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, fog: false }),
  );
  m.userData.dynamic = true;
  ctx.scene.add(m);
}

/** A tree out in the fields, behind the glass: the lighter build, no collider. */
function farTree(ctx: GameCtx, x: number, z: number, s: number, rnd: () => number) {
  plantTree(ctx, rnd() < 0.75 ? "keyaki" : "linden", x, z, { s: s * 0.8, rnd, lite: true, solid: false, block: false });
}

/** Coconut palms along the road and around the apron's edge. */
function palms(ctx: GameCtx, rnd: () => number) {
  ctx.inst.define("palmTrunk", geo.cyl(0.14, 0.22, 1, 7), mat("#a3825f"));
  const frond = new THREE.IcosahedronGeometry(1, 1);
  frond.scale(0.32, 0.05, 1.5);
  frond.translate(0, 0, 1.4);
  ctx.inst.define("palmFrond", frond, mat("#ffffff", { rough: 0.9 }));
  const greens = ["#4f9e3f", "#5cad46", "#3f8f3a", "#6bb84e"];
  const palm = (x: number, z: number) => {
    const h = 6 + rnd() * 3;
    const lean = (rnd() - 0.5) * 0.2;
    ctx.inst.add("palmTrunk", m4(x, h / 2, z, 0, 1, h, 1, lean));
    const tx = x;
    const ty = h;
    const tz = z + Math.sin(lean) * h * 0.5;
    for (let i = 0; i < 8; i++) {
      const yaw = (i / 8) * Math.PI * 2 + rnd() * 0.4;
      const droop = 0.3 + rnd() * 0.4;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(droop, yaw, 0, "YXZ"));
      ctx.inst.add(
        "palmFrond",
        new THREE.Matrix4().compose(new THREE.Vector3(tx, ty, tz), q, new THREE.Vector3(1, 1, 1)),
        greens[i % 4],
      );
    }
  };
  for (let z = Z1 + 14; z < Z1 + 120; z += 11) {
    palm(12.5 + rnd(), z);
    palm(-6 - rnd(), z + 5);
  }
  for (let x = ISLAND.x0; x < ISLAND.x1; x += 14) {
    palm(x + rnd() * 4, ISLAND.z0 - 6 - rnd() * 4);
    if (x < -34 || x > 12) palm(x + rnd() * 4, Z1 + 26 + rnd() * 6);
  }
}

/** Wind turbines on the hills to the east and south, blades turning slowly. */
function turbines(ctx: GameCtx) {
  const white = mat("#f4f6f7", { rough: 0.5 });
  const spots: [number, number][] = [
    [150, 60],
    [175, 20],
    [160, -20],
    [140, 110],
    [190, 85],
    [100, 170],
  ];
  const rotors: THREE.Group[] = [];
  for (const [x, z] of spots) {
    const H = 34;
    part(ctx.scene, geo.cyl(0.6, 1.1, H, 10), white, x, H / 2, z, { shadow: false });
    // Faces the airport.
    const yaw = Math.atan2(-x, -z);
    const head = group(ctx.scene, x, H, z, yaw);
    part(head, geo.rbox(1.6, 1.6, 4, 0.5), white, 0, 0, -0.6, { shadow: false });
    const rotor = group(head, 0, 0, 1.6);
    rotor.userData.dynamic = true;
    part(rotor, geo.sphere(0.8, 12, 8), white, 0, 0, 0, { sz: 1.4, shadow: false });
    for (let i = 0; i < 3; i++) {
      const blade = group(rotor, 0, 0, 0);
      blade.rotation.z = (i / 3) * Math.PI * 2;
      part(blade, geo.box(1.0, 15, 0.25), white, 0.3, 8, 0, { shadow: false });
    }
    head.userData.dynamic = true;
    rotors.push(rotor);
  }
  ctx.updaters.push((dt) => {
    for (const [i, r] of rotors.entries()) r.rotation.z += dt * (0.5 + i * 0.05);
  });
}
