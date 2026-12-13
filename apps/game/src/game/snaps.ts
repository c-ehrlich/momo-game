import * as THREE from "three";
import type { Physics } from "../engine/physics";
import type { MsgKey } from "../i18n";
import type { GameCtx } from "./context";
import type { WorldId } from "./worlds/types";

/**
 * Photo wishes: in each world there are a few things she wants a picture of. Builders mark them
 * (`subject`, `subjectOn`) with a sphere around each one; when the shutter goes, `inPicture` checks
 * which of this world's wishes are in the frame, big enough and not hidden, and those get ticked.
 *
 * Places count for the world they're in: Jiji is on Konan's list, and he's in the field at home.
 * The save remembers `${world}.${id}` (`snapKey`).
 */

/** One wish on a world's list. `id` is shared by every subject of that kind (any cat will do). */
export interface SnapDef {
  id: string;
  icon: string;
  name: MsgKey;
}

const AIRPORT: SnapDef[] = [
  { id: "plane", icon: "✈️", name: "snap.plane" },
  { id: "tower", icon: "🗼", name: "snap.tower" },
  { id: "carousel", icon: "🧳", name: "snap.carousel" },
];

export const SNAPS = {
  japan: [
    { id: "cat", icon: "🐱", name: "snap.cat" },
    { id: "train", icon: "🚃", name: "snap.train" },
    { id: "vending", icon: "🥤", name: "snap.vending" },
    { id: "shrine", icon: "⛩️", name: "snap.shrine" },
    { id: "scarecrow", icon: "🌾", name: "snap.scarecrow" },
    { id: "jiji", icon: "👴", name: "snap.jiji" },
  ],
  bangkok: [
    { id: "skytrain", icon: "🚝", name: "snap.skytrain" },
    { id: "tuktuk", icon: "🛺", name: "snap.tuktuk" },
    { id: "bus", icon: "🚌", name: "snap.bus" },
    { id: "boat", icon: "🛶", name: "snap.boat" },
    { id: "cat", icon: "🐱", name: "snap.cat" },
  ],
  vienna: [
    { id: "wheel", icon: "🎡", name: "snap.wheel" },
    { id: "tram", icon: "🚋", name: "snap.tram" },
    { id: "horse", icon: "🐴", name: "snap.horse" },
    { id: "church", icon: "⛪", name: "snap.church" },
    { id: "cat", icon: "🐱", name: "snap.cat" },
  ],
  kix: AIRPORT,
  bkk: AIRPORT,
  vie: AIRPORT,
} satisfies Record<WorldId, SnapDef[]>;

export const snapKey = (world: WorldId, id: string) => `${world}.${id}`;

/** Something worth a photo: a sphere that follows it. `pos` returns null while it's hidden or away. */
export interface Subject {
  id: string;
  pos(): THREE.Vector3 | null;
  r: number;
  /** The thing itself, for things that move (`subjectOn`): its picture in the notebook is made from it. */
  obj?: THREE.Object3D;
  /** For the notebook picture of a static thing: the yaw it's seen from (0 = from +Z). */
  view?: number;
}

/**
 * Something that stays put (buildings, statues). `at` is the middle of it. `view` is the yaw its
 * notebook picture is taken from (0 = from +Z); without one, it's seen from the world's spawn.
 */
export function subject(ctx: GameCtx, id: string, at: THREE.Vector3, r: number, view?: number) {
  ctx.subjects.push({ id, pos: () => at, r, view });
}

/**
 * Something that moves (critters, vehicles): the sphere follows `obj`, centered at `offset` in its
 * local space, and doesn't count while `obj` or one of its parents is hidden.
 */
export function subjectOn(ctx: GameCtx, id: string, obj: THREE.Object3D, r: number, offset = new THREE.Vector3()) {
  const p = new THREE.Vector3();
  ctx.subjects.push({
    id,
    r,
    obj,
    pos: () => {
      for (let o: THREE.Object3D | null = obj; o; o = o.parent) if (!o.visible) return null;
      obj.updateWorldMatrix(true, false);
      return obj.localToWorld(p.copy(offset));
    },
  });
}

/** The picture's edges in the camera's normalized device coordinates (-1..1, +y up). */
export type FrameRect = { x0: number; y0: number; x1: number; y1: number };

/**
 * A subject counts when its sphere is at least this tall in the picture (a fraction of the
 * picture's height). Kept low: a 7-year-old's photo of a cat is a cat somewhere in the picture.
 */
