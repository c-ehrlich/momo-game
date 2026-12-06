/**
 * The grey-box plan of the Vienna block: every box, ramp, column and point of interest as plain
 * data, so the builder (`index.ts`) and the dev map (generated from this module) agree. No imports,
 * so it also runs as a plain script (`node plan.ts` strips the types).
 *
 * Coordinates are the block's own: x runs east, z runs south (north is -z), origin at the block's NW
 * corner, and the playable block is 0..50 on both axes. The slab runs on past it on every side: the
 * tram streets leave it west and north into haze, a side street leaves it east toward the Prater,
 * and the cathedral stands on it north of the square, beyond the playable edge. +Y is up; the
 * roadway is at 0 and everything she walks on off the road (sidewalks, lanes, square, courtyard) is
 * one curb higher.
 *
 * The walk: from the tram stop (south street) up a lane that bends right around a low house and
 * opens onto a small square, with the cathedral roof beyond it; the Kaffeehaus on the square's
 * south-east corner; a passage beside it, through a carriage arch into an Innenhof (where the
 * Riesenrad shows through the one gap in the roofs), and out through a gateway back to the stop.
 */

export type Cat =
  | "edge" // the diorama slab
  | "road" // roadway (trams), at 0
  | "ground" // walkable paving: sidewalks, lanes, square, courtyard
  | "building" // enterable-looking building mass along the walk (never actually enterable)
  | "backdrop" // rows that close the edges, and anything beyond the playable block
  | "landmark" // the cathedral roof and tracery, the Riesenrad
  | "prop" // stands, columns, tables, signs, lamps
  | "rail"; // tram rails and overhead wires (never solid)

/**
 * A box from (x0, y0, z0) to (x1, y1, z1). `solid: false` = no collider. With `ry`, the box is
 * turned by `ry` around its own vertical center line (three.js rotation.y: local +z points to
 * (sin ry, cos ry)), for the bent lane.
 */
export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  cat: Cat;
  solid?: boolean;
  ry?: number;
}

/** A slab whose top runs from `yA` at the low end of `axis` to `yB` at the high end, `thick` deep. */
export interface Ramp {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  axis: "x" | "z";
  yA: number;
  yB: number;
  thick: number;
  cat: Cat;
  solid?: boolean;
}

/** Upright cylinder (rounded corner, poster column). */
export interface Cyl {
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
  cat: Cat;
  solid?: boolean;
  segments?: number;
}

/** A numbered item from the brief (1–24), at its spot. `y` is where the label floats. */
export interface Poi {
  n: number;
  name: string;
  x: number;
  z: number;
  y: number;
  /** Rides on a moving thing; x/z is a typical spot (for the map). */
  moving?: boolean;
}

/**
 * A key view: where she stands (`x`, `z`), which way she faces (`yaw`, her facing: 0 = +z/south,
 * PI = north, PI/2 = east) and, for views the normal follow camera can't frame, the camera hint a
 * camera zone would apply when she stands still there (`pitch` below the usual 0.3 tilts the view up;
 * negative puts the camera below her head, looking up). `r` is the zone's radius.
 */
export interface View {
  name: string;
  x: number;
  z: number;
  yaw: number;
  r: number;
  /** Camera hint; absent = the normal camera frames it. */
  pitch?: number;
  zoom?: number;
  /** What the view is for (shown on the map). */
  note: string;
}

// --- Heights ---
export const CURB = 0.15;
const BASE = -2.5;
/** Ground floor clear height under the arches. */
export const ARCH_H = 4.6;
export const GATE_H = 4.2;
/** Overhead tram wire height. */
export const WIRE_Y = 5.8;

