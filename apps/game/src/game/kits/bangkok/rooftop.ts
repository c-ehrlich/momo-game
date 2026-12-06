import * as THREE from "three";
import { geo, m4, mat, part } from "../../../engine/kit";
import { solid, solidAlongZ } from "../../../engine/solids";
import { C, M } from "./palette";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Repeats, blob, bowl, lowCyl, sagCable, withRepeats } from "./shapes";

/**
 * Rooftop pieces of the Bangkok kit: what sits on a shophouse roof. Each faces +z and stands on
 * y = 0, with box colliders (`solid()`), so a level can turn the roofs into a place to walk.
 */

const white = () => mat("#ffffff", { rough: 0.5 });

export interface ShipStairsOpts {
  /** Height from foot to top. */
  rise?: number;
  /** Length along z from foot to top. */
  run?: number;
  w?: number;
  /** Handrails on the −x and +x sides (a side against a wall needs none). */
  rails?: readonly [boolean, boolean];
  /** A flat steel landing this long past the top (0 = none). */
  landing?: number;
}

/**
 * Steel back stairs, as steep as a ship ladder when `run` is short: open treads on two stringers,
 * rising along +z from the foot (z = 0, y = 0) to the top (z = run, y = rise). Painted the blue-grey
 * of a gate. Walkable: the collider is one ramp under the treads' noses (she can't climb a real
 * ladder, but steps of 0.25 m are walked up like any stairs).
 */
export function shipStairs(o: ShipStairsOpts = {}, rep?: Repeats) {
  const { rise = 3, run = 3, w = 0.8, rails = [true, true], landing = 0 } = o;
  const g = new THREE.Group();
  const n = Math.max(3, Math.round(rise / 0.25));
  const h = rise / n;
  const d = run / n;
  const slope = Math.atan2(rise, run);
  const len = Math.hypot(rise, run);
  withRepeats(g, rep, (r) => {
    for (let i = 1; i <= n; i++)
      r.add(
        "tread",
        () => geo.box(1, 0.04, 1),
        M.darkSteel,
        m4(0, i * h - 0.02, (i - 0.5) * d, 0, w - 0.04, 1, Math.min(0.3, d * 1.15)),
      );
  });
  const blue = M.gateBlue();
  for (const s of [-1, 1])
    part(g, geo.box(0.05, 0.16, len + 0.1), blue, s * (w / 2), rise / 2 - 0.04, run / 2, { rx: -slope });
  // Handrails start two steps up, so she can step onto the foot from the side as well as the end.
  const t0 = Math.min(2 / n, 0.3);
  const railLen = len * (1 - t0);
  rails.forEach((on, k) => {
    if (!on) return;
    const x = (k ? 1 : -1) * (w / 2);
    const mz = run * (1 + t0) * 0.5;
    const my = rise * (1 + t0) * 0.5;
    part(g, geo.box(0.045, 0.045, railLen + 0.05), blue, x, my + 0.88, mz, { rx: -slope });
    for (const t of [t0, (t0 + 1) / 2, 0.96])
      part(g, geo.box(0.04, 0.88, 0.04), blue, x, t * rise + 0.44, t * run, { shadow: false });
    solidAlongZ(g, x, 0.08, [t0 * run, t0 * rise], [run, rise], 0, 0.95);
  });
  if (landing > 0) {
    part(g, geo.box(w + 0.1, 0.06, landing), M.darkSteel(), 0, rise - 0.03, run + landing / 2);
    part(g, geo.box(0.05, 0.16, landing), blue, -w / 2, rise - 0.08, run + landing / 2);
    part(g, geo.box(0.05, 0.16, landing), blue, w / 2, rise - 0.08, run + landing / 2);
    if (rails[1]) {
      part(g, geo.box(0.045, 0.045, landing), blue, w / 2, rise + 0.88, run + landing / 2);
      part(g, geo.box(0.04, 0.88, 0.04), blue, w / 2, rise + 0.44, run + landing - 0.03, { shadow: false });
      solid(g, w / 2, rise + 0.47, run + landing / 2, 0.08, 0.95, landing);
    }
    solid(g, 0, rise - 0.08, run + landing / 2, w + 0.1, 0.16, landing);
  }
  solidAlongZ(g, 0, w, [0, 0], [run, rise], 0.25);
  return g;
}

