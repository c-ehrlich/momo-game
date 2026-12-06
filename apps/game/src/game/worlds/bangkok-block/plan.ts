/**
 * The grey-box plan of the Bangkok block: every box, ramp and point of interest as plain data, so
 * the builder (`index.ts`) and the dev map (generated in a browser from this module) agree.
 *
 * Coordinates are the block's own: x runs east, z runs south, origin at the block's NW corner, and
 * the playable block is 0..50 on both axes. The slab runs past it east and west (road, viaduct and
 * canal leave the block into backdrop buildings and haze). +Y is up; the road is at 0.
 *
 * Three playable heights: the station landing (5 m), the street (0, sidewalks 0.15) and the canal
 * path (-0.45, with the water 1.5 m below it).
 */

export type Cat =
  | "edge" // the diorama slab and canal bed
  | "road"
  | "ground" // walkable ground: sidewalks, soi, canal path, banks
  | "raised" // raised walkable: landing, stairs, bridge, porch, water deck
  | "building" // building mass and structure (viaduct, station)
  | "backdrop" // non-enterable backdrop rows
  | "prop" // carts, stools, pots, poles, shelters
  | "water"
  | "rail"; // railings (visual height; colliders are taller)

/** A box from (x0, y0, z0) to (x1, y1, z1). `solid: false` = no collider. */
export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  cat: Cat;
  solid?: boolean;
  /**
   * A kit piece stands here and brings its own mesh and colliders (`rooftops.ts`, `drains.ts`,
   * `station.ts` place them); the box is only its footprint, for the map. The builder skips it.
   */
  kit?: boolean;
}

/**
 * A slab whose top runs from `yA` at the low end of `axis` to `yB` at the high end, `thick` deep.
 * Used for the soi, the bridge and sloped stair rails.
 */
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
  /** See `Box.kit`. */
  kit?: boolean;
}

/** A numbered item from the brief (1–24; 25: Papa's condo, 26: the rooftops, 27: the pool deck), at its spot. `y` is where the label floats. */
export interface Poi {
  n: number;
  name: string;
  x: number;
  z: number;
  y: number;
  /** Rides on a moving thing; x/z is a typical spot (for the map). */
  moving?: boolean;
}

// --- Heights ---
export const CURB = 0.15;
export const PATH_Y = -0.45;
export const WATER_Y = -1.95;
export const BED_Y = -2.25;
export const LAND_Y = 5;
export const DECK_Y = 9;
const BASE = -3.5;
const LAYER = PATH_Y - 0.05; // top of the slab under every surface layer

// --- Footprint ---
/** The slab reaches 16 m north of the sidewalk so Papa's condo has room; the backdrop row fills it. */
export const SLAB = { x0: -14, x1: 64, z0: -10, z1: 51 };
export const BLOCK = { x0: 0, x1: 50, z0: 0, z1: 50 };
export const ROAD = { z0: 8, z1: 18 };
export const SIDEWALK_N = { z0: 6, z1: 8 };
export const SIDEWALK_S = { z0: 18, z1: 23 };
export const ROW_S = { z0: 23, z1: 32 };
export const PASSAGE = { x0: 16, x1: 19 };
export const SOI = { x0: 36, x1: 42 };
export const CANAL_PATH = { z0: 32, z1: 36 };
export const CANAL = { z0: 36, z1: 43 };
export const LANDING = { x0: 16, x1: 30, z0: 16, z1: 22 };
/** Down to the street: top at the landing's west edge, foot on the south sidewalk. */
export const STAIRS = { x0: 8, x1: 16, z0: 18.3, z1: 20.7, steps: 20 };
/** Up to the station, behind the ticket gate: from the landing (5 m) to the stub (9.9 m). */
export const UP_STAIRS = { x0: 20, x1: 28, z0: 20.3, z1: 21.9 };
/** The ticket gate line across the foot of the up-stairs: three housings, two lanes with flaps. */
export const GATE = { x0: 28.3, x1: 28.9 };
export const GATE_LANES = [
  { z0: 20.48, z1: 21.01 },
  { z0: 21.19, z1: 21.72 },
];
/**
 * The platform is on the north side of the deck, so nothing but the low south parapet stands
 * between the canal and the trains. A short stub on the south side takes the up-stairs, and a
 * skywalk crosses over both tracks from the stub to the platform (above the trains, under the
 * station roof): stub → stairs up → skywalk → stairs down → platform.
 */
export const PLATFORM = { x0: 4, x1: 36, z0: 6.2, z1: 9 };
export const STUB = { x0: 14, x1: 20, z0: 17, z1: 21.9 };
export const DECK = { z0: 9, z1: 17 };
/** Platform and stub floor. */
export const STATION_Y = DECK_Y + 0.9;
/** Underside of the station roof, high enough for the skywalk under it. */
export const ROOF_Y = DECK_Y + 7;
/** The skywalk over the tracks: its floor clears the train roofs (12.6 m) with room to spare. */
export const SKYWALK = { x0: 12, x1: 13.8, z0: 6.35, z1: 18.6, y: DECK_Y + 4.3 };
/** Stairs up from the stub (rising west) and down to the platform (falling east), beside the skywalk. */
export const SKY_STAIRS_S = { x0: 13.8, x1: 19, z0: 17, z1: 18.4 };
export const SKY_STAIRS_N = { x0: 13.8, x1: 19, z0: 6.35, z1: 7.55 };
/** Half-height platform screen doors along the platform edge. */
export const SCREEN = { z0: 8.82, z1: 8.95, h: 1.3 };
/** Traffic keeps left: eastbound on the north side, westbound on the south side. */
export const TRACKS = { east: 11, west: 15 };
export const LANES = { east: 10.3, west: 15.7 };
export const PIERS = [-5, 9, 23, 37, 51];
export const ZEBRA = { x0: 30, x1: 34 };
export const BRIDGE = { x0: 22, x1: 25, z0: 35, z1: 44, top: 0.35 };
export const BOAT_LANE = 38.6;
/** Where the house's water deck is: the boat stops beside it. */
export const WATER_DECK = { x0: 27, x1: 30.5, z0: 40.4, z1: 42.5, y: -1.65 };
export const PORCH = { x0: 27, x1: 36, z0: 42.5, z1: 44.5, y: 0.55 };
/** The timber house (#22) behind the porch: one room on posts, enterable (`interiors/house.ts`). */
export const HOUSE = { x0: 27.5, x1: 35.5, z0: 44.5, z1: 49.5 };
/** North: into the condo's arcade (z 4.4–6); everywhere else the backdrop row's colliders stop her at 6. */
export const BOUNDS = { x0: 0.4, x1: 49.6, z0: 4.6, z1: 49.5 };