// --- Footprint ---
export const SLAB = { x0: -12, x1: 64, z0: -40, z1: 62 };
export const BLOCK = { x0: 0, x1: 50, z0: 0, z1: 50 };
/** The two tram streets wrap the block's south and east sides; their sidewalks belong to the block. */
export const STREET_S = { z0: 42, z1: 50 };
export const STREET_E = { x0: 42, x1: 50 };
export const WALK_S = { z0: 40, z1: 42 };
export const WALK_E = { x0: 40, x1: 42 };
/** Tram tracks: Vienna drives on the right, so the block-side tracks carry the southbound/westbound trams. */
export const TRACK_IN = 44.2;
export const TRACK_OUT = 47.8;
/** Center of the corner curve (both tracks are concentric around it). */
export const CURVE = { x: 38, z: 38 };
export const R_IN = TRACK_IN - CURVE.x;
export const R_OUT = TRACK_OUT - CURVE.x;

/** Lane from the stop, straight north... */
export const LANE_A = { x0: 7, x1: 12, z0: 25, z1: 40 };
/** ...then bending right (north-east, sharp enough that the low house closes the view from the stop) between the low house and the inner building to the square. */
export const LANE_B = { a: { x: 9.5, z: 25 }, b: { x: 19, z: 17.5 }, half: 2.5 };
export const SQUARE = { x0: 10, x1: 34, z0: 1, z1: 16 };
/** Open paving north of the square to the cathedral: out of bounds, the Fiaker loops through it. */
export const PRECINCT = { x0: 10, x1: 34, z0: -14, z1: 1 };
export const PASSAGE = { x0: 25, x1: 28, z0: 16, z1: 23 };
export const ARCH = { x0: 25, x1: 28, z0: 23, z1: 28 };
export const COURT = { x0: 20, x1: 36, z0: 28, z1: 35 };
/** The gateway (Durchhaus) from the courtyard back out to the tram street. */
export const GATE = { x0: 22, x1: 25, z0: 35, z1: 40 };
/** The one gap in the roofs: a one-floor wing on the courtyard's east side. */
export const GAP = { x0: 36, x1: 40, z0: 28, z1: 35, h: 3.2 };
/** The side street east toward the Prater, through the far backdrop row. */
export const PRATER_ST = { z0: 28, z1: 36 };
export const KAFFEE = { x0: 28, x1: 40, z0: 16, z1: 28, h: 16, r: 2.4 };
export const STOP = { x0: 4, x1: 15, z0: WALK_S.z0, z1: WALK_S.z1 };
export const CATHEDRAL = { x0: -6, x1: 38, z0: -30, z1: -14, eaves: 10, ridge: 36 };
/** The Riesenrad, far beyond the east edge, framed by the courtyard's gap and the side street. */
export const WHEEL = { x: 122, z: 32, y: 21, r: 17, cabins: 15, period: 90 };
/** The Fiaker's stand at the square's north edge and its loop through the precinct. */
export const FIAKER = { x: 16.5, z: 2.6, len: 11, r: 3 };
export const BOUNDS = { x0: 0.4, x1: 49.6, z0: 1.3, z1: 49.6 };

export const SPAWN = { x: 9.5, y: CURB, z: 41.2 };

const boxes: Box[] = [];
const ramps: Ramp[] = [];
const cyls: Cyl[] = [];
const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, cat: Cat, solid = true) =>
  boxes.push({ x0, x1, z0, z1, y0, y1, cat, solid });

/**
 * A box along the line a→b on one side of it (`side` +1 = right of the direction of travel, -1 = left),
 * `off` from the line to its near face and `depth` deep, extended `ext` past both ends.
 */
function along(
  a: { x: number; z: number },
  b: { x: number; z: number },
  side: 1 | -1,
  off: number,
  depth: number,
  ext: number,
  y0: number,
  y1: number,
  cat: Cat,
) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  // Right of travel in this x-east/z-south frame is (-dz, dx) / len.
  const nx = (-dz / len) * side;
  const nz = (dx / len) * side;
  const k = off + depth / 2;
  const cx = (a.x + b.x) / 2 + nx * k;
  const cz = (a.z + b.z) / 2 + nz * k;
  const L = len + ext * 2;
  boxes.push({
    x0: cx - depth / 2,
    x1: cx + depth / 2,
    z0: cz - L / 2,
    z1: cz + L / 2,
    y0,
    y1,
    cat,
    ry: Math.atan2(dx, dz),
  });
}

