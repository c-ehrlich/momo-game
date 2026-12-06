import * as THREE from "three";
import { geo, m4, mat, part } from "../../../engine/kit";
import { C, M, seeThrough } from "./palette";
import { Repeats, blob, boxC, collide, lowCyl, topProfile, withRepeats } from "./shapes";
import { CORNER_R, GROUND, cornerFront, cornerSize } from "./buildings";
import { cafeSignMat } from "./textures";

/**
 * The Kaffeehaus (items 13–18): a dark timber shopfront with big lit windows that wraps the corner
 * building's ground floor, under an oxblood awning that follows the curve; inside, globe lamps and
 * the curved pastry case with a Sachertorte; outside, marble tables with bentwood chairs, a
 * newspaper holder and planters. Small props are also exported on their own.
 */

/** Unit normals (x, z) of the corner's street front at each of its points, pointing out to the street. */
function frontNormals(pts: [number, number][]) {
  const R = CORNER_R;
  return pts.map(([x, z], i) => {
    if (i === 0) return [0, 1] as const;
    if (i === pts.length - 1) return [1, 0] as const;
    const dx = x + R;
    const dz = z + R;
    const l = Math.hypot(dx, dz);
    return [dx / l, dz / l] as const;
  });
}

/**
 * Awning sheet along a polyline: from the wall at height `y` out by `depth` and down by `drop`,
 * both faces, plus a valance hanging `hang` below the outer edge (both faces). `sheet: false` draws
 * only the valance (the cream piping along its hem).
 */
