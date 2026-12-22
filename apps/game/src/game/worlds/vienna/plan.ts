/**
 * The plan of the Vienna level: every box, ramp, prop and point of interest as plain data, so the
 * builder (`index.ts`), its grey-box mode (`?greybox`) and the dev map agree. No imports, so it also
 * runs as a plain script (`node plan.ts` strips the types). It started as the grey-box layout spike.
 *
 * Boxes are the level's colliders and its grey-box. The builder dresses each building box with kit
 * façade rows on its open sides (see `Face`), or builds a special piece from its own data (the
 * Kaffeehaus, the arches, the cathedral); `PROPS` are the street furniture and stands.
 *
 * Coordinates are the block's own: x runs east, z runs south (north is -z), origin at the block's NW
 * corner. The playable block runs 0..50 east-west and from the cathedral's south wall (z -24) to the
 * south tram street (z 50), plus the Prater side street east of it. The slab runs on past that on
 * every side: the tram streets leave it west and north into haze, and the side street runs east
 * into haze with the Riesenrad beyond. +Y is up; the roadway is at 0 and everything she walks on off
 * the road (sidewalks, lanes, square, courtyard) is one curb higher.
 *
 * The walk: from the tram stop (south street) up a lane that bends right around a low house and
 * opens onto a small square, with the cathedral roof beyond it. The square runs on north into the
 * open precinct up to the cathedral itself (porch, buttresses, tower base, the Fiaker's stand); a lane
 * past the porch leads out to the east tram street. Down that street: a second tram stop, a crossing
 * into the Prater side street (the Riesenrad fills its end), a gate into the Innenhof and the corner
 * plaza where the tram rounds the corner. The Kaffeehaus sits on the square's south-east corner, with
 * a passage beside it through a carriage arch into the Innenhof, and a gateway from there back to the
 * stop: several loops through one block.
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
  face?: Face;
}

/** A side of a box, in its own frame: n = -z, s = +z, w = -x, e = +x. */
export type Side = "n" | "s" | "e" | "w";

/**
 * How the level dresses a building or backdrop box. By default it gets kit façade rows on every side
 * that faces open ground (`rows`); `special` boxes are only colliders and grey-box, because a piece
 * built from the plan's own data stands there (the Kaffeehaus, the arches, the Baroque house, the
 * cathedral); `plain` boxes are a plain plastered mass (the low courtyard wing).
 */
export interface Face {
  kind?: "rows" | "special" | "plain";
  /** Upper floors for every house of the rows (default: three or four, varying). */
  floors?: number;
  /** Only these sides get rows (default: every side that faces open ground). */
  sides?: Side[];
  /** How deep the rows reach into the box (default: all of it, or half when both opposite sides have rows). */
  depth?: number;
  seed?: number;
}

/** Street furniture, stands and small things, each built by the level (a proxy in the grey-box). */
export type PropKind =
  | "lamp"
  | "bollard"
  | "tree"
  | "bench"
  | "posterColumn"
  | "streetSign"
  | "shelter"
  | "stopSign"
  | "wurst"
  | "kiosk"
  | "flowers"
  | "maroni"
  | "musician"
  | "balloons"
  | "trinkbrunnen"
  | "trough"
  | "terrace"
  | "newspapers"
  | "pastryCase"
  | "timberDoor"
  | "ironGate"
  | "snow";

