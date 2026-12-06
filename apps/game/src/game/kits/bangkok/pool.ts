import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, glows, grime, m4, mat, part } from "../../../engine/kit";
import { solid } from "../../../engine/solids";
import { condoLayout, type CondoOpts } from "./condo";
import { C, M } from "./palette";
import {
  Repeats,
  blob,
  leafGeo,
  lowCyl,
  rectsAround,
  sagCable,
  sideProfile,
  withRepeats,
  yx,
  type Rect,
} from "./shapes";

/**
 * The pool deck on the condo's podium roof: a turquoise pool along the street-face glass (so the
 * Skytrain glides past at the same height), a kiddie pool at the back, sun loungers on a teak pad,
 * a little Thai sala for shade, palms in planters with fairy lights strung between them, a juice
 * counter with folded towels, and a glass balustrade all round. The glass lift stops on the walkway
 * in front of the tower (the level builds that landing, see `worlds/bangkok-block/interiors/condo.ts`).
 *
 * Origin: the condo's origin (bottom middle of the podium's street face) raised to the deck's
 * surface, so y = 0 is where she walks. Layout numbers come from `condoLayout(o).deck`; the tower
 * must be built with `poolDeck: true` so the pools are cut out of its roof slab.
 *
 * The pools are wading depth only: the main pool is 0.44 m deep (knee to waist on Momo), with two
 * steps down at each end, and the kiddie pool is ankle deep. Water planes are see-through and
 * static; ripples, splashes and the duck float (`duckFloat`) belong to the level.
 *
 * Colliders: the floor and the pool basins, and everything standing on the deck at body height. The
 * glass balustrade's walls are only described (`userData.walls`, boxes in this space): the level
 * puts them on a kinematic body as tall invisible walls, so she can't climb them and the follow
 * camera's ray passes through.
 */
export interface PoolDeckLayout {
  /** Water surfaces and floors, relative to the deck surface. */
  water: number;
  poolFloor: number;
  kiddieWater: number;
  kiddieFloor: number;
  loungers: { x: number; z: number }[];
  palms: { x: number; z: number }[];
  sala: { x: number; z: number };
  counter: { x: number; z: number };
  /** Where her hips go on the sala's bench (see `Player.sit`). */
  salaSeat: { x: number; z: number; y: number };
  /** The teak pad under the loungers (wood underfoot). */
  pad: Rect;
}

/** Where everything on the deck goes (deck space, see above). */
export function poolDeckLayout(o: CondoOpts = {}) {
  const L = condoLayout(o);
  const W = L.podiumW;
  const D = L.podiumD;
  const tx = L.towerX0;
  const lay: PoolDeckLayout = {
    water: -0.06,
    poolFloor: -0.5,
    kiddieWater: -0.05,
    kiddieFloor: -0.18,
    loungers: [-7.9, -6.75, -5.6, -4.45].map((x) => ({ x: x + 9 - W / 2, z: -6.2 })),
    palms: [
      { x: -W / 2 + 0.6, z: -4.6 },
      { x: -W / 2 + 0.6, z: -10.3 },
      { x: tx - 0.6, z: -5.7 },
      { x: tx - 0.6, z: -11 },
    ],
    sala: { x: -W / 2 + 1.7, z: -D + 2.1 },
    counter: { x: tx - 1.15, z: -8.5 },
    salaSeat: { x: -W / 2 + 1.7, z: -D + 2.1 - 0.92, y: 0.76 },
    pad: { x0: -W / 2 + 0.25, x1: -W / 2 + 5.3, z0: -7.55, z1: -4.95 },
  };
  return { ...L.deck, ...lay, L };
}

// --- Materials ---
const white = () => grime(mat("#f6f1e5", { rough: 0.5 }), 0.25);
const coping = () => grime(mat("#fbf7ee", { rough: 0.6 }), 0.2);
const bronze = () => grime(mat("#4a3b2c", { rough: 0.4 }), 0.2);
const cushion = () => grime(mat("#ffffff", { rough: 0.95 }), 0.6);
const nosing = () => grime(mat("#2f8fa8", { rough: 0.4 }), 0.2);
/** Underwater lights: a pale glow by day, bright turquoise at night. */
const poolLamp = () =>
  glows(grime(mat("#e6fbff", { rough: 0.2, emissive: "#8ff1ff", emissiveIntensity: 0.25 }), 0), 3.2);