function awningGeo(pts: [number, number][], depth: number, drop: number, y: number, hang: number, sheet = true) {
  const ns = frontNormals(pts);
  const pos: number[] = [];
  const idx: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    const i = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const [anx, anz] = ns[i];
    const [bnx, bnz] = ns[i + 1];
    const ai = [ax, y, az];
    const bi = [bx, y, bz];
    const ao = [ax + anx * depth, y - drop, az + anz * depth];
    const bo = [bx + bnx * depth, y - drop, bz + bnz * depth];
    if (sheet) quad(ai, ao, bo, bi);
    quad(ao, [ao[0], ao[1] - hang, ao[2]], [bo[0], bo[1] - hang, bo[2]], bo);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * The café's front, in the corner building's coordinates (same origin; build that one with
 * `cafe: true` so its ground floor is recessed and lit). `wings` must match the corner's.
 */
export function kaffeehausFront(o: { wings?: number } = {}) {
  const g = new THREE.Group();
  const S = cornerSize(o.wings ?? 1);
  const pts = cornerFront(S, 0, 6);
  const glass = seeThrough(0.22, "#f3e6c8");
  const rep = new Repeats();
  // Floor of the café, between the glass and the lit back wall.
  part(g, topProfile([...cornerFront(S, 0.05), ...cornerFront(S, 1.65).reverse()], 0.06), M.timber(), 0, 0, 0, {
    shadow: false,
  });
  const posts: [number, number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const L = Math.hypot(dx, dz);
    const ry = Math.atan2(-dz, dx);
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const at = (out: number, y: number, sx = L + 0.02) => m4(mx + nx * out, y, mz + nz * out, ry, sx, 1, 1);
    rep.add("bulk", () => geo.box(1, 0.62, 0.14), M.timberDark, at(0.07, 0.31));
    rep.add("bulkPanel", () => geo.box(1, 0.36, 0.04), M.timber, at(0.15, 0.31, L - 0.3), undefined, false);
    rep.add("fascia", () => geo.box(1, 0.64, 0.22), M.timberDark, at(0.11, GROUND - 0.82));
    rep.add("gilt", () => geo.box(1, 0.06, 0.02), M.gold, at(0.23, GROUND - 0.82, L - 0.1), undefined, false);
    rep.add("transomBar", () => geo.box(1, 0.1, 0.1), M.timberDark, at(0.05, 2.62));
    const pane = new THREE.Mesh(geo.box(L, 2.98, 0.03), glass);
    pane.position.set(mx + nx * 0.04, 0.62 + 1.49, mz + nz * 0.04);
    pane.rotation.y = ry;
    pane.userData.dynamic = true;
    g.add(pane);
    // Posts at each end, and every ~1.5 m along the straight wings.
    const n = Math.max(1, Math.round(L / 1.5));
    for (let k = 0; k < n; k++) posts.push([ax + (dx * k) / n, az + (dz * k) / n, ry]);
  }
  posts.push([pts[pts.length - 1][0], pts[pts.length - 1][1], Math.PI / 2]);
  for (const [x, z, ry] of posts) rep.add("post", () => geo.box(0.16, 3.62, 0.18), M.timberDark, m4(x, 1.81, z, ry));

  // Inside: globe lamps hanging over the window tables, the pastry case on the corner.
  const R = CORNER_R;
  const lampAt: [number, number][] = [
    [-S + 1.4, -0.8],
    [-S + 3.4, -0.8],
    [-0.8, -S + 1.4],
    [-0.8, -S + 3.4],
  ];
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + ((Math.PI / 2) * (i + 0.5)) / 3;
    lampAt.push([-R + Math.cos(a) * (R - 0.8), -R - Math.sin(a) * (R - 0.8)]);
  }
  for (const [x, z] of lampAt) {
    // Low enough to be seen under the awning.
    rep.add("lampRod", () => geo.box(0.02, 2.1, 0.02), M.iron, m4(x, GROUND - 1.05, z), undefined, false);
    rep.add("globe", () => blob(0.17, 0), M.lamp, m4(x, GROUND - 2.15, z), undefined, false);
  }
  const mid = -Math.PI / 4;
  const caseG = pastryCase();
  caseG.position.set(-R + Math.cos(mid) * (R - 0.9), 0.06, -R - Math.sin(mid) * (R - 0.9));
  caseG.rotation.y = Math.atan2(Math.cos(mid), -Math.sin(mid));
  g.add(caseG);
  // One table inside, in the street wing's window.
  rep.origin.makeTranslation(-S + 2.4, 0.06, -0.85);
  tableSet(rep, 0, 0, 2);
  rep.origin.identity();

  // Door on the street wing, near the corner.
  const dx = -R - 1.0;
  part(g, geo.box(1.15, 2.7, 0.1), M.timber(), dx, 1.35, 0.12);
  part(g, geo.box(0.8, 1.9, 0.04), glass, dx, 1.6, 0.18, { shadow: false });
  part(g, geo.box(0.04, 0.3, 0.05), M.brass(), dx + 0.42, 1.15, 0.2, { shadow: false });

  // The awning, and the cup sign over the corner.
  const awning = new THREE.Mesh(awningGeo(pts, 1.75, 0.6, GROUND - 1.16, 0.32), M.cloth(C.oxblood));
  awning.castShadow = true;
  awning.receiveShadow = true;
  g.add(awning);
  const pip = new THREE.Mesh(awningGeo(pts, 1.765, 0.6, GROUND - 1.16 - 0.22, 0.05, false), M.cloth(C.tramCream));
  g.add(pip);
  const [sx, sz] = [-R + Math.cos(mid) * (R + 0.24), -R - Math.sin(mid) * (R + 0.24)];
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.62), cafeSignMat());
  sign.position.set(sx, GROUND - 0.82, sz);
  sign.rotation.y = Math.atan2(Math.cos(mid), -Math.sin(mid));
  g.add(sign);
  rep.flush(g);
  return g;
}

/**
 * A marble table (item 14) with `chairs` bentwood chairs (item 15) round it, into `r` at (x, z)
 * turned by `ry`. One cylinder collider is recorded by the caller (see `cafeTerrace`).
 */