export const SPAWN = { x: 29, y: LAND_Y, z: 18.2 };

/**
 * Papa's condo (#25), a kit piece (`condoTower` in kits/bangkok/condo.ts) in the north row. The
 * podium is flush with the row's street face and its lobby door faces the zebra crossing, so
 * crossing the road leads straight to it. The tower (10 × 10 m, x 36–46) stands on the podium's
 * east part, just past the east end of the station roof (x 37), so from the bridge the trains pass
 * in front of its lower floors and from the landing it rises over the roof. `x` is the podium's
 * middle; the rest are `CondoOpts`, relative to it. Its lobby and Papa's floor are enterable
 * (`interiors/condo.ts`).
 */
export const CONDO = {
  x: 37,
  z: SIDEWALK_N.z0,
  podiumW: 18,
  podiumD: 15,
  lobbyX: 32 - 37,
  towerX: 4,
  towerFront: -5,
  floors: 12,
  papaFloor: 7,
};
export const CONDO_X = { x0: CONDO.x - CONDO.podiumW / 2, x1: CONDO.x + CONDO.podiumW / 2 };

const boxes: Box[] = [];
const ramps: Ramp[] = [];
const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, cat: Cat, solid = true) => {
  const b: Box = { x0, x1, z0, z1, y0, y1, cat, solid };
  boxes.push(b);
  return b;
};

/** A railing along a line: visual `h` high; the builder adds a taller collider. */
const rail = (x0: number, x1: number, z0: number, z1: number, y: number, h = 0.7) =>
  box(x0, x1, z0, z1, y, y + h, "rail");
/** A station screen or glass side: a rail to look at; a blocker (added beside it) does the stopping. */
const screens: Box[] = [];
const screen = (x0: number, x1: number, z0: number, z1: number, y: number, h: number) => {
  const b = box(x0, x1, z0, z1, y, y + h, "rail");
  b.solid = false;
  screens.push(b);
};

/**
 * See-through blockers: invisible walls where a fence must stop her for sure (the track side of the
 * station). The builder puts them on a kinematic body, so the follow camera's ray passes through
 * them, and she can't land on or climb them (ground and ledge probes only see static colliders).
 */
const blockers: Box[] = [];
const blocker = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) =>
  blockers.push({ x0, x1, z0, z1, y0, y1, cat: "rail" });

/** Seeded random for the backdrop rhythm, so the plan is the same every load. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rnd = seeded(7);

// --- Slab and surfaces ---
box(SLAB.x0, SLAB.x1, SLAB.z0, CANAL.z0, BASE, LAYER, "edge");
box(SLAB.x0, SLAB.x1, CANAL.z0, CANAL.z1, BASE, BED_Y, "edge");
box(SLAB.x0, SLAB.x1, CANAL.z1, SLAB.z1, BASE, LAYER, "edge");
box(SLAB.x0, SLAB.x1, CANAL.z0, CANAL.z1, BED_Y, WATER_Y, "water", false);
box(SLAB.x0, SLAB.x1, ROAD.z0, ROAD.z1, LAYER, 0, "road");
box(SLAB.x0, SLAB.x1, SIDEWALK_N.z0, SIDEWALK_N.z1, LAYER, CURB, "ground");
box(SLAB.x0, SLAB.x1, SIDEWALK_S.z0, SIDEWALK_S.z1, LAYER, CURB, "ground");
box(SLAB.x0, SLAB.x1, CANAL_PATH.z0, CANAL_PATH.z1, LAYER, PATH_Y, "ground");
box(SLAB.x0, SLAB.x1, CANAL.z1, SLAB.z1, LAYER, PATH_Y, "ground");

// Zebra crossing (#11): flat stripes across the road.
for (let z = ROAD.z0 + 0.4; z < ROAD.z1 - 0.3; z += 0.9)
  box(ZEBRA.x0, ZEBRA.x1, z, z + 0.45, 0, 0.012, "ground", false);

// --- North backdrop row: 3–4 floors, no gaps, not enterable; Papa's condo stands in it ---
for (const [from, to] of [
  [SLAB.x0, CONDO_X.x0],
  [CONDO_X.x1, SLAB.x1],
]) {
  for (let x = from; x < to - 0.01;) {
    const w = Math.min(to - x, 4 + Math.floor(rnd() * 3) * 1);
    const h = [8.5, 10, 11.5, 12.5][Math.floor(rnd() * 4)];
    box(x, x + w, SLAB.z0, SIDEWALK_N.z0, LAYER, h, "backdrop");
    x += w;
  }
}
// The condo's arcade (its ground floor sits back under the floor above): sidewalk level.
box(CONDO_X.x0, CONDO_X.x1, CONDO.z - 1.7, SIDEWALK_N.z0, LAYER, CURB, "ground");

/**
 * The pool deck (#27) on the condo's podium roof, reached by the glass lift's middle stop: kit
 * pieces (`poolDeck` in kits/bangkok/pool.ts, placed by `pool.ts`), so these boxes are only its
 * footprint for the map: the deck west of the tower and the walkway in front of it, the pool along
 * the street-face glass, the kiddie pool at the back. Same numbers as `condoLayout().deck`.
 */
export const POOL_DECK_Y = CURB + 9.3;
const deckBox = (
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  cat: Cat,
  y0 = POOL_DECK_Y - 0.3,
  y1 = POOL_DECK_Y,
) => {
  const b = box(CONDO.x + x0, CONDO.x + x1, CONDO.z + z0, CONDO.z + z1, y0, y1, cat);
  b.kit = true;
};
deckBox(-9, -1, -15, 0, "raised");
deckBox(-1, 9, -5, 0, "raised");
deckBox(-8.4, -1.4, -3.6, -0.6, "water", POOL_DECK_Y - 0.5, POOL_DECK_Y - 0.06);
deckBox(-5, -1.8, -14.4, -11.8, "water", POOL_DECK_Y - 0.18, POOL_DECK_Y - 0.05);

