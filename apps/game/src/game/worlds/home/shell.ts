import * as THREE from "three";
import { geo, glows, mat, mergeChildren, part, group } from "../../../engine/kit";
import type { GameCtx, Rect } from "../../context";
import { Cutaway } from "../../cutaway";
import { PhotoRoof } from "../../photoRoof";
import { roof as tiledRoof } from "../../japan";
import { packProp, canvasTexture, floorPlane } from "./bits";

/**
 * The house itself: raised floors (tatami, wood, tile), the stone doma at the entrance, walls that
 * fade away in front of the camera, shoji to the veranda (engawa) and the front door.
 *
 * Plan (meters, +x east, +z south toward the garden; the house is bigger inside than outside):
 *
 *   z=-5   ┌──────────┬────────┬────┬────────┐
 *          │ kitchen  │ bath   │clo-│bedroom │
 *          │          │        │set │        │
 *          │          │        ├────┤        │
 *          │          │        │WC  │        │
 *   z=-0.5 ├──┤  ├──┤ ├──┤  ├──┼┤ ├┼─┤  ├───┤
 *          │ genkan ║ │ living room (kotatsu, TV)      │
 *   z=1.9  │~~doma~~  │                                │
 *   z=3.5  └──door────┴ shoji ── open ── open ── shoji ┘
 *                     │ engawa (veranda)               │
 *   z=4.6             └────────────────────────────────┘
 *                       garden, koi pond, gate → z=11.5
 */

/** Height of the raised floor. The doma and the garden are at 0. (Below the 0.4 m she steps up.) */
export const FLOOR = 0.36;
export const WALL_H = 2.4;
/** Top of door openings above the floor. */
export const DOOR_H = 1.85;
const T = 0.12;
const TOP = FLOOR + WALL_H;
/** Walls keep this much (a low base with the skirting board) when they fade, so rooms keep their outline. */
const BASE = FLOOR + 0.22;
/** Posts are square and stand proud of the plaster on every side, also where walls meet. */
const POST = T + 0.05;
const POST_TOP = TOP + 0.015;

export const HOUSE: Rect = { x0: -7, x1: 7, z0: -5, z1: 3.5 };
const ZM = -0.5;
export const KITCHEN: Rect = { x0: -7, x1: -2, z0: -5, z1: ZM };
export const BATH: Rect = { x0: -2, x1: 1.6, z0: -5, z1: ZM };
export const TOILET: Rect = { x0: 1.6, x1: 2.9, z0: -2.8, z1: ZM };
export const CLOSET: Rect = { x0: 1.6, x1: 2.9, z0: -5, z1: -2.8 };
export const BEDROOM: Rect = { x0: 2.9, x1: 7, z0: -5, z1: ZM };
export const GENKAN: Rect = { x0: -7, x1: -3.5, z0: ZM, z1: 3.5 };
/** The genkan's raised hall ends here; south of it is the stone doma, where shoes stay. */
export const DOMA_Z = 1.9;
export const DOMA: Rect = { x0: -7, x1: -3.5, z0: DOMA_Z, z1: 3.5 };
export const LIVING: Rect = { x0: -3.5, x1: 7, z0: ZM, z1: 3.5 };
export const ENGAWA: Rect = { x0: -3.5, x1: 7, z0: 3.5, z1: 4.6 };
/** Front door, in the genkan's south wall. */
export const DOOR_X = -5.25;

const PLASTER = "#f1e6d0";
const WOOD = "#8a5a3c";
const DARK = "#5e3d2a";

export const inRect = (r: Rect, x: number, z: number) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;

/** What the rooms get from the shell. */
export interface Shell {
  /**
   * Hang something (built in world coordinates, not yet added anywhere) on the nearest wall, so
   * it fades away together with that wall: windows, clocks, scrolls, drawings.
   */
  mount(obj: THREE.Object3D, maxDist?: number): void;
}