export function tableSet(r: Repeats, x: number, z: number, chairs: number, ry = 0) {
  const base = m4(x, 0, z, ry);
  const add = (
    key: string,
    gf: () => THREE.BufferGeometry,
    mf: () => THREE.Material,
    local: THREE.Matrix4,
    cast = true,
  ) => r.add(key, gf, mf, base.clone().multiply(local), undefined, cast);
  add("tableTop", () => lowCyl(0.34, 0.34, 0.035, 10), M.marble, m4(0, 0.74, 0));
  add("tableCol", () => lowCyl(0.035, 0.045, 0.7, 6, true), M.iron, m4(0, 0.38, 0));
  for (let k = 0; k < 3; k++)
    add("tableFoot", () => geo.box(0.42, 0.04, 0.06), M.iron, m4(0, 0.02, 0, (k * Math.PI * 2) / 3));
  for (let k = 0; k < chairs; k++) {
    const a = (k / chairs) * Math.PI * 2 + 0.4;
    chair(add, Math.sin(a) * 0.68, Math.cos(a) * 0.68, a + Math.PI);
  }
}

type AddFn = (
  key: string,
  gf: () => THREE.BufferGeometry,
  mf: () => THREE.Material,
  local: THREE.Matrix4,
  cast?: boolean,
) => void;

/** A bentwood café chair facing yaw `ry` at (x, z): round seat, splayed legs, leg ring, looped back. */
function chair(add: AddFn, x: number, z: number, ry: number) {
  const c = m4(x, 0, z, ry);
  const at = (m: THREE.Matrix4) => c.clone().multiply(m);
  const wood = () => M.paint(C.bentwood);
  add("seat", () => lowCyl(0.21, 0.2, 0.05, 8), wood, at(m4(0, 0.46, 0)));
  for (const [lx, lz] of [
    [0.14, 0.14],
    [-0.14, 0.14],
    [0.14, -0.14],
    [-0.14, -0.14],
  ])
    add(
      "leg",
      () => lowCyl(0.018, 0.024, 0.46, 4, true),
      wood,
      at(m4(lx * 1.08, 0.22, lz * 1.08, 0, 1, 1, 1, lz * -0.25, lx * 0.25)),
    );
  add(
    "legRing",
    () => new THREE.TorusGeometry(0.16, 0.012, 2, 8),
    wood,
    at(m4(0, 0.17, 0, 0, 1, 1, 1, Math.PI / 2)),
    false,
  );
  for (const s of [-1, 1])
    add("upright", () => lowCyl(0.017, 0.017, 0.5, 4, true), wood, at(m4(s * 0.15, 0.7, -0.16, 0, 1, 1, 1, -0.12)));
  add(
    "backLoop",
    () => new THREE.TorusGeometry(0.15, 0.016, 3, 8, Math.PI),
    wood,
    at(m4(0, 0.88, -0.19, 0, 1, 1.2, 1, -0.12)),
    false,
  );
}

/** One marble table with two bentwood chairs (for the prop row). */
export function cafeTable() {
  const g = new THREE.Group();
  withRepeats(g, undefined, (r) => tableSet(r, 0, 0, 2));
  collide(g, { kind: "cyl", x: 0, y: 0.5, z: 0, hh: 0.5, r: 0.8 });
  return g;
}

/**
 * The café terrace: `tables` marble tables with bentwood chairs in a row along x (2.1 m apart),
 * planters with clipped shrubs at both ends, a newspaper holder and a chalkboard. Origin at the
 * middle of its back edge (the café's glass); it reaches 2.6 m out toward +z.
 */