/** The point on lane B's center line at depth z. */
function pointOnB(z: number) {
  const { a, b } = LANE_B;
  const k = (z - a.z) / (b.z - a.z);
  return { x: a.x + (b.x - a.x) * k, z };
}

/** Seeded random for backdrop rhythm, so the plan is the same every load. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rnd = seeded(11);

/** A row of backdrop houses along x (from x0 to x1, z0..z1), no gaps, varied widths and heights. */
function rowX(x0: number, x1: number, z0: number, z1: number, hs: number[], w0 = 5, w1 = 9) {
  for (let x = x0; x < x1 - 0.01;) {
    const w = Math.min(x1 - x, w0 + Math.floor(rnd() * (w1 - w0 + 1)));
    box(x, x + w, z0, z1, CURB, hs[Math.floor(rnd() * hs.length)], "backdrop");
    x += w;
  }
}
function rowZ(z0: number, z1: number, x0: number, x1: number, hs: number[], w0 = 5, w1 = 9) {
  for (let z = z0; z < z1 - 0.01;) {
    const w = Math.min(z1 - z, w0 + Math.floor(rnd() * (w1 - w0 + 1)));
    box(x0, x1, z, z + w, CURB, hs[Math.floor(rnd() * hs.length)], "backdrop");
    z += w;
  }
}

// --- Slab, roadway and paving ---
box(SLAB.x0, SLAB.x1, SLAB.z0, SLAB.z1, BASE, -0.05, "edge");
box(SLAB.x0, SLAB.x1, SLAB.z0, SLAB.z1, -0.05, 0, "road");
// Everything inside the block off the road: lanes, square, precinct, courtyard (buildings stand on it).
box(BLOCK.x0 - 12, WALK_E.x0, SLAB.z0, WALK_S.z0, 0, CURB, "ground");
// Block-side sidewalks; the corner is cut back so the tram's swing clears it.
box(SLAB.x0, 38, WALK_S.z0, WALK_S.z1, 0, CURB, "ground");
box(WALK_E.x0, WALK_E.x1, SLAB.z0, 38, 0, CURB, "ground");
boxes.push({ x0: 38.6, x1: 41.4, z0: 37.2, z1: 42.8, y0: 0, y1: CURB, cat: "ground", ry: Math.PI / 4 });
// Far sidewalks under the backdrop rows across the tram streets.
box(SLAB.x0, SLAB.x1, 50, 52, 0, CURB, "ground");
box(50, 52, SLAB.z0, 50, 0, CURB, "ground");
// Fan-patterned setts around the bend (#11): darker arcs laid in the lane's paving.
for (let i = 0; i < 4; i++)
  for (let j = -2; j <= 2; j++) {
    const a = j * 0.32;
    const r = 1.2 + i * 1.1;
    const cx = 9.5 + Math.sin(a) * r;
    const cz = 28.5 - Math.cos(a) * r;
    boxes.push({
      x0: cx - 0.45,
      x1: cx + 0.45,
      z0: cz - 0.05,
      z1: cz + 0.05,
      y0: CURB,
      y1: CURB + 0.01,
      cat: "rail",
      solid: false,
      ry: a + Math.PI / 2,
    });
  }

// --- Lane A (from the stop): west flank and the inner building's west wing ---
// West flank: ordinary 4–5 floor houses.
box(0, LANE_A.x0, 32, 40, CURB, 15, "building");
box(0, LANE_A.x0, 24, 32, CURB, 13.5, "building");
// The low house at the end of the lane (outside of the bend): two floors, so the cathedral roof
// shows above it from the stop. Its south-east face runs along the lane's bend.
// Its diagonal end pokes into the square's south-west corner.
box(0, 7.9, 16, 24, CURB, 8.6, "building");
box(7.8, SQUARE.x0, 15.9, 18.3, CURB, 8.6, "building");
along(LANE_B.a, LANE_B.b, -1, LANE_B.half, 4, 0, CURB, 8.6, "building");
// Inner building (inside the bend), between lane B, the square and the passage.
box(20.5, PASSAGE.x0, 16, ARCH.z0, CURB, 14, "building");
along(pointOnB(24.2), LANE_B.b, 1, LANE_B.half, 3.8, 0, CURB, 14, "building");
box(LANE_A.x1, 16.5, 26.3, COURT.z0, CURB, 14, "building");

