import * as THREE from "three";

/**
 * Soft bodies in one skin. A model is a list of balls and limbs, each belonging to a joint; they melt
 * into one another like clay (a smooth union of distance fields), the surface is meshed once
 * (surface nets), coat patches are cut into it along crisp edges, and every vertex follows the
 * joints it is near. The whole cat is then a single skinned mesh with vertex colors: one draw call,
 * and no seams or gaps when it bends.
 *
 * Everything is in the body joint's space, in the rest pose: standing, legs straight down, tail
 * straight back, facing +Z.
 */

export type V = [number, number, number];
type Field = (x: number, y: number, z: number) => number;
interface Prim {
  bone: number;
  k: number;
  d: Field;
  lo: V;
  hi: V;
}

export const BONES = [
  "body",
  "head",
  "leg0",
  "leg1",
  "leg2",
  "leg3",
  "tail0",
  "tail1",
  "tail2",
  "tail3",
  "tail4",
  "ear0",
  "ear1",
] as const;
export type Bone = (typeof BONES)[number];
const boneIx = (b: Bone) => BONES.indexOf(b);

/** Smooth minimum: like `min`, but the two melt together where they're within `k`. */
const smin = (a: number, b: number, k: number) => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

export class Clay {
  private prims: Prim[] = [];
  /** Positions and normals; triangles are three of those plus a color. */
  private p: number[] = [];
  private n: number[] = [];
  private tris: number[] = [];
  private colors: THREE.Color[] = [];
  /** Vertices of `piece()`s follow one joint only. */
  private hard = new Map<number, number>();

