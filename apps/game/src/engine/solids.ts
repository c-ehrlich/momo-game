import * as THREE from "three";
import { RAPIER, type Physics } from "./physics";

/**
 * Cheap colliders for models built from primitives. A builder describes a few boxes in its own
 * space with `solid()` (never a trimesh); the level that places the model turns them into Rapier
 * colliders with `addSolids()` (static) or `solidBody()` (moving), after setting its position and
 * rotation. Solids on nested groups (scooters in a stand, shophouses in a row) come along, each in
 * its own group's space.
 */
export interface Solid {
  /** Center, in the owning object's space. */
  x: number;
  y: number;
  z: number;
  /** Full size, like `geo.box`. */
  w: number;
  h: number;
  d: number;
  /** Rotation (radians, XYZ order): a tilted box for a ramp, a turned one for a parked bike. */
  rx: number;
  ry: number;
  rz: number;
}

/** Add a box collider to `o`'s description. Sizes are full sizes. Returns `o`. */
export function solid<T extends THREE.Object3D>(
  o: T,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rot: { rx?: number; ry?: number; rz?: number } = {},
): T {
  const list = (o.userData.solids ??= []) as Solid[];
  list.push({ x, y, z, w, h, d, rx: rot.rx ?? 0, ry: rot.ry ?? 0, rz: rot.rz ?? 0 });
  return o;
}

/**
 * A sloped solid along z, `w` wide and centered on `x`, whose reference line runs from `a` to `b`
 * (each `[z, y]`). It reaches `below` under the line and `above` over it: a ramp or stair flight is
 * `below = thickness, above = 0`; a parapet beside it is `below = 0, above = height`.
 */
export function solidAlongZ<T extends THREE.Object3D>(
  o: T,
  x: number,
  w: number,
  a: readonly [number, number],
  b: readonly [number, number],
  below: number,
  above = 0,
): T {
  if (b[0] < a[0]) [a, b] = [b, a];
  const dz = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dz, dy);
  // Tilt about x so the box's +z axis runs from a to b (and its up axis stays up).
  const rx = -Math.atan2(dy, dz);
  const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(rx, 0, 0));
  const off = (above - below) / 2;
  const cz = (a[0] + b[0]) / 2 + up.z * off;
  const cy = (a[1] + b[1]) / 2 + up.y * off;
  return solid(o, x, cy, cz, w, above + below, len, { rx });
}

/**
 * One solid around everything `o` draws (its bounding box in its own space), shrunk by `inset` on
 * each side and cut off at `top`. Good enough for vehicles and other compact shapes. Call before
 * placing `o`.
 */
export function solidBounds<T extends THREE.Object3D>(o: T, inset = 0.05, top = Infinity): T {
  const saved = o.matrix.clone();
  const parent = o.parent;
  o.removeFromParent();
  o.position.set(0, 0, 0);
  o.quaternion.identity();
  o.scale.set(1, 1, 1);
  o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o, true);
  saved.decompose(o.position, o.quaternion, o.scale);
  parent?.add(o);
  b.max.y = Math.min(b.max.y, top);
  b.min.addScalar(inset);
  b.max.addScalar(-inset);
  const c = b.getCenter(new THREE.Vector3());
  const s = b.getSize(new THREE.Vector3());
  return solid(o, c.x, c.y, c.z, s.x, s.y, s.z);
}

const tmpM = new THREE.Matrix4();
const tmpL = new THREE.Matrix4();
const tmpP = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpE = new THREE.Euler();
const ONE = new THREE.Vector3(1, 1, 1);

/** Each solid under `root` as a matrix relative to `base` (world when null), with its half sizes. */
function collect(root: THREE.Object3D, base: THREE.Matrix4 | null) {
  root.updateWorldMatrix(true, true);
  const inv = base ? base.clone().invert() : null;
  const out: { p: THREE.Vector3; q: THREE.Quaternion; h: THREE.Vector3 }[] = [];
  root.traverse((o) => {
    const list = o.userData.solids as Solid[] | undefined;
    if (!list) return;
    for (const s of list) {
      tmpQ.setFromEuler(tmpE.set(s.rx, s.ry, s.rz));
      tmpL.compose(tmpP.set(s.x, s.y, s.z), tmpQ, ONE);
      tmpM.multiplyMatrices(o.matrixWorld, tmpL);
      if (inv) tmpM.premultiply(inv);
      const p = new THREE.Vector3();
      const q = new THREE.Quaternion();
      tmpM.decompose(p, q, tmpS);
      const h = new THREE.Vector3(
        (s.w / 2) * Math.abs(tmpS.x),
        (s.h / 2) * Math.abs(tmpS.y),
        (s.d / 2) * Math.abs(tmpS.z),
      );
      out.push({ p, q, h });
    }
  });
  return out;
}

/**
 * Static colliders for every solid under `root`, where `root` stands now (place it and add it to
 * the scene first). One fixed body holds them all. Returns the body.
 */
export function addSolids(physics: Physics, root: THREE.Object3D) {
  const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  for (const { p, q, h } of collect(root, null))
    physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z)
        .setTranslation(p.x, p.y, p.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
      body,
    );
  return body;
}

/**
 * A kinematic body carrying every solid under `root`, relative to `root`, for things that move
 * (vehicles, boats). Call `followSolids(body, root)` after moving `root` each frame.
 */
export function solidBody(physics: Physics, root: THREE.Object3D) {
  root.updateWorldMatrix(true, true);
  const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  for (const { p, q, h } of collect(root, root.matrixWorld))
    physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z)
        .setTranslation(p.x, p.y, p.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
      body,
    );
  followSolids(body, root, true);
  return body;
}

/** Move a `solidBody` to where `root` is now (its world transform). `snap` teleports instead. */
export function followSolids(body: RAPIER.RigidBody, root: THREE.Object3D, snap = false) {
  root.updateWorldMatrix(true, false);
  root.matrixWorld.decompose(tmpP, tmpQ, tmpS);
  const t = { x: tmpP.x, y: tmpP.y, z: tmpP.z };
  const r = { x: tmpQ.x, y: tmpQ.y, z: tmpQ.z, w: tmpQ.w };
  if (snap) {
    body.setTranslation(t, false);
    body.setRotation(r, false);
  } else {
    body.setNextKinematicTranslation(t);
    body.setNextKinematicRotation(r);
  }
}
