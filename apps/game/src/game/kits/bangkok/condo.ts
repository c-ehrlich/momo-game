import * as THREE from "three";
import { geo, glows, grime, m4, mat, part, seeded } from "../../../engine/kit";
import { solid } from "../../../engine/solids";
import { VARIANTS, treeGeometry, treeMaterial } from "../../trees";
import { C, M } from "./palette";
import { Repeats, leafGeo, lowCyl, rectsAround, withRepeats, yx, type Rect } from "./shapes";

/**
 * Papa's luxury condo: a slim tower in pale champagne cladding with blue-green glass bands,
 * balconies with glass rails, a glass lift running up the street face, a sky garden near the top
 * and a rooftop pool under an open crown, standing on a two-floor podium. At street level: a glass
 * lobby under a cantilevered canopy, a brass plaque on a stone planter with small trees, and a
 * doorman booth. One balcony on the street face (`papaFloor`) is Papa's: deeper, with a big potted
 * plant, a little table and two chairs, and warm light at night. A deliberate contrast to the old
 * shophouses around it.
 *
 * `hollow` leaves the lobby and Papa's floor open inside, for a level that builds their insides
 * (and their walls, which cut away: see `worlds/bangkok-block/interiors/condo.ts`). Papa's floor
 * then still looks like the others from outside through `userData.facade` (its window bands, for
 * the level to hide while she's inside). Everything above Papa's floor is in `userData.upper`, so
 * a level can hide the floors above her.
 *
 * Origin at the bottom middle of the podium's street face; the podium runs back along −z and the
 * street is +z. Repeated parts (window bands, balconies, mullions, trees) are instanced.
 */
export interface CondoOpts {
  /** Podium width (x), depth (back from the street face) and height. */
  podiumW?: number;
  podiumD?: number;
  podiumH?: number;
  /** Height of the lobby floor (the podium's ground floor). */
  lobbyH?: number;
  /** Lobby door center along x. */
  lobbyX?: number;
  /** Tower footprint, its center along x and its street face (z, set back from the podium face). */
  towerW?: number;
  towerD?: number;
  towerX?: number;
  towerFront?: number;
  /** Tower floors above the podium, and their height. */
  floors?: number;
  floorH?: number;
  /** Papa's floor, counting the lobby as floor 1. */
  papaFloor?: number;
  /** Leave the lobby and Papa's floor open inside (see above). */
  hollow?: boolean;
  /**
   * The podium roof is a pool deck (`poolDeck` in `pool.ts` builds it): no roof garden or trees up
   * there, and the pools are cut out of the roof slab and the podium's collider.
   */
  poolDeck?: boolean;
}

const CROWN = 5.2;