const MIN_SIZE = 0.1;
/** Points on each sphere that must be inside the frame and in plain view (of `SAMPLES`). */
const MIN_POINTS = 2;
/** Where on the sphere to look: the middle, then four points around it (as seen from the camera). */
const SAMPLES: [number, number][] = [
  [0, 0],
  [0.6, 0],
  [-0.6, 0],
  [0, 0.6],
  [0, -0.6],
];

const v = new THREE.Vector3();
const ndc = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3();
const dir = new THREE.Vector3();

/**
 * Which of `wanted` are in the picture `camera` takes inside `frame`, with a score for each (how
 * much of the picture it fills). One subject of a kind is enough. Occlusion is a ray to each sample
 * point through the static colliders (glass doesn't count, `Physics.window`); a hit inside the
 * subject's own sphere is the subject itself.
 */
export function inPicture(
  subjects: readonly Subject[],
  wanted: ReadonlySet<string>,
  camera: THREE.PerspectiveCamera,
  frame: FrameRect,
  physics: Physics,
): Map<string, number> {
  const found = new Map<string, number>();
  if (!wanted.size) return found;
  camera.updateMatrixWorld();
  right.setFromMatrixColumn(camera.matrixWorld, 0);
  up.setFromMatrixColumn(camera.matrixWorld, 1);
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
  const frameH = frame.y1 - frame.y0;
  for (const s of subjects) {
    if (!wanted.has(s.id)) continue;
    const c = s.pos();
    if (!c) continue;
    // In front of the lens, and big enough.
    const depth = -v.copy(c).applyMatrix4(camera.matrixWorldInverse).z;
    if (depth < camera.near) continue;
    // Its diameter in NDC (2 = the screen's height), over the picture's height.
    const size = (2 * s.r) / (depth * tanHalf) / frameH;
    if (size < MIN_SIZE) continue;
    let seen = 0;
    for (const [a, b] of SAMPLES) {
      v.copy(c)
        .addScaledVector(right, a * s.r)
        .addScaledVector(up, b * s.r);
      ndc.copy(v).project(camera);
      if (ndc.x < frame.x0 || ndc.x > frame.x1 || ndc.y < frame.y0 || ndc.y > frame.y1 || ndc.z > 1) continue;
      dir.subVectors(v, camera.position);
      const d = dir.length();
      dir.multiplyScalar(1 / d);
      const hit = physics.castSight(camera.position, dir, d);
      if (hit === null || hit > d - s.r) seen++;
    }
    if (seen < MIN_POINTS) continue;
    const score = Math.min(size, 1) * (seen / SAMPLES.length);
    found.set(s.id, Math.max(found.get(s.id) ?? 0, score));
  }
  return found;
}

/**
 * Copies of the static things on this world's list, taken before `bakeStatic` merges them away:
 * every mesh whose bounds are centered in the column through the subject's sphere (and aren't much
 * wider than it), cloned in world space. A column rather than the sphere, so a tower's sphere
 * around its middle still catches its foot and its top. Ground, roads and level-wide instanced
 * meshes are too wide to count. The first subject of each kind is the one pictured.
 */
export function captureStatic(root: THREE.Object3D, subjects: readonly Subject[], wanted: ReadonlySet<string>) {
  const out = new Map<string, { model: THREE.Group; view?: number }>();
  if (!subjects.some((s) => !s.obj && wanted.has(s.id))) return out;
  root.updateMatrixWorld(true);
  const meshes: { mesh: THREE.Mesh; box: THREE.Box3 }[] = [];
  // Hidden things (a roof that only shows in camera mode) stay out of the pictures.
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.foliage) return;
    meshes.push({ mesh: m, box: new THREE.Box3().setFromObject(m) });
  });
  const c = new THREE.Vector3();
  const size = new THREE.Vector3();
  for (const s of subjects) {
    if (s.obj || out.has(s.id) || !wanted.has(s.id)) continue;
    const at = s.pos();
    if (!at) continue;
    const g = new THREE.Group();
    for (const { mesh, box } of meshes) {
      box.getCenter(c);
      box.getSize(size);
      if (Math.hypot(c.x - at.x, c.z - at.z) > s.r * 1.15 || Math.max(size.x, size.z) > s.r * 2.4) continue;
      const k = mesh.clone(false);
      mesh.matrixWorld.decompose(k.position, k.quaternion, k.scale);
      g.add(k);
    }
    if (g.children.length) out.set(s.id, { model: g, view: s.view });
  }
  return out;
}