// --- The square: west row (with the narrow Baroque gable house), east row (double windows) ---
box(0, SQUARE.x0, 10, 16, CURB, 13, "building");
// Narrow Baroque house (#3): a tall curling gable over a narrow front.
box(6.6, SQUARE.x0, 6, 10, CURB, 12, "building");
box(SQUARE.x0 - 0.4, SQUARE.x0, 6.6, 9.4, 12, 15.6, "building");
box(SQUARE.x0 - 0.4, SQUARE.x0, 7.3, 8.7, 15.6, 16.6, "building");
box(0, 6.6, 6, 10, CURB, 13.5, "building");
box(0, SQUARE.x0, -6, 6, CURB, 15.5, "building");
box(0, SQUARE.x0, PRECINCT.z0, -6, CURB, 13, "backdrop");
// East row: Gründerzeit fronts on the square, backs on the tram street.
box(SQUARE.x1, WALK_E.x0, 6, 16, CURB, 15, "building");
box(SQUARE.x1, WALK_E.x0, -4, 6, CURB, 16.5, "building");
box(SQUARE.x1, WALK_E.x0, PRECINCT.z0, -4, CURB, 13.5, "backdrop");

// --- Kaffeehaus: the rounded corner building (#4) on the square's south-east corner ---
{
  const { x0, x1, z0, z1, h, r } = KAFFEE;
  box(x0 + r, x1, z0, z1, CURB, h, "building");
  box(x0, x0 + r, z0 + r, z1, CURB, h, "building");
  cyls.push({ x: x0 + r, z: z0 + r, r, y0: CURB, y1: h, cat: "building", segments: 12 });
  // Patinated copper cap over the rounded corner.
  cyls.push({ x: x0 + r, z: z0 + r, r: r * 0.85, y0: h, y1: h + 3.4, cat: "landmark", segments: 12, solid: false });
}

// --- Passage, carriage arch (#8), courtyard (#9), gateway (#10) ---
// The arch building spans the passage; the arch itself is the gap under it.
box(16.5, ARCH.x0, ARCH.z0, ARCH.z1, CURB, 15, "building");
box(ARCH.x0, ARCH.x1, ARCH.z0, ARCH.z1, ARCH_H, 15, "building");
// Courtyard wings: west (along lane A) and the low gap wing on the east.
box(LANE_A.x1, COURT.x0, COURT.z0, COURT.z1, CURB, 13.5, "building");
box(GAP.x0, GAP.x1, GAP.z0, GAP.z1, CURB, GAP.h, "building");
// The Durchhaus between the courtyard and the tram street, with its gateway.
box(LANE_A.x1, GATE.x0, GATE.z0, GATE.z1, CURB, 15, "building");
box(GATE.x0, GATE.x1, GATE.z0, GATE.z1, GATE_H, 15, "building");
box(GATE.x1, WALK_E.x0, GATE.z0, GATE.z1, CURB, 15.5, "building");
// The heavy timber door (#10), one leaf swung open against the gateway's side.
box(GATE.x0 + 0.05, GATE.x0 + 0.2, GATE.z1 - 1.7, GATE.z1 - 0.2, CURB, CURB + 3.6, "prop");
box(GATE.x1 - 1.5, GATE.x1 - 0.05, GATE.z1 - 0.35, GATE.z1 - 0.2, CURB, CURB + 3.6, "prop");
// A tree and two benches in the quiet courtyard.
cyls.push({ x: 21.7, z: 29.8, r: 0.25, y0: CURB, y1: 3, cat: "prop" });
cyls.push({ x: 21.7, z: 29.8, r: 1.6, y0: 3, y1: 5.6, cat: "prop", solid: false, segments: 8 });
box(26.5, 28.1, 34.2, 34.8, CURB, CURB + 0.45, "prop");
box(33.4, 34, 33, 34.6, CURB, CURB + 0.45, "prop");