  /** An ellipsoid, pitched by `rx` and rolled by `rz`. `k`: how far it melts into what's there. */
  ball(bone: Bone, c: V, r: V, k = 0.03, rx = 0, rz = 0) {
    const q = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
    const e = q.elements;
    const R = Math.max(...r);
    this.prims.push({
      bone: boneIx(bone),
      k,
      lo: [c[0] - R, c[1] - R, c[2] - R],
      hi: [c[0] + R, c[1] + R, c[2] + R],
      d: (x, y, z) => {
        const X = x - c[0];
        const Y = y - c[1];
        const Z = z - c[2];
        const a = (e[0] * X + e[1] * Y + e[2] * Z) / r[0];
        const b = (e[3] * X + e[4] * Y + e[5] * Z) / r[1];
        const g = (e[6] * X + e[7] * Y + e[8] * Z) / r[2];
        const k0 = Math.sqrt(a * a + b * b + g * g);
        const k1 = Math.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (g / r[2]) ** 2);
        return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
      },
    });
    return this;
  }

  /** A tapered limb with round ends. */
  limb(bone: Bone, a: V, b: V, ra: number, rb: number, k = 0.02) {
    const bx = b[0] - a[0];
    const by = b[1] - a[1];
    const bz = b[2] - a[2];
    const l2 = bx * bx + by * by + bz * bz;
    const rr = ra - rb;
    const a2 = l2 - rr * rr;
    const il2 = 1 / l2;
    const R = Math.max(ra, rb);
    this.prims.push({
      bone: boneIx(bone),
      k,
      lo: [Math.min(a[0], b[0]) - R, Math.min(a[1], b[1]) - R, Math.min(a[2], b[2]) - R],
      hi: [Math.max(a[0], b[0]) + R, Math.max(a[1], b[1]) + R, Math.max(a[2], b[2]) + R],
      d: (x, y, z) => {
        const px = x - a[0];
        const py = y - a[1];
        const pz = z - a[2];
        const Y = px * bx + py * by + pz * bz;
        const Z = Y - l2;
        const x2 = (px * l2 - bx * Y) ** 2 + (py * l2 - by * Y) ** 2 + (pz * l2 - bz * Y) ** 2;
        const y2 = Y * Y * l2;
        const z2 = Z * Z * l2;
        const kk = Math.sign(rr) * rr * rr * x2;
        if (Math.sign(Z) * a2 * z2 > kk) return Math.sqrt(x2 + z2) * il2 - rb;
        if (Math.sign(Y) * a2 * y2 < kk) return Math.sqrt(x2 + y2) * il2 - ra;
        return (Math.sqrt(x2 * a2 * il2) + Y * rr) * il2 - ra;
      },
    });
    return this;
  }

  /** Distance to the skin (negative inside). */
  readonly field: Field = (x, y, z) => {
    let d = 1e3;
    for (const p of this.prims) d = smin(d, p.d(x, y, z), p.k);
    return d;
  };

  private normal(x: number, y: number, z: number, out: THREE.Vector3) {
    const e = 0.0015;
    const f = this.field;
    return out
      .set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e))
      .normalize();
  }

  /** The skin met by a ray from `o` along `d`: where, and which way is out. For placing a face. */
  hit(o: V, d: V) {
    const at = new THREE.Vector3(...o);
    const dir = new THREE.Vector3(...d).normalize();
    for (let i = 0; i < 90; i++) {
      const s = this.field(at.x, at.y, at.z);
      if (s < 1e-4) break;
      at.addScaledVector(dir, s * 0.8);
    }
    return { p: at, n: this.normal(at.x, at.y, at.z, new THREE.Vector3()) };
  }

  /** Turn the clay into triangles about `h` meters big, all in `color`. */
  mesh(h: number, color: string) {
    const lo: V = [1e3, 1e3, 1e3];
    const hi: V = [-1e3, -1e3, -1e3];
    for (const p of this.prims)
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], p.lo[a] - 2 * h);
        hi[a] = Math.max(hi[a], p.hi[a] + 2 * h);
      }
    // The grid is centered on x = 0, so left and right come out the same.
    const m = Math.ceil(Math.max(-lo[0], hi[0]) / h) * h;
    lo[0] = -m - h / 2;
    const nx = Math.round((2 * m) / h) + 2;
    const ny = Math.ceil((hi[1] - lo[1]) / h) + 1;
    const nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
    const ix = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    const v = new Float32Array(nx * ny * nz);
    // Blocks far from the skin take their middle's value: only a thin shell is worked out in full.
    const B = 6;
    const reach = ((B * Math.sqrt(3)) / 2 + 1) * h * 1.4;
    for (let k0 = 0; k0 < nz; k0 += B)
      for (let j0 = 0; j0 < ny; j0 += B)
        for (let i0 = 0; i0 < nx; i0 += B) {
          const c = this.field(lo[0] + (i0 + B / 2) * h, lo[1] + (j0 + B / 2) * h, lo[2] + (k0 + B / 2) * h);
          const near = Math.abs(c) < reach;
          for (let k = k0; k < Math.min(nz, k0 + B); k++)
            for (let j = j0; j < Math.min(ny, j0 + B); j++)
              for (let i = i0; i < Math.min(nx, i0 + B); i++)
                v[ix(i, j, k)] = near ? this.field(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h) : c;
        }
    // One vertex per cell the skin passes through, pulled onto the skin.
    const cell = new Int32Array(nx * ny * nz).fill(-1);
    const nor = new THREE.Vector3();
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          let inside = 0;
          for (let c = 0; c < 8; c++) if (v[ix(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) inside++;
          if (inside === 0 || inside === 8) continue;
          let x = 0;
          let y = 0;
          let z = 0;
          let n = 0;
          for (let c = 0; c < 8; c++)
            for (const b of [1, 2, 4]) {
              if (c & b) continue;
              const e = c | b;
              const va = v[ix(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
              const vb = v[ix(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2))];
              if (va < 0 === vb < 0) continue;
              const t = va / (va - vb);
              x += (c & 1) + (b === 1 ? t : 0);
              y += ((c >> 1) & 1) + (b === 2 ? t : 0);
              z += (c >> 2) + (b === 4 ? t : 0);
              n++;
            }
          x = lo[0] + (i + x / n) * h;
          y = lo[1] + (j + y / n) * h;
          z = lo[2] + (k + z / n) * h;
          this.normal(x, y, z, nor);
          const d = this.field(x, y, z);
          x -= nor.x * d;
          y -= nor.y * d;
          z -= nor.z * d;
          this.normal(x, y, z, nor);
          cell[ix(i, j, k)] = this.p.length / 3;
          this.p.push(x, y, z);
          this.n.push(nor.x, nor.y, nor.z);
        }
    const col = this.color(color);
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (Math.min(a, b, c, d) < 0) return;
      if (!flip) this.tris.push(a, c, b, col, a, d, c, col);
      else this.tris.push(a, b, c, col, a, c, d, col);
    };
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const s = v[ix(i, j, k)] < 0;
          const c = cell[ix(i, j, k)];
          if (s !== v[ix(i + 1, j, k)] < 0)
            quad(c, cell[ix(i, j - 1, k)], cell[ix(i, j - 1, k - 1)], cell[ix(i, j, k - 1)], s);
          if (s !== v[ix(i, j + 1, k)] < 0)
            quad(c, cell[ix(i, j, k - 1)], cell[ix(i - 1, j, k - 1)], cell[ix(i - 1, j, k)], s);
          if (s !== v[ix(i, j, k + 1)] < 0)
            quad(c, cell[ix(i - 1, j, k)], cell[ix(i - 1, j - 1, k)], cell[ix(i, j - 1, k)], s);
        }
    return this;
  }

  /** Triangles so far. */
  get count() {
    return this.tris.length / 4;
  }

  private color(c: string) {
    this.colors.push(new THREE.Color(c));
    return this.colors.length - 1;
  }

  /**
   * Color everything where `inside` is positive. Triangles on the edge are cut along it, so patches
   * and stripes stay crisp however big the triangles are. `inside` gets a point and its normal.
   */
  paint(color: string, inside: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number) {
    const col = this.color(color);
    const { p, n } = this;
    const f: number[] = [];
    const at = (i: number) =>
      (f[i] ??= inside(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1e-9);
    const cuts = new Map<string, number>();
    const cut = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      let c = cuts.get(key);
      if (c === undefined) {
        const t = THREE.MathUtils.clamp(at(a) / (at(a) - at(b)), 0.02, 0.98);
        c = p.length / 3;
        for (let q = 0; q < 3; q++) p.push(p[a * 3 + q] + (p[b * 3 + q] - p[a * 3 + q]) * t);
        const nn = new THREE.Vector3(
          n[a * 3] + (n[b * 3] - n[a * 3]) * t,
          n[a * 3 + 1] + (n[b * 3 + 1] - n[a * 3 + 1]) * t,
          n[a * 3 + 2] + (n[b * 3 + 2] - n[a * 3 + 2]) * t,
        ).normalize();
        n.push(nn.x, nn.y, nn.z);
        const ha = this.hard.get(a);
        if (ha !== undefined) this.hard.set(c, ha);
        cuts.set(key, c);
      }
      return c;
    };
    const out: number[] = [];
    for (let t = 0; t < this.tris.length; t += 4) {
      const v = [this.tris[t], this.tris[t + 1], this.tris[t + 2]];
      const old = this.tris[t + 3];
      const s = v.map((i) => at(i) > 0);
      const k = +s[0] + +s[1] + +s[2];
      if (k === 0 || k === 3) {
        out.push(v[0], v[1], v[2], k ? col : old);
        continue;
      }
      // The corner that's alone on its side, then the other two in order.
      const o = s.findIndex((x) => x === (k === 1));
      const [a, b, c] = [v[o], v[(o + 1) % 3], v[(o + 2) % 3]];
      const ab = cut(a, b);
      const ca = cut(c, a);
      const [mine, rest] = k === 1 ? [col, old] : [old, col];
      out.push(a, ab, ca, mine, ab, b, c, rest, ab, c, ca, rest);
    }
    this.tris = out;
    return this;
  }

  /** Split every edge in a region in half, so markings thinner than the triangles come out clean. */
  refine(region: (x: number, y: number, z: number) => boolean) {
    const { p, n } = this;
    const at = (i: number) => region(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    const mids = new Map<string, number>();
    const q = new THREE.Vector3();
    const mid = (a: number, b: number) => {
      if (!at(a) || !at(b)) return -1;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      let m = mids.get(key);
      if (m === undefined) {
        const [x, y, z] = [0, 1, 2].map((k) => (p[a * 3 + k] + p[b * 3 + k]) / 2);
        this.normal(x, y, z, q);
        const d = this.field(x, y, z);
        m = p.length / 3;
        p.push(x - q.x * d, y - q.y * d, z - q.z * d);
        n.push(q.x, q.y, q.z);
        mids.set(key, m);
      }
      return m;
    };
    const out: number[] = [];
    for (let t = 0; t < this.tris.length; t += 4) {
      const v = this.tris.slice(t, t + 3);
      const c = this.tris[t + 3];
      const m = [mid(v[0], v[1]), mid(v[1], v[2]), mid(v[2], v[0])];
      const k = m.filter((x) => x >= 0).length;
      // All three corners are inside or at most one edge is, so there are only these cases.
      if (k === 3) out.push(v[0], m[0], m[2], c, m[0], v[1], m[1], c, m[2], m[1], v[2], c, m[0], m[1], m[2], c);
      else if (k === 1) {
        const e = m.findIndex((x) => x >= 0);
        const [a, b, o] = [v[e], v[(e + 1) % 3], v[(e + 2) % 3]];
        out.push(a, m[e], o, c, m[e], b, o, c);
      } else out.push(...v, c);
    }
    this.tris = out;
    return this;
  }

  /** Add ready-made geometry (ears, a nose, tufts of fur) in one color, stiff on one joint. */
  piece(bone: Bone, g: THREE.BufferGeometry, color: string, m: THREE.Matrix4 = new THREE.Matrix4()) {
    const col = this.color(color);
    const base = this.p.length / 3;
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const v = new THREE.Vector3();
    const { position, normal } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m);
      this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(nm);
      this.n.push(v.x, v.y, v.z);
      this.hard.set(base + i, boneIx(bone));
    }
    const n = g.index?.count ?? position.count;
    const flip = m.determinant() < 0;
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [0, 1, 2].map((q) => base + (g.index ? g.index.getX(i + q) : i + q));
      this.tris.push(a, flip ? c : b, flip ? b : c, col);
    }
    return this;
  }

  /**
   * The skinned geometry, raised by `y` (from body space to the ground). `soft`: how far a joint's
   * pull reaches past its own clay, meters.
   */
  finish(y: number, soft = 0.012) {
    const index: number[] = [];
    const verts = new Map<number, number>();
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    const ski: number[] = [];
    const skw: number[] = [];
    const near = new Float32Array(BONES.length);
    const stride = this.colors.length;
    for (let t = 0; t < this.tris.length; t += 4) {
      const c = this.tris[t + 3];
      for (let q = 0; q < 3; q++) {
        const i = this.tris[t + q];
        const key = i * stride + c;
        let o = verts.get(key);
        if (o === undefined) {
          verts.set(key, (o = pos.length / 3));
          const x = this.p[i * 3];
          const yy = this.p[i * 3 + 1];
          const z = this.p[i * 3 + 2];
          pos.push(x, yy + y, z);
          nor.push(this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]);
          col.push(this.colors[c].r, this.colors[c].g, this.colors[c].b);
          const hard = this.hard.get(i);
          if (hard !== undefined) {
            ski.push(hard, 0, 0, 0);
            skw.push(1, 0, 0, 0);
          } else {
            near.fill(1e3);
            for (const p of this.prims) near[p.bone] = Math.min(near[p.bone], Math.max(0, p.d(x, yy, z)));
            const min = Math.min(...near);
            const w = [...near].map((d, b) => ({ b, w: Math.exp(-(d - min) / soft) }));
            w.sort((a, b) => b.w - a.w);
            const sum = w[0].w + w[1].w + w[2].w + w[3].w;
            for (let j = 0; j < 4; j++) {
              ski.push(w[j].b);
              skw.push(w[j].w / sum);
            }
          }
        }
        index.push(o);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(ski, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skw, 4));
    g.setIndex(index);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Where the joints are in the rest pose (body space). The tail runs straight back from `tail`, `step` per joint. */
export interface Joints {
  y: number;
  head: V;
  legs: [V, V];
  ear: V;
  tail: V;
  step: number;
}

const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });

/** The joint groups under `root`, driving one skinned mesh of `geometry`. */
export function rigCat(root: THREE.Group, j: Joints, geometry: THREE.BufferGeometry) {
  const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const body = joint(root, 0, j.y, 0);
  const head = joint(body, ...j.head);
  const legs = j.legs.flatMap(([x, y, z]) => [joint(body, x, y, z), joint(body, -x, y, z)]);
  const ears = [1, -1].map((s) => joint(head, s * j.ear[0] - j.head[0], j.ear[1] - j.head[1], j.ear[2] - j.head[2]));
  const tail = [joint(body, ...j.tail)];
  for (let i = 1; i < 5; i++) tail.push(joint(tail[i - 1], 0, 0, -j.step));
  const bones = [body, head, ...legs, ...tail, ...ears];
  // Bind at the origin: joints inside `root` only count from here on.
  const at = root.matrixWorld.clone();
  const keep = { p: root.position.clone(), r: root.rotation.clone(), parent: root.parent };
  root.removeFromParent();
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);
  const mesh = new THREE.SkinnedMesh(geometry, fur);
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(bones as unknown as THREE.Bone[]), new THREE.Matrix4());
  // Big enough for every pose (three would work it out from the pose it first sees).
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.25, 0), 0.75);
  root.position.copy(keep.p);
  root.rotation.copy(keep.r);
  root.matrixWorld.copy(at);
  keep.parent?.add(root);
  return { body, head, legs, ears, tail, mesh };
}

/** Geometry by model and coat: built the first time a cat wears it, then shared. */
const cache = new Map<string, THREE.BufferGeometry>();
export function cachedClay(key: string, make: () => THREE.BufferGeometry) {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make()));
  return g;
}