const fairy = () => glows(grime(mat("#fff0c4", { emissive: "#ffd27a", emissiveIntensity: 0.4 }), 0), 2.6);
const roofRed = () => grime(mat("#c4452f", { rough: 0.7 }), 0.8);
const roofGreen = () => grime(mat("#2f7d4a", { rough: 0.7 }), 0.8);
const gold = () => grime(mat(C.gold, { rough: 0.35 }), 0.3);

const tileMats: Record<string, THREE.MeshStandardMaterial> = {};
/** Square tiles drawn on a canvas, `px` per tile; used with UVs in meters (see `tilePlane`). */
function tiles(key: "deck" | "pool", base: string, alt: string, grout: string, px = 64) {
  const hit = tileMats[key];
  if (hit) return hit;
  const cv = document.createElement("canvas");
  cv.width = cv.height = px * 2;
  const c = cv.getContext("2d")!;
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      c.fillStyle = (i + j) % 2 ? alt : base;
      c.fillRect(i * px, j * px, px, px);
    }
  c.fillStyle = grout;
  for (let i = 0; i < 2; i++) {
    c.fillRect(i * px, 0, 2, px * 2);
    c.fillRect(0, i * px, px * 2, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const m = grime(new THREE.MeshStandardMaterial({ map: t, roughness: key === "pool" ? 0.25 : 0.7 }), 0.3);
  tileMats[key] = m;
  return m;
}
/** Pale stone deck tiles, 0.6 m. */
const deckTiles = () => tiles("deck", "#efe4cf", "#e8dcc4", "rgba(150,130,100,0.45)");
/** Small aqua pool tiles, 0.25 m. */
const poolTiles = () => tiles("pool", "#9fe0e6", "#8fd6df", "rgba(255,255,255,0.7)");

/** Horizontal plane over `r` at height `y`, facing up, UVs in units of `tile` meters. */
function tilePlane(r: Rect, y: number, tile: number) {
  const w = r.x1 - r.x0;
  const d = r.z1 - r.z0;
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  g.translate((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
  return g;
}
/** Vertical plane from (x0, z0) to (x1, z1), from y0 to y1, facing `n` (its normal), UVs in `tile` meters. */
function wallPlane(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, tile: number) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const g = new THREE.PlaneGeometry(len, y1 - y0);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * len) / tile, (uv.getY(i) * (y1 - y0)) / tile);
  // PlaneGeometry faces +z; turn it to face the normal (the pool's inside).
  g.rotateY(Math.atan2(z1 - z0, -(x1 - x0)) + Math.PI);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

let poolWaterMat: THREE.MeshStandardMaterial | null = null;
/** Turquoise, see-through, a little glow of its own at night. Doesn't write depth (the basin keeps its outlines). */
export function poolWater() {
  poolWaterMat ??= glows(
    grime(
      Object.assign(
        new THREE.MeshStandardMaterial({
          color: "#3fd0d8",
          roughness: 0.05,
          transparent: true,
          opacity: 0.58,
          emissive: "#3fe6ef",
          emissiveIntensity: 0.06,
        }),
        { depthWrite: false },
      ),
      0,
    ),
    0.8,
  );
  return poolWaterMat;
}

let glassMat: THREE.MeshStandardMaterial | null = null;
function balustradeGlass() {
  glassMat ??= Object.assign(
    new THREE.MeshStandardMaterial({ color: "#c8ece8", roughness: 0.08, transparent: true, opacity: 0.26 }),
    { depthWrite: false },
  );
  return glassMat;
}

/** The whole deck (see above). `rep` shares instanced parts with other pieces. */
export function poolDeck(o: CondoOpts = {}, rep?: Repeats) {
  const P = poolDeckLayout(o);
  const L = P.L;
  const g = new THREE.Group();
  g.name = "pool-deck";
  const { pool, kiddie, west, walk } = P;
  const lift = L.lift;
  const liftHole: Rect = {
    x0: lift.x - lift.w / 2 - 0.15,
    x1: lift.x + lift.w / 2 + 0.15,
    z0: lift.z - lift.d / 2 - 0.15,
    z1: lift.z + lift.d / 2 + 0.15,
  };
  const pools = [pool, kiddie];

  // --- Floor: pale stone tiles (with the pools and the lift's shaft left open), a teak pad under
  // the loungers. Colliders cover the shaft (she stands there in the cabin at this stop).
  const floor = [west, walk].flatMap((r) => rectsAround(r, [...pools, liftHole]).map((p) => tilePlane(p, 0.008, 0.6)));
  part(g, mergeGeometries(floor)!, deckTiles(), 0, 0, 0, { shadow: false }).receiveShadow = true;
  for (const r of [west, walk])
    for (const p of rectsAround(r, pools))
      solid(g, (p.x0 + p.x1) / 2, -0.3, (p.z0 + p.z1) / 2, p.x1 - p.x0, 0.6, p.z1 - p.z0);
  const pad = P.pad;
  part(
    g,
    geo.box(pad.x1 - pad.x0, 0.03, pad.z1 - pad.z0),
    M.teakLight(),
    (pad.x0 + pad.x1) / 2,
    0.015,
    (pad.z0 + pad.z1) / 2,
    {
      shadow: false,
    },
  ).receiveShadow = true;

  withRepeats(g, rep, (r) => {
    const base = r.origin.clone();
    /** Place a sub-piece's instanced parts at (x, z) turned by `ry`, in this deck's space. */
    const at = (x: number, z: number, ry = 0) => r.origin.copy(base).multiply(m4(x, 0, z, ry));
    // Plank seams on the teak pad.
    for (let x = pad.x0 + 0.3; x < pad.x1 - 0.1; x += 0.3)
      r.add(
        "deckSeam",
        () => geo.box(1, 1, 1),
        M.teakDark,
        m4(x, 0.031, (pad.z0 + pad.z1) / 2, 0, 0.02, 0.004, pad.z1 - pad.z0),
        undefined,
        false,
      );

    // --- The pools: tiled basins, white coping, steps at both ends of the big one, lights ---
    const basin = (p: Rect, fl: number, steps: boolean) => {
      const tilesG = [
        tilePlane(p, fl, 0.25),
        wallPlane(p.x0, p.z0, p.x1, p.z0, fl, 0, 0.25),
        wallPlane(p.x1, p.z1, p.x0, p.z1, fl, 0, 0.25),
        wallPlane(p.x0, p.z1, p.x0, p.z0, fl, 0, 0.25),
        wallPlane(p.x1, p.z0, p.x1, p.z1, fl, 0, 0.25),
      ];
      part(g, mergeGeometries(tilesG)!, poolTiles(), 0, 0, 0, { shadow: false }).receiveShadow = true;
      solid(g, (p.x0 + p.x1) / 2, fl - 0.1, (p.z0 + p.z1) / 2, p.x1 - p.x0, 0.2, p.z1 - p.z0);
      // Coping: a white lip round the edge, flush with the deck.
      const cw = 0.3;
      const cx = (p.x0 + p.x1) / 2;
      const cz = (p.z0 + p.z1) / 2;
      const lw = p.x1 - p.x0 + 2 * cw - 0.1;
      const ld = p.z1 - p.z0 - 0.1;
      for (const s of [-1, 1]) {
        part(g, geo.box(lw, 0.06, cw), coping(), cx, 0.0, cz + s * ((p.z1 - p.z0) / 2 + cw / 2 - 0.05), {
          shadow: false,
        });
        part(g, geo.box(cw, 0.06, ld), coping(), cx + s * ((p.x1 - p.x0) / 2 + cw / 2 - 0.05), 0.0, cz, {
          shadow: false,
        });
      }
      if (!steps) return;
      // Two steps down at each end, the full width of the pool, with a blue nosing on each edge.
      const sw = 0.5;
      for (const s of [-1, 1]) {
        const end = s < 0 ? p.x0 : p.x1;
        [P.poolFloor + 0.33, P.poolFloor + 0.16].forEach((top, i) => {
          const x0 = end - s * (i + 1) * sw;
          const xa = Math.min(x0, end - s * i * sw);
          const xb = Math.max(x0, end - s * i * sw);
          // Each step reaches the wall behind it, so the upper one stands on the lower.
          const wx0 = s < 0 ? p.x0 : xa;
          const wx1 = s < 0 ? xb : p.x1;
          part(g, geo.box(wx1 - wx0, top - fl, p.z1 - p.z0), poolTiles(), (wx0 + wx1) / 2, (top + fl) / 2, cz, {
            shadow: false,
          });
          part(g, geo.box(0.06, 0.012, p.z1 - p.z0 - 0.02), nosing(), s < 0 ? xb - 0.03 : xa + 0.03, top + 0.006, cz, {
            shadow: false,
          });
          solid(g, (wx0 + wx1) / 2, (top + fl - 0.2) / 2, cz, wx1 - wx0, top - fl + 0.2, p.z1 - p.z0);
        });
      }
    };
    basin(pool, P.poolFloor, true);
    basin(kiddie, P.kiddieFloor, false);
    // A dark blue lane line down the middle of the big pool's floor.
    r.add(
      "laneLine",
      () => geo.box(1, 1, 1),
      nosing,
      m4(
        (pool.x0 + pool.x1) / 2,
        P.poolFloor + 0.005,
        (pool.z0 + pool.z1) / 2,
        0,
        pool.x1 - pool.x0 - 2.4,
        0.004,
        0.18,
      ),
      undefined,
      false,
    );
    // Underwater lights: three on each long wall.
    for (const s of [0, 1])
      for (let i = 0; i < 3; i++) {
        const x = pool.x0 + 1.9 + i * ((pool.x1 - pool.x0 - 3.8) / 2);
        const z = s ? pool.z1 - 0.012 : pool.z0 + 0.012;
        r.add(
          "poolLamp",
          () => lowCyl(0.11, 0.11, 0.02, 8),
          poolLamp,
          m4(x, P.poolFloor + 0.24, z, 0, 1, 1, 1, Math.PI / 2),
          undefined,
          false,
        );
      }
    // Water.
    const water = [
      tilePlane({ x0: pool.x0, x1: pool.x1, z0: pool.z0, z1: pool.z1 }, P.water, 1),
      tilePlane({ x0: kiddie.x0, x1: kiddie.x1, z0: kiddie.z0, z1: kiddie.z1 }, P.kiddieWater, 1),
    ];
    const wm = part(g, mergeGeometries(water)!, poolWater(), 0, 0, 0, { shadow: false });
    wm.renderOrder = 1;
    // A mushroom fountain in the kiddie pool (the level makes it spray).
    const fx = (kiddie.x0 + kiddie.x1) / 2;
    const fz = (kiddie.z0 + kiddie.z1) / 2;
    part(g, lowCyl(0.05, 0.07, 0.42, 6), white(), fx, P.kiddieFloor + 0.21, fz);
    part(g, lowCyl(0.04, 0.32, 0.16, 8), M.plastic(C.stoolPink), fx, P.kiddieFloor + 0.48, fz);
    solid(g, fx, P.kiddieFloor + 0.3, fz, 0.2, 0.6, 0.2);

    // --- Glass balustrade: west, north and street sides of the deck, and the walkway's east end ---
    const H = 1.2;
    const lines: [number, number, number, number][] = [
      [west.x0 + 0.1, west.z1 - 0.1, walk.x1 - 0.1, walk.z1 - 0.1], // street face
      [west.x0 + 0.1, west.z0 + 0.1, west.x0 + 0.1, west.z1 - 0.1], // west
      [west.x0 + 0.1, west.z0 + 0.1, west.x1, west.z0 + 0.1], // north (to the tower's west face)
      [walk.x1 - 0.1, walk.z0, walk.x1 - 0.1, walk.z1 - 0.1], // walkway's east end
    ];
    const panes: THREE.BufferGeometry[] = [];
    const walls: { x: number; z: number; w: number; d: number }[] = [];
    for (const [x0, z0, x1, z1] of lines) {
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      const len = Math.hypot(x1 - x0, z1 - z0);
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const sx = alongX ? len : 0.05;
      const sz = alongX ? 0.05 : len;
      panes.push(
        new THREE.BoxGeometry(alongX ? len : 0.025, H - 0.12, alongX ? 0.025 : len).translate(
          cx,
          (H - 0.12) / 2 + 0.04,
          cz,
        ),
      );
      r.add("railTop", () => geo.box(1, 1, 1), white, m4(cx, H - 0.03, cz, 0, sx + 0.04, 0.06, sz + 0.04));
      r.add(
        "railShoe",
        () => geo.box(1, 1, 1),
        bronze,
        m4(cx, 0.03, cz, 0, sx + 0.02, 0.06, sz + 0.02),
        undefined,
        false,
      );
      const n = Math.max(1, Math.round(len / 2));
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        r.add(
          "railPost",
          () => geo.box(0.05, 1, 0.05),
          bronze,
          m4(x0 + (x1 - x0) * k, H / 2, z0 + (z1 - z0) * k, 0, 1, H, 1),
        );
      }
      walls.push({ x: cx, z: cz, w: alongX ? len + 0.2 : 0.2, d: alongX ? 0.2 : len + 0.2 });
    }
    const glass = part(g, mergeGeometries(panes)!, balustradeGlass(), 0, 0, 0, { shadow: false });
    glass.renderOrder = 1;
    g.userData.walls = walls;

    // --- Sun loungers, with a folded towel each ---
    const towelColors = [C.awningTeal, C.stoolPink, C.marigold, C.tukBlue];
    P.loungers.forEach((p, i) => {
      at(p.x, p.z);
      lounger(r, towelColors[i % towelColors.length]);
      solid(g, p.x, 0.25, p.z, 0.72, 0.5, 1.9);
    });

    // --- Palms in planters, fairy lights strung between them ---
    const tops = P.palms.map((p, i) => {
      at(p.x, p.z, i * 1.7);
      const top = palmParts(r, i);
      // The planter collides higher than a jump and a mantle: its top is a thin ring around the
      // trunk, and standing on it beside the glass she could get wedged.
      solid(g, p.x, 1.2, p.z, 0.72, 2.4, 0.72);
      solid(g, p.x, 2.2, p.z, 0.3, 4.4, 0.3);
      // Strands hang from just under the crown (the trunk leans, turned with the palm).
      const k = top.x - 0.1;
      return new THREE.Vector3(p.x + Math.cos(i * 1.7) * k, top.y - 0.2, p.z - Math.sin(i * 1.7) * k);
    });
    r.origin.copy(base);
    const strands: [number, number][] = [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [0, 3],
    ];
    const cables: THREE.BufferGeometry[] = [];
    for (const [a, b] of strands) {
      const A = tops[a];
      const B = tops[b];
      const drop = A.distanceTo(B) * 0.08;
      cables.push(sagCable(A, B, drop, 0.012, 8));
      const n = Math.round(A.distanceTo(B) / 0.6);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const y = A.y + (B.y - A.y) * t - 4 * drop * t * (1 - t) - 0.06;
        r.add(
          "fairyBulb",
          () => blob(0.032),
          fairy,
          m4(A.x + (B.x - A.x) * t, y, A.z + (B.z - A.z) * t),
          undefined,
          false,
        );
      }
    }
    part(g, mergeGeometries(cables)!, M.cable(), 0, 0, 0, { shadow: false });
  });

  // --- The sala, in the corner behind the loungers ---
  const sl = sala();
  sl.position.set(P.sala.x, 0, P.sala.z);
  g.add(sl);

  // --- Juice counter against the tower's west face, serving toward the loungers ---
  const jc = juiceCounter();
  jc.position.set(P.counter.x, 0, P.counter.z);
  jc.rotation.y = -Math.PI / 2;
  g.add(jc);

  // Tower corner fin and spine stand on the walkway: bump into them, not through.
  solid(g, L.towerX0 - 0.05, 1.5, L.towerFront - 0.05, 0.42, 3, 0.42);
  solid(g, L.towerX1 + 0.05, 1.5, L.towerFront - 0.05, 0.42, 3, 0.42);
  solid(g, L.towerX, 1.5, L.towerFront + 0.2, 0.52, 3, 0.42);
  return g;
}