// --- South shophouse row: 4 m units, 2 floors at the front stepping down to 1 at the back ---
/**
 * [x0, x1, front height, back of the front part]. Fronts are 2–3 floors; behind them 1-floor
 * extensions run to the canal path. The units facing the bridge have shallow (4 m) 2-floor fronts
 * so the train shows above their roofs from the bridge.
 */
export const UNITS: [number, number, number, number][] = [
  [0, 4, 9.6, 29],
  [4, 8, 6.4, 29],
  [8, 12, 9.6, 29],
  [12, 16, 6.4, 27],
  [19, 23, 6, 27],
  [23, 27, 6, 27],
  [27, 31, 6, 27],
  [31, 36, 6.4, 27],
  [42, 46, 9.6, 29],
  [46, 50, 6.4, 29],
];
export const BACK_H = 3.5;
for (const [x0, x1, h, back] of UNITS) {
  box(x0, x1, ROW_S.z0, back, LAYER, h, "building");
  box(x0, x1, back, ROW_S.z1, LAYER, BACK_H, "building");
}
// The row runs on past the block into the backdrop.
for (const [x0, x1, h] of [
  [-14, -9, 9.6],
  [-9, -4, 6.4],
  [-4, 0, 8],
  [50, 54, 8],
  [54, 59, 9.6],
  [59, 64, 6.4],
])
  box(x0, x1, ROW_S.z0, ROW_S.z1, LAYER, h, "backdrop");

// Passage between two units (x 16–19): level with the sidewalk, then 3 steps down to the canal path.
box(PASSAGE.x0, PASSAGE.x1, ROW_S.z0, 29.6, LAYER, CURB, "ground");
[0, -0.15, -0.3].forEach((y, i) => box(PASSAGE.x0, PASSAGE.x1, 29.6 + i * 0.6, 30.2 + i * 0.6, LAYER, y, "ground"));
box(PASSAGE.x0, PASSAGE.x1, 31.4, ROW_S.z1, LAYER, PATH_Y, "ground");

// Soi (side lane): slopes gently from the sidewalk down to the canal path.
ramps.push({
  x0: SOI.x0,
  x1: SOI.x1,
  z0: ROW_S.z0,
  z1: ROW_S.z1,
  axis: "z",
  yA: CURB,
  yB: PATH_Y,
  thick: 1,
  cat: "ground",
});

// --- Viaduct, piers and station ---
box(SLAB.x0, SLAB.x1, DECK.z0, DECK.z1, DECK_Y - 1.1, DECK_Y, "building");
box(SLAB.x0, SLAB.x1, DECK.z0, DECK.z0 + 0.3, DECK_Y, DECK_Y + 0.9, "building");
box(SLAB.x0, STUB.x0, DECK.z1 - 0.3, DECK.z1, DECK_Y, DECK_Y + 0.9, "building");
box(STUB.x1, SLAB.x1, DECK.z1 - 0.3, DECK.z1, DECK_Y, DECK_Y + 0.9, "building");
for (const x of PIERS) {
  box(x - 1.5, x + 1.5, 12, 14, 0, DECK_Y - 2.1, "building"); // wide enough to hide a taxi (#2)
  box(x - 1.5, x + 1.5, DECK.z0 + 0.5, DECK.z1 - 0.5, DECK_Y - 2.1, DECK_Y - 1.1, "building");
}
// Platform and stub: walkable at 9.9 m.
box(PLATFORM.x0, PLATFORM.x1, PLATFORM.z0, PLATFORM.z1, DECK_Y - 0.4, STATION_Y, "building");
box(PLATFORM.x0, CONDO_X.x0, PLATFORM.z0, PLATFORM.z0 + 0.15, STATION_Y, DECK_Y + 2, "building");
box(STUB.x0, STUB.x1, STUB.z0, STUB.z1, DECK_Y - 0.4, STATION_Y, "building");
// Roof over all of it: tracks, platform, skywalk and stub. Solid, so the camera stays under it.
box(PLATFORM.x0 - 1, PLATFORM.x1 + 1, PLATFORM.z0 - 0.4, DECK.z1 + 0.4, ROOF_Y, ROOF_Y + 0.3, "building");
box(SKYWALK.x0 - 0.5, STUB.x1 + 0.5, DECK.z1 + 0.4, STUB.z1 + 0.3, ROOF_Y, ROOF_Y + 0.3, "building");
for (const x of [PLATFORM.x0 + 1, 11, 26, PLATFORM.x1 - 1])
  for (const z of [PLATFORM.z0 + 0.3, DECK.z1 - 0.15])
    box(x - 0.15, x + 0.15, z - 0.15, z + 0.15, STATION_Y, ROOF_Y, "building");
for (const x of [STUB.x0 + 0.25, STUB.x1 - 0.25])
  box(x - 0.12, x + 0.12, STUB.z1 - 0.37, STUB.z1 - 0.13, STATION_Y, ROOF_Y, "building");