// --- Tram stop: shelter, sign pole, the enamel street sign on the corner ---
box(STOP.x0 + 0.5, STOP.x0 + 3.5, WALK_S.z0 + 0.3, WALK_S.z0 + 0.5, CURB, 2.5, "prop");
box(STOP.x0 + 0.4, STOP.x0 + 3.6, WALK_S.z0 + 0.2, WALK_S.z0 + 1.5, 2.5, 2.65, "prop", false);
box(18.6, 18.8, 41.4, 41.6, CURB, 3, "prop");
box(18.3, 19.1, 41.45, 41.55, 2.4, 3, "prop", false);
// Enamel street sign (#7) on the corner where lane A leaves the tram street.
box(LANE_A.x0 - 1.4, LANE_A.x0 - 0.3, WALK_S.z0 - 0.05, WALK_S.z0, 3.2, 3.6, "prop", false);

// --- Along the walk ---
// Poster column (#12) at the bend, in front of the low house.
cyls.push({ x: 8, z: 24.7, r: 0.6, y0: CURB, y1: 3.4, cat: "prop" });
cyls.push({ x: 8, z: 24.7, r: 0.72, y0: 3.4, y1: 3.8, cat: "prop", solid: false });
// Street lamps.
for (const [x, z] of [
  [11.5, 37],
  [7.3, 31],
  [14, 13],
  [24, 3.4],
  [33.4, 10.5],
  [21, 39.2],
  [41.5, 30],
  [41.5, 14],
])
  box(x - 0.08, x + 0.08, z - 0.08, z + 0.08, CURB, 4.2, "prop");

// --- Square: Kaffeehaus terrace, Würstelstand, Fiaker stand ---
// Oxblood awning (#13) wrapping the corner: along the north face and the passage face.
box(KAFFEE.x0 + KAFFEE.r, SQUARE.x1, KAFFEE.z0 - 1.6, KAFFEE.z0, 3.3, 3.45, "prop", false);
box(KAFFEE.x0 - 1.6, KAFFEE.x0, KAFFEE.z0 + KAFFEE.r, PASSAGE.z1, 3.3, 3.45, "prop", false);
cyls.push({
  x: KAFFEE.x0 + KAFFEE.r,
  z: KAFFEE.z0 + KAFFEE.r,
  r: KAFFEE.r + 1.6,
  y0: 3.3,
  y1: 3.45,
  cat: "prop",
  solid: false,
  segments: 12,
});
// Round marble tables (#14) with bentwood chairs (#15) on the square in front of it.
export const TABLES: [number, number][] = [
  [29.6, 13.6],
  [31.6, 12.6],
  [33, 14.4],
  [30.4, 11.2],
];
for (const [x, z] of TABLES) {
  cyls.push({ x, z, r: 0.35, y0: CURB, y1: CURB + 0.75, cat: "prop", segments: 8 });
  for (const a of [0.6, 2.2, 3.8, 5.4])
    box(
      x + Math.sin(a) * 0.7 - 0.2,
      x + Math.sin(a) * 0.7 + 0.2,
      z + Math.cos(a) * 0.7 - 0.2,
      z + Math.cos(a) * 0.7 + 0.2,
      CURB,
      CURB + 0.9,
      "prop",
      false,
    );
}
// Newspaper holder (#16) by the door at the corner; the pastry case (#18) in the north window.
box(28.3, 28.7, 15.2, 15.6, CURB, CURB + 1.3, "prop");
box(31, 33, 15.75, 16, CURB + 0.6, CURB + 1.8, "prop", false);
// Caryatids holding the balcony (#5) over the Kaffeehaus's square front.
box(35, 38.4, 14.9, 16, 6.6, 6.9, "prop", false);
for (const x of [35.4, 38]) box(x - 0.25, x + 0.25, 15.5, 16, 4.6, 6.6, "prop", false);
// One tall double window standing open (#6) on the east row.
box(SQUARE.x1 - 0.7, SQUARE.x1, 8.6, 8.66, 7.6, 9.8, "prop", false);
// Würstelstand (#22) at the square's east edge, counter toward the square.
box(31.4, 33.8, 4.6, 8, CURB, 2.6, "prop");
box(31, 31.4, 4.6, 8, CURB + 1.05, CURB + 1.15, "prop", false);
box(31.2, 34, 4.4, 8.2, 2.6, 2.75, "prop", false);
// Bollards along the square's open north edge (the playable edge).
// (None where the Fiaker swings out through the line.)
for (let x = 15.2; x < 29; x += 2.2) box(x - 0.12, x + 0.12, 0.6, 0.84, CURB, CURB + 0.8, "prop");

