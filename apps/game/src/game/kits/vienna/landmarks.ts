import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, grime, part } from "../../../engine/kit";
import { C, M } from "./palette";
import { Repeats, boxC, collide, frontProfile, frontWithHoles, lowCyl, pointedArchPts, ring } from "./shapes";
import { TILE_REPEAT, zigzagMat } from "./textures";

/**
 * Backdrop landmarks of the Vienna kit: seen from the block, beyond its edge, so they are big,
 * read by silhouette and color, and carry little detail. Each faces +z.
 */

// --- Gothic tracery -------------------------------------------------------------------------------

/**
 * A Gothic window (`w` wide, its arch springing at `spring`): a stone frame, dark glass, a central
 * mullion, two pointed lancet heads and a round rose with a trefoil in the arch, into `g` with its
 * bottom middle at (x, y, z), front facing +z. `detail: false` keeps only frame, glass, mullion
 * and rose (for far-off walls of them).
 */
export function gothicWindow(g: THREE.Group, w: number, spring: number, x = 0, y = 0, z = 0, detail = true) {
  const stone = M.gothic();
  const t = w * 0.09;
  const outer = pointedArchPts(w + 2 * t, spring, 5);
  const inner = pointedArchPts(w, spring, 5);
  part(g, frontWithHoles(outer, [inner], 0.36), stone, x, y, z + 0.18);
  part(g, frontProfile(inner, 0.06), M.stained(), x, y, z + 0.03, { shadow: false });
  part(g, geo.box(t * 0.8, spring + w * 0.18, 0.24), stone, x, y + (spring + w * 0.18) / 2, z + 0.14);
  const lw = w / 2 - t * 0.4;
  for (const s of detail ? [-1, 1] : []) {
    const lancet = pointedArchPts(lw, 0, 3);
    const lin = pointedArchPts(lw - t * 1.2, 0, 3);
    part(
      g,
      frontWithHoles(lancet, [lin.map(([a, b]) => [a, b + t * 0.4] as [number, number])], 0.2),
      stone,
      x + (s * w) / 4,
      y + spring - lw * 0.2,
      z + 0.14,
    );
  }
  const apex = spring + w * Math.sin(Math.PI / 3);
  const rr = w * 0.2;
  const cy = y + spring + (apex - spring) * 0.52;
  part(g, ring(rr, t * 0.35, detail ? 12 : 8), stone, x, cy, z + 0.14);
  for (let k = 0; k < (detail ? 3 : 0); k++) {
    const a = Math.PI / 2 + (k * Math.PI * 2) / 3;
    part(g, ring(rr * 0.42, t * 0.22, 8), stone, x + Math.cos(a) * rr * 0.45, cy + Math.sin(a) * rr * 0.45, z + 0.14);
  }
}

/** A Gothic pinnacle: a square shaft and a steep four-sided spire with a knob (`h` tall). */
function pinnacle(g: THREE.Group, x: number, y: number, z: number, h: number, w: number) {
  const stone = M.gothic();
  part(g, geo.box(w, h * 0.45, w), stone, x, y + h * 0.225, z);
  part(g, geo.cone(w * 0.75, h * 0.55, 4), stone, x, y + h * 0.45 + h * 0.275, z, { ry: Math.PI / 4 });
  part(g, geo.box(w * 0.2, w * 0.5, w * 0.2), stone, x, y + h + w * 0.2, z);
}

/**
 * A cropped fragment of the cathedral's Gothic tracery (item 2): a stretch of weathered stone wall
 * with one tall window, a steep wimperg gable with crockets over it, and a pinnacle at each side.
 * 5.6 m wide, 12 m tall.
 */
