import * as THREE from "three";
import { geo, m4, mat, part } from "../../../engine/kit";
import { C, M } from "./palette";
import { Repeats, arcPoints, blob, boxC, collide, lathe, lowCyl, ribbon, sagCable } from "./shapes";
import { posterMat, wurstSignMat } from "./textures";

/** Street pieces of the Vienna kit: tram rails and wires, lamps, bollards, the poster column, the Würstelstand. */

/** Standard gauge: Vienna's trams run on 1435 mm. */
export const GAUGE = 1.435;
/** Height of the tram's contact wire (the tram's pantograph reaches it). */
export const WIRE_Y = 5.6;

// --- Track paths ---------------------------------------------------------------------------------

/**
 * Track centerlines are lists of xz points (`Vector2(x, z)`). Build them from straights and arcs,
 * then hand them to `railsAlong` and `tramWires`.
 */
export function straightPath(x0: number, z0: number, x1: number, z1: number, segs = 1) {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i <= segs; i++) out.push(new THREE.Vector2(x0 + ((x1 - x0) * i) / segs, z0 + ((z1 - z0) * i) / segs));
  return out;
}

/** An arc of track around (cx, cz), from angle a0 to a1 (radians, 0 = +x, π/2 = -z). ~1 segment per 1.5 m. */
export function arcPath(cx: number, cz: number, r: number, a0: number, a1: number) {
  return arcPoints(cx, cz, r, a0, a1, Math.max(4, Math.ceil((Math.abs(a1 - a0) * r) / 1.5)));
}

/** Join paths end to start, dropping the duplicate point where they meet. */
export function joinPaths(...paths: THREE.Vector2[][]) {
  const out: THREE.Vector2[] = [];
  for (const p of paths) for (const v of p) if (!out.length || out[out.length - 1].distanceTo(v) > 1e-3) out.push(v);
  return out;
}

/** The path shifted sideways by `d` (positive = to the left when walking along it). */
export function offsetPath(pts: readonly THREE.Vector2[], d: number) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dir = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize();
    return new THREE.Vector2(p.x + dir.y * d, p.y - dir.x * d);
  });
}

/** Point and unit direction at distance `s` along a path. */
export function alongPath(pts: readonly THREE.Vector2[], s: number) {
  let left = s;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = pts[i].distanceTo(pts[i + 1]);
    if (left <= l || i === pts.length - 2) {
      const t = Math.min(1, left / l);
      const dir = new THREE.Vector2().subVectors(pts[i + 1], pts[i]).normalize();
      return { p: new THREE.Vector2().lerpVectors(pts[i], pts[i + 1], t), dir };
    }
    left -= l;
  }
  return { p: pts[0].clone(), dir: new THREE.Vector2(0, -1) };
}

export function pathLength(pts: readonly THREE.Vector2[]) {
  let n = 0;
  for (let i = 0; i < pts.length - 1; i++) n += pts[i].distanceTo(pts[i + 1]);
  return n;
}

/**
 * Grooved tram rails set flush into the paving along a centerline (item 21): a polished head and a
 * dark groove per rail, as flat ribbons a few mm above the ground. No colliders.
 */
export function railsAlong(pts: readonly THREE.Vector2[]) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const line = offsetPath(pts, (s * GAUGE) / 2);
    const head = new THREE.Mesh(ribbon(line, 0.075, 0.008), M.railTop());
    head.receiveShadow = true;
    g.add(head);
    const groove = new THREE.Mesh(
      ribbon(offsetPath(pts, (s * GAUGE) / 2 - s * 0.06), 0.045, 0.006),
      mat("#3b3734", { rough: 0.8 }),
    );
    groove.receiveShadow = true;
    g.add(groove);
  }
  return g;
}

/**
 * Overhead line (item 20) over a track: the contact wire at `WIRE_Y` following the centerline, and
 * every `every` meters a span wire strung across the street from wall rosettes on the façades (or
 * poles), `half` meters to each side, with a dropper down to the contact wire. `left`/`right` say
 * what holds each end: "wall" (a rosette at the anchor; the façade is the level's), "pole" (adds a
 * `wirePole`, with its collider) or null (the wire just ends there).
 */
