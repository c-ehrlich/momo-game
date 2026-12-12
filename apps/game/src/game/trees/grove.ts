import * as THREE from "three";
import { SHADOW_ONLY, type Instancer } from "../../engine/kit";
import type { GameCtx } from "../context";
import type { TreeKind } from "./species";

const WHITE = new THREE.Color(1, 1, 1);

/** Trees closer to the camera than this (meters) get the full build; farther ones the lite one. */
const NEAR = 26;
/** A tree switches back only this much farther out, so one on the edge doesn't flicker. */
const SLACK = 3;
/** The camera has to move this far before the trees are sorted again. */
const STEP = 0.75;

interface Planted {
  at: THREE.Vector3;
  matrix: THREE.Matrix4;
  tint: THREE.Color | null;
  /** Always the lite build (scenery she can't reach). */
  lite: boolean;
  near: boolean;
}

interface Kind {
  kind: TreeKind;
  v: number;
  trees: Planted[];
  near?: THREE.InstancedMesh;
  far?: THREE.InstancedMesh;
}

export interface GroveBuilds {
  full: (kind: TreeKind, v: number) => THREE.BufferGeometry;
  lite: (kind: TreeKind, v: number) => THREE.BufferGeometry;
  material: () => THREE.Material;
}

/**
 * Every tree planted in one world, drawn as a few `InstancedMesh`es per kind and variant:
 * - the trees near the camera in the full build, the rest in the lite one (re-sorted as the camera
 *   moves, which costs nothing until it has moved a little), neither casting shadows;
 * - all of them once more in the lite build, only in the shadow pass (`SHADOW_ONLY` layer): at the
 *   shadow map's resolution the lite crowns throw the same shadow.
 */
export class Grove {
  private kinds = new Map<string, Kind>();
  private last = new THREE.Vector3(Infinity, 0, 0);

  constructor(
    private ctx: GameCtx,
    private builds: GroveBuilds,
  ) {}

  add(kind: TreeKind, v: number, matrix: THREE.Matrix4, tint: THREE.Color | null, lite: boolean) {
    const key = `${kind}:${v}`;
    let k = this.kinds.get(key);
    if (!k) this.kinds.set(key, (k = { kind, v, trees: [] }));
    const at = new THREE.Vector3().setFromMatrixPosition(matrix);
    k.trees.push({ at, matrix, tint, lite, near: !lite });
  }

  flush(scene: THREE.Object3D) {
    const mat = this.builds.material();
    const mesh = (g: THREE.BufferGeometry, n: number, shadow: boolean) => {
      const m = new THREE.InstancedMesh(g, mat, n);
      m.castShadow = shadow;
      m.receiveShadow = !shadow;
      m.userData.dynamic = true; // not for `mergeInstances` either
      if (shadow) m.layers.set(SHADOW_ONLY);
      scene.add(m);
      return m;
    };
    for (const k of this.kinds.values()) {
      const n = k.trees.length;
      const lite = this.builds.lite(k.kind, k.v);
      if (k.trees.some((t) => !t.lite)) k.near = mesh(this.builds.full(k.kind, k.v), n, false);
      k.far = mesh(lite, n, false);
      const shadow = mesh(lite, n, true);
      k.trees.forEach((t, i) => shadow.setMatrixAt(i, t.matrix));
      shadow.computeBoundingSphere();
      this.fill(k);
    }
    this.sort(true);
    // The cutscene builders lend a ctx without a running world; there it just stays as built.
    this.ctx.updaters?.push(() => this.sort(false));
  }

  /** Put each tree in the near or the far mesh by its distance to the camera. */
  private sort(force: boolean) {
    const cam = this.ctx.camPos;
    if (!cam) return;
    if (!force && cam.distanceToSquared(this.last) < STEP * STEP) return;
    this.last.copy(cam);
    for (const k of this.kinds.values()) {
      let changed = force;
      for (const t of k.trees) {
        if (t.lite) continue;
        const d = t.at.distanceTo(cam);
        const near = t.near ? d < NEAR + SLACK : d < NEAR;
        if (near !== t.near) {
          t.near = near;
          changed = true;
        }
      }
      if (changed) this.fill(k);
    }
  }

  private fill(k: Kind) {
    let n = 0;
    let f = 0;
    for (const t of k.trees) {
      const into = t.near && k.near ? k.near : k.far!;
      const i = into === k.far ? f++ : n++;
      into.setMatrixAt(i, t.matrix);
      into.setColorAt(i, t.tint ?? WHITE);
    }
    for (const [m, count] of [
      [k.near, n],
      [k.far, f],
    ] as const) {
      if (!m) continue;
      m.count = count;
      m.visible = count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      if (count) m.computeBoundingSphere();
    }
  }
}

const groves = new WeakMap<Instancer, Grove>();

/** This world's grove (one per `Instancer`), drawn when the instancer is flushed. */
export function groveOf(ctx: GameCtx, builds: GroveBuilds) {
  let g = groves.get(ctx.inst);
  if (!g) {
    const grove = new Grove(ctx, builds);
    groves.set(ctx.inst, grove);
    ctx.inst.later((scene) => {
      groves.delete(ctx.inst);
      grove.flush(scene);
    });
    g = grove;
  }
  return g;
}
