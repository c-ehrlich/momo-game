import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, glows, mat, part, m4 } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import type { AirportTheme } from "./themes";
import { glass, frosted, glassStrip, wallCollider, signPlane, signText } from "./kit";
import {
  X0,
  X1,
  Z0,
  Z1,
  ZB,
  F2,
  SLAB,
  FLOOR,
  STATION,
  BAG_X,
  WELCOME_Z,
  ESC_DEP,
  ESC_ARR,
  ESC_W,
  SEC_X,
  ARCH_Z,
  ARR_X,
  GATES,
  ARR_GATE,
} from "./layout";

/** Height of the ceiling (the roof's underside) above a point inside the hall. */
export type RoofFn = (x: number, z: number) => number;

// Roofs reach a little past the walls on every side.
const RX0 = X0 - 3;
const RX1 = X1 + 3;
const RZ0 = Z0 - 2.5;
const RZ1 = Z1 + 2.5;
const MIDX = (X0 + X1) / 2;

// --- Kansai: the long wing ---------------------------------------------------------------------

const WING = { half: 50, tip: 33, ha: 10.4, hc: 17.6, hl: 11.2, thick: 0.6 };

function wingParts() {
  const { half, tip, ha, hc, hl, thick } = WING;
  const mid = (RZ0 + RZ1) / 2;
  const taper = (x: number) => {
    const a = Math.abs(x - MIDX);
    // Parabolic, so the tips end in points rather than round ends.
    return a <= tip ? 1 : Math.max(0, 1 - ((a - tip) / (half - tip)) ** 2);
  };
  const bez = (s: number) => (1 - s) * (1 - s) * ha + 2 * (1 - s) * s * hc + s * s * hl;
  const edges = (x: number) => {
    const k = taper(x);
    // The tips sweep slightly toward the airside, like a wing seen from above.
    const m = mid - (1 - k) * 4;
    return { k, za: m + (RZ0 - mid) * k, zl: m + (RZ1 - mid) * k };
  };
  const under: RoofFn = (x, z) => {
    const { k, za, zl } = edges(x);
    if (k <= 0 || z < za || z > zl) return 8;
    const s = (z - za) / (zl - za);
    return bez(s) * (0.55 + 0.45 * k) - thick * (0.5 + 0.5 * k);
  };
  return { half, thick, bez, edges, under };
}