// Platform screen doors along the edge, and end walls: half height to look at, but a blocker up to
// the roof stands behind each, so she can never reach the tracks (and the train never has to care).
screen(PLATFORM.x0, PLATFORM.x1, SCREEN.z0, SCREEN.z1, STATION_Y, SCREEN.h);
// Where the platform's back wall faces Papa's pool deck (#27) it's glass: from the platform she
// sees the pool, and from the pool the trains (the blocker behind it still runs up to the roof).
screen(CONDO_X.x0, PLATFORM.x1, PLATFORM.z0, PLATFORM.z0 + 0.15, STATION_Y, 1.1);
screen(PLATFORM.x0 - 0.1, PLATFORM.x0, PLATFORM.z0, PLATFORM.z1, STATION_Y, SCREEN.h);
screen(PLATFORM.x1, PLATFORM.x1 + 0.1, PLATFORM.z0, PLATFORM.z1, STATION_Y, SCREEN.h);
// (Under the skywalk the screen's blocker stops at the skywalk's underside.)
blocker(PLATFORM.x0 - 0.1, SKYWALK.x0, SCREEN.z0, SCREEN.z1, STATION_Y, ROOF_Y);
blocker(SKYWALK.x0, SKYWALK.x1, SCREEN.z0, SCREEN.z1, STATION_Y, SKYWALK.y - 0.35);
blocker(SKYWALK.x1, PLATFORM.x1 + 0.1, SCREEN.z0, SCREEN.z1, STATION_Y, ROOF_Y);
blocker(PLATFORM.x0 - 0.1, PLATFORM.x0, PLATFORM.z0, PLATFORM.z1, STATION_Y, ROOF_Y);
blocker(PLATFORM.x1, PLATFORM.x1 + 0.1, PLATFORM.z0, PLATFORM.z1, STATION_Y, ROOF_Y);
blocker(PLATFORM.x0, PLATFORM.x1, PLATFORM.z0, PLATFORM.z0 + 0.15, STATION_Y, ROOF_Y);
// The stub's track side: a screen like the platform's, its blocker up to the roof too (the skywalk
// stairs climb beside it). The other two sides get a knee-high parapet she can hop: the south one
// is where she jumps across to the shophouse roofs.
screen(STUB.x0, STUB.x1 + 3, STUB.z0 - 0.15, STUB.z0, STATION_Y, SCREEN.h);
blocker(SKYWALK.x1 - 0.1, STUB.x1 + 3, STUB.z0 - 0.15, STUB.z0, STATION_Y - 0.9, ROOF_Y);
box(STUB.x0, STUB.x0 + 0.15, SKY_STAIRS_S.z1, STUB.z1, STATION_Y, STATION_Y + 0.45, "building");
box(STUB.x0, STUB.x1, STUB.z1 - 0.15, STUB.z1, STATION_Y, STATION_Y + 0.45, "building");
// The skywalk: a deck over both tracks, glass sides (rails to look at, blockers up to the roof).
{
  const { x0, x1, z0, z1, y } = SKYWALK;
  box(x0, x1, z0, z1, y - 0.35, y, "raised");
  screen(x0, x0 + 0.1, z0, z1, y, 1.1);
  screen(x0, x1, z1 - 0.1, z1, y, 1.1);
  screen(x1 - 0.1, x1, SKY_STAIRS_N.z1, SKY_STAIRS_S.z0, y, 1.1);
  blocker(x0, x0 + 0.1, z0, z1, y, ROOF_Y);
  blocker(x0, x1, z1 - 0.1, z1, y, ROOF_Y);
  blocker(x1 - 0.1, x1, SKY_STAIRS_N.z1, SKY_STAIRS_S.z0, y, ROOF_Y);
  // Two flights of 17 steps: up from the stub (rising west), down to the platform (falling east).
  const n = 17;
  const run = (SKY_STAIRS_S.x1 - SKY_STAIRS_S.x0) / n;
  const rise = (y - STATION_Y) / n;
  for (const st of [SKY_STAIRS_S, SKY_STAIRS_N])
    for (let i = 0; i < n; i++)
      box(st.x1 - (i + 1) * run, st.x1 - i * run, st.z0, st.z1, STATION_Y, STATION_Y + (i + 1) * rise, "raised");
  // Handrails on the open side of each flight, stopping two steps short of the foot so she can walk
  // round onto it.
  const railEnd = SKY_STAIRS_S.x1 - 2 * run;
  for (const z of [SKY_STAIRS_S.z1, SKY_STAIRS_N.z1 - 0.1])
    ramps.push({
      x0: SKY_STAIRS_S.x0,
      x1: railEnd,
      z0: z,
      z1: z + 0.1,
      axis: "x",
      yA: y + 0.8,
      yB: STATION_Y + 2 * rise + 0.8,
      thick: 0.8,
      cat: "rail",
    });
}

// --- Elevated landing (#4) at 5 m, on columns ---
box(LANDING.x0, LANDING.x1, LANDING.z0, LANDING.z1, LAND_Y - 0.4, LAND_Y, "raised");
// Columns at the curb and against the shopfronts, leaving the sidewalk under the landing clear.
for (const x of [16.6, 22.8, 29.4])
  for (const z of [18.6, 22.5]) box(x - 0.3, x + 0.3, z - 0.3, z + 0.3, CURB, LAND_Y - 0.4, "building");
rail(LANDING.x0, LANDING.x1, LANDING.z0, LANDING.z0 + 0.1, LAND_Y);
rail(LANDING.x1 - 0.1, LANDING.x1, LANDING.z0, LANDING.z1, LAND_Y);
rail(LANDING.x0, LANDING.x1, LANDING.z1 - 0.1, LANDING.z1, LAND_Y);
rail(LANDING.x0, LANDING.x0 + 0.1, LANDING.z0, STAIRS.z0, LAND_Y);
rail(LANDING.x0, LANDING.x0 + 0.1, STAIRS.z1, LANDING.z1, LAND_Y);

// Up-stairs to the stub along the landing's south edge, rising west from the ticket gate. The south
// side stays open: from the top steps she can jump across to the shophouse roofs.
{
  const n = 20;
  const run = (UP_STAIRS.x1 - UP_STAIRS.x0) / n;
  const rise = (DECK_Y + 0.9 - LAND_Y) / n;
  for (let i = 0; i < n; i++)
    box(
      UP_STAIRS.x1 - (i + 1) * run,
      UP_STAIRS.x1 - i * run,
      UP_STAIRS.z0,
      UP_STAIRS.z1,
      LAND_Y,
      LAND_Y + (i + 1) * rise,
      "raised",
    );
  rail(UP_STAIRS.x0, GATE.x0, UP_STAIRS.z0 - 0.1, UP_STAIRS.z0, LAND_Y);
  // Ticket gates: three waist-high housings with a lane between each pair; the flaps in the lanes
  // swing open as she comes (station.ts), so she just walks through.
  for (const [z0, z1] of [
    [UP_STAIRS.z0, GATE_LANES[0].z0],
    [GATE_LANES[0].z1, GATE_LANES[1].z0],
    [GATE_LANES[1].z1, UP_STAIRS.z1],
  ])
    box(GATE.x0, GATE.x1, z0, z1, LAND_Y, LAND_Y + 0.95, "prop");
}