type WallRec = { g: THREE.Group; ax: number; az: number; bx: number; bz: number };

export function buildShell(ctx: GameCtx) {
  floors(ctx);
  const cut = new Cutaway(ctx);
  const walls: WallRec[] = [];
  const reg = (w: WallRec | undefined) => w && walls.push(w);
  // Outside walls.
  reg(wall(ctx, cut, "x", -5, -7, -2));
  reg(wall(ctx, cut, "x", -5, -2, 1.6));
  reg(wall(ctx, cut, "x", -5, 1.6, 7));
  reg(wall(ctx, cut, "z", -7, -5, ZM));
  reg(wall(ctx, cut, "z", -7, ZM, 3.5));
  reg(wall(ctx, cut, "z", 7, -5, ZM));
  reg(wall(ctx, cut, "z", 7, ZM, 3.5));
  reg(wall(ctx, cut, "x", 3.5, -7, -3.5, [[DOOR_X - 0.75, DOOR_X + 0.75]], { door: true }));
  // Between the back rooms and the front rooms.
  reg(wall(ctx, cut, "x", ZM, -7, -3.5, [[-6.0, -4.8]]));
  reg(wall(ctx, cut, "x", ZM, -3.5, -2, [[-3.3, -2.2]]));
  reg(wall(ctx, cut, "x", ZM, -2, 1.6, [[-0.8, 0.4]]));
  reg(wall(ctx, cut, "x", ZM, 1.6, 2.9, [[1.8, 2.7]]));
  reg(wall(ctx, cut, "x", ZM, 2.9, 7, [[4.2, 5.6]], { fusuma: [5.6, 7] }));
  // Back rooms.
  reg(wall(ctx, cut, "z", -2, -5, ZM));
  reg(wall(ctx, cut, "z", 1.6, -5, ZM));
  reg(wall(ctx, cut, "z", 2.9, -5, ZM, [[-4.85, -2.95]])); // the closet opens into the bedroom
  reg(wall(ctx, cut, "x", -2.8, 1.6, 2.9));
  // Genkan | living room.
  reg(wall(ctx, cut, "z", -3.5, ZM, 3.5, [[0.0, 1.4]]));
  reg(shoji(ctx, cut));
  // All the walls' shadow casters as one mesh.
  const casters: THREE.Object3D[] = [];
  ctx.scene.traverse((o) => {
    if ((o as THREE.Mesh).material === SHADOW) casters.push(o);
  });
  const shadows = group(ctx.scene, 0, 0, 0);
  for (const c of casters) shadows.attach(c);
  mergeChildren(shadows);
  const shell: Shell = {
    mount(obj, maxDist = 0.35) {
      if (!obj.userData.dynamic) packProp(obj);
      obj.updateMatrixWorld(true);
      const p = new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld);
      let best: WallRec | null = null;
      let bestD = maxDist;
      for (const w of walls) {
        const d = segDist(p.x, p.z, w);
        if (d < bestD) {
          bestD = d;
          best = w;
        }
      }
      if (best) {
        best.g.attach(obj);
        cut.touch(best.g);
      } else {
        console.warn("home: no wall near", p);
        ctx.scene.add(obj);
      }
    },
  };
  genkanDoor(ctx, shell);
  return { ...shell, fixedRoots: [...walls.map((w) => w.g), roof(ctx).obj] };
}

/**
 * The roof: a tiled hip roof with deep eaves over the engawa, and a board ceiling with battens
 * (竿縁天井) over the rooms. Only in camera mode (`PhotoRoof`): the follow camera looks in from above.
 */