/** The long, sweeping wing roof: an asymmetric arch across the hall, tapering to points at both ends. */
function wingRoof(ctx: GameCtx): RoofFn {
  const { half, thick, bez, edges, under } = wingParts();
  const NX = 180;
  const NS = 24;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const silver = new THREE.Color("#c8d1da");
  const ceil = new THREE.Color("#f3f6f8");
  const ceilRib = new THREE.Color("#bcc7d2");
  const shine = new THREE.Color("#e4ebf2");
  const c = new THREE.Color();
  const grid = (bottom: boolean) => {
    const base = pos.length / 3;
    for (let i = 0; i <= NX; i++) {
      const x = MIDX - half + (i / NX) * half * 2;
      const { k, za, zl } = edges(x);
      const ribby = Math.abs(((x + 300) % 3) - 1.5) < 0.25;
      for (let j = 0; j <= NS; j++) {
        const s = j / NS;
        const z = za + (zl - za) * s;
        let y = bez(s) * (0.55 + 0.45 * k);
        if (bottom) y -= thick * (0.5 + 0.5 * k);
        pos.push(x, y, z);
        c.copy(bottom ? (ribby ? ceilRib : ceil) : silver);
        if (!bottom) c.lerp(shine, 0.35 * Math.sin(s * Math.PI));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NS; j++) {
        const a = base + i * (NS + 1) + j;
        const b = a + NS + 1;
        if (bottom) idx.push(a, b, a + 1, b, b + 1, a + 1);
        else idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    return base;
  };
  const top = grid(false);
  const bot = grid(true);
  const at = (base: number, i: number, j: number) => base + i * (NS + 1) + j;
  for (let i = 0; i < NX; i++) {
    for (const j of [0, NS])
      idx.push(at(top, i, j), at(bot, i, j), at(top, i + 1, j), at(top, i + 1, j), at(bot, i, j), at(bot, i + 1, j));
  }
  for (const i of [0, NX]) {
    for (let j = 0; j < NS; j++)
      idx.push(at(top, i, j), at(bot, i, j), at(top, i, j + 1), at(top, i, j + 1), at(bot, i, j), at(bot, i, j + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const roof = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide }),
  );
  // No shadow: the hall stays bright and airy, as if lit through skylights.
  roof.castShadow = false;
  roof.receiveShadow = true;
  ctx.scene.add(roof);

  // Crisp raised silver ribs across the roof, every 3 m, following its curve.
  const W = 0.11;
  const H = 0.12;
  const rp: number[] = [];
  const ri: number[] = [];
  for (let x = MIDX - half + 1.5; x < MIDX + half; x += 3) {
    const { k, za, zl } = edges(x);
    if (k < 0.08) continue;
    const base = rp.length / 3;
    for (let j = 0; j <= NS; j++) {
      const s = j / NS;
      const z = za + (zl - za) * s;
      const y = bez(s) * (0.55 + 0.45 * k);
      rp.push(x - W, y - 0.02, z, x - W, y + H, z, x + W, y + H, z, x + W, y - 0.02, z);
    }
    for (let j = 0; j < NS; j++) {
      const a = base + j * 4;
      const b = a + 4;
      for (let f = 0; f < 3; f++) ri.push(a + f, b + f, a + f + 1, a + f + 1, b + f, b + f + 1);
    }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3));
  rg.setIndex(ri);
  rg.computeVertexNormals();
  part(ctx.scene, rg, mat("#8c99a8", { rough: 0.3 }), 0, 0, 0, { shadow: false });
  return under;
}

// --- Bangkok: a huge flat roof on deep trusses -------------------------------------------------

const TRUSS = { top: 15.2, deep: 2.6 };

/**
 * A huge flat roof held up by deep, exposed trusses that span the whole hall, white with gold
 * joints, and a gold band around the edge.
 */
function trussRoof(ctx: GameCtx, th: AirportTheme): RoofFn {
  const { top, deep } = TRUSS;
  const W = RX1 - RX0;
  const D = RZ1 - RZ0;
  const cx = (RX0 + RX1) / 2;
  const cz = (RZ0 + RZ1) / 2;
  part(ctx.scene, geo.box(W + 2, 0.5, D + 2), mat("#eef0f2", { rough: 0.5 }), cx, top + 0.25, cz, { shadow: false });
  part(ctx.scene, geo.box(W + 2.1, 0.35, D + 2.1), mat(th.colors.accent2, { rough: 0.35 }), cx, top + 0.62, cz, {
    shadow: false,
  });
  // The ceiling between the trusses: warm panels.
  part(
    ctx.scene,
    geo.box(W, 0.06, D),
    glows(mat("#fbf1dc", { emissive: "#ffe9c0", emissiveIntensity: 0.1 }), 0.6),
    cx,
    top - 0.03,
    cz,
    { shadow: false },
  );
  // Fish-belly trusses spanning z, every 7.5 m: a straight top chord, a bottom chord that sags in
  // the middle, and diagonals between them.
  const white = mat("#f4f4f2", { rough: 0.4 });
  ctx.inst.define("trussBar", geo.box(0.22, 1, 0.22), white, false);
  ctx.inst.define("trussKnot", geo.sphere(0.22, 10, 8), mat(th.colors.accent2, { rough: 0.35 }), false);
  const low = (z: number) => {
    const s = (z - cz) / (D / 2);
    return top - 0.3 - deep * (1 - s * s * 0.75);
  };
  const N = 16;
  const bar = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
    const d = new THREE.Vector3(bx - ax, by - ay, bz - az);
    const L = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    ctx.inst.add(
      "trussBar",
      new THREE.Matrix4().compose(
        new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2),
        q,
        new THREE.Vector3(1, L, 1),
      ),
    );
  };
  for (let x = MIDX - 30; x <= MIDX + 30.1; x += 7.5) {
    for (let i = 0; i < N; i++) {
      const za = RZ0 + (i / N) * D;
      const zb = RZ0 + ((i + 1) / N) * D;
      bar(x, top - 0.3, za, x, top - 0.3, zb);
      bar(x, low(za), za, x, low(zb), zb);
      bar(x, low(za), za, x, top - 0.3, zb);
      bar(x, top - 0.3, za, x, low(za), za);
      ctx.inst.add("trussKnot", m4(x, low(za), za));
    }
    // Tall tapering columns hold each truss up at both glass walls.
    for (const z of [Z0 - 1.2, Z1 + 1.2]) {
      const h = low(z);
      part(ctx.scene, geo.cyl(0.35, 0.55, h, 12), mat(th.colors.column, { rough: 0.35 }), x, h / 2, z);
    }
  }
  return (_x, z) => low(z) - 0.05;
}