/** One sun lounger's parts into `r` (in its own space, head toward −z): white frame, cushion, towel. */
function lounger(r: Repeats, towel: string) {
  r.add("loungerFrame", () => geo.box(1, 1, 1), white, m4(0, 0.3, 0.1, 0, 0.7, 0.07, 1.7));
  for (const [x, z] of [
    [-0.3, -0.65],
    [0.3, -0.65],
    [-0.3, 0.85],
    [0.3, 0.85],
  ])
    r.add("loungerLeg", () => geo.box(0.05, 1, 0.05), white, m4(x, 0.14, z, 0, 1, 0.28, 1), undefined, false);
  r.add("loungerPad", () => geo.box(1, 1, 1), cushion, m4(0, 0.37, 0.15, 0, 0.64, 0.08, 1.55), "#f3ece0");
  // Backrest, tilted up at the head end.
  r.add("loungerBack", () => geo.box(1, 1, 1), white, m4(0, 0.5, -0.78, 0, 0.7, 0.06, 0.6, 0.55));
  r.add("loungerBackPad", () => geo.box(1, 1, 1), cushion, m4(0, 0.54, -0.76, 0, 0.64, 0.06, 0.56, 0.55), "#f3ece0");
  // A folded towel at the foot.
  r.add("towel", () => geo.box(1, 1, 1), cushion, m4(0, 0.44, 0.62, 0, 0.5, 0.06, 0.32), towel);
}