function roof(ctx: GameCtx) {
  const g = group(ctx.scene);
  const EAVE = 0.5;
  const x0 = HOUSE.x0 - EAVE;
  const x1 = HOUSE.x1 + EAVE;
  const z0 = HOUSE.z0 - EAVE;
  const z1 = ENGAWA.z1 + EAVE;
  const w = x1 - x0;
  const d = z1 - z0;
  const inner = group(g, (x0 + x1) / 2, 0, (z0 + z1) / 2);
  // The fascia's underside (0.13 below the roof's base) sits just above the ceiling.
  tiledRoof(inner, w, d, 2.3, TOP + 0.135);
  // One board over everything: the ceiling inside, the soffit under the eaves outside.
  part(g, geo.box(w - 0.02, 0.02, d - 0.02), mat("#d9bf98", { rough: 0.8 }), (x0 + x1) / 2, TOP - 0.008, (z0 + z1) / 2);
  // Battens across the rooms, and a rim beam where the ceiling meets the walls.
  const batten = mat(WOOD, { rough: 0.7 });
  const hd = HOUSE.z1 - HOUSE.z0;
  const cz = (HOUSE.z0 + HOUSE.z1) / 2;
  for (let x = HOUSE.x0 + 0.45; x < HOUSE.x1 - 0.2; x += 0.45)
    part(g, geo.box(0.035, 0.035, hd), batten, x, TOP - 0.036, cz);
  return new PhotoRoof(ctx, g, TOP);
}