// --- Vienna: a crisp box with a wooden ceiling --------------------------------------------------

const BOX = { top: 11.4 };

/** A flat, crisp roof: a red band around the edge outside, and warm wooden slats on the ceiling. */
function boxRoof(ctx: GameCtx, th: AirportTheme): RoofFn {
  const { top } = BOX;
  const W = RX1 - RX0 - 2;
  const D = RZ1 - RZ0 - 2;
  const cx = (RX0 + RX1) / 2;
  const cz = (RZ0 + RZ1) / 2;
  part(ctx.scene, geo.box(W, 0.8, D), mat("#f2f2f2", { rough: 0.4 }), cx, top + 0.4, cz, { shadow: false });
  part(ctx.scene, geo.box(W + 0.1, 0.4, D + 0.1), mat(th.colors.accent, { rough: 0.4 }), cx, top + 0.95, cz, {
    shadow: false,
  });
  part(ctx.scene, geo.box(W - 0.4, 0.05, D - 0.4), mat("#6b4a32", { rough: 0.8 }), cx, top - 0.02, cz, {
    shadow: false,
  });
  ctx.inst.define("slat", geo.box(0.16, 0.22, 1), mat("#c9a272", { rough: 0.7 }), false);
  for (let x = cx - W / 2 + 0.6; x < cx + W / 2 - 0.4; x += 0.45)
    ctx.inst.add("slat", m4(x, top - 0.15, cz, 0, 1, 1, D - 0.6));
  // Long light lines between the slats.
  for (const z of [-9, -3, 3, 9])
    part(
      ctx.scene,
      geo.box(W - 1, 0.06, 0.25),
      glows(mat("#fffaf0", { emissive: "#fff2d0", emissiveIntensity: 0.6 }), 2),
      cx,
      top - 0.3,
      z,
      { shadow: false },
    );
  // Slim white square columns.
  for (const x of [-22, -8, 8, 22]) {
    for (const z of [Z1 - 1.4]) {
      part(ctx.scene, geo.box(0.4, top, 0.4), mat(th.colors.column, { rough: 0.35 }), x, top / 2, z);
      ctx.physics.box(x, top / 2, z, 0.2, top / 2, 0.2);
    }
  }
  return () => top - 0.3;
}

/** The roof for this airport, returning the ceiling height. */
export function roof(ctx: GameCtx, th: AirportTheme): RoofFn {
  if (th.roof === "truss") return trussRoof(ctx, th);
  if (th.roof === "box") return boxRoof(ctx, th);
  const under = wingRoof(ctx);
  // Slim columns hold the wing up from the ground floor.
  for (const x of [-24, -12, 9, 24]) {
    const z = Z1 - 1.6;
    const h = under(x, z);
    ctx.inst.add("column", m4(x, h / 2, z, 0, 1, h, 1));
    ctx.physics.cylinder(x, h / 2, z, h / 2, 0.22);
  }
  return under;
}

// --- Floors, walls, glass -----------------------------------------------------------------------

/**
 * Floors (the ground floor and the balcony slab), the back wall under the balcony, the outer glass,
 * the partitions upstairs (security line, arrivals corridor) and the balcony railing.
 */
