import * as THREE from "three";
import { isShared } from "../engine/kit";

/** What a skirt has to cover when its wearer sits. Lengths in meters, in the body's space (hips at the origin). */
export interface SkirtFit {
  /** The hip joints are this far out to each side, and the legs (with trousers) this thick. */
  legX: number;
  legR: number;
  /** Half width and half depth, at the hips, of the innermost thing that hangs past them. */
  rx: number;
  rz: number;
  /** How far below the hips the longest piece ends. */
  hem: number;
}

interface Cloth {
  geometry: THREE.BufferGeometry;
  /** Vertices that move, and where they and their normals are when standing (x, y, z each). */
  index: number[];
  pos: Float32Array;
  nrm: Float32Array;
}

const { clamp, smoothstep, lerp } = THREE.MathUtils;

/** Seats come up to the hips. The lap stays this much above them, as far out as a chair goes. */
const LAP = 0.03;
const SEAT_DEPTH = 0.2;

/** The front turns from the body onto the legs between `creaseOf(legR)` above and below the hips; the back as much lower. */
export const creaseOf = (legR: number) => legR * 0.8;

/**
 * Heights where something that hangs past the hips needs vertices so it can fold there: from `top`
 * to `bottom`, close together around the crease.
 */
export function creaseRows(top: number, bottom: number, legR: number) {
  const c = creaseOf(legR);
  const rows = [top];
  for (let i = 4; i >= -8; i--) {
    const y = (i / 4) * c;
    if (y < top - 0.004 && y > bottom + 0.004) rows.push(y);
  }
  rows.push(bottom);
  return rows;
}

/**
 * Whatever hangs past the hips (a dress, a coat, a yukata, with their buttons and trim) belongs to
 * the body, so when its wearer sits the legs would swing out through the front of it. This lays it
 * over them instead: everything below the hips turns forward with the legs, each side with its own
 * leg, and flattens from as deep as the body to as thick as the legs.
 *
 * It follows the joints, not a "sitting" flag, so clips and cutscenes get it too: call `update()`
 * once they're posed (`AvatarRig.solve` does). Both legs have to come forward: walking and jumping,
 * where they part, leave it hanging.
 */
export class Skirt {
  private cloth: Cloth[] | null = null;
  private flat: number;
  private crease: number;
  /** How far the front slides ahead when she sits. */
  private slide: number;
  private was = { L: 0, R: 0 };

  constructor(
    private body: THREE.Object3D,
    private legL: THREE.Object3D,
    private legR: THREE.Object3D,
    private fit: SkirtFit,
  ) {
    this.crease = creaseOf(fit.legR);
    // Just deep enough for an ellipse as wide as the cloth to go round both legs, and a little air.
    let deep = 0;
    for (let i = 1; i < 12; i++) {
      const a = (i / 12) * Math.PI;
      const x = (fit.legX + fit.legR * Math.cos(a)) / fit.rx;
      if (Math.abs(x) < 0.98) deep = Math.max(deep, (fit.legR * Math.sin(a)) / Math.sqrt(1 - x * x));
    }
    // The lap starts at the tummy, not inside it, but the feet stay out. Momo's tummy is deeper than
    // her skirts are long: her hem at least comes out past it.
    this.slide = Math.max(
      Math.min(fit.rz * 0.5, Math.max(0, legL.position.y - fit.hem) * 0.25),
      fit.rz * 0.95 - fit.hem * 0.7,
    );
    this.flat = Math.min(1, (deep * 1.06) / fit.rz);
  }

  update() {
    // How far each leg is forward of the body (lying in bed or bending over, the body turns too).
    const lean = this.body.rotation.x;
    let L = lean - this.legL.rotation.x;
    let R = lean - this.legR.rotation.x;
    const k = smoothstep(Math.min(L, R), 0.2, 1);
    L *= k;
    R *= k;
    const was = this.was;
    if (Math.abs(L - was.L) < 1e-3 && Math.abs(R - was.R) < 1e-3 && (k > 0 || (!was.L && !was.R))) return;
    was.L = L;
    was.R = R;

    const { crease, flat, slide } = this;
    const { rz } = this.fit;
    const mid = this.fit.legX * 0.4;
    for (const c of (this.cloth ??= this.collect())) {
      const pos = c.geometry.attributes.position;
      const nrm = c.geometry.attributes.normal;
      for (let i = 0; i < c.index.length; i++) {
        const j = i * 3;
        const x = c.pos[j];
        const y0 = c.pos[j + 1];
        const front = c.pos[j + 2] / rz;
        // The back goes round the edge of the seat before it turns.
        const drop = crease * smoothstep(-front, 0, 0.6);
        const w = 1 - smoothstep(y0, -crease - drop, crease - drop);
        const a = w * lerp(R, L, smoothstep(x, -mid, mid));
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const f = lerp(1, flat, w * k);
        const z = c.pos[j + 2] * f;
        // Along the legs: the front goes the whole way, the back stays under her.
        const y = y0 - slide * w * k * clamp(0.5 + front / 2, 0, 1);
        const out = z * cos - y * sin;
        // The seat holds the lap up where a leg slopes down: every layer by the same amount, so they stay in order.
        const lift = Math.max(0, LAP - flat * rz - y * cos);
        const held = w * k * smoothstep(front, 0, 0.35) * (1 - smoothstep(out, SEAT_DEPTH, SEAT_DEPTH * 1.6));
        pos.setXYZ(c.index[i], x, y * cos + z * sin + lift * held, out);
        const nx = c.nrm[j];
        const ny = c.nrm[j + 1];
        const nz = c.nrm[j + 2] / f;
        const n = 1 / Math.max(1e-6, Math.hypot(nx, ny, nz));
        nrm.setXYZ(c.index[i], nx * n, (ny * cos + nz * sin) * n, (nz * cos - ny * sin) * n);
      }
      pos.needsUpdate = true;
      nrm.needsUpdate = true;
    }
  }

  /** The body's own meshes that reach below the crease (not the arms' and head's, which are groups). */
  private collect() {
    const out: Cloth[] = [];
    for (const o of this.body.children) {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) continue;
      mesh.updateMatrix();
      const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as THREE.BufferAttribute);
      if (box.applyMatrix4(mesh.matrix).min.y >= this.crease) continue;
      // A geometry of its own, in the body's space.
      const old = mesh.geometry;
      const g = old.clone().applyMatrix4(mesh.matrix);
      if (!isShared(old)) old.dispose();
      mesh.geometry = g;
      mesh.position.set(0, 0, 0);
      mesh.quaternion.identity();
      mesh.scale.set(1, 1, 1);
      const { position, normal } = g.attributes;
      const index: number[] = [];
      let far = 0;
      for (let i = 0; i < position.count; i++) {
        far = Math.max(far, Math.hypot(position.getX(i), position.getY(i), position.getZ(i)));
        if (position.getY(i) < this.crease) index.push(i);
      }
      const read = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) =>
        Float32Array.from(index.flatMap((i) => [a.getX(i), a.getY(i), a.getZ(i)]));
      // Apart from the slide, folding only turns points around the hips or pulls them in, so this holds in every pose.
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), far + this.slide);
      out.push({ geometry: g, index, pos: read(position), nrm: read(normal) });
    }
    return out;
  }
}