function segDist(px: number, pz: number, w: WallRec) {
  const dx = w.bx - w.ax;
  const dz = w.bz - w.az;
  const t = Math.max(0, Math.min(1, ((px - w.ax) * dx + (pz - w.az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - (w.ax + dx * t), pz - (w.az + dz * t));
}

/** Floors: one raised slab with a surface per room, the doma, the engawa. */
function floors(ctx: GameCtx) {
  const s = ctx.scene;
  // The raised slab (and its colliders): everything but the doma, plus the engawa.
  const base = mat(DARK);
  part(s, geo.box(14, FLOOR, DOMA_Z + 5), base, 0, FLOOR / 2, (DOMA_Z - 5) / 2, { shadow: false });
  part(s, geo.box(10.5, FLOOR, 4.6 - DOMA_Z), base, 1.75, FLOOR / 2, (4.6 + DOMA_Z) / 2, { shadow: false });
  ctx.physics.box(0, FLOOR / 2, (DOMA_Z - 5) / 2, 7, FLOOR / 2, (DOMA_Z + 5) / 2);
  ctx.physics.box(1.75, FLOOR / 2, (4.6 + DOMA_Z) / 2, 5.25, FLOOR / 2, (4.6 - DOMA_Z) / 2);

  const tatami = new THREE.MeshStandardMaterial({ map: tatamiTexture(), roughness: 0.9 });
  const wood = new THREE.MeshStandardMaterial({ map: plankTexture(), roughness: 0.6 });
  const tile = new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: 0.35 });
  const y = FLOOR + 0.002;
  const surf = (r: Rect, m: THREE.Material, tw: number, td = tw) => {
    const mesh = new THREE.Mesh(floorPlane(r.x1 - r.x0, r.z1 - r.z0, tw, td), m);
    mesh.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
    mesh.receiveShadow = true;
    s.add(mesh);
  };
  surf(LIVING, tatami, 1.8);
  surf(BEDROOM, tatami, 1.8);
  surf(KITCHEN, wood, 1);
  surf({ x0: GENKAN.x0, x1: GENKAN.x1, z0: GENKAN.z0, z1: DOMA_Z }, wood, 1);
  surf(ENGAWA, wood, 1);
  surf(TOILET, wood, 1);
  surf(CLOSET, wood, 1);
  surf(BATH, tile, 0.6);
  // Doma: speckled stone, and the polished step up (上がり框).
  const doma = new THREE.MeshStandardMaterial({ map: domaTexture(), roughness: 0.8 });
  const dm = new THREE.Mesh(floorPlane(DOMA.x1 - DOMA.x0, DOMA.z1 - DOMA.z0, 1), doma);
  dm.position.set((DOMA.x0 + DOMA.x1) / 2, 0.006, (DOMA.z0 + DOMA.z1) / 2);
  dm.receiveShadow = true;
  s.add(dm);
  part(s, geo.box(3.5, FLOOR + 0.01, 0.16), mat("#a0673f", { rough: 0.35 }), -5.25, FLOOR / 2, DOMA_Z + 0.07);
  // Engawa edge beam.
  // Its top sits a hair under the floor so the two never share a plane.
  part(s, geo.box(10.48, 0.1, 0.12), mat("#a0673f", { rough: 0.4 }), 1.75, FLOOR - 0.051, 4.6, { shadow: false });
  // Footings under the engawa.
  for (let x = -3.3; x < 7; x += 1.75)
    part(s, geo.box(0.22, FLOOR, 0.22), mat("#b7afa2"), x, FLOOR / 2 - 0.02, 4.45, { shadow: false });
}

/** Casts a wall's shadow whether the wall is faded or not, so the light in a room never changes. Draws nothing. */
const SHADOW = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/**
 * A straight wall along x (at z = `at`, from `a` to `b`) or along z (at x = `at`). `holes` are
 * doorways [from, to] along the wall; above each is a lintel. The low base stays; everything above
 * it is one piece that fades when it is in the camera's way (`Cutaway`).
 */
function wall(
  ctx: GameCtx,
  cut: Cutaway,
  axis: "x" | "z",
  at: number,
  a: number,
  b: number,
  holes: [number, number][] = [],
  o: { door?: boolean; fusuma?: [number, number] } = {},
) {
  const L = b - a;
  // Local frame: the wall runs along +x from its start; rotated for walls along z.
  const frame = () => (axis === "x" ? group(ctx.scene, a, 0, at) : group(ctx.scene, at, 0, a, -Math.PI / 2));
  const base = frame();
  const g = frame();
  const plaster = mat(PLASTER, { rough: 0.95 });
  const wood = mat(WOOD, { rough: 0.7 });
  const toWorld = (s: number, hx: number, y: number, hy: number) => {
    // Collider for a piece from s - hx to s + hx along the wall.
    if (axis === "x") ctx.physics.box(a + s, y, at, hx, hy, T / 2);
    else ctx.physics.box(at, y, a + s, T / 2, hy, hx);
  };
  const solid: [number, number][] = [];
  let s0 = 0;
  for (const [h0, h1] of holes) {
    solid.push([s0, h0 - a]);
    s0 = h1 - a;
  }
  solid.push([s0, L]);
  for (const [p, q] of solid) {
    const len = q - p;
    if (len < 0.01) continue;
    const mid = p + len / 2;
    part(base, geo.box(len, BASE, T), plaster, mid, BASE / 2, 0);
    part(base, geo.box(len, 0.1, T + 0.02), wood, mid, FLOOR + 0.05, 0, { shadow: false });
    part(g, geo.box(len, TOP - BASE, T), plaster, mid, (TOP + BASE) / 2, 0, { shadow: false });
    part(base, geo.box(len, TOP - BASE, T), SHADOW, mid, (TOP + BASE) / 2, 0);
    // The nageshi beam at door height, on both faces.
    part(g, geo.box(len, 0.08, T + 0.03), wood, mid, FLOOR + DOOR_H + 0.04, 0, { shadow: false });
    toWorld(mid, len / 2, TOP / 2, TOP / 2);
  }
  // Posts at every end and doorway side, and every couple of meters along long stretches.
  const posts = new Set<number>([0, L]);
  for (const [h0, h1] of holes) {
    posts.add(h0 - a);
    posts.add(h1 - a);
  }
  for (const [p, q] of solid) for (let s = p + 1.8; s < q - 0.6; s += 1.8) posts.add(s);
  for (const s of posts) post(base, g, s);
  // Lintels over the doorways (a door's lintel is lower: the door is built separately).
  for (const [h0, h1] of holes) {
    const len = h1 - h0;
    const bottom = o.door ? 2.05 : FLOOR + DOOR_H;
    const mid = (h0 + h1) / 2 - a;
    part(g, geo.box(len, TOP - bottom, T), plaster, mid, (TOP + bottom) / 2, 0, { shadow: false });
    part(base, geo.box(len, TOP - bottom, T), SHADOW, mid, (TOP + bottom) / 2, 0);
    part(g, geo.box(len, 0.08, T + 0.03), wood, mid, bottom + 0.04, 0, { shadow: false });
    toWorld(mid, len / 2, (TOP + bottom) / 2, (TOP - bottom) / 2);
  }
  // A fusuma slid open next to the bedroom doorway, on the living-room side.
  if (o.fusuma) {
    const [f0, f1] = o.fusuma;
    const w = Math.min(1.4, f1 - f0);
    fusumaPanel(g, f0 - a + w / 2, T / 2 + 0.03, w);
  }
  const [ax, az, bx, bz] = axis === "x" ? [a, at, b, at] : [at, a, at, b];
  cut.add(g, ax, az, bx, bz, TOP);
  return { g, ax, az, bx, bz };
}

/** A post at `s` along a wall: a stub on the wall's base and the rest on the part that fades. */
function post(base: THREE.Object3D, g: THREE.Object3D, s: number) {
  const wood = mat(WOOD, { rough: 0.7 });
  part(base, geo.box(POST, BASE + 0.015, POST), wood, s, (BASE + 0.015) / 2, 0, { shadow: false });
  part(g, geo.box(POST, POST_TOP - BASE, POST), wood, s, (POST_TOP + BASE) / 2, 0, { shadow: false });
}

/** Sliding paper-covered door with a painted wave and a round pull. Faces +z in `g`. */
export function fusumaPanel(g: THREE.Object3D, x: number, z: number, w: number) {
  const h = DOOR_H - 0.02;
  part(g, geo.box(w, h, 0.03), mat("#f4ecd8", { rough: 0.95 }), x, FLOOR + h / 2, z, { shadow: false });
  part(g, geo.box(w, 0.35, 0.035), mat("#a9c7d6", { rough: 0.95 }), x, FLOOR + 0.3, z, { shadow: false });
  part(g, geo.box(w, 0.12, 0.036), mat("#7fa6bd", { rough: 0.95 }), x, FLOOR + 0.18, z, { shadow: false });
  part(g, geo.cyl(0.045, 0.045, 0.02, 12), mat("#6b4a33", { rough: 0.4 }), x - w * 0.36, FLOOR + 0.95, z + 0.02, {
    rx: Math.PI / 2,
    shadow: false,
  });
  for (const s of [-1, 1])
    part(g, geo.box(0.04, h + 0.01, 0.04), mat(DARK), x + (s * w) / 2, FLOOR + (h + 0.01) / 2, z, { shadow: false });
}

/**
 * The living room's south side: six bays of shoji. Two are closed (paper and lattice); the rest
 * are slid open onto the engawa. A transom above.
 */
function shoji(ctx: GameCtx, cut: Cutaway) {
  const x0 = -3.5;
  const x1 = 7;
  const z = 3.5;
  const bays = 6;
  const bw = (x1 - x0) / bays;
  const open = new Set([1, 2, 3, 5]);
  const base = group(ctx.scene, x0, 0, z);
  const g = group(ctx.scene, x0, 0, z);
  const wood = mat(WOOD, { rough: 0.7 });
  const plaster = mat(PLASTER, { rough: 0.95 });
  const paper = glows(mat("#fbf6ea", { rough: 0.95, emissive: "#fff3dc", emissiveIntensity: 0.12 }), 0.8);
  const L = x1 - x0;
  // Transom and its beam; the sill stays when the rest fades.
  const bottom = FLOOR + DOOR_H;
  part(g, geo.box(L, TOP - bottom, T), plaster, L / 2, (TOP + bottom) / 2, 0, { shadow: false });
  part(base, geo.box(L, TOP - bottom, T), SHADOW, L / 2, (TOP + bottom) / 2, 0);
  part(g, geo.box(L, 0.1, T + 0.04), wood, L / 2, bottom + 0.05, 0, { shadow: false });
  part(base, geo.box(L, 0.06, T + 0.02), wood, L / 2, FLOOR + 0.03, 0, { shadow: false });
  ctx.physics.box((x0 + x1) / 2, (TOP + bottom) / 2, z, L / 2, (TOP - bottom) / 2, T / 2);
  for (let i = 0; i <= bays; i++) post(base, g, i * bw);
  for (let i = 0; i < bays; i++) {
    if (open.has(i)) continue;
    const cx = (i + 0.5) * bw;
    const w = bw - POST;
    const h = DOOR_H - 0.06;
    part(g, geo.box(w, h, 0.03), paper, cx, FLOOR + 0.03 + h / 2, 0, { shadow: false });
    // Kumiko lattice: 3 columns, 6 rows, plus a wooden kick panel at the bottom.
    for (let c = 1; c < 3; c++)
      part(g, geo.box(0.03, h, 0.05), wood, cx - w / 2 + (c * w) / 3, FLOOR + 0.03 + h / 2, 0, { shadow: false });
    for (let r = 0; r <= 6; r++)
      part(g, geo.box(w, 0.03, 0.05), wood, cx, FLOOR + 0.3 + (r * (h - 0.27)) / 6, 0, { shadow: false });
    part(g, geo.box(w, 0.27, 0.055), wood, cx, FLOOR + 0.165, 0, { shadow: false });
    ctx.physics.box(x0 + cx, FLOOR + h / 2, z, bw / 2, h / 2, 0.05);
  }
  cut.add(g, x0, z, x1, z, TOP);
  return { g, ax: x0, az: z, bx: x1, bz: z };
}

/**
 * The front door: two lattice sliding doors with frosted glass. They glide apart into the wall as
 * she walks up (from inside or from the garden) and close behind her, with a little rattle, so she
 * just walks through. Nothing blocks the doorway: she can't reach it without opening the doors.
 */
function genkanDoor(ctx: GameCtx, shell: Shell) {
  const g = new THREE.Group();
  g.position.set(DOOR_X, 0, 3.5);
  g.userData.dynamic = true;
  const wood = mat("#6b4a33", { rough: 0.6 });
  const glass = glows(mat("#e8f0f0", { rough: 0.2, emissive: "#fff6e0", emissiveIntensity: 0.15 }), 1);
  const leaves: THREE.Group[] = [];
  for (const [i, s] of [-1, 1].entries()) {
    const leaf = group(g, s * 0.37, 0, i === 0 ? -0.02 : 0.02);
    part(leaf, geo.box(0.72, 2.0, 0.04), wood, 0, 1.0, 0, { shadow: false });
    part(leaf, geo.box(0.6, 1.5, 0.05), glass, 0, 1.15, 0, { shadow: false });
    // The lattice stops just inside the glass, so their edges don't z-fight.
    for (let c = 1; c < 3; c++)
      part(leaf, geo.box(0.025, 1.49, 0.06), wood, -0.3 + c * 0.2, 1.15, 0, { shadow: false });
    for (let r = 1; r < 6; r++) part(leaf, geo.box(0.59, 0.025, 0.06), wood, 0, 0.4 + r * 0.25, 0, { shadow: false });
    leaves.push(leaf);
  }
  // Outside: a lamp over the door.
  part(
    g,
    geo.rbox(0.22, 0.22, 0.14, 0.05),
    glows(mat("#fff6e2", { emissive: "#ffd59a", emissiveIntensity: 0.6 }), 2.5),
    0,
    2.3,
    0.12,
  );
  shell.mount(g);
  // Open while she (or who's with her) is within reach of the doorway; each leaf slides most of the way into the wall.
  const SLIDE = 0.62;
  const REACH = 1.4;
  let open = 0;
  let opening = false;
  ctx.updaters.push((dt) => {
    const want = ctx.company.some((p) => Math.hypot(p.x - DOOR_X, (p.z - 3.5) * 1.2) < REACH);
    if (want !== opening) {
      opening = want;
      // Gara-gara: a wooden rattle along the rail.
      ctx.sfx.noise(0.3, { vol: 0.05, freq: want ? 700 : 600, q: 1.2, slideTo: want ? 450 : 380 });
      for (let k = 0; k < 3; k++)
        ctx.sfx.tone(want ? 210 : 190, 0.03, { vol: 0.02, type: "triangle", delay: k * 0.08 });
    }
    open = want ? Math.min(1, open + dt * 3.2) : Math.max(0, open - dt * 2.2);
    const e = open * open * (3 - 2 * open);
    leaves[0].position.x = -0.37 - e * SLIDE;
    leaves[1].position.x = 0.37 + e * SLIDE;
  });
  // Shoe-removal stone in front of the step.
  part(ctx.scene, geo.rbox(0.9, 0.16, 0.45, 0.05), mat("#9c968c"), -5.1, 0.08, DOMA_Z + 0.42);
}

// --- Floor textures -------------------------------------------------------------------------------

/** Two tatami mats side by side (one 1.8 m repeat), with dark cloth edges along their long sides. */
function tatamiTexture() {
  return canvasTexture(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = "#cfd39a";
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) {
        g.fillStyle = y % 6 === 0 ? "rgba(140,150,80,0.22)" : "rgba(255,255,220,0.18)";
        g.fillRect(0, y, w, 1.5);
      }
      // Cloth edges (heri) along the long sides, and faint joints at the short ends, staggered.
      g.fillStyle = "#4b6a52";
      for (const x of [0, w / 2 - 3, w / 2, w - 3]) g.fillRect(x, 0, 3, h);
      g.fillStyle = "rgba(90,90,50,0.45)";
      g.fillRect(0, 0, w / 2, 2);
      g.fillRect(w / 2, h / 2, w / 2, 2);
    },
    true,
  );
}