/**
 * A plank bridge between two roofs: two scaffold boards on cross battens, `len` long along +z and
 * rising `rise` over it, with a rope handrail on posts on one side. Wobbly-looking but walkable.
 */
export function plankBridge(len = 3.6, rise = 0) {
  const g = new THREE.Group();
  const slope = Math.atan2(rise, len);
  const l = Math.hypot(rise, len) + 0.3;
  const wood = M.teakLight();
  for (const x of [-0.2, 0.2]) part(g, geo.box(0.36, 0.05, l), wood, x, rise / 2 + 0.03, len / 2, { rx: -slope });
  for (const t of [0.04, 0.5, 0.96])
    part(g, geo.box(0.9, 0.05, 0.08), M.teakDark(), 0, t * rise - 0.01, t * len, { rx: -slope });
  // Rope handrail on stubby posts at both ends.
  const rope = M.teakLight();
  const posts = [new THREE.Vector3(0.42, 0.85, 0.05), new THREE.Vector3(0.42, rise + 0.85, len - 0.05)];
  for (const p of posts) part(g, geo.box(0.06, 0.85, 0.06), M.teakDark(), p.x, p.y - 0.42, p.z);
  part(g, sagCable(posts[0], posts[1], 0.18, 0.018, 6), rope, 0, 0, 0, { shadow: false });
  part(g, sagCable(posts[0].clone().setY(0.5), posts[1].clone().setY(rise + 0.5), 0.14, 0.015, 6), rope, 0, 0, 0, {
    shadow: false,
  });
  solidAlongZ(g, 0, 0.8, [0, 0.055], [len, rise + 0.055], 0.12);
  for (const p of posts) solid(g, p.x, p.y - 0.42, p.z, 0.08, 0.85, 0.08);
  return g;
}

/** One hanging piece of laundry (a T-shirt, a towel or shorts), 1 m wide before scaling. */
function clothGeo() {
  const g = new THREE.BoxGeometry(1, 1, 0.02);
  g.translate(0, -0.5, 0);
  g.deleteAttribute("uv");
  return g;
}

/**
 * A laundry line: two steel T-posts and two sagging lines along x (`len` between the posts), hung
 * with shirts, towels and a school uniform. The clothes are soft (no collider); the posts are solid.
 */
export function laundryLine(len = 2.6, rep?: Repeats) {
  const g = new THREE.Group();
  const H = 1.9;
  for (const s of [-1, 1]) {
    part(g, lowCyl(0.03, 0.03, H, 5), M.steel(), (s * len) / 2, H / 2, 0);
    part(g, geo.box(0.04, 0.04, 0.5), M.steel(), (s * len) / 2, H, 0);
    solid(g, (s * len) / 2, H / 2, 0, 0.1, H, 0.1);
  }
  const cable = M.cable();
  for (const z of [-0.2, 0.2])
    part(
      g,
      sagCable(new THREE.Vector3(-len / 2, H, z), new THREE.Vector3(len / 2, H, z), 0.1, 0.008, 6),
      cable,
      0,
      0,
      0,
      {
        shadow: false,
      },
    );
  // [x along the line, which line, width, length, color]
  const items: [number, number, number, number, string][] = [
    [-0.95, -0.2, 0.42, 0.5, C.white],
    [-0.45, -0.2, 0.36, 0.62, C.signPink],
    [0.05, -0.2, 0.45, 0.48, C.tukYellow],
    [0.6, -0.2, 0.34, 0.7, C.awningTeal],
    [-0.7, 0.2, 0.5, 0.36, C.btsBlue],
    [-0.15, 0.2, 0.3, 0.55, C.marigold],
    [0.35, 0.2, 0.4, 0.42, C.white],
    [0.9, 0.2, 0.32, 0.6, C.stoolPink],
  ];
  withRepeats(g, rep, (r) => {
    for (const [x, z, w, l, c] of items) {
      const k = x / (len / 2);
      const y = H - 0.1 * (1 - k * k) - 0.01;
      r.add("cloth", clothGeo, white, m4((x * len) / 2.6, y, z, 0, w, l, 1), c);
    }
  });
  return g;
}

/**
 * A rooftop kitchen garden, all below knee height: three styrofoam boxes of chili plants with red
 * and green chilies, two clay pots of herbs and a green watering can. About 3 m long along x.
 */