/** A sun lounger on its own (for the kit sheet). */
export function sunLounger(rep?: Repeats) {
  const g = new THREE.Group();
  withRepeats(g, rep, (r) => lounger(r, C.awningTeal));
  solid(g, 0, 0.25, 0, 0.72, 0.5, 1.9);
  return g;
}

/**
 * A palm's parts into `r`: a square white planter, a curved trunk in three pieces, fronds,
 * coconuts. Returns where the crown is (it leans along +x).
 */
function palmParts(r: Repeats, seed: number) {
  r.add("planter", () => geo.box(1, 1, 1), white, m4(0, 0.3, 0, 0, 0.72, 0.6, 0.72));
  r.add("planterSoil", () => geo.box(1, 1, 1), M.teakDark, m4(0, 0.6, 0, 0, 0.6, 0.02, 0.6), undefined, false);
  const lean = 0.08 + (seed % 2) * 0.05;
  let y = 0.6;
  let x = 0;
  for (let i = 0; i < 3; i++) {
    const h = 0.75;
    const tilt = lean * (i + 1);
    r.add(
      "palmTrunk",
      () => lowCyl(0.08, 0.11, 1, 5),
      M.teakLight,
      m4(x + (Math.sin(tilt) * h) / 2, y + (Math.cos(tilt) * h) / 2, 0, 0, 1, h, 1, 0, -tilt),
    );
    x += Math.sin(tilt) * h;
    y += Math.cos(tilt) * h;
  }
  const n = 8;
  for (let i = 0; i < n; i++)
    r.add(
      "palmFrond",
      () => leafGeo(1.5, 0.42),
      () => M.leaf("#ffffff"),
      yx(x, y, 0, (i / n) * Math.PI * 2 + seed, 0.35 + (i % 2) * 0.25),
      [C.leaf, C.leafDark, C.leafLight][(i + seed) % 3],
    );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + seed;
    r.add(
      "coconut",
      () => blob(0.08),
      () => M.plastic(C.olive),
      m4(x + Math.cos(a) * 0.1, y - 0.08, Math.sin(a) * 0.1),
    );
  }
  return { x, y };
}