// --- Tram rails (#21): two rails per track, straight runs and the corner curve ---
const GAUGE = 1.435 / 2;
for (const t of [TRACK_IN, TRACK_OUT]) {
  for (const g of [-GAUGE, GAUGE]) {
    box(SLAB.x0, CURVE.x, t + g - 0.04, t + g + 0.04, 0, 0.03, "rail", false);
    box(t + g - 0.04, t + g + 0.04, SLAB.z0, CURVE.z, 0, 0.03, "rail", false);
    const r = t - CURVE.x + g;
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * (Math.PI / 2);
      const seg = (r * (Math.PI / 2)) / n + 0.04;
      const cx = CURVE.x + Math.cos(a) * r;
      const cz = CURVE.z + Math.sin(a) * r;
      boxes.push({
        x0: cx - 0.04,
        x1: cx + 0.04,
        z0: cz - seg / 2,
        z1: cz + seg / 2,
        y0: 0,
        y1: 0.03,
        cat: "rail",
        solid: false,
        ry: -a,
      });
    }
  }
}
// Overhead wires (#20) over each track, on span wires hung from the façades on both sides.
for (const t of [TRACK_IN, TRACK_OUT]) {
  box(SLAB.x0, CURVE.x, t - 0.02, t + 0.02, WIRE_Y, WIRE_Y + 0.04, "rail", false);
  box(t - 0.02, t + 0.02, SLAB.z0, CURVE.z, WIRE_Y, WIRE_Y + 0.04, "rail", false);
  const r = t - CURVE.x;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * (Math.PI / 2);
    const seg = (r * (Math.PI / 2)) / n + 0.05;
    const cx = CURVE.x + Math.cos(a) * r;
    const cz = CURVE.z + Math.sin(a) * r;
    boxes.push({
      x0: cx - 0.02,
      x1: cx + 0.02,
      z0: cz - seg / 2,
      z1: cz + seg / 2,
      y0: WIRE_Y,
      y1: WIRE_Y + 0.04,
      cat: "rail",
      solid: false,
      ry: -a,
    });
  }
}
for (let x = -6; x < CURVE.x; x += 12)
  box(x - 0.02, x + 0.02, WALK_S.z0, 52, WIRE_Y + 0.4, WIRE_Y + 0.44, "rail", false);
for (let z = -34; z < CURVE.z; z += 12)
  box(WALK_E.x0, 52, z - 0.02, z + 0.02, WIRE_Y + 0.4, WIRE_Y + 0.44, "rail", false);
// One span wire across the corner, from the corner building to the far corner.
boxes.push({
  x0: 45 - 0.02,
  x1: 45 + 0.02,
  z0: 45 - 7.5,
  z1: 45 + 7.5,
  y0: WIRE_Y + 0.4,
  y1: WIRE_Y + 0.44,
  cat: "rail",
  solid: false,
  ry: Math.PI / 4,
});