// Covered stairs (#3) down to the street: 20 steps, open underneath, roofed.
{
  const { steps } = STAIRS;
  const run = (STAIRS.x1 - STAIRS.x0) / steps;
  const rise = (LAND_Y - CURB) / steps;
  for (let i = 0; i < steps; i++) {
    const top = CURB + (i + 1) * rise;
    box(
      STAIRS.x0 + i * run,
      STAIRS.x0 + (i + 1) * run,
      STAIRS.z0,
      STAIRS.z1,
      Math.max(CURB, top - 0.35),
      top,
      "raised",
    );
  }
  for (const z of [STAIRS.z0 - 0.1, STAIRS.z1])
    ramps.push({
      x0: STAIRS.x0,
      x1: STAIRS.x1,
      z0: z,
      z1: z + 0.1,
      axis: "x",
      yA: CURB + 0.8,
      yB: LAND_Y + 0.8,
      thick: 0.8,
      cat: "rail",
    });
  ramps.push({
    x0: STAIRS.x0 - 0.5,
    x1: STAIRS.x1,
    z0: STAIRS.z0 - 0.3,
    z1: STAIRS.z1 + 0.3,
    axis: "x",
    yA: CURB + 2.9,
    yB: LAND_Y + 2.9,
    thick: 0.12,
    cat: "building",
  });
  for (const x of [STAIRS.x0, 12, STAIRS.x1 - 0.2])
    for (const z of [STAIRS.z0 - 0.25, STAIRS.z1 + 0.15]) {
      const top = CURB + ((x - STAIRS.x0) / (STAIRS.x1 - STAIRS.x0)) * (LAND_Y - CURB) + 2.9;
      box(x, x + 0.1, z, z + 0.1, CURB, top, "building");
    }
}

// --- Street furniture ---
// Food carts (#16, #17) and pink stools (#18) on the south sidewalk, in the landing's shade.
box(19.4, 21.4, 21.7, 22.7, CURB, CURB + 1, "prop");
box(23.5, 25, 22, 22.7, CURB, CURB + 0.9, "prop");
for (const [x, z] of [
  [25.6, 21.1],
  [26.5, 21.7],
  [27.5, 21],
  [28.4, 21.8],
  [25.9, 22.5],
  [28.1, 22.6],
])
  box(x - 0.18, x + 0.18, z - 0.18, z + 0.18, CURB, CURB + 0.45, "prop");
box(26.8, 27.8, 21.7, 22.4, CURB, CURB + 0.7, "prop");
// Concrete utility pole wound with cables (#5).
box(34.4, 34.8, 18.3, 18.7, CURB, 9.2, "prop");
/** The pink lightbox (a kit piece, so it really is pink) whose glow the wet drain under it catches. */
export const PINK_SIGN = { x: 13.5, y: 3.6, z: 22.5 };
// Storm drains (#12): four decorated covers, each with its own picture (drains.ts places the kit
// pieces). One sits under the pink lightbox at x 13.5, so its wet cover catches the sign's glow.
export const DRAINS = [
  { motif: "tuktuk", x: 35.3, y: 0, z: 17.66, round: false, inlet: true, wet: false }, // gutter by the zebra crossing
  { motif: "elephant", x: 25.6, y: CURB, z: 19.6, round: true, inlet: false, wet: false }, // sidewalk by the carts
  { motif: "lotus", x: PINK_SIGN.x, y: CURB, z: 22.1, round: true, inlet: false, wet: true }, // under the pink sign
  { motif: "boat", x: 19.1, y: PATH_Y, z: 33.9, round: false, inlet: false, wet: false }, // canal path by the passage
] as const;
for (const d of DRAINS) box(d.x - 0.45, d.x + 0.45, d.z - 0.3, d.z + 0.3, d.y, d.y + 0.02, "prop", false).kit = true;
// Motorbike taxi stand (#7) just inside the soi mouth, on its east side: a shelter and four bikes.
{
  const soiY = (z: number) => CURB + ((z - ROW_S.z0) / (ROW_S.z1 - ROW_S.z0)) * (PATH_Y - CURB);
  box(39.5, 41.9, 23.2, 27, 2.5, 2.6, "prop", false);
  for (const [x, z] of [
    [39.6, 23.3],
    [41.7, 23.3],
    [39.6, 26.8],
    [41.7, 26.8],
  ])
    box(x, x + 0.12, z, z + 0.12, soiY(z) - 0.1, 2.5, "prop");
  for (let i = 0; i < 4; i++) {
    const z = 23.7 + i * 0.85;
    box(39.9, 41.6, z, z + 0.4, soiY(z) - 0.1, soiY(z) + 0.75, "prop");
  }
}
// Projecting shop lightboxes (#6) at different heights.
for (const [x, y] of [
  [2, 3],
  [6, 4.2],
  [10, 2.8],
  [13.5, 3.6],
  [21, 3.4],
  [25.5, 2.8],
  [33, 4.4],
  [44, 3.4],
  [48, 4.6],
])
  box(x - 0.08, x + 0.08, 22, ROW_S.z0, y, y + 0.9, "prop", false).kit = x === PINK_SIGN.x;
// Faded awnings (#15) over the shopfronts outside the landing.
for (const [x0, x1] of [
  [0.2, 3.8],
  [4.2, 7.8],
  [8.2, 11.8],
  [31.2, 35.8],
  [42.2, 45.8],
  [46.2, 49.8],
])
  box(x0, x1, 21.6, ROW_S.z0, 2.5, 2.6, "prop", false);

// --- Canal path, khlong and bridge ---
// Railing along the north bank, with a gap down to the steps into the water.
rail(SLAB.x0, 4, CANAL.z0 - 0.15, CANAL.z0, PATH_Y);
rail(5.2, BRIDGE.x0, CANAL.z0 - 0.15, CANAL.z0, PATH_Y);
rail(BRIDGE.x1, SLAB.x1, CANAL.z0 - 0.15, CANAL.z0, PATH_Y);
// Steps down into the shallow canal along the north wall (so she can wade, and climb out again).
[-0.75, -1.05, -1.35, -1.65, -1.95].forEach((y, i) => box(4 + i, 5 + i, CANAL.z0, CANAL.z0 + 1.2, BED_Y, y, "ground"));
// Pots of broad-leaf plants (#24) narrowing the path.
for (const [x, z, s, h] of [
  [3.2, 32.7, 0.7, 0.9],
  [4.2, 32.6, 0.5, 1.2],
  [11, 35.2, 0.6, 0.8],
  [12, 35.3, 0.8, 1.1],
  [14.6, 34.9, 0.5, 0.6],
  [27.5, 32.7, 0.8, 1.2],
  [28.6, 32.6, 0.6, 0.7],
  [29.4, 33.2, 0.5, 0.9],
  [31, 35.2, 0.7, 1],
  [44.6, 32.8, 0.8, 1.1],
  [45.6, 32.6, 0.5, 0.8],
  [47.5, 35.2, 0.6, 1],
])
  box(x - s / 2, x + s / 2, z - s / 2, z + s / 2, PATH_Y, PATH_Y + h, "prop");