export function rooftopGarden(rep?: Repeats) {
  const g = new THREE.Group();
  const foam = M.foam();
  const xs = [-1.05, 0, 1.05];
  for (const x of xs) part(g, geo.box(0.7, 0.26, 0.42), foam, x, 0.13, 0);
  withRepeats(g, rep, (r) => {
    xs.forEach((x, i) => {
      // One long bush per box, with three chilies peeking out (one of them still green).
      r.add(
        "bush",
        () => blob(0.17),
        () => M.leaf(C.leafDark),
        m4(x, 0.38, 0, i, 1.9, 0.8, 1.15),
        undefined,
      );
      [-0.22, 0.04, 0.25].forEach((dx, k) =>
        r.add(
          "chili",
          () => new THREE.OctahedronGeometry(0.04, 0),
          () => mat(C.btsRed, { rough: 0.5 }),
          m4(x + dx, 0.34 + (k % 2) * 0.08, k % 2 ? 0.12 : -0.13, 0, 0.8, 1.8, 0.8),
          (i + k) % 3 === 2 ? C.leafLight : C.btsRed,
          false,
        ),
      );
    });
  });
  for (const [x, z] of [
    [1.72, 0.05],
    [-1.72, -0.02],
  ]) {
    part(g, lowCyl(0.15, 0.11, 0.24, 6), M.plastic(C.terracotta), x, 0.12, z);
    part(g, blob(0.15), M.leaf(C.leafLight), x, 0.33, z, { sy: 0.9 });
  }
  part(g, lowCyl(0.09, 0.1, 0.22, 6), M.plastic(C.potBlue), 0.55, 0.11, 0.38);
  part(g, geo.box(0.03, 0.03, 0.22), M.plastic(C.potBlue), 0.55, 0.2, 0.52, { rx: -0.6 });
  solid(g, 0, 0.25, 0, 3.8, 0.5, 0.5);
  solid(g, 0.55, 0.12, 0.38, 0.22, 0.24, 0.22);
  return g;
}

/**
 * A water tank on a steel stand: a stainless tank with a domed lid on four angle-iron legs with
 * cross braces, and the pipe coming down. 2.4 m to the top of the lid.
 */
export function waterTank() {
  const g = new THREE.Group();
  const stand = M.rust();
  const S = 0.55;
  for (const [x, z] of [
    [S, S],
    [-S, S],
    [S, -S],
    [-S, -S],
  ])
    part(g, geo.box(0.07, 1.2, 0.07), stand, x, 0.6, z);
  part(g, geo.box(1.3, 0.08, 1.3), stand, 0, 1.22, 0);
  for (const s of [-1, 1]) {
    part(g, geo.box(0.04, 0.04, 1.5), stand, s * S, 0.6, 0, { rx: 0.8 });
    part(g, geo.box(1.5, 0.04, 0.04), stand, 0, 0.6, s * S, { rz: 0.8 });
  }
  part(g, lowCyl(0.55, 0.55, 1.0, 10), M.steel(), 0, 1.76, 0);
  part(g, lowCyl(0.25, 0.55, 0.2, 10), M.steel(), 0, 2.36, 0);
  part(g, lowCyl(0.04, 0.04, 1.5, 5), M.tin(), 0.45, 0.75, 0.3);
  solid(g, 0, 1.2, 0, 1.3, 2.4, 1.3);
  return g;
}

/**
 * Satellite dish and TV antenna: a dish on a wall bracket stand, and a mast with three crossbars of
 * elements and a sagging cable. 2.6 m tall.
 */
export function roofAntenna() {
  const g = new THREE.Group();
  part(g, geo.box(0.5, 0.12, 0.5), M.concrete(), 0, 0.06, 0);
  part(g, lowCyl(0.03, 0.03, 0.9, 5), M.steel(), -0.12, 0.55, 0);
  const dish = part(g, bowl(0.34, 8), M.foam(), -0.12, 1.0, 0.12, { rx: -1.1, sy: 0.45 });
  dish.castShadow = true;
  part(g, geo.box(0.03, 0.03, 0.4), M.darkSteel(), -0.12, 1.05, 0.38, { rx: 0.4 });
  part(g, lowCyl(0.025, 0.03, 2.6, 5), M.steel(), 0.18, 1.3, -0.1);
  for (const [y, w] of [
    [2.5, 0.9],
    [2.2, 1.2],
    [1.9, 0.7],
  ]) {
    part(g, geo.box(0.02, 0.02, w), M.steel(), 0.18, y, -0.1, { shadow: false });
    for (const z of [-w / 2 + 0.05, w / 2 - 0.05])
      part(g, geo.box(0.5, 0.015, 0.015), M.steel(), 0.18, y, -0.1 + z, { shadow: false });
  }
  solid(g, 0, 0.5, 0, 0.6, 1.0, 0.6);
  solid(g, 0.18, 1.3, -0.1, 0.1, 2.6, 0.1);
  return g;
}