export function gothicTracery() {
  const g = new THREE.Group();
  const stone = M.gothic();
  const W = 5.6;
  part(g, geo.box(W, 9.0, 1.2), stone, 0, 4.5, -0.6);
  part(g, geo.box(W + 0.2, 0.6, 1.4), M.stone(C.stoneDark), 0, 0.3, -0.5);
  gothicWindow(g, 2.8, 5.2, 0, 0.6, 0);
  // Wimperg: a triangle frame with a smaller triangle hole, crockets up both edges, a finial.
  const base = 7.0;
  const tri: [number, number][] = [
    [-1.9, 0],
    [1.9, 0],
    [0, 3.4],
  ];
  const hole: [number, number][] = [
    [-1.3, 0.35],
    [1.3, 0.35],
    [0, 2.65],
  ];
  part(g, frontWithHoles(tri, [hole], 0.3), stone, 0, base, 0.35);
  for (let k = 1; k <= 4; k++)
    for (const s of [-1, 1]) {
      const t = k / 5;
      part(g, geo.cone(0.14, 0.32, 4), stone, s * 1.9 * (1 - t), base + 3.4 * t + 0.12, 0.35, { rz: -s * 0.9 });
    }
  part(g, geo.box(0.14, 0.8, 0.14), stone, 0, base + 3.7, 0.35);
  part(g, geo.box(0.6, 0.14, 0.14), stone, 0, base + 3.8, 0.35);
  for (const s of [-1, 1]) {
    part(g, geo.box(0.7, 9.2, 0.9), stone, s * (W / 2 - 0.35), 4.6, 0.1);
    pinnacle(g, s * (W / 2 - 0.35), 9.2, 0.1, 3.2, 0.5);
  }
  collide(g, boxC(-W / 2, 0, -1.2, W / 2, 9.2, 0.6));
  return g;
}

// --- Stephansdom ----------------------------------------------------------------------------------

/**
 * The cathedral's steep roof as a backdrop (item 1): a long nave of pale stone with buttresses,
 * pinnacles and Gothic windows, under a ~60° roof covered in the green, yellow, white and dark
 * zigzag tiles (one texture), and (`spire`) the tall south tower beside it. The long side faces +z.
 * Nave 40 × 24 m, ridge at 32 m, spire 74 m. Origin at the middle of the front wall's foot.
 */
