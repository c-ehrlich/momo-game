import * as THREE from "three";
import type { Spot } from "../anim/petClips";

const ON_HEAD = new Set<Spot>(["headTop", "face", "chin"]);

/** Markers for petting: `[x, y, z, pitch]` on the head or the body (whichever the spot belongs to). */
export function spots(body: THREE.Object3D, head: THREE.Object3D, at: Record<Spot, number[]>) {
  const out = {} as Record<Spot, THREE.Object3D>;
  for (const name of Object.keys(at) as Spot[]) {
    const [x, y, z, rx = 0] = at[name];
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    o.rotation.x = rx;
    (ON_HEAD.has(name) ? head : body).add(o);
    out[name] = o;
  }
  return out;
}