// Spirit house (#23) where the passage comes out.
box(14.8, 15.2, 32.5, 32.9, PATH_Y, PATH_Y + 1.3, "prop");
box(14.55, 15.45, 32.25, 33.15, PATH_Y + 1.3, PATH_Y + 2, "prop");
// Low pedestrian bridge (#20): up, across, down.
{
  const { x0, x1, top } = BRIDGE;
  ramps.push({ x0, x1, z0: 35, z1: 38, axis: "z", yA: PATH_Y, yB: top, thick: 0.5, cat: "raised" });
  box(x0, x1, 38, 41, top - 0.5, top, "raised");
  ramps.push({ x0, x1, z0: 41, z1: 44, axis: "z", yA: top, yB: PATH_Y, thick: 0.5, cat: "raised" });
  // Parapets only over the water, so both feet of the bridge open sideways onto the banks.
  const deckY = (z: number) =>
    z < 38 ? PATH_Y + ((z - 35) / 3) * (top - PATH_Y) : top - ((z - 41) / 3) * (top - PATH_Y);
  const za = CANAL.z0 - 0.2;
  const zb = CANAL.z1 + 0.2;
  for (const x of [x0, x1 - 0.12]) {
    ramps.push({
      x0: x,
      x1: x + 0.12,
      z0: za,
      z1: 38,
      axis: "z",
      yA: deckY(za) + 0.8,
      yB: top + 0.8,
      thick: 0.8,
      cat: "rail",
    });
    box(x, x + 0.12, 38, 41, top, top + 0.8, "rail");
    ramps.push({
      x0: x,
      x1: x + 0.12,
      z0: 41,
      z1: zb,
      axis: "z",
      yA: top + 0.8,
      yB: deckY(zb) + 0.8,
      thick: 0.8,
      cat: "rail",
    });
  }
}

// --- South bank: the timber house (#22) with its porch, steps and a deck at the water ---
rail(SLAB.x0, BRIDGE.x0, CANAL.z1, CANAL.z1 + 0.15, PATH_Y);
rail(BRIDGE.x1, PORCH.x0 - 1.6, CANAL.z1, CANAL.z1 + 0.15, PATH_Y);
rail(PORCH.x1, SLAB.x1, CANAL.z1, CANAL.z1 + 0.15, PATH_Y);
box(PORCH.x0, PORCH.x1, PORCH.z0, PORCH.z1, PORCH.y - 0.3, PORCH.y, "raised");
// Steps up from the bank to the porch.
[-0.2, 0.05, 0.3].forEach((y, i) => box(25.4 + i * 0.4, 25.8 + i * 0.4, 43.2, PORCH.z1, PATH_Y, y, "raised"));
box(26.6, PORCH.x0, 43.2, PORCH.z1, PATH_Y, PORCH.y, "raised");
// Porch rail, open at x 34–35 onto the top of the steps down to the water.
rail(PORCH.x0, 34, PORCH.z0, PORCH.z0 + 0.1, PORCH.y);
rail(35, PORCH.x1, PORCH.z0, PORCH.z0 + 0.1, PORCH.y);
for (const x of [27.2, 30, 33, 35.8])
  box(x - 0.12, x + 0.12, PORCH.z0, PORCH.z0 + 0.24, BED_Y, PORCH.y - 0.3, "building");
// Steps from the porch down to the water deck, along the bank.
{
  const n = 8;
  const run = (35 - WATER_DECK.x1) / n;
  const rise = (PORCH.y - WATER_DECK.y) / (n + 1);
  for (let i = 0; i < n; i++)
    box(
      WATER_DECK.x1 + i * run,
      WATER_DECK.x1 + (i + 1) * run,
      41.3,
      PORCH.z0,
      BED_Y,
      WATER_DECK.y + (i + 1) * rise,
      "raised",
    );
}
box(WATER_DECK.x0, WATER_DECK.x1, WATER_DECK.z0, WATER_DECK.z1, BED_Y, WATER_DECK.y, "raised");
// A step up out of the water along the deck's north and west sides.
box(WATER_DECK.x0 - 0.3, WATER_DECK.x1, WATER_DECK.z0 - 0.3, WATER_DECK.z1, BED_Y, WATER_Y, "raised");
for (const x of [28, 31.5, 35])
  for (const z of [45, 49]) box(x - 0.15, x + 0.15, z - 0.15, z + 0.15, PATH_Y, PORCH.y - 0.3, "building");
// More timber houses and plants as backdrop along the south bank.
for (const [x0, x1, h, z0] of [
  [-14, -8, 4, 44.5],
  [-8, -2, 5.5, 44.8],
  [-2, 3, 4.5, 44.5],
  [3, 8, 6, 45],
  [8, 13, 4, 44.6],
  [13, 19.5, 5, 44.8],
  [19.5, 27.2, 4.2, 46.5],
  [37, 42, 4.5, 44.6],
  [42, 47.5, 5.5, 44.8],
  [47.5, 53, 4, 44.5],
  [53, 58, 5, 44.8],
  [58, 64, 4.5, 44.6],
])
  box(x0, x1, z0, SLAB.z1, PATH_Y, h, "backdrop");
for (const [x, z, s, h] of [
  [20.2, 45.8, 1.2, 1.6],
  [26.2, 45.9, 1, 2.2],
  [36.6, 44.2, 0.8, 1.4],
  [12, 43.9, 1, 1.5],
  [5, 44.1, 1.2, 2],
  [40, 43.9, 0.9, 1.3],
])
  box(x - s / 2, x + s / 2, z - s / 2, z + s / 2, PATH_Y, PATH_Y + h, "prop");