/** A palm in its planter (for the kit sheet). */
export function palmPlanter(rep?: Repeats) {
  const g = new THREE.Group();
  withRepeats(g, rep, (r) => palmParts(r, 0));
  solid(g, 0, 1.2, 0, 0.72, 2.4, 0.72);
  solid(g, 0, 2.2, 0, 0.3, 4.4, 0.3);
  return g;
}

/**
 * A little Thai sala (open pavilion): a white plinth with a teak floor, four posts, a bench along
 * the back with triangle cushions, and a steep two-tier roof (red below, green above) with gold
 * trim and upturned horns at the gable ends. 2.6 m square, facing +z (open on that side).
 */
export function sala() {
  const g = new THREE.Group();
  const S = 2.6;
  const h = S / 2;
  part(g, geo.box(S + 0.2, 0.28, S + 0.2), M.trim(), 0, 0.14, 0);
  part(g, geo.box(S, 0.04, S), M.teakLight(), 0, 0.3, 0);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      part(g, geo.box(0.14, 2.0, 0.14), M.wall(C.tukRed), sx * (h - 0.12), 1.3, sz * (h - 0.12));
  // Bench along the back, low rails on the back and the sides.
  part(g, geo.box(S - 0.3, 0.06, 0.42), M.teak(), 0, 0.72, -h + 0.32);
  part(g, geo.box(S - 0.3, 0.4, 0.06), M.teakDark(), 0, 0.5, -h + 0.5);
  part(g, geo.box(S - 0.3, 0.06, 0.06), M.teakDark(), 0, 0.9, -h + 0.12);
  for (const s of [-1, 1]) part(g, geo.box(0.06, 0.06, S - 0.3), M.teakDark(), s * (h - 0.12), 0.9, 0);
  // Triangle cushions on the bench.
  for (const x of [-0.6, 0.6])
    part(
      g,
      sideProfile(
        [
          [-0.14, 0],
          [0.14, 0],
          [-0.14, 0.32],
        ],
        0.5,
      ),
      M.cloth(C.marigold),
      x,
      0.75,
      -h + 0.4,
    );
  // Roof: two steep tiers, ridge along x.
  part(
    g,
    sideProfile(
      [
        [-h - 0.45, 2.25],
        [h + 0.45, 2.25],
        [0, 3.15],
      ],
      S + 0.5,
    ),
    roofRed(),
    0,
    0,
    0,
  );
  part(
    g,
    sideProfile(
      [
        [-h + 0.1, 2.85],
        [h - 0.1, 2.85],
        [0, 3.75],
      ],
      S - 0.4,
    ),
    roofGreen(),
    0,
    0,
    0,
  );
  for (const s of [-1, 1]) {
    part(g, geo.box(S + 0.55, 0.07, 0.07), gold(), 0, 2.26, s * (h + 0.44));
    part(g, geo.box(S - 0.35, 0.06, 0.06), gold(), 0, 2.86, s * (h - 0.09));
    // Chofa: a gold horn at each end of each ridge, curling up and out.
    part(g, geo.box(0.06, 0.4, 0.06), gold(), s * (S / 2 + 0.25), 3.3, 0, { rz: -s * 0.5 });
    part(g, geo.box(0.05, 0.32, 0.05), gold(), s * (S / 2 - 0.2), 3.88, 0, { rz: -s * 0.5 });
  }
  part(g, geo.box(S + 0.5, 0.06, 0.06), gold(), 0, 3.17, 0);
  // Posts and the plinth collide; the roof doesn't (nothing to climb onto up there).
  solid(g, 0, 0.15, 0, S + 0.2, 0.3, S + 0.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) solid(g, sx * (h - 0.12), 1.3, sz * (h - 0.12), 0.2, 2.0, 0.2);
  solid(g, 0, 0.55, -h + 0.3, S - 0.3, 0.5, 0.55);
  for (const s of [-1, 1]) solid(g, s * (h - 0.12), 0.65, 0, 0.12, 0.7, S - 0.3);
  return g;
}