export function tramWires(
  pts: readonly THREE.Vector2[],
  o: { every?: number; half?: number; left?: "wall" | "pole" | null; right?: "wall" | "pole" | null } = {},
) {
  const g = new THREE.Group();
  const every = o.every ?? 9;
  const half = o.half ?? 6;
  const wire = M.wire();
  const len = pathLength(pts);
  const n = Math.max(1, Math.round(len / every));
  const spans: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const { p, dir } = alongPath(pts, (len * i) / n);
    const c = new THREE.Vector3(p.x, WIRE_Y, p.y);
    spans.push(c);
    // Left of the direction of travel (see offsetPath).
    const nx = dir.y;
    const nz = -dir.x;
    const ends: [THREE.Vector3, "wall" | "pole" | null][] = [
      [new THREE.Vector3(p.x + nx * half, WIRE_Y + 0.9, p.y + nz * half), o.left === undefined ? "wall" : o.left],
      [new THREE.Vector3(p.x - nx * half, WIRE_Y + 0.9, p.y - nz * half), o.right === undefined ? "wall" : o.right],
    ];
    const mid = new THREE.Vector3(p.x, WIRE_Y + 0.5, p.y);
    for (const [e, kind] of ends) {
      if (!kind) continue;
      g.add(new THREE.Mesh(sagCable(e, mid, 0.12, 0.014, 4), wire));
      if (kind === "wall") {
        part(g, blob(0.11, 0), M.iron(), e.x, e.y, e.z, { sz: 0.6, shadow: false });
      } else {
        const pole = wirePole();
        pole.position.set(e.x, 0, e.z);
        g.add(pole);
      }
    }
    part(g, geo.box(0.02, 0.5, 0.02), wire, p.x, WIRE_Y + 0.25, p.y, { shadow: false });
  }
  for (let i = 0; i < spans.length - 1; i++)
    g.add(new THREE.Mesh(sagCable(spans[i], spans[i + 1], 0.06, 0.013, 3), wire));
  return g;
}

/** A slender green steel pole for the overhead line where there's no façade (7.4 m). */
export function wirePole() {
  const g = new THREE.Group();
  const iron = M.ironGreen();
  part(g, lowCyl(0.2, 0.25, 0.6, 8), iron, 0, 0.3, 0);
  part(g, lowCyl(0.08, 0.13, 7.0, 8), iron, 0, 3.9, 0);
  part(g, lowCyl(0.12, 0.12, 0.12, 8), iron, 0, 2.2, 0);
  part(g, blob(0.12, 0), iron, 0, 7.45, 0);
  collide(g, { kind: "cyl", x: 0, y: 1.5, z: 0, hh: 1.5, r: 0.25 });
  return g;
}

// --- Street furniture ----------------------------------------------------------------------------

/** A dark green cast-iron street lamp with a glowing globe (4.1 m). */
export function streetLamp() {
  const g = new THREE.Group();
  const iron = M.ironGreen();
  part(
    g,
    lathe(
      [
        [0.26, 0],
        [0.24, 0.2],
        [0.15, 0.32],
        [0.13, 0.7],
        [0.17, 0.78],
        [0.08, 0.9],
      ],
      8,
    ),
    iron,
    0,
    0,
    0,
  );
  part(g, lowCyl(0.065, 0.09, 2.7, 6), iron, 0, 2.2, 0);
  part(g, lowCyl(0.12, 0.12, 0.08, 8), iron, 0, 2.0, 0);
  part(g, lowCyl(0.2, 0.08, 0.2, 8), iron, 0, 3.62, 0);
  part(g, blob(0.27, 1), M.lamp(), 0, 3.95, 0, { shadow: false });
  part(g, lowCyl(0.02, 0.1, 0.16, 6), iron, 0, 4.27, 0);
  collide(g, { kind: "cyl", x: 0, y: 1, z: 0, hh: 1, r: 0.24 });
  return g;
}

/** A black cast-iron bollard (0.9 m). */
export function bollard() {
  const g = new THREE.Group();
  const iron = M.iron();
  part(g, lowCyl(0.1, 0.13, 0.8, 8), iron, 0, 0.4, 0);
  part(g, lowCyl(0.13, 0.13, 0.06, 8), iron, 0, 0.62, 0);
  part(g, blob(0.11, 0), iron, 0, 0.84, 0);
  collide(g, { kind: "cyl", x: 0, y: 0.45, z: 0, hh: 0.45, r: 0.14 });
  return g;
}

/**
 * The poster column (Litfaßsäule, item 12): stone base, a wrap of concert bills (one texture),
 * a green cornice and dome with a knob on top (3.6 m).
 */
export function posterColumn() {
  const g = new THREE.Group();
  const seg = 12;
  part(g, lowCyl(0.72, 0.76, 0.4, seg), M.stone(), 0, 0.2, 0);
  const wrap = new THREE.CylinderGeometry(0.64, 0.64, 2.4, seg, 1, true);
  part(g, wrap, posterMat(), 0, 1.6, 0);
  part(g, lowCyl(0.76, 0.66, 0.22, seg), M.paint(C.columnGreen), 0, 2.9, 0);
  part(
    g,
    lathe(
      [
        [0.74, 0],
        [0.66, 0.16],
        [0.42, 0.36],
        [0.08, 0.5],
      ],
      seg,
    ),
    M.paint(C.columnGreen),
    0,
    3.0,
    0,
  );
  part(g, blob(0.09, 0), M.gold(), 0, 3.56, 0);
  collide(g, { kind: "cyl", x: 0, y: 1.6, z: 0, hh: 1.6, r: 0.76 });
  return g;
}