/** A prop at (x, z), on ground at `y` (default: a curb up), turned `ry` (it faces +z unturned). */
export interface Prop {
  kind: PropKind;
  x: number;
  z: number;
  y?: number;
  ry?: number;
  /** Size, for trees and snow piles. */
  s?: number;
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

/**
 * A numbered item from the brief (1–24), or a lettered extra (`n` is a letter), at its spot. `y` is
 * where the label floats.
 */
export interface Poi {
  n: number | string;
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
/**
 * A mover's route: corners in driving order, with arcs inserted after corner `at` (each arc starts
 * at that corner: center, radius, from angle `a0` to `a1`, where angle 0 points +x and PI/2 +z).
 */
export interface PathSpec {
  corners: [number, number][];
  arcs: { at: number; cx: number; cz: number; r: number; a0: number; a1: number }[];
}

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
export const SLAB = { x0: -12, x1: 64, z0: -52, z1: 62 };
/** The slab's arm east along the Prater side street, beyond the main slab. */
export const ARM = { x0: 64, x1: 90, z0: 17, z1: 47 };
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
/**
 * The bend sits on a little rise: steps up out of lane A (`STEPS_A.z1` down to `z0`, going north)
 * onto a terrace round the bend, and steps down again where lane B opens onto the square (from
 * `STEPS_B.s0` to `s1` meters along lane B from its start). Five risers of 15 cm each way.
 */
export const RISER = 0.15;
export const TERRACE = CURB + RISER * 5;
export const STEPS_A = { z0: 34.5, z1: 36.5 };
export const STEPS_B = { s0: 9.4, s1: 11.4 };
/** The bakery in the lane's west house, its counter facing east across the terrace (y = TERRACE). */
export const BAKERY = { x: 7, z: 29.6, rot: Math.PI / 2 };
/** A Trinkbrunnen (Vienna's green drinking fountain) at the bend, against the inner building. */
export const FOUNTAIN = { x: 11.55, z: 26.9 };
/** A cat napping on a stone flower trough opposite the bakery. */
export const CAT = { x: 11.6, z: 31.6, y: TERRACE + 0.85 };
/** ...then bending right (north-east, sharp enough that the low house closes the view from the stop) between the low house and the inner building to the square. */
export const LANE_B = { a: { x: 9.5, z: 25 }, b: { x: 19, z: 17.5 }, half: 2.5 };
export const SQUARE = { x0: 10, x1: 34, z0: 1, z1: 16 };
/** Open paving north of the square up to the cathedral's south wall: the Fiaker's stand, stands, pigeons. */
export const PRECINCT = { x0: 10, x1: 34, z0: -24, z1: 1 };
/** The lane past the porch, along the cathedral's south wall, out to the east tram street. */
export const LANE_N = { x0: 34, x1: 42, z0: -24, z1: -17 };
export const PASSAGE = { x0: 25, x1: 28, z0: 16, z1: 23 };
export const ARCH = { x0: 25, x1: 28, z0: 23, z1: 28 };
export const COURT = { x0: 20, x1: 36, z0: 28, z1: 35 };
/** The gateway (Durchhaus) from the courtyard back out to the tram street. */
export const GATE = { x0: 22, x1: 25, z0: 35, z1: 40 };
/** Omi's green door (`quests/door.ts`): its portal stands out from the courtyard's south wall, facing the arch. */
export const OMI_DOOR = { x: 27.8, z: COURT.z1 };
/** The pile the snowball game's snow comes from (`quests/snow.ts`). */
export const SNOW_PILE = { x: 30.6, z: 29 };
/** The one gap in the roofs: a one-floor wing on the courtyard's east side, with a gate through it. */
export const GAP = { x0: 36, x1: 40, z0: 28, z1: 35, h: 3.2 };
export const COURT_GATE = { z0: 30, z1: 33 };
/** The side street east toward the Prater, through the far backdrop row; walkable to `x1`. */
export const PRATER_ST = { z0: 27, z1: 37, x1: 62 };
/** The zebra crossing over the east tram street, from the courtyard gate to the side street. */
export const CROSSING = { x0: 42, x1: 50, z0: 30, z1: 33 };
/** The second tram stop, on the east street's block-side sidewalk, far enough north of the crossing. */
export const STOP_E = { x0: WALK_E.x0, x1: WALK_E.x1, z0: 15, z1: 23 };
/** The little plaza on the outer corner, where the tram swings round. */
export const CORNER = { x0: 31, x1: 40, z0: 36.5, z1: 40 };
export const KAFFEE = { x0: 28, x1: 40, z0: 16, z1: 28, h: 16, r: 2.4 };
/** The narrow Baroque house's slot in the square's west row (the kit house is 6.6 m wide). */
export const BAROQUE = { z0: 5, z1: 11.6 };
export const STOP = { x0: 4, x1: 15, z0: WALK_S.z0, z1: WALK_S.z1 };
/** The cathedral: she can walk right up to its south wall now. */
export const CATHEDRAL = { x0: -6, x1: 36, z0: -40, z1: -24, eaves: 17, ridge: 43 };
/** The porch with the tracery (#2) and the portal (a door for later: going inside). */
export const PORCH = { x0: 24, x1: 31, z0: -24, z1: -21, h: 13 };
/** The base of the south tower, in the precinct's north-west corner. */
export const TOWER = { x0: 2, x1: 11, z0: -27, z1: -18 };
/** The Riesenrad, far beyond the east edge, framed by the courtyard's gap and the side street. */
export const WHEEL = { x: 122, z: 32, y: 21, r: 17, cabins: 15, period: 90 };
/**
 * The Fiaker waits in the precinct (its reference point is the middle between horses and carriage),
 * then drives out the lane past the porch and north up the tram street into the haze, and later comes
 * back the same way and turns round in the precinct.
 */
export const FIAKER = { x: 22.2, z: -12.5 };
export const FIAKER_OUT: PathSpec = {
  corners: [
    [20.7, -12.5],
    [26, -12.5],
    [29.5, -16],
    [33, -19.5],
    [44.8, -19.5],
    [47.8, -22.5],
    [47.8, -62],
  ],
  arcs: [
    { at: 1, cx: 26, cz: -16, r: 3.5, a0: Math.PI / 2, a1: 0 },
    { at: 2, cx: 33, cz: -16, r: 3.5, a0: Math.PI, a1: Math.PI * 1.5 },
    { at: 4, cx: 44.8, cz: -22.5, r: 3, a0: Math.PI / 2, a1: 0 },
  ],
};
export const FIAKER_IN: PathSpec = {
  corners: [
    [44.2, -62],
    [44.2, -22.5],
    [41.2, -19.5],
    [20, -19.5],
    [20, -12.5],
    [24, -12.5],
  ],
  arcs: [
    { at: 1, cx: 41.2, cz: -22.5, r: 3, a0: 0, a1: Math.PI / 2 },
    { at: 3, cx: 20, cz: -16, r: 3.5, a0: -Math.PI / 2, a1: -Math.PI * 1.5 },
  ],
};
/** Where she can go: the block, and the side street. Invisible walls everywhere else. */
export const BOUNDS: { x0: number; x1: number; z0: number; z1: number }[] = [
  { x0: 0.4, x1: 49.6, z0: -23.4, z1: 49.6 },
  { x0: 49, x1: PRATER_ST.x1, z0: PRATER_ST.z0 + 0.6, z1: PRATER_ST.z1 - 0.6 },
];
/** Pigeons on the precinct. */
export const PIGEONS = { x: 17, z: -5, r: 5, count: 7 };

export const SPAWN = { x: 9.5, y: CURB, z: 41.2 };

const boxes: Box[] = [];
const ramps: Ramp[] = [];
const cyls: Cyl[] = [];
const props: Prop[] = [];
const box = (
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y0: number,
  y1: number,
  cat: Cat,
  solid = true,
  face?: Face,
) => {
  const b: Box = { x0, x1, z0, z1, y0, y1, cat, solid, face };
  boxes.push(b);
  return b;
};
const prop = (kind: PropKind, x: number, z: number, o: { y?: number; ry?: number; s?: number } = {}) =>
  props.push({ kind, x, z, ...o });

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
  face?: Face,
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
    face,
  });
}