/** The condo's numbers with defaults filled in, plus derived heights. */
export function condoLayout(o: CondoOpts = {}) {
  const p = {
    podiumW: 18,
    podiumD: 15,
    podiumH: 9,
    lobbyH: 5,
    lobbyX: -5,
    towerW: 10,
    towerD: 10,
    towerX: 4,
    towerFront: -5,
    floors: 12,
    floorH: 3.2,
    papaFloor: 7,
    hollow: false,
    poolDeck: false,
    ...o,
  };
  /** Bottom of floor `n` (1 = lobby, 2 = podium top floor, 3… = tower). */
  const floorY = (n: number) => (n <= 1 ? 0 : n === 2 ? p.lobbyH : p.podiumH + (n - 3) * p.floorH);
  const roof = p.podiumH + p.floors * p.floorH;
  const papaY = floorY(p.papaFloor);
  const towerX0 = p.towerX - p.towerW / 2;
  const towerX1 = p.towerX + p.towerW / 2;
  return {
    ...p,
    floorY,
    roof,
    top: roof + CROWN,
    topFloor: p.floors + 2,
    skyFloor: p.floors + 1,
    papaY,
    /** Everything from here up is in `userData.upper`. */
    upperY: papaY + p.floorH,
    /** The ground floor sits back this far under the floor above. */
    arcade: 1.6,
    /** Back wall of the lobby (hollow): behind it the podium is solid. */
    lobbyBack: -8,
    /** The glass lift's cabin footprint (center and size), against the tower's street face at its east end. */
    lift: { x: towerX1 - 0.5 - 0.95, z: p.towerFront + 0.2 + 0.85, w: 1.9, d: 1.7 },
    /** Papa's balcony: center x, width and depth (from the tower's street face). */
    balcony: { x: (towerX0 + p.towerX - 0.25) / 2, w: p.towerX - 0.25 - towerX0, d: 2.2 },
    towerX0,
    towerX1,
    /**
     * The pool deck on the podium roof (see `pool.ts`): its surface height, the free west part, the
     * walkway along the tower's street face where the lift stops, and the two pools cut into it.
     */
    deck: {
      y: p.podiumH + 0.3,
      west: { x0: -p.podiumW / 2, x1: towerX0, z0: -p.podiumD, z1: 0 },
      walk: { x0: towerX0, x1: p.podiumW / 2, z0: p.towerFront, z1: 0 },
      pool: { x0: -p.podiumW / 2 + 0.6, x1: -p.podiumW / 2 + 7.6, z0: -3.6, z1: -0.6 },
      kiddie: { x0: towerX0 - 4, x1: towerX0 - 0.8, z0: -p.podiumD + 0.6, z1: -p.podiumD + 3.2 },
    } satisfies Record<string, Rect | number>,
  };
}

// Materials: clean and pale, so the old town's grime stays on the old town.
const cladding = () => grime(mat("#e9dcc1", { rough: 0.6 }), 0.35);
const stone = () => grime(mat("#d6c6a6", { rough: 0.7 }), 0.5);
const white = () => grime(mat("#f6f1e5", { rough: 0.5 }), 0.25);
const brass = () => grime(mat("#c9a24a", { rough: 0.3 }), 0.1);
const bronze = () => grime(mat("#4a3b2c", { rough: 0.4 }), 0.2);
const railGlass = () => grime(mat("#bfe3dc", { rough: 0.1 }), 0);
/** Window bands: blue-green by day; lit ones glow warm at night. */
const litGlass = () =>
  glows(grime(mat("#5f9fa0", { rough: 0.15, emissive: "#f2dcb4", emissiveIntensity: 0.02 }), 0), 0.55);
/** The same glass with a lamp and curtains behind it: a deeper, dimmer glow at night. */
const cosyGlass = () =>
  glows(grime(mat("#5f9fa0", { rough: 0.15, emissive: "#f0a860", emissiveIntensity: 0.02 }), 0), 0.38);
const darkGlass = () => grime(mat("#4d878c", { rough: 0.15 }), 0);
const lobbyGlass = () =>
  glows(grime(mat("#9cc6bf", { rough: 0.12, emissive: "#ffe2b0", emissiveIntensity: 0.06 }), 0), 1.6);
/** Papa's window and lamp: warmer and brighter than the rest. */
const papaGlass = () =>
  glows(grime(mat("#e9c98f", { rough: 0.2, emissive: "#ffc878", emissiveIntensity: 0.12 }), 0), 2.2);
const poolWater = () =>
  glows(grime(mat("#58c4c9", { rough: 0.05, emissive: "#62e2ea", emissiveIntensity: 0.1 }), 0), 0.9);
const fairy = () => glows(grime(mat("#fff0c4", { emissive: "#ffd27a", emissiveIntensity: 0.4 }), 0), 2.5);
const unit = () => geo.box(1, 1, 1);
const red = () => glows(grime(mat("#d83a2a", { emissive: "#ff3020", emissiveIntensity: 0.5 }), 0), 2.5);
const leafDark = () => M.leaf(C.leafDark);
const lawn = () => M.leaf(C.leaf);