export function shell(ctx: GameCtx, th: AirportTheme, top: RoofFn) {
  const C = th.colors;
  const warm = { emissive: "#ffe4b5", emissiveIntensity: 0 };
  ctx.inst.define("mullion", geo.box(0.09, 1, 0.12), mat(C.frame, { rough: 0.35 }), false);
  ctx.inst.define("rail", geo.box(1, 0.9, 0.04), mat("#cfeaf6", { rough: 0.15 }), false);

  // Ground floor: the landside band, with a soft stripe leading from the station to check-in.
  const floorM = glows(mat(C.floor, { rough: 0.6, ...warm }), 0.35);
  part(ctx.scene, geo.box(X1 - X0, FLOOR, Z1 - ZB), floorM, (X0 + X1) / 2, FLOOR / 2, (Z1 + ZB) / 2, { shadow: false });
  part(ctx.scene, geo.box(X1 - X0 - 2, 0.01, 1.6), mat(C.band, { rough: 0.6 }), (X0 + X1) / 2, FLOOR + 0.005, 0, {
    shadow: false,
  });
  ctx.physics.box((X0 + X1) / 2, FLOOR / 2, (Z1 + ZB) / 2, (X1 - X0) / 2, FLOOR / 2, (Z1 - ZB) / 2);

  // The balcony: a slab along the whole hall, its edge a band of the accent color.
  part(ctx.scene, geo.box(X1 - X0, SLAB, ZB - Z0), floorM, (X0 + X1) / 2, F2 - SLAB / 2, (Z0 + ZB) / 2);
  part(
    ctx.scene,
    geo.box(X1 - X0, SLAB + 0.02, 0.06),
    mat(C.accent, { rough: 0.5 }),
    (X0 + X1) / 2,
    F2 - SLAB / 2,
    ZB + 0.03,
    { shadow: false },
  );
  part(ctx.scene, geo.box(X1 - X0 - 2, 0.01, 1.4), mat(C.band, { rough: 0.6 }), (X0 + X1) / 2, F2 + 0.005, -6.2, {
    shadow: false,
  });
  ctx.physics.box((X0 + X1) / 2, F2 - SLAB / 2, (Z0 + ZB) / 2, (X1 - X0) / 2, SLAB / 2, (ZB - Z0) / 2);

  // The back wall under the balcony (behind it: offices and baggage rooms she never sees).
  const wallH = F2 - SLAB;
  part(ctx.scene, geo.box(X1 - X0, wallH, 0.3), mat(C.wall), (X0 + X1) / 2, wallH / 2, ZB - 0.15);
  ctx.physics.box((X0 + X1) / 2, wallH / 2, ZB - 0.15, (X1 - X0) / 2, wallH / 2, 0.15);
  // Below the airside glass, outside: the terminal's solid lower floor.
  part(ctx.scene, geo.box(X1 - X0, F2, 0.3), mat("#d5d9dd", { rough: 0.7 }), (X0 + X1) / 2, F2 / 2, Z0 - 0.15);
  for (const x of [X0, X1])
    part(
      ctx.scene,
      geo.box(0.3, F2, ZB - Z0),
      mat("#d5d9dd", { rough: 0.7 }),
      x + (x < 0 ? -0.15 : 0.15),
      F2 / 2,
      (Z0 + ZB) / 2,
    );

  // Outer glass: the camera stops at it like at any wall, so it never looks in from outside.
  const ceiling = (x: number, z: number) => top(x, z) - 0.1;
  const panes: THREE.BufferGeometry[] = [];
  const glassWall = (x0: number, z0: number, x1: number, z1: number, bottom: number) => {
    glassStrip(panes, ctx, x0, z0, x1, z1, bottom, ceiling);
    ctx.physics.window(wallCollider(ctx, x0, z0, x1, z1, bottom, 18));
  };
  glassWall(X0, Z0, X1, Z0, F2);
  const tr = STATION.track;
  glassWall(X0, Z1, tr - 1.9, Z1, 0);
  glassWall(tr + 1.9, Z1, X1, Z1, 0);
  // Over the station's opening, where the train comes in.
  glassStrip(panes, ctx, tr - 1.9, Z1, tr + 1.9, Z1, 3.8, ceiling);
  part(ctx.scene, geo.box(3.8, 0.3, 0.4), mat(C.frame), tr, 3.75, Z1);
  for (const x of [X0, X1]) {
    glassWall(x, ZB, x, Z1, 0);
    glassWall(x, Z0, x, ZB, F2);
  }
  // Gate doors in the airside glass: frames and closed doors (the jet bridge is on the other side).
  for (const gx of [...GATES, ARR_GATE]) {
    const frame = mat(C.frame, { rough: 0.4 });
    for (const s of [-1, 1]) part(ctx.scene, geo.box(0.16, 2.6, 0.24), frame, gx + s * 1.1, F2 + 1.3, Z0 + 0.1);
    part(ctx.scene, geo.box(2.36, 0.24, 0.26), frame, gx, F2 + 2.7, Z0 + 0.1);
    part(ctx.scene, geo.box(2.04, 2.5, 0.08), mat(C.accent2, { rough: 0.4 }), gx, F2 + 1.25, Z0 + 0.08);
    part(ctx.scene, geo.box(1.4, 0.7, 0.09), glass(), gx, F2 + 1.8, Z0 + 0.08, { shadow: false });
  }

  // Partitions upstairs: low frosted glass, so the camera sees over them.
  const PH = 2.4;
  const partition = (x: number, z0: number, z1: number) => {
    part(ctx.scene, geo.box(0.06, PH, z1 - z0), frosted(), x, F2 + PH / 2, (z0 + z1) / 2, { shadow: false });
    part(ctx.scene, geo.box(0.12, 0.1, z1 - z0 + 0.02), mat(C.frame), x, F2 + PH, (z0 + z1) / 2, { shadow: false });
    wallCollider(ctx, x, z0, x, z1, F2, PH, true);
  };
  // The security line: the X-ray arch in the middle, the bag tunnel at z ≈ −10.
  partition(SEC_X, Z0, -10.9);
  partition(SEC_X, -9.1, ARCH_Z - 0.82);
  partition(SEC_X, ARCH_Z + 0.82, ZB);
  partition(ARR_X, Z0, ZB);
  signPlane(
    ctx,
    `🛬 ${signText(th, "sign.arrivals")}`,
    ARR_X - 0.05,
    F2 + PH + 0.5,
    -8,
    3,
    0.6,
    C.signBg,
    C.signFg,
    -Math.PI / 2,
  );
  signPlane(
    ctx,
    `🛬 ${signText(th, "sign.arrivals")}`,
    ARR_X + 0.05,
    F2 + PH + 0.5,
    -8,
    3,
    0.6,
    C.signBg,
    C.signFg,
    Math.PI / 2,
  );
  part(ctx.scene, geo.box(0.06, 0.7, 3.1), mat(C.signBg), ARR_X, F2 + PH + 0.5, -8);

  // The baggage hall's wall, glass, with the welcome doors.
  const bagGlass = (z0: number, z1: number) => {
    glassStrip(panes, ctx, BAG_X, z0, BAG_X, z1, 0, () => 3.4);
    wallCollider(ctx, BAG_X, z0, BAG_X, z1, 0, 3.4, true);
  };
  bagGlass(ZB, WELCOME_Z - 1.5);
  bagGlass(WELCOME_Z + 1.5, Z1);
  part(ctx.scene, geo.box(0.3, 0.3, Z1 - ZB), mat(C.frame), BAG_X, 3.5, (Z1 + ZB) / 2);

  // The balcony railing: glass panels and a handrail, open where the escalators arrive.
  const gaps: [number, number][] = [
    [ESC_DEP.up - ESC_W / 2 - 0.25, ESC_DEP.down + ESC_W / 2 + 0.25],
    [ESC_ARR.down - ESC_W / 2 - 0.25, ESC_ARR.up + ESC_W / 2 + 0.25],
  ];
  let from = X0;
  const runs: [number, number][] = [];
  for (const [a, b] of gaps) {
    runs.push([from, a]);
    from = b;
  }
  runs.push([from, X1]);
  for (const [a, b] of runs) {
    const L = b - a;
    ctx.inst.add("rail", m4((a + b) / 2, F2 + 0.5, ZB - 0.05, 0, L, 1, 1));
    part(ctx.scene, geo.rbox(L, 0.09, 0.12, 0.04), mat("#2f3640", { rough: 0.5 }), (a + b) / 2, F2 + 1.0, ZB - 0.05);
    wallCollider(ctx, a, ZB - 0.08, b, ZB - 0.02, F2, 1.15, true);
  }

  const glassMesh = new THREE.Mesh(mergeGeometries(panes)!, glass());
  glassMesh.userData.dynamic = true;
  glassMesh.renderOrder = 2;
  ctx.scene.add(glassMesh);

  // Pendant lights over both floors.
  ctx.inst.define(
    "pendant",
    geo.sphere(0.32, 14, 10),
    glows(mat("#fffaf0", { emissive: "#fff2d0", emissiveIntensity: 0.5 }), 2.4),
    false,
  );
  ctx.inst.define("cord", geo.box(0.03, 1, 0.03), mat(C.frame), false);
  if (th.roof !== "box") {
    for (let x = X0 + 4; x <= X1 - 3; x += 6) {
      for (const [z, y] of [
        [4, 7.2],
        [-8, F2 + 4.6],
      ]) {
        const tp = top(x, z);
        ctx.inst.add("pendant", m4(x, y, z, 0, 1, 0.6, 1));
        ctx.inst.add("cord", m4(x, (tp + y) / 2, z, 0, 1, tp - y, 1));
      }
    }
  }
}
