import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";

export { RAPIER };

const tmpQ = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);

export class Physics {
  readonly world: RAPIER.World;
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  /** Colliders the camera sees through (`seeThrough`): glass walls and railings. */
  private clear = new Set<number>();
  /** Colliders photos see through (`window`): glass the camera still stops at. */
  private glass = new Set<number>();

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -18, z: 0 });
  }

  /** Static box tilted about x (a ramp along z: `tilt` > 0 raises its +z end). Position is the box center. */
  tiltedBox(x: number, y: number, z: number, hx: number, hy: number, hz: number, tilt: number) {
    tmpQ.setFromAxisAngle(X, -tilt);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation({ x: tmpQ.x, y: tmpQ.y, z: tmpQ.z, w: tmpQ.w }),
    );
    return this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz), body);
  }

  /** Static box. Position is the box center. */
  box(x: number, y: number, z: number, hx: number, hy: number, hz: number, rotY = 0) {
    tmpQ.setFromAxisAngle(Y, rotY);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation({ x: tmpQ.x, y: tmpQ.y, z: tmpQ.z, w: tmpQ.w }),
    );
    return this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz), body);
  }

  /** Static upright cylinder. Position is the cylinder center. */
  cylinder(x: number, y: number, z: number, halfHeight: number, radius: number) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
    return this.world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius), body);
  }

  /** Static sphere. */
  ball(x: number, y: number, z: number, radius: number) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
    return this.world.createCollider(RAPIER.ColliderDesc.ball(radius), body);
  }

  /** Static triangle mesh (terrain). */
  trimesh(vertices: Float32Array, indices: Uint32Array) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    return this.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices), body);
  }

  /** Release the WASM memory of the whole physics world. The object is unusable afterwards. */
  dispose() {
    this.world.free();
  }

  step(dt: number) {
    this.world.timestep = dt;
    this.world.step();
  }

  /**
   * Let the camera see through a collider (glass walls, railings): it still blocks her, but
   * `castStatic` (the camera's ray) passes through, so the camera doesn't jump in front of her.
   */
  seeThrough(c: RAPIER.Collider) {
    this.clear.add(c.handle);
    return c;
  }

  /** Distance along `dir` to the first static collider the camera can't see through, or null. */
  castStatic(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): number | null {
    this.ray.origin = { x: origin.x, y: origin.y, z: origin.z };
    this.ray.dir = { x: dir.x, y: dir.y, z: dir.z };
    const hit = this.world.castRay(
      this.ray,
      maxDist,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (c) => Boolean(c.parent()?.isFixed()) && !this.clear.has(c.handle),
    );
    return hit ? hit.timeOfImpact : null;
  }

  /** A pane the camera stops at but photos see through (the airport's outer glass). */
  window(c: RAPIER.Collider) {
    this.glass.add(c.handle);
    return c;
  }

  /** Like `castStatic`, but through every kind of glass: what a photo can see. */
  castSight(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): number | null {
    this.ray.origin = { x: origin.x, y: origin.y, z: origin.z };
    this.ray.dir = { x: dir.x, y: dir.y, z: dir.z };
    const hit = this.world.castRay(
      this.ray,
      maxDist,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (c) => Boolean(c.parent()?.isFixed()) && !this.clear.has(c.handle) && !this.glass.has(c.handle),
    );
    return hit ? hit.timeOfImpact : null;
  }

  /** Y of the first static surface straight below (x, fromY, z) within maxDist, or null. */
  castDown(x: number, fromY: number, z: number, maxDist: number): number | null {
    this.ray.origin = { x, y: fromY, z };
    this.ray.dir = { x: 0, y: -1, z: 0 };
    const hit = this.world.castRay(this.ray, maxDist, true, undefined, undefined, undefined, undefined, (c) =>
      Boolean(c.parent()?.isFixed()),
    );
    return hit ? fromY - hit.timeOfImpact : null;
  }

  /** Height of the walkable static surface below (x, z), searching down from `fromY`. */
  groundY(x: number, z: number, fromY = 12): number {
    this.ray.origin = { x, y: fromY, z };
    this.ray.dir = { x: 0, y: -1, z: 0 };
    const hit = this.world.castRay(this.ray, fromY + 5, true, undefined, undefined, undefined, undefined, (c) =>
      Boolean(c.parent()?.isFixed()),
    );
    return hit ? fromY - hit.timeOfImpact : 0;
  }
}