export function condoTower(o: CondoOpts = {}, rep?: Repeats) {
  const L = condoLayout(o);
  const { podiumW: W, podiumD: D, podiumH: PH, lobbyH: LH, lobbyX: LX, towerW: TW, towerD: TD, towerX: TX } = L;
  const TF = L.towerFront;
  const TB = TF - TD;
  const TZ = (TF + TB) / 2;
  const UY = L.upperY;
  const hollow = L.hollow;
  const g = new THREE.Group();
  const upper = new THREE.Group();
  upper.name = "condo-upper";
  g.add(upper);
  g.userData.upper = upper;
  const facade = new THREE.Group();
  facade.name = "condo-facade";
  if (hollow) {
    g.add(facade);
    g.userData.facade = facade;
  }
  const rnd = seeded(25);
  const arcade = L.arcade;
  const lobbyW = 6;
  const BX = LX + lobbyW / 2 + 1.6; // doorman booth
  const PX0 = BX + 1.0; // street planter
  const PX1 = W / 2 - 0.7;
  const PCX = (PX0 + PX1) / 2;
  const columns = [-W / 2 + 0.35, LX + lobbyW / 2 + 0.4, W / 2 - 0.35];
  const sky = L.skyFloor;
  const skyY = L.floorY(sky);
  const papa = L.papaFloor;
  const papaY = L.papaY;
  const lift = L.lift;
  const bal = L.balcony;
  // The hole through the podium that the lift rides up through.
  const hole = { x0: lift.x - lift.w / 2 - 0.15, x1: lift.x + lift.w / 2 + 0.15, z0: lift.z - lift.d / 2 - 0.15 };
  const holeZ1 = lift.z + lift.d / 2 + 0.15;
  const pools: Rect[] = L.poolDeck ? [L.deck.pool, L.deck.kiddie] : [];
  const ru = new Repeats();
  const rf = new Repeats();

  // Nearly everything is a scaled unit box, instanced per material: a couple of dozen draw calls
  // for the whole building however many floors it has. Boxes above Papa's floor go to `upper`.
  withRepeats(g, rep, (r) => {
    const box = (
      m: () => THREE.Material,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      o: { rx?: number; cast?: boolean; into?: Repeats } = {},
    ) => {
      const mm = m(); // shared, cached materials: one instanced mesh per material
      const into = o.into ?? (y - h / 2 >= UY - 0.01 ? ru : r);
      into.add(`condo:${mm.uuid}`, unit, () => mm, m4(x, y, z, 0, w, h, d, o.rx ?? 0), undefined, o.cast ?? true);
    };
    /** A box from y0 to y1, split where `upper` starts. */
    const tall = (m: () => THREE.Material, x: number, y0: number, y1: number, z: number, w: number, d: number) => {
      if (y0 < UY && y1 > UY) {
        box(m, x, (y0 + UY) / 2, z, w, UY - y0, d);
        box(m, x, (UY + y1) / 2, z, w, y1 - UY, d);
      } else box(m, x, (y0 + y1) / 2, z, w, y1 - y0, d);
    };
    /** A podium-wide box with the lift's hole (and on a pool deck, the pools) cut out of it. */
    const holes: Rect[] = [{ x0: hole.x0, x1: hole.x1, z0: hole.z0, z1: holeZ1 }, ...pools];
    const holed = (
      m: () => THREE.Material,
      cx: number,
      y: number,
      cz: number,
      w: number,
      h: number,
      d: number,
      cast = true,
    ) => {
      const r = { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 };
      for (const p of rectsAround(r, holes))
        box(m, (p.x0 + p.x1) / 2, y, (p.z0 + p.z1) / 2, p.x1 - p.x0, h, p.z1 - p.z0, { cast });
    };

    // --- Podium ---
    holed(cladding, 0, (LH + PH) / 2, -D / 2, W, PH - LH, D);
    holed(white, 0, PH + 0.15, -D / 2, W + 0.3, 0.3, D + 0.3);
    // The amenity floor's glass band, and a roof garden round the tower's foot (or the pool deck).
    holed(litGlass, 0, LH + 2, -D / 2, W + 0.08, 1.8, D + 0.08, false);
    if (!L.poolDeck) holed(leafDark, 0, PH + 0.42, -D / 2, W - 1.2, 0.25, D - 1.2);
    // The lift's hole is lined, so looking up from the lobby shows a shaft, not the podium's inside.
    const hx = (hole.x0 + hole.x1) / 2;
    const hz = (hole.z0 + holeZ1) / 2;
    for (const s of [-1, 1]) {
      box(cladding, hx + (s * (hole.x1 - hole.x0)) / 2, (LH + PH + 0.3) / 2, hz, 0.06, PH + 0.3 - LH, holeZ1 - hole.z0);
      box(cladding, hx, (LH + PH + 0.3) / 2, hz + (s * (holeZ1 - hole.z0)) / 2, hole.x1 - hole.x0, PH + 0.3 - LH, 0.06);
    }
    if (hollow) {
      // Only the back of the ground floor is solid; the level builds the lobby in front of it.
      box(stone, 0, LH / 2, (L.lobbyBack - D) / 2, W, LH, D + L.lobbyBack);
    } else {
      box(stone, 0, LH / 2, -(D + arcade) / 2, W, LH, D - arcade);
      // Lobby: tall glass with mullions and a bronze door.
      box(lobbyGlass, LX, (LH - 0.3) / 2, -arcade + 0.06, lobbyW, LH - 0.3, 0.1);
      for (let i = 0; i <= lobbyW; i++)
        box(white, LX - lobbyW / 2 + i, (LH - 0.3) / 2, -arcade + 0.13, 0.08, LH - 0.3, 0.06, { cast: false });
      box(bronze, LX, 1.45, -arcade + 0.13, 2.3, 2.9, 0.1);
      box(darkGlass, LX, 1.4, -arcade + 0.19, 1.9, 2.7, 0.04, { cast: false });
      // Doorman booth beside the lobby: a little kiosk with a lit window. (Hollow: he sits inside.)
      box(stone, BX, 0.5, -0.95, 1.2, 1.0, 1.0);
      box(lobbyGlass, BX, 1.55, -0.95, 1.1, 1.1, 0.9);
      box(white, BX, 2.17, -0.95, 1.4, 0.14, 1.2);
    }
    // A cantilevered canopy over the door with a brass edge, hung from two tie rods.
    const CY = 3.6;
    const CD = 3.8;
    const CZ = -arcade + CD / 2;
    box(white, LX, CY, CZ, lobbyW + 0.6, 0.24, CD);
    box(brass, LX, CY, CZ + CD / 2, lobbyW + 0.7, 0.32, 0.08);
    box(lobbyGlass, LX, CY - 0.13, CZ, lobbyW - 0.4, 0.02, CD - 0.6, { cast: false });
    const rodZ = CZ + CD / 2;
    const rodY = LH + 1.2;
    for (const s of [-1, 1])
      box(bronze, LX + s * (lobbyW / 2 - 0.2), (CY + rodY) / 2, rodZ / 2, 0.05, 0.05, Math.hypot(rodZ, rodY - CY), {
        rx: Math.atan2(rodY - CY, rodZ),
        cast: false,
      });
    for (const x of columns) box(white, x, LH / 2, -0.35, 0.45, LH, 0.45);
    // Stone planter with small trees, and the brass plaque on its street face.
    box(stone, PCX, 0.35, -0.4, PX1 - PX0, 0.7, 0.8);
    box(lawn, PCX, 0.74, -0.4, PX1 - PX0 - 0.15, 0.12, 0.65, { cast: false });
    box(brass, PX0 + 1.1, 0.38, 0.03, 1.2, 0.42, 0.04);

    // --- Tower ---
    // Core below and above the sky garden; the garden floor is open (a planted recess with trees).
    // Hollow: Papa's floor is left open for the level's rooms.
    box(cladding, TX, (PH + (hollow ? papaY : UY)) / 2, TZ, TW, (hollow ? papaY : UY) - PH, TD);
    box(cladding, TX, (UY + skyY) / 2, TZ, TW, skyY - UY, TD);
    box(cladding, TX, (skyY + L.floorH + L.roof) / 2, TZ, TW, L.roof - skyY - L.floorH, TD);
    box(leafDark, TX, skyY + L.floorH / 2, TZ, TW - 1.4, L.floorH, TD - 1.4);
    box(white, TX, skyY + 0.1, TZ, TW + 0.3, 0.2, TD + 0.3);
    // Roof slab, rooftop pavilion, the pool, a mast with a red light.
    box(white, TX, L.roof + 0.15, TZ, TW + 0.6, 0.3, TD + 0.6);
    box(lobbyGlass, TX, L.roof + 1.55, TB + 1.7, TW - 2.4, 2.5, 2.6);
    box(white, TX, L.roof + 2.9, TB + 1.7, TW - 1.8, 0.2, 3.2);
    box(white, TX - 1, L.roof + 0.55, TF - 2.2, TW - 3.0, 0.5, 3.6);
    box(poolWater, TX - 1, L.roof + 0.81, TF - 2.2, TW - 3.6, 0.04, 3.0, { cast: false });
    box(bronze, TX + 1.6, L.roof + 4.6, TB + 1.7, 0.1, 3.2, 0.1, { cast: false });
    box(red, TX + 1.6, L.roof + 6.25, TB + 1.7, 0.16, 0.16, 0.16, { cast: false });

    // Window bands: one per face per floor, split into panes by white frames so they read as windows
    // up close (the lift rides right past them). At night some rooms are lit, some dim, some dark.
    // Papa's floor, when hollow, goes to `facade` (the level's walls have real windows behind it).
    const rooms = seeded(7);
    const band = (x: number, y: number, z: number, w: number, d: number, into?: Repeats, m?: () => THREE.Material) => {
      const alongX = w > d;
      const len = alongX ? w : d;
      const n = Math.max(1, Math.round(len / 1.3));
      const pane = len / n;
      const o = { cast: false, into };
      /** A box `s` along the band from its middle, standing `out` proud of the glass on both sides. */
      const at = (mm: () => THREE.Material, s: number, dy: number, l: number, h: number, out: number) =>
        alongX ? box(mm, x + s, y + dy, z, l, h, d + out, o) : box(mm, x, y + dy, z + s, w + out, h, l, o);
      // Rooms are one to three panes wide.
      for (let i = 0; i < n;) {
        const k = Math.min(n - i, 1 + Math.floor(rooms() * 3));
        const v = rooms();
        at(
          m ?? (v < 0.35 ? litGlass : v < 0.65 ? cosyGlass : darkGlass),
          (i + k / 2) * pane - len / 2,
          0,
          k * pane,
          2,
          0,
        );
        i += k;
      }
      for (const s of [-1, 1]) at(white, 0, s * 0.97, len, 0.08, 0.08);
      at(white, 0, 0.5, len, 0.05, 0.05);
      for (let i = 0; i <= n; i++)
        at(white, THREE.MathUtils.clamp(i * pane - len / 2, 0.04 - len / 2, len / 2 - 0.04), 0, 0.08, 2, 0.06);
    };
    for (let n = 3; n <= L.topFloor; n++) {
      if (n === sky) continue;
      const y = L.floorY(n) + 1.55;
      const into = hollow && n === papa ? rf : undefined;
      const faces: [number, number, number, number][] = [
        [TX, TF + 0.04, TW - 0.5, 0.12],
        [TX, TB - 0.04, TW - 0.5, 0.12],
        [TX + TW / 2 + 0.04, TZ, 0.12, TD - 0.5],
        [TX - TW / 2 - 0.04, TZ, 0.12, TD - 0.5],
      ];
      faces.forEach(([x, z, w, d], f) => {
        // On Papa's floor the street face is split: his half is his own warm window.
        if (n === papa && f === 0) {
          band(bal.x, y, z, bal.w - 0.3, d, into, papaGlass);
          band((bal.x + bal.w / 2 + L.towerX1) / 2, y, z, L.towerX1 - bal.x - bal.w / 2 - 0.4, d, into);
        } else band(x, y, z, w, d, into);
      });
    }
    // Balconies: two on the street face per floor (the east one stops short of the lift), one on
    // each side face on alternate floors.
    const balcony = (x: number, y: number, z: number, w: number, d: number, alongX: boolean) => {
      if (alongX) {
        box(white, x, y + 0.08, z, w, 0.16, d);
        box(railGlass, x, y + 0.66, z + d / 2 - 0.03, w, 1.0, 0.05, { cast: false });
      } else {
        box(white, x, y + 0.08, z, d, 0.16, w);
        box(railGlass, x + Math.sign(x - TX) * (d / 2 - 0.03), y + 0.66, z, 0.05, 1.0, w, { cast: false });
      }
    };
    const eastX0 = TX + 0.45;
    const eastX1 = lift.x - lift.w / 2 - 0.35;
    for (let n = 3; n <= L.topFloor; n++) {
      if (n === sky) continue;
      const y = L.floorY(n);
      // (Not on Papa's floor: his big window looks straight down from there. Not on the first
      // tower floor over a pool deck either: that's the deck's walkway.)
      const front = n !== papa && !(L.poolDeck && n === 3);
      if (front) balcony(bal.x, y, TF + 0.65, bal.w - 0.4, 1.3, true);
      if (front) balcony((eastX0 + eastX1) / 2, y, TF + 0.65, eastX1 - eastX0, 1.3, true);
      if (n % 2) balcony(TX + TW / 2 + 0.6, y, TZ - 0.5, 3.6, 1.2, false);
      else balcony(TX - TW / 2 - 0.6, y, TZ + 0.5, 3.6, 1.2, false);
    }
    // Corner fins running up into the crown, a spine down the street face, a brass crown ring and a
    // glass balustrade round the roof.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) tall(white, TX + sx * (TW / 2 - 0.05), PH, L.top, TZ + sz * (TD / 2 - 0.05), 0.4, 0.4);
    tall(white, TX, PH, L.roof, TF + 0.2, 0.5, 0.4);
    const ring = (y: number, out: number, t: number, h: number, m: () => THREE.Material, cast: boolean) => {
      box(m, TX, y, TF + out, TW + 2 * out, h, t, { cast });
      box(m, TX, y, TB - out, TW + 2 * out, h, t, { cast });
      box(m, TX + TW / 2 + out, y, TZ, t, h, TD, { cast });
      box(m, TX - TW / 2 - out, y, TZ, t, h, TD, { cast });
    };
    ring(L.top - 0.3, 0.15, 0.3, 0.6, brass, true);
    ring(L.roof + 0.85, 0.2, 0.05, 1.1, railGlass, false);

    // --- The glass lift: four bronze rails from the lobby to above the roof, a white tie round
    // them at every floor and a machine-room cap. The cabin itself is the level's (it moves).
    const lx = lift.w / 2 + 0.06;
    const lz = lift.d / 2 + 0.06;
    const liftTop = L.roof + 1.2;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) tall(bronze, lift.x + sx * lx, 0, liftTop, lift.z + sz * lz, 0.1, 0.1);
    for (let n = 3; n <= L.topFloor + 1; n++) {
      const y = n > L.topFloor ? L.roof + 0.2 : L.floorY(n) - 0.08;
      box(white, lift.x, y, lift.z + lz, lift.w + 0.22, 0.12, 0.08, { cast: false });
      box(white, lift.x - lx, y, lift.z, 0.08, 0.12, lift.d + 0.12, { cast: false });
      box(white, lift.x + lx, y, lift.z, 0.08, 0.12, lift.d + 0.12, { cast: false });
    }
    box(white, lift.x, liftTop + 0.3, lift.z, lift.w + 0.4, 0.6, lift.d + 0.4);

    // Trees: little rain trees in the sky garden, on the podium roof and in the street planter (see
    // `trees/`; the high ones in the lighter build). `y` is where each stands.
    const tree = (x: number, y: number, z: number, s: number, lite: boolean) => {
      const v = Math.floor(rnd() * VARIANTS);
      (y >= UY ? ru : r).add(
        `tree:raintree:${v}${lite ? ":lite" : ""}`,
        () => treeGeometry("raintree", v, lite),
        () => treeMaterial(),
        m4(x, y, z, rnd() * 6, s),
      );
    };
    for (const [x, z] of [
      [TX - TW / 2 + 0.9, TF - 0.8],
      [TX + 0.3, TF - 0.6],
      [TX + TW / 2 - 0.9, TF - 0.8],
      [TX + TW / 2 - 0.8, TZ - 1.5],
      [TX - TW / 2 + 0.8, TB + 1],
    ])
      tree(x, skyY + 0.2, z, 0.42, true);
    if (!L.poolDeck)
      for (const [x, z] of [
        [-W / 2 + 1.4, -1.4],
        [-W / 2 + 3.4, -1.6],
        [TX - TW / 2 - 1.6, TF + 1.2],
        [-W / 2 + 1.6, -D + 2],
      ])
        tree(x, PH + 0.55, z, 0.45, true);
    for (let x = PX0 + 0.7; x < PX1 - 0.3; x += 1.7) tree(x, 0.8, -0.4, 0.3, false);

    // --- Papa's balcony: deeper, a big plant, a table and two chairs, warm light ---
    const y = papaY;
    const papaX = bal.x;
    const bw = bal.w;
    const bd = bal.d;
    const zc = TF + bd / 2;
    box(white, papaX, y + 0.1, zc, bw, 0.22, bd);
    box(railGlass, papaX, y + 0.7, TF + bd - 0.03, bw, 1.0, 0.05, { cast: false });
    for (const s of [-1, 1]) box(railGlass, papaX + s * (bw / 2 - 0.03), y + 0.7, zc, 0.05, 1.0, bd, { cast: false });
    box(white, papaX, y + 1.22, TF + bd - 0.03, bw + 0.04, 0.06, 0.09);
    // Fairy lights along the rail, and a warm wall lamp beside the window.
    for (let i = 0; i < 7; i++)
      box(fairy, papaX - bw / 2 + 0.35 + i * ((bw - 0.7) / 6), y + 1.2, TF + bd - 0.08, 0.07, 0.07, 0.07, {
        cast: false,
      });
    box(papaGlass, papaX + bw / 2 - 0.25, y + 2.2, TF + 0.12, 0.18, 0.3, 0.12, { cast: false });
    // A big potted plant at the end, big enough to spot from the street.
    const px = papaX - bw / 2 + 0.6;
    const pz = TF + bd - 0.65;
    part(g, lowCyl(0.42, 0.3, 0.7, 8), M.wall(C.terracotta), px, y + 0.56, pz);
    for (let i = 0; i < 11; i++)
      r.add(
        "condoLeaf",
        () => leafGeo(1.45, 0.6),
        () => M.leaf("#ffffff"),
        yx(px, y + 0.85, pz, (i / 11) * Math.PI * 2 + 0.3, -0.45 - (i % 3) * 0.32),
        [C.leaf, C.leafDark, C.leafLight][i % 3],
      );
    // Little round table and two teak chairs at the east end, clear of the sliding door.
    const tx = papaX + bw / 2 - 1.05;
    const tz = zc + 0.1;
    part(g, lowCyl(0.36, 0.36, 0.04, 8), white(), tx, y + 0.92, tz);
    box(bronze, tx, y + 0.56, tz, 0.07, 0.7, 0.07);
    for (const s of [-1, 1]) {
      box(M.teak, tx + s * 0.75, y + 0.66, tz, 0.42, 0.06, 0.42);
      box(M.teak, tx + s * 0.95, y + 0.94, tz, 0.05, 0.5, 0.42);
      box(bronze, tx + s * 0.75, y + 0.43, tz, 0.05, 0.42, 0.05);
    }
    // A marigold parasol over the table: the one spot of color on the tower.
    box(bronze, tx, y + 1.5, tz, 0.05, 1.9, 0.05, { cast: false });
    part(g, lowCyl(0.03, 0.95, 0.32, 8), M.cloth(C.marigold), tx, y + 2.45, tz);

    if (hollow) {
      // She can walk out here: the floor, a wall to the ceiling behind the glass rails (and a lid),
      // so she can't climb out, and the furniture.
      solid(g, papaX, y + 0.11, zc, bw, 0.22, bd);
      solid(g, papaX, y + 1.7, TF + bd - 0.03, bw + 0.1, 3.4, 0.1);
      for (const s of [-1, 1]) solid(g, papaX + s * (bw / 2 - 0.03), y + 1.7, zc, 0.1, 3.4, bd);
      solid(g, papaX, y + L.floorH + 0.1, zc, bw + 0.1, 0.2, bd + 0.1);
      solid(g, TX, y + 1.6, TF + 0.2, 0.5, 3.2, 0.4);
      // Furniture boxes reach up to head height so she can't jump onto them and up to the rail.
      solid(g, px, y + 1.2, pz, 0.8, 2.4, 0.8);
      solid(g, tx, y + 1.2, tz, 0.6, 2.4, 0.6);
      for (const s of [-1, 1]) solid(g, tx + s * 0.8, y + 1.2, tz, 0.5, 2.4, 0.45);
    }
  });
  ru.flush(upper);
  rf.flush(facade);
  part(g, new THREE.PlaneGeometry(1.1, 0.34), plaqueFace(), PX0 + 1.1, 0.38, 0.052, { shadow: false });

  // --- Colliders: the podium, its arcade columns, booth and planter; the tower above. ---
  if (hollow) solid(g, 0, LH / 2, (L.lobbyBack - D) / 2, W, LH, D + L.lobbyBack);
  else {
    solid(g, 0, LH / 2, -(D + arcade) / 2 + 0.07, W, LH, D - arcade + 0.14);
    solid(g, BX, 1.1, -0.95, 1.4, 2.2, 1.2);
  }
  for (const p of rectsAround({ x0: -W / 2, x1: W / 2, z0: -D, z1: 0 }, pools))
    solid(g, (p.x0 + p.x1) / 2, (LH + PH) / 2, (p.z0 + p.z1) / 2, p.x1 - p.x0, PH - LH, p.z1 - p.z0);
  for (const x of columns) solid(g, x, LH / 2, -0.35, 0.45, LH, 0.45);
  solid(g, PCX, 0.95, -0.4, PX1 - PX0, 1.9, 0.8);
  if (hollow) {
    solid(g, TX, (PH + papaY) / 2, TZ, TW, papaY - PH, TD);
    solid(g, TX, (UY + L.top) / 2, TZ, TW, L.top - UY, TD);
  } else solid(g, TX, (PH + L.top) / 2, TZ, TW, L.top - PH, TD);
  return g;
}

