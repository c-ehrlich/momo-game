import * as THREE from "three";
import { SHADOW_ONLY } from "./kit";

/** Size of a cell (meters), and cells along the side of a chunk. */
const CELL = 0.25;
const SIDE = 8;
/** Triangles are marked in steps this long. */
const FINE = CELL * 0.7;
const CHUNK = CELL * SIDE;
/** Surface is counted in these units (m²) per cell, and a cell with less than `SOLID` lets the view through (wires, twigs). */
const UNIT = 0.0002;
const SOLID = 0.02 / UNIT;
/** Only what's within this many meters of the middle and below this height matters to the camera. */
const REACH = 100;
const TOP = 24;
/** Triangles bigger than this are ground or backdrop; colliders cover those. */
const HUGE = 45;
/** Things with a smaller radius than this never hide her. */
const TINY = 0.12;
const ball = new THREE.Sphere();
/** Around her head nothing blocks: she may stand in a bush or right under a sign. */
const START = 0.5;

/**
 * What's drawn in a level, as a coarse grid of cells with something in them. Many things that hide
 * her have no collider (awnings, arches, tree crowns), so the camera can't find them with physics
 * alone. Holds the static scenery: not what moves, not glass, not grass (`userData.foliage`).
 */
export class SightGrid {
  private chunks = new Map<number, Uint16Array>();
  /** The chunk marked last: neighbors in a mesh are mostly in the same one. */
  private lastKey = -1;
  private last: Uint16Array = new Uint16Array(0);
  /** Corners in world space, reused from mesh to mesh. */
  private corners = new Float32Array(30000);