/** Wood flooring: planks 12.5 cm wide along x, with staggered joints. One repeat = 1 m. */
function plankTexture() {
  return canvasTexture(
    256,
    256,
    (g, w, h) => {
      const tones = ["#c8925e", "#bd8653", "#cf9a66", "#c48c58"];
      const rows = 8;
      for (let r = 0; r < rows; r++) {
        g.fillStyle = tones[r % tones.length];
        g.fillRect(0, (r * h) / rows, w, h / rows);
        g.fillStyle = "rgba(90,50,25,0.35)";
        g.fillRect(0, (r * h) / rows, w, 2);
        const jx = ((r * 0.37) % 1) * w;
        g.fillRect(jx, (r * h) / rows, 2, h / rows);
        g.fillStyle = "rgba(255,230,190,0.12)";
        for (let k = 0; k < 3; k++) g.fillRect(0, (r * h) / rows + 6 + k * 9, w, 1);
      }
    },
    true,
  );
}

/** Small square bathroom tiles. One repeat = 0.6 m (4×4 tiles). */
function tileTexture() {
  return canvasTexture(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = "#b9d6dc";
      g.fillRect(0, 0, w, h);
      const n = 4;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          g.fillStyle = (i + j) % 3 === 0 ? "#c9e2e6" : "#bfdbe0";
          g.fillRect((i * w) / n + 2, (j * h) / n + 2, w / n - 4, h / n - 4);
        }
    },
    true,
  );
}

/** Speckled stone (terrazzo) for the doma. One repeat = 1 m. */
function domaTexture() {
  return canvasTexture(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = "#a9a49b";
      g.fillRect(0, 0, w, h);
      let s = 7;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 260; i++) {
        g.fillStyle = ["#8e897f", "#c4beb3", "#7d786f", "#b5aea2"][i % 4];
        g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3);
      }
    },
    true,
  );
}