export function stephansdom(o: { spire?: boolean } = {}) {
  const g = new THREE.Group();
  const stone = M.gothic();
  const L = 40;
  const W = 24;
  const WALL = 12;
  const RISE = 20;
  part(g, geo.box(L, WALL, W), stone, 0, WALL / 2, -W / 2);
  part(g, geo.box(L + 0.6, 0.7, W + 0.6), M.stone(C.stoneDark), 0, WALL + 0.1, -W / 2);
  // Roof: two textured slopes (UVs in meters / TILE_REPEAT) and stone gable ends.
  const over = 0.6;
  const run = Math.hypot(W / 2 + over, RISE);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const side of [1, -1]) {
    const zEave = side > 0 ? over : -W - over;
    const zRidge = -W / 2;
    const i = pos.length / 3;
    const x0 = -L / 2 - over;
    const x1 = L / 2 + over;
    pos.push(x0, WALL, zEave, x1, WALL, zEave, x1, WALL + RISE, zRidge, x0, WALL + RISE, zRidge);
    const u0 = x0 / TILE_REPEAT;
    const u1 = x1 / TILE_REPEAT;
    const v = run / TILE_REPEAT;
    uv.push(u0, 0, u1, 0, u1, v, u0, v);
    if (side > 0) idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    else idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  const roof = new THREE.BufferGeometry();
  roof.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  roof.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  roof.setIndex(idx);
  roof.computeVertexNormals();
  part(g, roof, zigzagMat(), 0, 0, 0);
  const gable = frontProfile(
    [
      [-W / 2, 0],
      [W / 2, 0],
      [0, RISE - 0.4],
    ],
    0.6,
  );
  for (const s of [-1, 1]) part(g, gable, stone, s * (L / 2 - 0.3), WALL, -W / 2, { ry: Math.PI / 2 });
  // Front wall: buttresses with pinnacles, a window between each pair, a parapet line.
  for (let i = 0; i <= 6; i++) {
    const x = -L / 2 + 1 + (i * (L - 2)) / 6;
    part(g, geo.box(1.3, WALL - 1, 1.8), stone, x, (WALL - 1) / 2, 0.9);
    pinnacle(g, x, WALL - 1, 0.9, 4.0, 0.7);
    if (i < 6) gothicWindow(g, 2.8, 5.0, x + (L - 2) / 12, 2.2, 0, false);
  }
  if (o.spire ?? true) {
    const tx = L / 2 + 5;
    const tz = -6;
    part(g, geo.box(9, 24, 9), stone, tx, 12, tz);
    for (const [dx, dz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      pinnacle(g, tx + dx * 4, 24, tz + dz * 4, 5, 1.0);
    part(g, geo.box(7, 14, 7), stone, tx, 24 + 7, tz);
    gothicWindow(g, 2.2, 6.0, tx, 25.5, tz + 3.5, false);
    gothicWindow(g, 2.2, 7.0, tx, 3.0, tz + 4.5, false);
    for (const [dx, dz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      pinnacle(g, tx + dx * 3.1, 38, tz + dz * 3.1, 4, 0.8);
    part(g, lowCyl(2.8, 3.3, 10, 8), stone, tx, 38 + 5, tz, { ry: Math.PI / 8 });
    part(g, geo.cone(2.9, 26, 8), stone, tx, 48 + 13, tz, { ry: Math.PI / 8 });
    part(g, geo.box(0.3, 2.2, 0.3), M.gold(), tx, 74 + 1.1, tz);
    part(g, geo.box(1.1, 0.25, 0.25), M.gold(), tx, 74 + 1.5, tz);
    collide(g, boxC(tx - 4.5, 0, tz - 4.5, tx + 4.5, 24, tz + 4.5));
  }
  collide(g, boxC(-L / 2, 0, -W, L / 2, WALL, 1.8));
  return g;
}

// --- Riesenrad ------------------------------------------------------------------------------------

const Y = new THREE.Vector3(0, 1, 0);
/** Matrix for a unit beam (a 1 m tall open square tube) from `a` to `b`, `t` thick. */
function beam(a: THREE.Vector3, b: THREE.Vector3, t: number) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize());
  return new THREE.Matrix4().compose(
    new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5),
    q,
    new THREE.Vector3(t, len, t),
  );
}

function colored(geom: THREE.BufferGeometry, color: string) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  g.deleteAttribute("uv");
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const cols = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(cols, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return g;
}

let cabinBody: THREE.BufferGeometry | null = null;
let cabinMat: THREE.MeshStandardMaterial | null = null;

/**
 * The Riesenrad (item 24) as a backdrop: a wheel of `d` meters (default 40) with a trussed rim and
 * spokes in two planes, enclosed red cabins that hang level as it turns, two A-frame legs and a
 * boarding platform. Origin at the middle of the platform's foot; the wheel faces +z.
 *
 * It turns slowly on its own once animated: call `userData.update(t)` every frame with the session
 * time in seconds (a level adds `(dt, t) => wheel.userData.update(t)` to `ctx.updaters`). The
 * spinning part is `userData.dynamic`, so static baking leaves it alone.
 */
export function riesenrad(o: { d?: number; cabins?: number; period?: number } = {}) {
  const g = new THREE.Group();
  const R = (o.d ?? 40) / 2;
  const N = 24;
  const cabins = o.cabins ?? 15;
  const period = o.period ?? 120;
  const hubY = R + 4.5;
  const half = 1.9;
  const steel = () => grime(M.paint(C.wheelGrey), 0.6);
  const tube = () => lowCyl(0.5, 0.5, 1, 4, true);

  const spin = new THREE.Group();
  spin.position.set(0, hubY, 0);
  spin.userData.dynamic = true;
  g.add(spin);
  const wheel = new Repeats();
  const inner = R - 1.6;
  const at = (r: number, a: number, z: number) => new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
  for (const z of [-half, half])
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2;
      const a1 = ((i + 1) / N) * Math.PI * 2;
      wheel.add("beam", tube, steel, beam(at(R, a0, z), at(R, a1, z), 0.28));
      wheel.add("beam", tube, steel, beam(at(inner, a0, z), at(inner, a1, z), 0.2));
      wheel.add("beam", tube, steel, beam(at(inner, a0, z), at(R, a1, z), 0.12));
      wheel.add("beam", tube, steel, beam(at(0.6, a0, z * 0.6), at(inner, a0 + (i % 2 ? 0.08 : -0.08), z), 0.1));
    }
  for (let i = 0; i < N; i += 2) {
    const a = (i / N) * Math.PI * 2;
    wheel.add("beam", tube, steel, beam(at(R, a, -half), at(R, a, half), 0.16));
  }
  wheel.flush(spin);
  part(spin, lowCyl(0.9, 0.9, 2 * half + 0.6, 8), M.paint(C.wheelGrey), 0, 0, 0, { rx: Math.PI / 2 });

  // Two A-frames (front and back), a cross beam, the platform.
  const legs = new Repeats();
  for (const z of [-half - 0.8, half + 0.8]) {
    const top = new THREE.Vector3(0, hubY, z * 0.9);
    for (const x of [-R * 0.55, R * 0.55])
      legs.add("leg", tube, steel, beam(new THREE.Vector3(x, 0.5, z * 1.6), top, 0.7));
    legs.add(
      "leg",
      tube,
      steel,
      beam(new THREE.Vector3(-R * 0.3, hubY * 0.45, z * 1.3), new THREE.Vector3(R * 0.3, hubY * 0.45, z * 1.3), 0.4),
    );
  }
  legs.flush(g);
  part(g, geo.box(9, 1.4, 6), M.stone(), 0, 0.7, 0);
  // Ticket hall beside the platform, clear of the cabins.
  part(g, geo.box(5, 3.2, 4), M.wall(C.cream), 7.5, 1.6, 0);
  part(g, geo.box(5.6, 0.3, 4.6), M.paint(C.cabinRed), 7.5, 3.35, 0);
  collide(
    g,
    boxC(-4.5, 0, -3, 4.5, 1.4, 3),
    boxC(5, 0, -2, 10, 3.2, 2),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => ({
        kind: "cyl" as const,
        x: sx * R * 0.55,
        y: 2,
        z: sz * (half + 0.8) * 1.6,
        hh: 2,
        r: 0.5,
      })),
    ),
  );

  // Cabins: red bodies with a cream band and grey roof (one vertex-colored mesh), lit windows.
  if (!cabinBody) {
    cabinBody = mergeGeometries([
      colored(new THREE.BoxGeometry(2.4, 1.15, 3.0).translate(0, -0.55, 0), C.cabinRed),
      colored(new THREE.BoxGeometry(2.46, 0.14, 3.06).translate(0, 0.72, 0), C.tramCream),
      colored(new THREE.BoxGeometry(2.0, 0.14, 2.6).translate(0, 0.02, 0), C.tramCream),
      colored(new THREE.BoxGeometry(2.7, 0.18, 3.3).translate(0, 0.88, 0), C.wheelGrey),
      colored(new THREE.BoxGeometry(0.12, 0.7, 0.12).translate(0, 1.3, 0), C.wheelGrey),
    ]);
    cabinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
    grime(cabinMat, 0.4);
  }
  const body = new THREE.InstancedMesh(cabinBody, cabinMat!, cabins);
  const glass = new THREE.InstancedMesh(new THREE.BoxGeometry(2.42, 0.6, 3.02), M.litGlass(), cabins);
  for (const m of [body, glass]) {
    m.castShadow = true;
    m.frustumCulled = false;
    g.add(m);
  }
  const mtx = new THREE.Matrix4();
  const update = (t: number) => {
    const turn = (-t / period) * Math.PI * 2;
    spin.rotation.z = turn;
    for (let i = 0; i < cabins; i++) {
      const a = turn + (i / cabins) * Math.PI * 2;
      const x = Math.cos(a) * R;
      const y = hubY + Math.sin(a) * R - 1.75;
      body.setMatrixAt(i, mtx.makeTranslation(x, y, 0));
      glass.setMatrixAt(i, mtx.makeTranslation(x, y + 0.36, 0));
    }
    body.instanceMatrix.needsUpdate = true;
    glass.instanceMatrix.needsUpdate = true;
  };
  update(0);
  g.userData.update = update;
  g.userData.spin = spin;
  return g;
}

/** The time-driven pieces' update, if any (`riesenrad`). */
export function updaterOf(g: THREE.Object3D): ((t: number) => void) | undefined {
  return g.userData.update as ((t: number) => void) | undefined;
}