  constructor(scenery: readonly THREE.Object3D[], middle: THREE.Vector3) {
    const m = new THREE.Matrix4();
    const visit = (o: THREE.Object3D) => {
      const inst = o as THREE.InstancedMesh;
      // Every tree of a grove once, in its simple build (see `Grove`).
      const trees = inst.isInstancedMesh && o.layers.mask === 1 << SHADOW_ONLY;
      if (!o.visible || o.userData.foliage || (o.userData.dynamic && !trees)) return;
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh && (trees || solid(mesh))) {
        if (inst.isInstancedMesh)
          for (let i = 0; i < inst.count; i++) {
            inst.getMatrixAt(i, m);
            this.add(mesh.geometry, m.premultiply(o.matrixWorld), middle);
          }
        else this.add(mesh.geometry, o.matrixWorld, middle);
      }
      for (const c of o.children) visit(c);
    };
    for (const o of scenery) {
      o.updateMatrixWorld(true);
      visit(o);
    }
  }

  /** Distance along `dir` (unit length) to the first thing drawn there, or null. */
  cast(o: THREE.Vector3, dir: THREE.Vector3, max: number): number | null {
    let free = false;
    for (let t = START; t < max; t += CELL * 0.45) {
      const hit = this.at(o.x + dir.x * t, o.y + dir.y * t, o.z + dir.z * t);
      if (!hit) free = true;
      else if (free) return t;
    }
    return null;
  }

  private at(x: number, y: number, z: number) {
    const c = this.chunks.get(chunkKey(x, y, z));
    return c !== undefined && c[cellIndex(x, y, z)] >= SOLID;
  }

  private mark(x: number, y: number, z: number, area: number) {
    const key = chunkKey(x, y, z);
    if (key !== this.lastKey) {
      let c = this.chunks.get(key);
      if (!c) this.chunks.set(key, (c = new Uint16Array(SIDE ** 3)));
      this.last = c;
      this.lastKey = key;
    }
    const i = cellIndex(x, y, z);
    this.last[i] = Math.min(60000, this.last[i] + area / UNIT + 0.5);
  }

  private add(g: THREE.BufferGeometry, m: THREE.Matrix4, middle: THREE.Vector3) {
    const pos = g.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) return;
    // Far away, too high or too small to hide her: skip the whole thing.
    if (!g.boundingSphere) g.computeBoundingSphere();
    ball.copy(g.boundingSphere!).applyMatrix4(m);
    if (
      ball.radius < TINY ||
      ball.center.y - ball.radius > TOP ||
      Math.abs(ball.center.x - middle.x) - ball.radius > REACH ||
      Math.abs(ball.center.z - middle.z) - ball.radius > REACH
    )
      return;
    // All corners in world space once, then triangle by triangle.
    const n3 = pos.count * 3;
    if (this.corners.length < n3) this.corners = new Float32Array(n3);
    const p = this.corners;
    const e = m.elements;
    const raw = pos.array instanceof Float32Array && !("isInterleavedBufferAttribute" in pos) ? pos.array : null;
    const step = pos.itemSize;
    for (let i = 0, k = 0; i < pos.count; i++, k += 3) {
      const x = raw ? raw[i * step] : pos.getX(i);
      const y = raw ? raw[i * step + 1] : pos.getY(i);
      const z = raw ? raw[i * step + 2] : pos.getZ(i);
      p[k] = e[0] * x + e[4] * y + e[8] * z + e[12];
      p[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      p[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    const index = g.index?.array;
    const end = Math.min(index ? index.length : pos.count, g.drawRange.start + g.drawRange.count);
    for (let i = g.drawRange.start; i + 2 < end; i += 3) {
      const a = (index ? index[i] : i) * 3;
      const b = (index ? index[i + 1] : i + 1) * 3;
      const c = (index ? index[i + 2] : i + 2) * 3;
      const ax = p[a];
      const ay = p[a + 1];
      const az = p[a + 2];
      if (ay > TOP || Math.abs(ax - middle.x) > REACH || Math.abs(az - middle.z) > REACH) continue;
      const ux = p[b] - ax;
      const uy = p[b + 1] - ay;
      const uz = p[b + 2] - az;
      const wx = p[c] - ax;
      const wy = p[c + 1] - ay;
      const wz = p[c + 2] - az;
      const nx = uy * wz - uz * wy;
      const ny = uz * wx - ux * wz;
      const nz = ux * wy - uy * wx;
      const area = Math.sqrt(nx * nx + ny * ny + nz * nz) / 2;
      const uu = ux * ux + uy * uy + uz * uz;
      const ww = wx * wx + wy * wy + wz * wz;
      const vv = (ux - wx) ** 2 + (uy - wy) ** 2 + (uz - wz) ** 2;
      const long = Math.sqrt(Math.max(uu, ww, vv));
      if (long > HUGE) continue;
      if (long <= FINE) {
        this.mark(ax + (ux + wx) / 3, ay + (uy + wy) / 3, az + (uz + wz) / 3, area);
        continue;
      }
      // Rows along the longest side, up to the corner opposite: long thin trims take few steps.
      const from = vv >= uu && vv >= ww ? b : uu >= ww ? a : c;
      const to = from === a ? b : from === b ? c : a;
      const tip = from === a ? c : from === b ? a : b;
      const height = (2 * area) / long;
      const rows = Math.ceil(height / FINE);
      for (let r = 0; r < rows; r++) {
        const up = (r + 0.5) / rows;
        const n = Math.ceil((long * (1 - up)) / FINE);
        const part = (long * (1 - up) * height) / rows / n;
        for (let s = 0; s < n; s++) {
          const k = ((s + 0.5) / n) * (1 - up);
          const f = 1 - up - k;
          this.mark(
            p[from] * f + p[to] * k + p[tip] * up,
            p[from + 1] * f + p[to + 1] * k + p[tip + 1] * up,
            p[from + 2] * f + p[to + 2] * k + p[tip + 2] * up,
            part,
          );
        }
      }
    }
  }
}

/** Something she can't be seen through. A styled mesh shows a variant of its own material: go by its own. */
function solid(mesh: THREE.Mesh) {
  if (!mesh.layers.isEnabled(0)) return false;
  const m = (mesh.userData.baseMat as THREE.Material | undefined) ?? mesh.material;
  return !Array.isArray(m) && !m.transparent && m.depthWrite;
}

const cell = (v: number) => Math.floor(v / CELL) & (SIDE - 1);
const cellIndex = (x: number, y: number, z: number) => cell(x) + SIDE * (cell(y) + SIDE * cell(z));
const chunk = (v: number) => (Math.floor(v / CHUNK) + 512) & 1023;
const chunkKey = (x: number, y: number, z: number) => chunk(x) + 1024 * (chunk(y) + 1024 * chunk(z));