// --- Rooftops (#26): a short route across the south row, a reward space up high ---
/**
 * From the top of the up-stairs (or the stub's parapet) she jumps across to the low roofs facing the
 * bridge (x 19–31, 6 m). Those stay bare but for knee-high things, so from the footbridge the trains
 * still show above them. West, a plank bridge crosses the passage to a laundry roof (12–16) and a
 * steel ladder climbs to the tallest roof (8–12, 9.6 m): water tank, antenna, spirit house, pigeon
 * coop, and the trains at eye level. East, one step up, a hangout with plastic chairs (31–36).
 *
 * Ways down, all of them meant: steel back stairs down the passage's east wall (also the second way
 * up, from the street or the canal); a ladder from the hangout to the back extensions (3.5 m) and a
 * lean-to and crates from there into the soi; and anywhere, a hop down to the back extensions and the
 * canal path (no fall damage). Every roof has at least one of these, so she can't get stuck.
 *
 * Each piece is a kit piece (`kits/bangkok/rooftop.ts`, placed by `rooftops.ts`) with its own
 * colliders; the boxes here are their footprints, for the map.
 */
export type RoofKit =
  | "stairs" // steel back stairs / ship ladder: `rise`, `run` (rising along local +z from its foot)
  | "plank" // plank bridge: `len` along local +z, rising `rise`
  | "laundry"
  | "garden"
  | "tank"
  | "antenna"
  | "coop"
  | "spirit"
  | "hangout"
  | "leanTo" // corrugated lean-to: `w` wide, `d` deep, `hi` at the wall, `lo` at the front
  | "crates";
export interface RoofPiece {
  kit: RoofKit;
  /** Where its origin stands (for stairs: the foot of the flight). */
  x: number;
  y: number;
  z: number;
  ry: number;
  /** Footprint (world x and z extents) for the map. */
  fx: [number, number];
  fz: [number, number];
  rise?: number;
  run?: number;
  len?: number;
  w?: number;
  d?: number;
  hi?: number;
  lo?: number;
  /** Stairs: rails on local -x and +x (a side against a wall has none). */
  rails?: [boolean, boolean];
  /** Stairs: a flat landing this long past the top. */
  landing?: number;
}
/** Roof heights of the route (the units' front heights in `UNITS`). */
export const ROOF = { low: 6, hang: 6.4, laundry: 6.4, top: 9.6, back: BACK_H };
/** The soi's ground height at z (it slopes from the sidewalk down to the canal path). */
export const soiY = (z: number) => CURB + ((z - ROW_S.z0) / (ROW_S.z1 - ROW_S.z0)) * (PATH_Y - CURB);
const leanZ = { z0: 28.2, z1: 31.2 };
export const ROOF_PIECES: RoofPiece[] = [
  // Back stairs down the passage's east wall: foot on the passage's first step down (z 30.2), top
  // landing beside the low roofs' front corner.
  {
    kit: "stairs",
    x: 18.57,
    y: 0,
    z: 30.2,
    ry: Math.PI,
    fx: [18.15, 19],
    fz: [23.2, 30.2],
    rise: ROOF.low,
    run: 6.1,
    w: 0.85,
    rails: [false, true],
    landing: 0.9,
  },
  // Plank bridge over the passage, from the low roofs (6 m) to the laundry roof (6.4 m), high above
  // the back stairs.
  {
    kit: "plank",
    x: 19.4,
    y: ROOF.low,
    z: 26.2,
    ry: -Math.PI / 2,
    fx: [15.6, 19.4],
    fz: [25.8, 26.6],
    len: 3.8,
    rise: 0.4,
  },
  // Laundry along the roof's street edge, so it shows from the sidewalk too.
  { kit: "laundry", x: 14, y: ROOF.laundry, z: 23.55, ry: 0, fx: [12.7, 15.3], fz: [23.35, 23.75], len: 2.6 },
  // Ship ladder across the laundry roof, rising west straight onto the tall roof's edge.
  {
    kit: "stairs",
    x: 15.3,
    y: ROOF.laundry,
    z: 24.8,
    ry: -Math.PI / 2,
    fx: [12, 15.3],
    fz: [24.4, 25.2],
    rise: ROOF.top - ROOF.laundry,
    run: 3.3,
    w: 0.8,
    rails: [true, true],
  },
  // The top: water tank on its stand, antenna and dish, a spirit house facing the street, a pigeon coop.
  { kit: "tank", x: 9.3, y: ROOF.top, z: 27.6, ry: 0, fx: [8.6, 10], fz: [26.9, 28.3] },
  { kit: "antenna", x: 11.2, y: ROOF.top, z: 28.3, ry: -0.6, fx: [10.7, 11.7], fz: [27.8, 28.8] },
  { kit: "spirit", x: 9.8, y: ROOF.top, z: 23.7, ry: Math.PI, fx: [9.35, 10.25], fz: [23.25, 24.15] },
  { kit: "coop", x: 8.75, y: ROOF.top, z: 25.4, ry: Math.PI / 2, fx: [8.3, 9.2], fz: [24.8, 26] },
  // Low roofs facing the bridge: only knee-high things (the bridge sightline).
  { kit: "garden", x: 24.8, y: ROOF.low, z: 26.45, ry: 0, fx: [23.3, 26.3], fz: [26.1, 26.8] },
  { kit: "garden", x: 28.9, y: ROOF.low, z: 26.45, ry: 0, fx: [27.4, 30.4], fz: [26.1, 26.8] },
  // The hangout, one step up, and the ladder from it down to the back extensions.
  { kit: "hangout", x: 33.2, y: ROOF.hang, z: 24.7, ry: 0.3, fx: [32, 34.6], fz: [23.7, 25.8] },
  {
    kit: "stairs",
    x: 35.3,
    y: ROOF.back,
    z: 29.9,
    ry: Math.PI,
    fx: [34.9, 35.7],
    fz: [27, 29.9],
    rise: ROOF.hang - ROOF.back,
    run: 2.9,
    w: 0.8,
    rails: [true, true],
  },
  // Lean-to on the soi's west side: from the back extension's edge (3.45 m) down to 2 m, then crates.
  {
    kit: "leanTo",
    x: 36,
    y: soiY((leanZ.z0 + leanZ.z1) / 2),
    z: (leanZ.z0 + leanZ.z1) / 2,
    ry: Math.PI / 2,
    fx: [36, 37.9],
    fz: [leanZ.z0, leanZ.z1],
    w: leanZ.z1 - leanZ.z0,
    d: 1.9,
    hi: ROOF.back - 0.05,
    lo: 2,
  },
  { kit: "crates", x: 38.15, y: soiY(29.7), z: 29.7, ry: Math.PI / 2, fx: [37.85, 38.85], fz: [29.4, 30] },
];
for (const p of ROOF_PIECES) {
  const walk = p.kit === "stairs" || p.kit === "plank" || p.kit === "leanTo";
  const top = p.kit === "stairs" ? p.y + (p.rise ?? 0) : p.y + 0.6;
  box(p.fx[0], p.fx[1], p.fz[0], p.fz[1], p.kit === "stairs" ? p.y : p.y, top, walk ? "raised" : "prop", false).kit =
    true;
}
/** A cat naps on the warm low roof. */
export const ROOF_CAT = { x: 22.4, z: 26.2, y: ROOF.low, r: 0, nap: true, yaw: -2.4 };