/** The point on lane B's center line at depth z. */
function pointOnB(z: number) {
  const { a, b } = LANE_B;
  const k = (z - a.z) / (b.z - a.z);
  return { x: a.x + (b.x - a.x) * k, z };
}

/** Lane B's direction (unit) and length. */
function laneBDir() {
  const { a, b } = LANE_B;
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: (b.x - a.x) / len, z: (b.z - a.z) / len, len };
}

/** A box straddling lane B's center line from `s0` to `s1` meters along it, `width` across. */
function acrossB(s0: number, s1: number, width: number, y0: number, y1: number, cat: Cat) {
  const d = laneBDir();
  const sm = (s0 + s1) / 2;
  const cx = LANE_B.a.x + d.x * sm;
  const cz = LANE_B.a.z + d.z * sm;
  const L = s1 - s0;
  boxes.push({
    x0: cx - width / 2,
    x1: cx + width / 2,
    z0: cz - L / 2,
    z1: cz + L / 2,
    y0,
    y1,
    cat,
    ry: Math.atan2(d.x, d.z),
  });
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
// The arm of the slab along the Prater side street, and the street's paving all the way out.
box(ARM.x0, ARM.x1, ARM.z0, ARM.z1, BASE, 0, "edge");
box(50, ARM.x1, PRATER_ST.z0, PRATER_ST.z1, 0, CURB, "ground");
// Zebra crossing from the courtyard gate to the side street: bars along the traffic.
for (let x = CROSSING.x0 + 0.3; x < CROSSING.x1 - 0.3; x += 0.9)
  box(x, x + 0.45, CROSSING.z0, CROSSING.z1, 0, 0.012, "ground", false);
// The rise round the bend: terrace over lane A's upper part and lane B, steps up and down.
box(LANE_A.x0 - 0.1, LANE_A.x1 + 1, 22.5, STEPS_A.z0, CURB, TERRACE, "ground");
acrossB(-2.5, STEPS_B.s0, LANE_B.half * 2 + 0.4, CURB, TERRACE, "ground");
for (let k = 0; k < 4; k++) {
  const z1 = STEPS_A.z1 - k * 0.5;
  box(LANE_A.x0 - 0.1, LANE_A.x1 + 0.1, z1 - 0.5, z1, CURB, CURB + RISER * (k + 1), "ground");
  const s0 = STEPS_B.s0 + k * 0.5;
  acrossB(s0, s0 + 0.5, LANE_B.half * 2 + 0.2, CURB, TERRACE - RISER * (k + 1), "ground");
}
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
      y0: TERRACE,
      y1: TERRACE + 0.01,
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
const LOW: Face = { floors: 1, seed: 21 };
box(0, 7.9, 16, 24, CURB, 8.6, "building", true, LOW);
box(7.8, SQUARE.x0, 15.9, 18.3, CURB, 8.6, "building", true, LOW);
along(LANE_B.a, LANE_B.b, -1, LANE_B.half, 4, 0, CURB, 8.6, "building", LOW);
// Inner building (inside the bend), between lane B, the square and the passage.
box(20.5, PASSAGE.x0, 16, ARCH.z0, CURB, 14, "building");
along(pointOnB(24.2), LANE_B.b, 1, LANE_B.half, 3.8, 0, CURB, 14, "building");
box(LANE_A.x1, 16.5, 26.3, COURT.z0, CURB, 14, "building");

// --- The square: west row (with the narrow Baroque gable house), east row (double windows) ---
box(0, SQUARE.x0, BAROQUE.z1, 16, CURB, 13, "building");
// Narrow Baroque house (#3): a tall curling gable over a narrow front (the kit's, facing east).
box(0, SQUARE.x0, BAROQUE.z0, BAROQUE.z1, CURB, 15, "building", true, { kind: "special" });
box(0, SQUARE.x0, -6, BAROQUE.z0, CURB, 15.5, "building");
box(0, SQUARE.x0, -16, -6, CURB, 13, "building");
// East row: Gründerzeit fronts on the square and precinct, backs on the tram street; it stops short
// of the cathedral to leave the lane past the porch.
box(SQUARE.x1, WALK_E.x0, 6, 16, CURB, 15, "building");
box(SQUARE.x1, WALK_E.x0, -4, 6, CURB, 16.5, "building");
box(SQUARE.x1, WALK_E.x0, LANE_N.z1, -4, CURB, 14, "building");

// --- Kaffeehaus: the rounded corner building (#4) on the square's south-east corner ---
{
  const { x0, x1, z0, z1, h, r } = KAFFEE;
  // The kit's corner building stands on the corner (its square wings fill most of the block);
  // rows fill the rest along the street and the courtyard.
  box(x0 + r, x1, z0, z1, CURB, h, "building", true, { sides: ["e", "s"], depth: 2.6 });
  box(x0, x0 + r, z0 + r, z1, CURB, h, "building", true, { kind: "special" });
  cyls.push({ x: x0 + r, z: z0 + r, r, y0: CURB, y1: h, cat: "building", segments: 12 });
  // Patinated copper cap over the rounded corner.
  cyls.push({ x: x0 + r, z: z0 + r, r: r * 0.85, y0: h, y1: h + 3.4, cat: "landmark", segments: 12, solid: false });
}

// --- Passage, carriage arch (#8), courtyard (#9), gateway (#10) ---
// The arch building spans the passage; the arch itself is the gap under it.
box(16.5, ARCH.x0, ARCH.z0, ARCH.z1, CURB, 15, "building");
box(ARCH.x0, ARCH.x1, ARCH.z0, ARCH.z1, ARCH_H, 15, "building", false, { kind: "special" });
// Courtyard wings: west (along lane A) and the low gap wing on the east.
box(LANE_A.x1, COURT.x0, COURT.z0, COURT.z1, CURB, 13.5, "building");
// The low wing, with the gate (B) through it to the east street: open iron leaves you can see through.
const PLAIN: Face = { kind: "plain" };
box(GAP.x0, GAP.x1, GAP.z0, COURT_GATE.z0, CURB, GAP.h, "building", true, PLAIN);
box(GAP.x0, GAP.x1, COURT_GATE.z1, GAP.z1, CURB, GAP.h, "building", true, PLAIN);
box(GAP.x0, GAP.x1, COURT_GATE.z0, COURT_GATE.z1, 2.9, GAP.h, "building", false, PLAIN);
prop("ironGate", GAP.x0, (COURT_GATE.z0 + COURT_GATE.z1) / 2, { ry: Math.PI / 2 });
// The Durchhaus between the courtyard and the tram street, with its gateway.
box(LANE_A.x1, GATE.x0, GATE.z0, GATE.z1, CURB, 15, "building");
box(GATE.x0, GATE.x1, GATE.z0, GATE.z1, GATE_H, 15, "building", false, { kind: "special" });
box(GATE.x1, CORNER.x0, GATE.z0, GATE.z1, CURB, 15.5, "building");
// A shallow house front closes the courtyard's south-east corner above the corner plaza.
box(CORNER.x0, GAP.x0, GATE.z0, CORNER.z0, CURB, 15, "building");
// The heavy timber door (#10) in the gateway, swung open.
prop("timberDoor", (GATE.x0 + GATE.x1) / 2, GATE.z1 - 0.3);
// A tree, two benches and some old snow in the quiet courtyard.
prop("tree", 21.7, 29.8);
prop("bench", 31.4, 34.4, { ry: Math.PI });
prop("bench", 33.6, 33.8, { ry: -Math.PI / 2 });
prop("snow", 34.6, 29.4, { s: 1.3 });
prop("snow", SNOW_PILE.x, SNOW_PILE.z, { s: 1.4 });
prop("snow", 20.9, 33.9, { s: 1 });

// --- Tram stop: shelter, sign pole, the enamel street sign on the corner ---
prop("shelter", STOP.x0 + 2, WALK_S.z0 + 0.35);
prop("stopSign", 18.7, 41.5);
// Enamel street sign (#7) on the corner where lane A leaves the tram street.
prop("streetSign", LANE_A.x0 - 0.85, WALK_S.z0, { y: 3.2 });

// --- Along the walk ---
// Poster column (#12) at the bend, in front of the low house.
prop("posterColumn", 8, 24.7, { y: TERRACE });
// The bakery (index.ts builds it at BAKERY), the Trinkbrunnen and the cat's flower trough.
prop("trinkbrunnen", FOUNTAIN.x, FOUNTAIN.z, { y: TERRACE, ry: -Math.PI / 2 });
prop("trough", CAT.x, CAT.z, { y: TERRACE });
// Street lamps.
for (const [x, z, y] of [
  [11.5, 37.2, CURB],
  [7.3, 33.6, TERRACE],
  [14, 13, CURB],
  [24, 3.4, CURB],
  [33.4, 10.5, CURB],
  [21, 39.2, CURB],
  [41.8, 26.6, CURB],
  [41.5, 14, CURB],
  [41.5, -10, CURB],
  [26, -9, CURB],
  [16, -15.5, CURB],
  [55, 28, CURB],
  [56, 36, CURB],
])
  prop("lamp", x, z, { y });

// --- Square: the Kaffeehaus terrace and the café's things (the kit's café front has the awning,
// the caryatids are on the corner building, one window in each façade row stands open) ---
prop("terrace", 33.5, 16, { ry: Math.PI });
prop("pastryCase", 29.4, 15, { ry: Math.PI });

// --- Precinct: the Fiaker's stand between two rows of bollards, a Maroni stand, a musician, trees ---
for (let x = 18; x < 27.5; x += 1.8) for (const z of [-14.6, -10.4]) prop("bollard", x, z);
prop("maroni", 30, -7.4, { ry: -Math.PI / 2 });
prop("musician", 14.85, -19.35, { ry: 0.4 });
for (const z of [-9, -3, 3]) prop("tree", 12.4, z);
prop("snow", 12.6, -13, { s: 1.4 });
prop("snow", 31.6, -2, { s: 1.1 });

// --- Corner plaza (A): Würstelstand (#22), newspaper kiosk, flower stall, a chestnut tree ---
prop("wurst", 32.5, 37.5);
prop("kiosk", 38.9, 36.2);
prop("flowers", 36.5, 37.3);
prop("tree", 39.2, 39.2, { s: 1.2 });

// --- Prater stop on the east street: shelter against the wall, sign pole ---
prop("shelter", STOP_E.x0 + 0.35, 18.5, { ry: Math.PI / 2 });
prop("stopSign", 41.6, 15.6);

// --- Prater side street (D): a balloon seller and a bench at the end, bollards where it runs out ---
prop("balloons", 57.9, 28.9);
prop("bench", 55.3, 36.2, { ry: Math.PI });
for (let z = PRATER_ST.z0 + 0.8; z < PRATER_ST.z1; z += 1.7) prop("bollard", PRATER_ST.x1 + 0.5, z);

// --- Edges: backdrop rows that close the diorama, with no gaps ---
// West, behind the lane's west flank and the square's west row.
box(SLAB.x0, 0, -16, WALK_S.z0, CURB, 14, "backdrop");
// Across the south tram street, running out west into haze and round the far corner.
rowX(SLAB.x0, 52, 52, SLAB.z1, [12.5, 14, 15.5, 17]);
box(52, SLAB.x1, 52, SLAB.z1, CURB, 16, "backdrop");
// Across the east tram street, with the one side street toward the Prater, and on along it.
rowZ(SLAB.z0, PRATER_ST.z0, 52, SLAB.x1, [12.5, 14, 15.5, 17]);
rowZ(PRATER_ST.z1, 52, 52, SLAB.x1, [13, 14.5, 16]);
rowX(SLAB.x1, ARM.x1 - 2, ARM.z0, PRATER_ST.z0, [12.5, 14, 15.5]);
rowX(SLAB.x1, ARM.x1 - 2, PRATER_ST.z1, ARM.z1, [12.5, 14, 15.5]);
// West of the tower and behind the cathedral.
box(SLAB.x0, CATHEDRAL.x0, SLAB.z0, -16, CURB, 15, "backdrop");
box(CATHEDRAL.x0, TOWER.x0, CATHEDRAL.z1, -16, CURB, 14, "backdrop");
box(CATHEDRAL.x0, CATHEDRAL.x1, SLAB.z0, CATHEDRAL.z0, CURB, 9, "backdrop");

// --- The cathedral (#1, #2): walls, the steep roof, apse, tower base, buttresses, and the porch ---
{
  const { x0, x1, z0, z1, eaves, ridge } = CATHEDRAL;
  const SPECIAL: Face = { kind: "special" };
  // Walls and buttresses as one solid block (the kit nave has its own buttresses).
  box(x0, x1, z0, z1 + 1.3, CURB, eaves, "backdrop", true, SPECIAL);
  const mid = (z0 + z1) / 2;
  ramps.push({ x0, x1, z0: mid, z1, axis: "z", yA: ridge, yB: eaves, thick: 0.6, cat: "landmark", solid: false });
  ramps.push({ x0, x1, z0, z1: mid, axis: "z", yA: eaves, yB: ridge, thick: 0.6, cat: "landmark", solid: false });
  // Gable ends fill the triangle under the roof, as stacked slices.
  for (let i = 0; i < 6; i++) {
    const k = i / 6;
    const y0 = eaves + (ridge - eaves) * k;
    const y1 = eaves + (ridge - eaves) * (k + 1 / 6);
    const hw = ((z1 - z0) / 2) * (1 - k - 1 / 6);
    box(x0, x1, mid - hw, mid + hw, y0, y1, "backdrop", false, SPECIAL);
  }
  // Apse at the east end, beside the tram street.
  cyls.push({ x: x1, z: mid, r: 5.8, y0: CURB, y1: eaves, cat: "backdrop", segments: 10 });
  cyls.push({ x: x1, z: mid, r: 5, y0: eaves, y1: eaves + 9, cat: "landmark", solid: false, segments: 10 });
  // The porch (Gothic tracery, #2) with the portal: a door for later, when she can go inside.
  box(PORCH.x0, PORCH.x1, PORCH.z0, PORCH.z1, CURB, PORCH.h, "landmark");
  // The base of the south tower, stepping in as it rises (the rest is far out of frame).
  const t = TOWER;
  box(t.x0, t.x1, t.z0, t.z1, CURB, 30, "backdrop", true, SPECIAL);
  box(t.x0 + 1, t.x1 - 1, t.z0 + 1, t.z1 - 1, 30, 46, "backdrop", false, SPECIAL);
  box(t.x0 + 2, t.x1 - 2, t.z0 + 2, t.z1 - 2, 46, 60, "backdrop", false, SPECIAL);
  cyls.push({
    x: (t.x0 + t.x1) / 2,
    z: (t.z0 + t.z1) / 2,
    r: 2.4,
    y0: 60,
    y1: 78,
    cat: "backdrop",
    solid: false,
    segments: 8,
  });
}

// --- The Riesenrad (#24): its stand; the turning rim and cabins are built in index.ts ---
box(WHEEL.x - 1, WHEEL.x + 1, WHEEL.z - 6, WHEEL.z - 5, -8, WHEEL.y, "landmark", false);
box(WHEEL.x - 1, WHEEL.x + 1, WHEEL.z + 5, WHEEL.z + 6, -8, WHEEL.y, "landmark", false);

export const BOXES: readonly Box[] = boxes;
export const PROPS: readonly Prop[] = props;
export const RAMPS: readonly Ramp[] = ramps;
export const CYLS: readonly Cyl[] = cyls;

/** The 24 items of the brief, where each one is. */
export const POIS: Poi[] = [
  { n: 1, name: "Stephansdom roof", x: 16, z: -22, y: 38 },
  { n: 2, name: "Gothic tracery", x: 27.5, z: -21.5, y: 14.4 },
  { n: 3, name: "Baroque gable", x: 9.6, z: (BAROQUE.z0 + BAROQUE.z1) / 2, y: 21 },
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
  { n: 22, name: "Würstelstand", x: 32.5, z: 37.5, y: 3.6 },
  { n: 23, name: "Fiaker", x: FIAKER.x, z: FIAKER.z, y: 3.2, moving: true },
  { n: 24, name: "Riesenrad", x: WHEEL.x, z: WHEEL.z, y: WHEEL.y + WHEEL.r + 3 },
];

/** Extras that aren't in the brief's list but make the new places places. */
export const EXTRAS: Poi[] = [
  { n: "A", name: "Kiosk", x: 38.9, z: 36.3, y: 3.6 },
  { n: "B", name: "Flowers", x: 36.5, z: 37.2, y: 2.8 },
  { n: "C", name: "Chestnut tree", x: 39.2, z: 39.2, y: 7.3 },
  { n: "D", name: "Prater street", x: 56, z: 32, y: 3 },
  { n: "E", name: "Balloons", x: 57.9, z: 28.7, y: 4.6 },
  { n: "F", name: "Crossing", x: 46, z: 31.5, y: 1.4 },
  { n: "G", name: "Courtyard gate", x: 38, z: 31.5, y: 4.2 },
  { n: "H", name: "Prater stop", x: 41, z: 18.5, y: 3.6 },
  { n: "I", name: "Portal (later)", x: 27.5, z: -20.8, y: 5.4 },
  { n: "J", name: "Tower base", x: 6.5, z: -18, y: 9 },
  { n: "K", name: "Maroni", x: 30, z: -7.4, y: 3 },
  { n: "L", name: "Musician", x: 14.85, z: -19.35, y: 2.6 },
  { n: "M", name: "Pigeons", x: PIGEONS.x, z: PIGEONS.z, y: 1.6 },
  { n: "N", name: "Porch lane", x: 38, z: -20.5, y: 3 },
  { n: "O", name: "Bakery", x: 7.6, z: BAKERY.z, y: TERRACE + 3.2 },
  { n: "P", name: "Trinkbrunnen", x: FOUNTAIN.x, z: FOUNTAIN.z, y: TERRACE + 1.9 },
  { n: "Q", name: "Cat", x: CAT.x, z: CAT.z, y: CAT.y + 1.1 },
  { n: "R", name: "Steps", x: 9.5, z: 35.5, y: TERRACE + 0.9 },
];

/**
 * The big loop, for the map and the walk test: stop → lane → bend → square → precinct → porch → lane
 * past the porch → east street → corner plaza → crossing → Prater street and back → courtyard gate →
 * Innenhof → gateway → stop. The passage and arch (square ↔ Innenhof) are a second loop inside it.
 */
export const ROUTE: [number, number][] = [
  [9.5, 41.2],
  [9.5, 26.5],
  [14.2, 21.3],
  [19, 17.2],
  [22, 8],
  [25.5, -4],
  [27.5, -17.8],
  [33, -20.5],
  [41, -20.5],
  [41, 20],
  [41, 34.5],
  [37, 38.4],
  [41, 35],
  [41, 31.5],
  [51, 31.5],
  [61, 32],
  [51, 31.5],
  [41, 31.5],
  [38.5, 31.5],
  [30, 31.5],
  [23.5, 34],
  [23.5, 41],
  [9.5, 41.2],
];
/** The inner loop through the passage and the arch. */
export const ROUTE_INNER: [number, number][] = [
  [26.5, 12],
  [26.5, 16.5],
  [26.5, 23],
  [26.5, 28],
  [28, 31.5],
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
  {
    name: "Square",
    x: 22.5,
    z: 9,
    yaw: Math.PI - 0.1,
    r: 3,
    pitch: -0.1,
    note: "the roof over the precinct, the Fiaker waiting",
  },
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
  {
    name: "Up the steps",
    x: 9.5,
    z: 37.6,
    yaw: Math.PI,
    r: 1.4,
    note: "steps up onto the bend: bakery, cat, fountain, poster column, the roof over the low house",
  },
  {
    name: "Precinct",
    x: 19,
    z: -5,
    yaw: Math.PI - 0.49,
    r: 2,
    note: "up to the cathedral: porch, portal, buttresses",
  },
  { name: "Porch lane", x: 30, z: -19.6, yaw: Math.PI / 2, r: 1.6, note: "past the porch out to the east street" },
  {
    name: "Back into the lane",
    x: 41.5,
    z: -18,
    yaw: -1.95,
    r: 1.6,
    note: "from the east street: the cathedral wall and porch fill the lane",
  },
  {
    name: "Crossing",
    x: 41.2,
    z: 31.5,
    yaw: Math.PI / 2,
    r: 1.2,
    pitch: 0.02,
    note: "the side street with the Riesenrad at its end",
  },
  {
    name: "Street end",
    x: 59.5,
    z: 32,
    yaw: Math.PI / 2,
    r: 2.2,
    pitch: -0.12,
    note: "the Riesenrad fills the end of the street",
  },
  {
    name: "Corner plaza",
    x: 38.2,
    z: 41,
    yaw: -2.35,
    r: 1.6,
    note: "kiosk, flowers, Würstelstand; the tram swings round",
  },
  { name: "Tram corner", x: 31, z: 41.2, yaw: Math.PI / 2 + 0.2, r: 2, note: "the tram rounds the corner" },
];