/**
 * The Würstelstand (item 22): a green kiosk with a deep roof, an open hatch with a lit interior and
 * sausages hanging in it, mustard and ketchup on the counter, a sign with a sausage on it, a narrow
 * standing counter along one side, a stove pipe and a bin. Front faces +z; 2.8 × 1.8 m.
 */
export function wuerstelstand() {
  const g = new THREE.Group();
  const green = M.paint(C.kioskGreen);
  green.userData.grime = 1.0;
  const dark = M.paint(C.kioskDark);
  const W = 2.8;
  const D = 1.8;
  part(g, geo.box(W, 1.05, D), green, 0, 0.525, 0);
  part(g, geo.box(W, 0.55, D), green, 0, 2.1, 0);
  for (const s of [-1, 1]) part(g, geo.box(0.2, 1.1, D), green, s * (W / 2 - 0.1), 1.6, 0);
  part(g, geo.box(W - 0.4, 1.1, D - 0.2), M.litRoom(), 0, 1.6, -0.1, { shadow: false });
  for (const s of [-1, 1]) part(g, geo.box(1.0, 0.75, 0.04), dark, s * 0.75, 0.55, D / 2 + 0.02, { shadow: false });
  // Counter in front of the hatch, and the standing counter along the right side.
  part(g, geo.box(W + 0.2, 0.07, 0.45), M.paint(C.silver), 0, 1.08, D / 2 + 0.15);
  part(g, geo.box(0.32, 0.06, D + 0.2), M.timber(), W / 2 + 0.2, 1.1, 0);
  for (const z of [-0.6, 0.6]) part(g, geo.box(0.06, 0.25, 0.06), M.iron(), W / 2 + 0.08, 0.95, z, { rz: 0.6 });
  // Sausages hanging in the hatch.
  const rep = new Repeats();
  for (let i = 0; i < 7; i++)
    rep.add(
      "wurst",
      () => lowCyl(0.035, 0.035, 0.28, 5),
      () => mat("#b0533a", { rough: 0.5 }),
      m4(-0.75 + i * 0.25, 1.9, 0.6, 0, 1, 1, 1, 0, (i % 2 ? 1 : -1) * 0.08),
    );
  rep.add("wurstBar", () => geo.box(1.9, 0.03, 0.03), M.iron, m4(0, 2.05, 0.6));
  rep.flush(g);
  part(g, lowCyl(0.05, 0.05, 0.22, 6), M.paint(C.tileYellow), -1.0, 1.23, D / 2 + 0.2);
  part(g, lowCyl(0.05, 0.05, 0.22, 6), M.paint(C.geranium), -0.82, 1.23, D / 2 + 0.2);
  part(g, geo.box(1.8, 0.05, 0.05), M.lamp(), 0, 2.12, D / 2 - 0.05, { shadow: false });
  // Roof with an overhang all round, sign on the front fascia, stove pipe.
  part(g, geo.box(W + 0.8, 0.12, D + 0.9), dark, 0, 2.45, 0.15, { rx: -0.04 });
  part(g, geo.box(W + 0.8, 0.3, 0.06), dark, 0, 2.3, D / 2 + 0.6);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), wurstSignMat());
  sign.position.set(0, 2.1 - 0.4, D / 2 + 0.03);
  g.add(sign);
  part(g, lowCyl(0.07, 0.07, 0.9, 6), M.iron(), -1.0, 2.9, -0.55);
  part(g, lowCyl(0.14, 0.1, 0.12, 6), M.iron(), -1.0, 3.38, -0.55);
  // Bin.
  part(g, lowCyl(0.22, 0.2, 0.85, 8), M.paint("#8a8f8c"), -W / 2 - 0.45, 0.425, 0.6);
  part(g, lowCyl(0.24, 0.24, 0.05, 8), M.iron(), -W / 2 - 0.45, 0.87, 0.6);
  collide(
    g,
    boxC(-W / 2, 0, -D / 2, W / 2, 2.5, D / 2 + 0.38),
    boxC(W / 2, 0, -D / 2 - 0.1, W / 2 + 0.36, 1.15, D / 2 + 0.1),
    { kind: "cyl", x: -W / 2 - 0.45, y: 0.45, z: 0.6, hh: 0.45, r: 0.24 },
  );
  return g;
}