/**
 * A pigeon coop: a teak box on legs with a wire-mesh front (dark bars), a sloping tin roof, a perch,
 * and three pigeons, one on the roof. 1.4 m tall.
 */
export function pigeonCoop(rep?: Repeats) {
  const g = new THREE.Group();
  for (const [x, z] of [
    [0.4, 0.25],
    [-0.4, 0.25],
    [0.4, -0.25],
    [-0.4, -0.25],
  ])
    part(g, geo.box(0.05, 0.5, 0.05), M.teakDark(), x, 0.25, z);
  part(g, geo.box(0.95, 0.7, 0.6), M.teak(), 0, 0.85, -0.02);
  part(g, geo.box(0.8, 0.5, 0.02), M.cable(), 0, 0.85, 0.29, { shadow: false });
  withRepeats(g, rep, (r) => {
    for (let i = 0; i < 6; i++)
      r.add("coopBar", () => geo.box(0.02, 0.5, 0.02), M.steel, m4(-0.35 + i * 0.14, 0.85, 0.31), undefined, false);
  });
  part(g, geo.box(1.1, 0.04, 0.8), M.tin(), 0, 1.25, 0, { rx: 0.15 });
  part(g, geo.box(0.9, 0.03, 0.03), M.teakDark(), 0, 0.56, 0.4);
  const grey = M.tin();
  for (const [x, y, z, ry] of [
    [-0.25, 1.33, 0.05, 0.4],
    [0.2, 0.62, 0.42, -0.3],
    [-0.05, 0.62, 0.43, 0.6],
  ]) {
    part(g, blob(0.08), grey, x, y, z, { sx: 0.8, sz: 1.2, ry });
    part(g, blob(0.045), grey, x + Math.sin(ry) * 0.08, y + 0.07, z + Math.cos(ry) * 0.08);
  }
  solid(g, 0, 0.65, 0, 1.0, 1.3, 0.7);
  return g;
}

/** A monobloc plastic chair (4 boxes: seat, back, front and back leg panels), 0.8 m tall. */
function chairGeo() {
  const g = mergeGeometries([
    new THREE.BoxGeometry(0.44, 0.04, 0.42).translate(0, 0.44, 0),
    new THREE.BoxGeometry(0.44, 0.4, 0.04).rotateX(-0.15).translate(0, 0.65, -0.21),
    new THREE.BoxGeometry(0.42, 0.42, 0.03).translate(0, 0.21, 0.19),
    new THREE.BoxGeometry(0.42, 0.42, 0.03).translate(0, 0.21, -0.19),
  ])!;
  g.deleteAttribute("uv");
  return g;
}

/**
 * A rooftop hangout: three monobloc chairs (white, red, blue) round a low folding table with a
 * thermos and glasses, and a cooler box. Knee-to-hip high, so it never blocks a view.
 */
export function roofHangout(rep?: Repeats) {
  const g = new THREE.Group();
  part(g, geo.box(0.7, 0.03, 0.5), M.steel(), 0, 0.5, 0);
  part(g, lowCyl(0.03, 0.05, 0.5, 5), M.darkSteel(), 0, 0.25, 0);
  part(g, lowCyl(0.05, 0.05, 0.22, 6), M.plastic(C.btsRed), -0.15, 0.62, 0.05);
  for (const x of [0.08, 0.2]) part(g, lowCyl(0.03, 0.025, 0.09, 5), M.steel(), x, 0.56, -0.08);
  const chairs: [number, number, number, string][] = [
    [-0.75, 0.15, 1.2, "#f3f1ea"],
    [0.75, 0.1, -1.4, C.btsRed],
    [0.1, -0.75, 0.1, C.potBlue],
  ];
  withRepeats(g, rep, (r) => {
    for (const [x, z, ry, c] of chairs) r.add("chair", chairGeo, white, m4(x, 0, z, ry), c);
  });
  for (const [x, z] of chairs.map(([x, z]) => [x, z])) solid(g, x, 0.4, z, 0.48, 0.8, 0.48);
  part(g, geo.box(0.55, 0.36, 0.36), M.foam(), 1.0, 0.18, 0.7);
  part(g, geo.box(0.57, 0.06, 0.38), M.plastic(C.potBlue), 1.0, 0.39, 0.7);
  solid(g, 0, 0.26, 0, 0.72, 0.52, 0.52);
  solid(g, 1.0, 0.21, 0.7, 0.58, 0.42, 0.4);
  return g;
}