export function cafeTerrace(tables = 3) {
  const g = new THREE.Group();
  const rep = new Repeats();
  const w = tables * 2.1;
  for (let i = 0; i < tables; i++) {
    const x = -w / 2 + 1.05 + i * 2.1;
    tableSet(rep, x, 1.45, i % 2 ? 2 : 3, i * 0.7);
    collide(g, { kind: "cyl", x, y: 0.5, z: 1.45, hh: 0.5, r: 0.85 });
  }
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + 0.5);
    part(g, geo.box(0.7, 0.6, 0.7), M.paint(C.kioskDark), x, 0.3, 1.5);
    part(g, blob(0.5, 0), M.leaf(), x, 1.05, 1.5, { sy: 1.2 });
    collide(g, boxC(x - 0.35, 0, 1.15, x + 0.35, 1.5, 1.85));
  }
  const holder = newspaperHolder();
  holder.position.set(w / 2 + 0.5, 0, 0.45);
  holder.rotation.y = -0.4;
  g.add(holder);
  // Chalkboard: an A-frame of dark slate with chalk squiggles (no words).
  const board = new THREE.Group();
  board.position.set(-w / 2 - 0.5, 0, 0.5);
  board.rotation.y = 0.5;
  for (const s of [-1, 1]) {
    part(board, geo.box(0.55, 0.85, 0.03), M.timber(), 0, 0.42, s * 0.14, { rx: s * 0.18 });
    part(board, geo.box(0.45, 0.65, 0.01), mat("#2c302e", { rough: 0.9 }), 0, 0.44, s * 0.16, {
      rx: s * 0.18,
      shadow: false,
    });
    for (let k = 0; k < 3; k++)
      part(board, geo.box(0.3 - k * 0.06, 0.03, 0.005), mat("#e8e4da"), 0, 0.6 - k * 0.12, s * 0.17 - s * k * 0.022, {
        rx: s * 0.18,
        shadow: false,
      });
  }
  g.add(board);
  collide(g, boxC(-w / 2 - 0.8, 0, 0.2, -w / 2 - 0.2, 0.9, 0.8, 0.5));
  rep.flush(g);
  return g;
}

/** A wooden newspaper holder (item 16): a little rack on splayed legs with three papers on rods. */
export function newspaperHolder() {
  const g = new THREE.Group();
  const wood = M.timber();
  // A narrow upright frame on two feet, a carved top rail with knobs.
  for (const s of [-1, 1]) {
    part(g, geo.box(0.06, 1.3, 0.06), wood, s * 0.3, 0.65, 0);
    part(g, geo.box(0.07, 0.05, 0.5), wood, s * 0.3, 0.03, 0);
    part(g, blob(0.045, 0), M.brass(), s * 0.3, 1.34, 0, { shadow: false });
  }
  part(g, geo.box(0.66, 0.08, 0.06), wood, 0, 1.24, 0);
  part(g, geo.box(0.6, 0.05, 0.05), wood, 0, 0.3, 0);
  // Two big papers on their wooden sticks, hanging over the front, slightly fanned.
  const paper = mat("#f1ece0", { rough: 0.95 });
  const print = mat("#8f8a80", { rough: 0.95 });
  for (const [y, z, rz] of [
    [1.12, 0.06, 0.04],
    [0.78, 0.1, -0.05],
  ]) {
    part(g, geo.box(0.62, 0.035, 0.035), wood, 0, y, z);
    part(g, geo.box(0.5, 0.56, 0.012), paper, 0, y - 0.29, z + 0.02, { rz, rx: -0.06 });
    part(g, geo.box(0.4, 0.1, 0.004), print, 0, y - 0.1, z + 0.03, { rz, rx: -0.06, shadow: false });
  }
  collide(g, boxC(-0.32, 0, -0.25, 0.32, 1.3, 0.2));
  return g;
}

/**
 * The curved glass pastry case (item 18): a timber counter with a brass edge, a bent glass front,
 * and inside a Sachertorte with a slice cut out plus two little cakes. Front faces +z.
 */