let plaqueMat: THREE.MeshStandardMaterial | null = null;
/** The brass plaque: an engraved emblem (a lotus over three bars), no name. */
function plaqueFace() {
  if (plaqueMat) return plaqueMat;
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 80;
  const c = cv.getContext("2d")!;
  const grad = c.createLinearGradient(0, 0, 256, 80);
  grad.addColorStop(0, "#e2c370");
  grad.addColorStop(0.5, "#c9a24a");
  grad.addColorStop(1, "#a8822f");
  c.fillStyle = grad;
  c.fillRect(0, 0, 256, 80);
  c.strokeStyle = "#7a5a1e";
  c.lineWidth = 4;
  c.strokeRect(6, 6, 244, 68);
  c.fillStyle = "#7a5a1e";
  // Lotus: three petals.
  for (const [dx, rot] of [
    [0, 0],
    [-12, -0.6],
    [12, 0.6],
  ]) {
    c.save();
    c.translate(128 + dx, 34);
    c.rotate(rot);
    c.beginPath();
    c.ellipse(0, 0, 7, 16, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  for (const [x0, x1] of [
    [40, 100],
    [156, 216],
  ])
    c.fillRect(x0, 38, x1 - x0, 4);
  c.fillRect(96, 56, 64, 4);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  plaqueMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 });
  return plaqueMat;
}