// --- Edges: backdrop rows that close the diorama, with no gaps ---
// West, behind the lane's west flank and the square's west row.
box(SLAB.x0, 0, PRECINCT.z0, WALK_S.z0, CURB, 14, "backdrop");
// Across the south tram street, running out west into haze and round the far corner.
rowX(SLAB.x0, 52, 52, SLAB.z1, [12.5, 14, 15.5, 17]);
box(52, SLAB.x1, 52, SLAB.z1, CURB, 16, "backdrop");
// Across the east tram street, with the one side street toward the Prater.
rowZ(SLAB.z0, PRATER_ST.z0, 52, SLAB.x1, [12.5, 14, 15.5, 17]);
rowZ(PRATER_ST.z1, 52, 52, SLAB.x1, [13, 14.5, 16]);
// Flanks of the precinct beside the cathedral, and the north end of the east street.
box(SLAB.x0, CATHEDRAL.x0, SLAB.z0, PRECINCT.z0, CURB, 15, "backdrop");
box(CATHEDRAL.x1, WALK_E.x0, SLAB.z0, PRECINCT.z0, CURB, 12, "backdrop");
box(CATHEDRAL.x0, CATHEDRAL.x1, SLAB.z0, CATHEDRAL.z0, CURB, 9, "backdrop");

// --- The cathedral (#1, #2): plain walls, the steep roof, and the porch with its tracery ---
{
  const { x0, x1, z0, z1, eaves, ridge } = CATHEDRAL;
  box(x0, x1, z0, z1, CURB, eaves, "backdrop", false);
  const mid = (z0 + z1) / 2;
  ramps.push({ x0, x1, z0: mid, z1, axis: "z", yA: ridge, yB: eaves, thick: 0.6, cat: "landmark", solid: false });
  ramps.push({ x0, x1, z0, z1: mid, axis: "z", yA: eaves, yB: ridge, thick: 0.6, cat: "landmark", solid: false });
  // Gable ends fill the triangle under the roof, as stacked slices.
  for (let i = 0; i < 6; i++) {
    const k = i / 6;
    const y0 = eaves + (ridge - eaves) * k;
    const y1 = eaves + (ridge - eaves) * (k + 1 / 6);
    const hw = ((z1 - z0) / 2) * (1 - k - 1 / 6);
    box(x0, x1, mid - hw, mid + hw, y0, y1, "backdrop", false);
  }
  // The porch on the south flank (Gothic tracery fragment), half hidden behind the east row.
  box(27, 34.8, z1, z1 + 4, CURB, 12, "landmark", false);
  box(28.5, 33.3, z1 + 4, z1 + 4.2, 3, 11, "backdrop", false);
}

// --- The Riesenrad (#24): its stand; the turning rim and cabins are built in index.ts ---
box(WHEEL.x - 1, WHEEL.x + 1, WHEEL.z - 6, WHEEL.z - 5, -8, WHEEL.y, "landmark", false);
box(WHEEL.x - 1, WHEEL.x + 1, WHEEL.z + 5, WHEEL.z + 6, -8, WHEEL.y, "landmark", false);

export const BOXES: readonly Box[] = boxes;
export const RAMPS: readonly Ramp[] = ramps;
export const CYLS: readonly Cyl[] = cyls;