export function pastryCase() {
  const g = new THREE.Group();
  const W = 1.4;
  part(g, geo.box(W, 0.88, 0.62), M.timber(), 0, 0.44, 0);
  part(g, geo.box(W - 0.2, 0.6, 0.03), M.timberDark(), 0, 0.42, 0.31, { shadow: false });
  part(g, geo.box(W + 0.04, 0.04, 0.66), M.brass(), 0, 0.9, 0);
  const glass = seeThrough(0.25);
  const curve = new THREE.CylinderGeometry(0.46, 0.46, W, 6, 1, true, 0, Math.PI / 2);
  curve.rotateZ(Math.PI / 2);
  const front = new THREE.Mesh(curve, glass);
  front.position.set(0, 0.92, -0.16);
  front.rotation.x = 0;
  front.userData.dynamic = true;
  g.add(front);
  const back = new THREE.Mesh(geo.box(W, 0.46, 0.02), glass);
  back.position.set(0, 1.15, -0.3);
  back.userData.dynamic = true;
  g.add(back);
  part(g, geo.box(W + 0.04, 0.04, 0.2), M.brass(), 0, 1.4, -0.22);
  // The torte: a dark cylinder short of one slice, the cut faces showing.
  const cut = 0.7;
  const torte = new THREE.CylinderGeometry(0.17, 0.17, 0.09, 12, 1, false, cut / 2, Math.PI * 2 - cut);
  part(g, torte, mat(C.sacher, { rough: 0.5 }), -0.3, 1.0, -0.05, { ry: -0.5 });
  for (const s of [-1, 1])
    part(
      g,
      geo.box(0.17, 0.09, 0.006),
      mat("#4a2a1c", { rough: 0.6 }),
      -0.3 + Math.sin(-0.5 + s * (cut / 2)) * 0.085,
      1.0,
      -0.05 + Math.cos(-0.5 + s * (cut / 2)) * 0.085,
      {
        ry: -0.5 + s * (cut / 2) + Math.PI / 2,
        shadow: false,
      },
    );
  part(g, lowCyl(0.2, 0.2, 0.012, 12), M.silver(), -0.3, 0.95, -0.05, { shadow: false });
  for (const [x, c] of [
    [0.15, "#f3e3c3"],
    [0.42, "#e8b4b0"],
  ] as const) {
    part(g, geo.box(0.14, 0.08, 0.1), mat(c, { rough: 0.6 }), x, 0.99, -0.02);
    part(g, blob(0.025, 0), mat(C.geranium, { rough: 0.4 }), x, 1.05, -0.02, { shadow: false });
  }
  collide(g, boxC(-W / 2, 0, -0.32, W / 2, 1.4, 0.32));
  return g;
}

/**
 * A melange on a silver tray with a glass of water (item 17), the one small gesture of the café:
 * cup and saucer with milk foam, a spoon, the water glass. 20 cm across; put it on a table at 0.76 m.
 */
export function melangeTray() {
  const g = new THREE.Group();
  part(g, lowCyl(0.2, 0.19, 0.014, 12), M.silver(), 0, 0.007, 0);
  part(g, lowCyl(0.075, 0.07, 0.01, 10), mat(C.white, { rough: 0.4 }), -0.05, 0.019, 0.02);
  part(g, lowCyl(0.048, 0.034, 0.065, 8), mat(C.white, { rough: 0.4 }), -0.05, 0.057, 0.02);
  part(g, lowCyl(0.044, 0.044, 0.006, 8), mat(C.foam, { rough: 0.8 }), -0.05, 0.088, 0.02, { shadow: false });
  part(g, geo.box(0.03, 0.025, 0.012), mat(C.white, { rough: 0.4 }), -0.005, 0.06, 0.02);
  part(g, geo.box(0.09, 0.004, 0.012), M.silver(), -0.05, 0.026, 0.085, { ry: 0.3, shadow: false });
  const water = new THREE.Mesh(lowCyl(0.03, 0.027, 0.11, 8, true), seeThrough(0.35));
  water.position.set(0.08, 0.069, -0.04);
  water.userData.dynamic = true;
  g.add(water);
  const fill = new THREE.Mesh(lowCyl(0.027, 0.025, 0.08, 8), seeThrough(0.4, "#cfe4ee"));
  fill.position.set(0.08, 0.055, -0.04);
  fill.userData.dynamic = true;
  g.add(fill);
  return g;
}
