import * as THREE from "three";
import { geo, part, group } from "../../engine/kit";
import { buildAvatar, DEFAULT_AVATAR, type Avatar } from "../../game/avatar";
import type { Outfit } from "../../game/family/types";

/** Toon copies of the game's materials, owned by one flight (freed with it). */
export class Toon {
  private cache = new Map<THREE.Material, THREE.Material>();
  readonly grad: THREE.DataTexture;
  readonly owned: (THREE.Material | THREE.BufferGeometry | THREE.Texture)[] = [];

  constructor() {
    this.grad = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
    this.grad.minFilter = this.grad.magFilter = THREE.NearestFilter;
    this.grad.needsUpdate = true;
    this.owned.push(this.grad);
  }

  /** Three-band toon shading, so the outlines band cleanly. */
  apply<T extends THREE.Object3D>(root: T): T {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const swap = (src: THREE.Material) => {
        if (!(src instanceof THREE.MeshStandardMaterial)) return src;
        let t = this.cache.get(src);
        if (!t) {
          t = new THREE.MeshToonMaterial({
            color: src.color,
            emissive: src.emissive,
            emissiveIntensity: src.emissiveIntensity,
            gradientMap: this.grad,
            vertexColors: src.vertexColors,
            transparent: src.transparent,
            opacity: src.opacity,
            side: src.side,
          });
          this.cache.set(src, t);
          this.owned.push(t);
        }
        return t;
      };
      m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
    });
    return root;
  }

  dispose() {
    for (const o of this.owned) o.dispose();
  }
}

export function lights(scene: THREE.Scene, sky: string, ground: string, sun: number) {
  scene.add(new THREE.HemisphereLight(sky, ground, 1.3));
  const d = new THREE.DirectionalLight("#ffffff", sun);
  d.position.set(4, 8, 5);
  scene.add(d);
}

export interface Momo extends Avatar {
  eyeY: number[];
}

export function momo(parent: THREE.Object3D, outfit: Outfit | undefined, toon: Toon): Momo {
  const a = buildAvatar(DEFAULT_AVATAR, outfit);
  toon.apply(a.root);
  parent.add(a.root);
  return Object.assign(a, { eyeY: a.eyes.map((e) => e.scale.y) });
}

export interface PoseOpts {
  sit?: number;
  /** Both hands forward, on the window. */
  reach?: number;
  /** Right arm pointing ahead and up. */
  point?: number;
  lean?: number;
  /** Happy, half-closed eyes. */
  squint?: number;
  /** Head turned left or right (radians). */
  look?: number;
  /** Right arm up and waving, 0..1, wiggling with `phase`. */
  wave?: number;
  phase?: number;
}

const L = THREE.MathUtils.lerp;

/** Writes joint rotations straight from parameters, so the timeline can be scrubbed. */
export function pose(a: Momo, o: PoseOpts) {
  const sit = o.sit ?? 0;
  a.legL.rotation.set(L(0, -1.4, sit), 0, 0);
  a.legR.rotation.set(L(0, -1.4, sit), 0, 0);
  let lx = L(0, -0.35, sit);
  let rx = lx;
  let lz = 0.18;
  let rz = -0.18;
  const rc = o.reach ?? 0;
  rx = L(rx, -1.35, rc);
  lx = L(lx, -1.35, rc);
  rz = L(rz, 0.15, rc);
  lz = L(lz, -0.15, rc);
  const pt = o.point ?? 0;
  rx = L(rx, -2.0, pt);
  rz = L(rz, -0.2, pt);
  const wave = o.wave ?? 0;
  rz = L(rz, -2.5 + Math.sin((o.phase ?? 0) * 3) * 0.35, wave);
  rx = L(rx, 0, wave);
  a.armL.rotation.set(lx, 0, lz);
  a.armR.rotation.set(rx, 0, rz);
  a.body.position.y = a.hipY;
  a.body.rotation.set((o.lean ?? 0) * (1 - sit), 0, 0);
  a.head.rotation.set(-(o.lean ?? 0) * 0.6, o.look ?? 0, 0);
  const sq = o.squint ?? 0;
  a.eyes.forEach((e, i) => (e.scale.y = a.eyeY[i] * (1 - sq * 0.75)));
  a.skirt?.update();
}

/** A puffy cloud of a few spheres. */
export function cloud(parent: THREE.Object3D, s: number, seed: number, m: THREE.Material) {
  const g = group(parent);
  let r = seed;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 6; i++) {
    const k = 0.6 + rnd() * 0.7;
    part(g, geo.sphere(1, 14, 10), m, (rnd() - 0.5) * 3, rnd() * 0.8, (rnd() - 0.5) * 1.6, {
      sx: k * 1.3,
      sy: k,
      sz: k,
      shadow: false,
    });
  }
  g.scale.setScalar(s);
  return g;
}