/** The 24 items of the brief, where each one is. */
export const POIS: Poi[] = [
  { n: 1, name: "Stephansdom roof", x: 16, z: -22, y: 38 },
  { n: 2, name: "Gothic tracery", x: 31, z: -10, y: 13 },
  { n: 3, name: "Baroque gable", x: 9.6, z: 8, y: 17.6 },
  { n: 4, name: "Copper corner", x: 30.4, z: 18.4, y: 20.5 },
  { n: 5, name: "Caryatids", x: 36.7, z: 15.6, y: 7.8 },
  { n: 6, name: "Open window", x: 33.6, z: 8.6, y: 10.8 },
  { n: 7, name: "Street sign", x: 6.2, z: 39.9, y: 4.6 },
  { n: 8, name: "Carriage arch", x: 26.5, z: 25.5, y: 5.6 },
  { n: 9, name: "Innenhof", x: 27.5, z: 32.5, y: 3.4 },
  { n: 10, name: "Timber door", x: 23.5, z: 39, y: 5 },
  { n: 11, name: "Fan setts", x: 9.5, z: 27.5, y: 1.4 },
  { n: 12, name: "Poster column", x: 8, z: 24.7, y: 4.8 },
  { n: 13, name: "Oxblood awning", x: 28.2, z: 15.6, y: 4.2 },
  { n: 14, name: "Marble tables", x: 31.6, z: 12.6, y: 1.8 },
  { n: 15, name: "Bentwood chairs", x: 30.4, z: 11.2, y: 1.9 },
  { n: 16, name: "Newspapers", x: 28.5, z: 15.4, y: 2.4 },
  { n: 17, name: "Melange", x: 29.6, z: 13.6, y: 1.6 },
  { n: 18, name: "Pastry case", x: 32, z: 15.9, y: 2.6 },
  { n: 19, name: "Tram", x: 9.5, z: TRACK_IN, y: 4.8, moving: true },
  { n: 20, name: "Tram wires", x: 30, z: TRACK_OUT, y: 6.6 },
  { n: 21, name: "Curving rails", x: 43.4, z: 43.4, y: 1.2 },
  { n: 22, name: "Würstelstand", x: 32.6, z: 6.3, y: 3.6 },
  { n: 23, name: "Fiaker", x: 19, z: FIAKER.z, y: 3.2, moving: true },
  { n: 24, name: "Riesenrad", x: WHEEL.x, z: WHEEL.z, y: WHEEL.y + WHEEL.r + 3 },
];

/** The walking loop, for the map: stop → lane → bend → square → Kaffeehaus → passage → arch → courtyard → gateway → stop. */
export const ROUTE: [number, number][] = [
  [9.5, 41.2],
  [9.5, 26.5],
  [14.2, 21.3],
  [19, 17.2],
  [21, 10],
  [26.5, 13],
  [26.5, 16.5],
  [26.5, 23],
  [26.5, 28],
  [28, 31.5],
  [31, 31.5],
  [27, 32.5],
  [23.5, 34.5],
  [23.5, 40],
  [23.5, 41],
  [9.5, 41.2],
];

/**
 * Key views, in walking order. The follow camera normally pitches 0.3 (the top of the frame is
 * about 8° above level), so anything tall beyond the nearest roofline is out of frame; the views
 * with a `pitch` need a camera zone to show what they are for (see `index.ts`, which tries them out).
 */
export const VIEWS: View[] = [
  {
    name: "Tram stop",
    x: 9.5,
    z: 39.6,
    yaw: Math.PI,
    r: 2.2,
    pitch: -0.08,
    note: "sliver of the roof above the low house at the lane's end",
  },
  {
    name: "Past the bend",
    x: 19.4,
    z: 15.6,
    yaw: Math.PI - 0.3,
    r: 2,
    pitch: -0.12,
    note: "the lane opens: square, porch, the roof fills the top",
  },
  { name: "Square", x: 22.5, z: 9, yaw: Math.PI - 0.1, r: 3, pitch: -0.05, note: "roof over the precinct, Fiaker" },
  {
    name: "Kaffeehaus",
    x: 24.5,
    z: 10.5,
    yaw: 0.45,
    r: 1.6,
    note: "awning round the copper corner, terrace, the passage beside it",
  },
  { name: "Arch", x: 26.5, z: 19, yaw: 0, r: 1.4, note: "through the carriage arch into the Innenhof" },
  { name: "Innenhof", x: 24, z: 30.8, yaw: Math.PI / 2 + 0.12, r: 1.8, pitch: 0.08, note: "the Riesenrad in the gap" },
  { name: "Riesenrad gap", x: 31, z: 31.6, yaw: Math.PI / 2, r: 1.6, pitch: 0.02, note: "the wheel framed by the gap" },
  { name: "Gateway", x: 23.5, z: 33.2, yaw: 0, r: 1.2, note: "out through the timber door to the stop" },
  { name: "Tram corner", x: 31, z: 41.2, yaw: Math.PI / 2 + 0.2, r: 2, note: "the tram rounds the corner" },
];