export interface LeanToOpts {
  /** Width along x. */
  w?: number;
  /** Depth along z, from the wall (z = 0) to the low front edge. */
  d?: number;
  /** Height at the wall and at the front. */
  hi?: number;
  lo?: number;
}

/**
 * A corrugated tin lean-to off a back wall: the sheet slopes down from `hi` at the wall (z = 0) to
 * `lo` at the front (z = d), on two posts and a beam, with a broom and a bucket under it. The roof
 * is solid on top, so she can walk down it.
 */
export function leanTo(o: LeanToOpts = {}, rep?: Repeats) {
  const { w = 3, d = 1.9, hi = 3.4, lo = 2 } = o;
  const g = new THREE.Group();
  const slope = Math.atan2(hi - lo, d);
  const l = Math.hypot(hi - lo, d) + 0.2;
  const mid = new THREE.Vector3(0, (hi + lo) / 2, d / 2);
  part(g, geo.box(w, 0.03, l), M.rust(), mid.x, mid.y, mid.z, { rx: slope });
  withRepeats(g, rep, (r) => {
    const n = Math.round(w / 0.4);
    for (let i = 0; i <= n; i++)
      r.add(
        "corrugation",
        () => geo.box(0.05, 0.04, 1),
        M.rustDark,
        m4(-w / 2 + (i * w) / n, mid.y + 0.025, mid.z, 0, 1, 1, l, slope),
        undefined,
        false,
      );
  });
  for (const s of [-1, 1]) {
    part(g, geo.box(0.08, lo + 0.1, 0.08), M.teakDark(), s * (w / 2 - 0.1), (lo - 0.1) / 2, d - 0.1);
    solid(g, s * (w / 2 - 0.1), (lo - 0.1) / 2, d - 0.1, 0.1, lo + 0.1, 0.1);
  }
  part(g, geo.box(w, 0.1, 0.08), M.teakDark(), 0, lo - 0.1, d - 0.1);
  part(g, lowCyl(0.16, 0.13, 0.3, 7), M.plastic(C.potBlue), -0.6, 0.15, d * 0.4);
  part(g, geo.box(0.03, 1.2, 0.03), M.teakLight(), 0.8, 0.6, 0.15, { rz: 0.15 });
  part(g, geo.box(0.22, 0.25, 0.06), M.teakLight(), 0.89, 0.12, 0.15, { rz: 0.15 });
  solidAlongZ(g, 0, w, [0, hi], [d, lo], 0.12);
  solid(g, -0.6, 0.15, d * 0.4, 0.34, 0.3, 0.34);
  return g;
}

/**
 * Stacked plastic bottle crates: a tower of three beside a single one, a staircase of stuff from a
 * lean-to down to the ground.
 */
export function crates(rep?: Repeats) {
  const g = new THREE.Group();
  const H = 0.32;
  const at: [number, number, number, string][] = [
    [-0.15, 0, 0.18, C.tukYellow],
    [-0.15, 1, 0.2, C.btsRed],
    [-0.15, 2, 0.15, C.tukYellow],
    [0.42, 0, -0.1, C.awningTeal],
  ];
  withRepeats(g, rep, (r) => {
    for (const [z, k, ry, c] of at)
      r.add("crate", () => geo.box(0.45, H - 0.02, 0.58), white, m4(0, k * H + H / 2, z, ry * 0.4), c);
    for (const [z, k, ry] of at)
      r.add(
        "crateBottles",
        () => geo.box(0.36, 0.03, 0.48),
        () => M.leaf(C.leafDark),
        m4(0, k * H + H - 0.02, z, ry * 0.4),
        undefined,
        false,
      );
  });
  solid(g, 0, (3 * H) / 2, -0.15, 0.5, 3 * H, 0.62);
  solid(g, 0, H / 2, 0.42, 0.5, H, 0.62);
  return g;
}