/**
 * A small juice counter: a counter painted mango-orange with a white top, a striped awning on two
 * posts, mangoes, coconuts and a blender on top, two cups of juice ready, and stacks of folded
 * pool towels at one end. 1.9 m long; customers stand on its +z side (the vendor behind, at −z).
 */
export function juiceCounter() {
  const g = new THREE.Group();
  const L = 1.9;
  part(g, geo.box(L, 0.95, 0.55), M.paint(C.marigold), 0, 0.475, 0);
  part(g, geo.box(L + 0.06, 0.05, 0.62), white(), 0, 0.975, 0.01);
  part(g, geo.box(L - 0.2, 0.1, 0.02), M.paint(C.white), 0, 0.72, 0.285);
  // Awning on two posts at the back.
  for (const s of [-1, 1]) part(g, geo.box(0.05, 1.5, 0.05), white(), s * (L / 2 - 0.05), 1.75, -0.24);
  for (let i = 0; i < 6; i++)
    part(
      g,
      geo.box(L / 6 + 0.01, 0.04, 0.9),
      M.cloth(i % 2 ? C.white : C.awningTeal),
      -L / 2 + (i + 0.5) * (L / 6),
      2.42,
      0.12,
      { rx: 0.22 },
    );
  // Fruit, a blender, cups of mango juice with straws.
  for (const [x, z] of [
    [0.45, -0.05],
    [0.6, 0.04],
    [0.55, -0.16],
  ])
    part(g, blob(0.07), M.plastic(C.tukYellow), x, 1.05, z);
  for (const x of [0.15, 0.3]) part(g, blob(0.11), M.plastic(C.leafLight), x, 1.1, -0.12);
  part(g, lowCyl(0.08, 0.07, 0.28, 8), M.paint("#e8f4f2"), -0.05, 1.14, -0.12);
  part(g, lowCyl(0.08, 0.1, 0.06, 8), M.darkSteel(), -0.05, 1.03, -0.12);
  for (const x of [0.05, 0.2]) {
    part(g, lowCyl(0.045, 0.035, 0.14, 8), M.plastic("#ffb030"), x, 1.07, 0.16);
    part(g, geo.box(0.012, 0.16, 0.012), M.plastic(C.stoolPink), x + 0.01, 1.18, 0.16, { rz: 0.2 });
  }
  // Folded towels in two stacks at the end.
  const towels = [C.awningTeal, C.white, C.stoolPink];
  for (let s = 0; s < 2; s++)
    for (let k = 0; k < 3; k++)
      part(g, geo.box(0.28, 0.06, 0.22), M.cloth(towels[(s + k) % 3]), -0.7 + s * 0.3, 1.03 + k * 0.065, 0.02);
  // Body height everywhere, a little taller than the counter so she can't hop onto it.
  solid(g, 0, 0.7, 0, L + 0.06, 1.4, 0.62);
  return g;
}