export const BOXES: readonly Box[] = boxes;
/** See-through blockers (see `blocker`): the map can draw them dashed. */
export const BLOCKERS: readonly Box[] = blockers;
/** Station screens and glass sides (rails in `BOXES` too); the builder fills them with glass. */
export const SCREENS: readonly Box[] = screens;
export const RAMPS: readonly Ramp[] = ramps;

/** The 24 items of the brief, and Papa's condo, where each one is. */
export const POIS: Poi[] = [
  { n: 1, name: "BTS train", x: 30, z: TRACKS.west, y: 14.2, moving: true },
  { n: 2, name: "Viaduct pier", x: 37, z: 14.1, y: 4.5 },
  { n: 3, name: "Covered stairs", x: 11, z: 19.5, y: 5.6 },
  { n: 4, name: "Elevated landing", x: 22, z: 17, y: 7.3 },
  { n: 5, name: "Utility pole", x: 34.6, z: 18.5, y: 9.8 },
  { n: 6, name: "Lightboxes", x: 6, z: 22.5, y: 5.6 },
  { n: 7, name: "Moto taxis", x: 40.7, z: 25, y: 3.3 },
  { n: 8, name: "Taxi", x: 12, z: LANES.west, y: 2.6, moving: true },
  { n: 9, name: "Tuk-tuk", x: 30, z: LANES.east, y: 2.6, moving: true },
  { n: 10, name: "City bus", x: 40, z: LANES.west, y: 4.2, moving: true },
  { n: 11, name: "Zebra crossing", x: 32, z: 17.4, y: 1.6 },
  { n: 12, name: "Storm drains", x: PINK_SIGN.x - 0.9, z: 21.3, y: 1.6 },
  { n: 13, name: "AC units", x: 10, z: 22.8, y: 6.4 },
  { n: 14, name: "Folding gate", x: 14, z: 22.8, y: 1.8 },
  { n: 15, name: "Awning", x: 44, z: 22.3, y: 3.3 },
  { n: 16, name: "Wok cart", x: 20.4, z: 22.2, y: 2.1 },
  { n: 17, name: "Grill", x: 24.2, z: 22.3, y: 2 },
  { n: 18, name: "Pink stools", x: 27.2, z: 20.4, y: 1.6 },
  { n: 19, name: "Khlong", x: 12, z: 39.5, y: -0.6 },
  { n: 20, name: "Footbridge", x: 26, z: 38.2, y: 1.6 },
  { n: 21, name: "Canal boat", x: 10, z: BOAT_LANE, y: 0.6, moving: true },
  { n: 22, name: "Timber house", x: 31.5, z: 47, y: 8 },
  { n: 23, name: "Spirit house", x: 15, z: 32.7, y: 2.4 },
  { n: 24, name: "Plant pots", x: 28, z: 32.8, y: 1.8 },
  { n: 25, name: "Papa's condo", x: 32, z: 7.4, y: 5.2 },
  { n: 26, name: "Rooftops", x: 26, z: 24.5, y: 7.6 },
  { n: 27, name: "Pool deck", x: 32, z: 3.5, y: 12.6 },
];

/** The walking loop, for the map: landing → stairs → carts → passage → bridge → soi → back. */
export const ROUTE: [number, number][] = [
  [29, 18.2],
  [17, 19.5],
  [8.4, 19.5],
  [7.4, 19.6],
  [7.4, 21.4],
  [17.5, 21.2],
  [17.5, 32],
  [17.5, 34],
  [23.5, 34.2],
  [23.5, 43.7],
  [25.2, 43.8],
  [27.5, 43.9],
  [34.6, 43.6],
  [34.6, 42],
  [31, 41.9],
  [28.8, 41.5],
  [34.6, 42],
  [34.6, 43.6],
  [25.2, 43.8],
  [23.5, 43.6],
  [23.5, 34.2],
  [38.5, 34],
  [38.5, 23],
  [38.5, 20],
  [30, 20],
  [17, 21.4],
  [7.4, 21.4],
  [7.4, 19.6],
  [8.4, 19.5],
  [17, 19.5],
  [29, 18.2],
];

/** The rooftop route, for the map: up-stairs → jump → low roofs → plank → laundry roof → ladder → top, and the ways down. */
export const ROOF_ROUTE: [number, number][][] = [
  // In: the up-stairs, the jump across, the low roofs, the hangout.
  [
    [27, 21.1],
    [23, 21.1],
    [23, 23.8],
    [20, 24.5],
    [20, 26.2],
    [15.6, 26.2],
    [15.6, 24.8],
    [12, 24.8],
    [10.6, 25.4],
  ],
  [
    [23, 23.8],
    [33, 24],
    [35.3, 26.6],
  ],
  // Out: the passage back stairs, the hangout ladder → lean-to → crates → soi.
  [
    [19.5, 23.6],
    [18.57, 23.6],
    [18.57, 30.4],
    [17.5, 32],
  ],
  [
    [35.3, 26.6],
    [35.3, 30.2],
    [36.5, 29.7],
    [38.15, 29.7],
    [39, 29.7],
  ],
];