/**
 * A big inflatable duck to sit on: a yellow ring with a head, an orange beak and a little tail.
 * Origin at the water line in its middle; she sits on the ring at `DUCK_SEAT` above the water.
 * The level makes it bob and drift.
 */
export function duckFloat() {
  const g = new THREE.Group();
  const yellow = M.plastic("#ffd23f");
  part(g, new THREE.TorusGeometry(0.48, 0.2, 6, 12).rotateX(Math.PI / 2), yellow, 0, 0.06, 0);
  part(g, lowCyl(0.12, 0.15, 0.4, 6), yellow, 0, 0.36, 0.5, { rx: -0.25 });
  part(g, blob(0.19, 1), yellow, 0, 0.62, 0.58);
  part(g, geo.box(0.16, 0.06, 0.16), M.plastic(C.marigold), 0, 0.58, 0.79);
  for (const s of [-1, 1]) part(g, geo.box(0.04, 0.05, 0.02), M.plastic(C.cable), s * 0.08, 0.68, 0.74);
  part(g, lowCyl(0.01, 0.12, 0.22, 4), yellow, 0, 0.24, -0.6, { rx: -1.0 });
  return g;
}

/** The seat on the duck's ring, above the water: she sinks into it a little (see `Player.sit`). */
export const DUCK_SEAT = 0.22;
