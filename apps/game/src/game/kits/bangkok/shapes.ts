import * as THREE from "three";

/**
 * Low-poly shape helpers for the Bangkok kit. Profiles are drawn as a short list of points and
 * extruded, so a silhouette costs a few dozen triangles instead of a pile of rounded boxes.
 */

const cache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = cache.get(key);
  if (!g) {
    g = make();
    cache.set(key, g);
  }
  return g;
}

function shapeOf(pts: readonly (readonly [number, number])[]) {
  const s = new THREE.Shape();
  pts.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b)));
  s.closePath();
  return s;
}

function extrude(pts: readonly (readonly [number, number])[], depth: number) {
  const g = new THREE.ExtrudeGeometry(shapeOf(pts), { depth, bevelEnabled: false, steps: 1 });
  g.deleteAttribute("uv");
  return g;
}

/**
 * Side profile: points are (z, y), with +z forward. Extruded `width` across x, centered on x = 0.
 * The usual way to get a car, a cab nose or a stair flight in one piece.
 */
export function sideProfile(pts: readonly (readonly [number, number])[], width: number) {
  return cached(`side${width}|${pts.join(";")}`, () => {
    const g = extrude(pts, width);
    g.rotateY(-Math.PI / 2);
    g.translate(width / 2, 0, 0);
    return g;
  });
}

/** Front profile: points are (x, y). Extruded `depth` along z, centered on z = 0 (a viaduct deck, a pier cap). */
export function frontProfile(pts: readonly (readonly [number, number])[], depth: number) {
  return cached(`front${depth}|${pts.join(";")}`, () => {
    const g = extrude(pts, depth);
    g.translate(0, 0, -depth / 2);
    return g;
  });
}

/** Top-down outline: points are (x, z). Extruded `height` up from y = 0 (a boat hull). */
export function topProfile(pts: readonly (readonly [number, number])[], height: number) {
  return cached(`top${height}|${pts.join(";")}`, () => {
    const g = extrude(
      pts.map(([x, z]) => [x, -z] as const),
      height,
    );
    g.rotateX(-Math.PI / 2);
    return g;
  });
}

/** Low cylinder with few sides (a square pole is `seg = 4`). */
export function lowCyl(rt: number, rb: number, h: number, seg = 6, open = false) {
  return cached(`lcyl${rt},${rb},${h},${seg},${open}`, () => {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
    g.deleteAttribute("uv");
    return g;
  });
}

/** Bottom half of a low sphere (a wok, a bowl). */
export function bowl(r: number, seg = 8) {
  return cached(`bowl${r},${seg}`, () => {
    const g = new THREE.SphereGeometry(r, seg, 3, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    g.deleteAttribute("uv");
    return g;
  });
}

/** Thin ring (a bicycle-style cart wheel). */
export function ring(r: number, tube: number, seg = 12) {
  return cached(`ring${r},${tube},${seg}`, () => {
    const g = new THREE.TorusGeometry(r, tube, 3, seg);
    g.deleteAttribute("uv");
    return g;
  });
}

/** Low sphere (an icosahedron: 20 triangles at detail 0, 80 at detail 1). */
export function blob(r: number, detail = 0) {
  return cached(`blob${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail));
}

/** A broad leaf: a flattened diamond (8 triangles), base at the origin, pointing along +z. */
export function leafGeo(len: number, w: number) {
  return cached(`leaf${len},${w}`, () => {
    const g = new THREE.OctahedronGeometry(1, 0);
    g.scale(w / 2, 0.03, len / 2);
    g.translate(0, 0, len / 2);
    g.deleteAttribute("uv");
    return g;
  });
}

/**
 * A sagging cable from `a` to `b` (a parabola dropping `drop` meters in the middle), as a thin tube
 * with a triangular cross-section: 6 triangles per segment.
 */
export function sagCable(a: THREE.Vector3, b: THREE.Vector3, drop: number, r = 0.022, segs = 8) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -4 * drop * t * (1 - t), 0)));
  }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, r, 3, false);
  g.deleteAttribute("uv");
  return g;
}

/** Triangles drawn for `root`, counting every instance of instanced meshes. */
export function triCount(root: THREE.Object3D) {
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    const g = m.geometry;
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    n += tris * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
  });
  return Math.round(n);
}

/**
 * Repeated parts (stools, balusters, AC units, garland beads) collected into one `InstancedMesh`
 * per kind. A builder adds instances in its own space; `flush(parent)` adds the meshes to `parent`.
 * Pass one `Repeats` through several builders (a shophouse row) to share the draw calls; `origin`
 * is where the builder's own space sits inside that parent.
 */
export class Repeats {
  private kinds = new Map<
    string,
    { geom: THREE.BufferGeometry; mat: THREE.Material; m: THREE.Matrix4[]; c: (THREE.Color | null)[]; cast: boolean }
  >();
  origin = new THREE.Matrix4();

  add(
    key: string,
    geom: () => THREE.BufferGeometry,
    mat: () => THREE.Material,
    matrix: THREE.Matrix4,
    color?: THREE.ColorRepresentation,
    cast = true,
  ) {
    let k = this.kinds.get(key);
    if (!k) this.kinds.set(key, (k = { geom: geom(), mat: mat(), m: [], c: [], cast }));
    k.m.push(new THREE.Matrix4().multiplyMatrices(this.origin, matrix));
    k.c.push(color === undefined ? null : new THREE.Color(color));
  }

  flush(parent: THREE.Object3D) {
    for (const k of this.kinds.values()) {
      const mesh = new THREE.InstancedMesh(k.geom, k.mat, k.m.length);
      mesh.castShadow = k.cast;
      mesh.receiveShadow = true;
      const anyColor = k.c.some((c) => c);
      k.m.forEach((mtx, i) => {
        mesh.setMatrixAt(i, mtx);
        if (anyColor) mesh.setColorAt(i, k.c[i] ?? new THREE.Color("#ffffff"));
      });
      mesh.computeBoundingSphere();
      parent.add(mesh);
    }
    this.kinds.clear();
  }

  /**
   * Like `flush`, but as plain meshes, one per copy, for `bakeStatic` to merge with the rest of the
   * world (a static piece with only a few of each part costs fewer draw calls baked than
   * instanced). Parts with per-copy colors stay instanced.
   */
  flushMerged(parent: THREE.Object3D) {
    for (const [key, k] of this.kinds) {
      if (k.c.some((c) => c)) continue;
      for (const mtx of k.m) {
        const mesh = new THREE.Mesh(k.geom, k.mat);
        mtx.decompose(mesh.position, mesh.quaternion, mesh.scale);
        mesh.castShadow = k.cast;
        mesh.receiveShadow = true;
        parent.add(mesh);
      }
      this.kinds.delete(key);
    }
    this.flush(parent);
  }
}

/** Build into `rep` if one is given; otherwise into a private one flushed into `g`. */
export function withRepeats(g: THREE.Group, rep: Repeats | undefined, build: (rep: Repeats) => void) {
  if (rep) return build(rep);
  const own = new Repeats();
  build(own);
  own.flush(g);
}

const yxQ = new THREE.Quaternion();
const yxE = new THREE.Euler();
/** Matrix that tilts by `rx` first, then turns by `ry` (leaves in a rosette, horns on a roof). */
export function yx(x: number, y: number, z: number, ry: number, rx: number, s = 1) {
  yxQ.setFromEuler(yxE.set(rx, ry, 0, "YXZ"));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), yxQ, new THREE.Vector3(s, s, s));
}

/** An axis-aligned rectangle on the ground (x and z). */
export type Rect = { x0: number; x1: number; z0: number; z1: number };

/**
 * `r` minus `holes`, as a few rectangles: cut along every hole edge, drop the cells inside a hole,
 * then merge what's left into strips. For a slab or floor with a pool or a shaft cut out of it.
 */
export function rectsAround(r: Rect, holes: readonly Rect[]): Rect[] {
  const hs = holes
    .map((h) => ({
      x0: Math.max(h.x0, r.x0),
      x1: Math.min(h.x1, r.x1),
      z0: Math.max(h.z0, r.z0),
      z1: Math.min(h.z1, r.z1),
    }))
    .filter((h) => h.x1 - h.x0 > 1e-3 && h.z1 - h.z0 > 1e-3);
  const cuts = (a: number, b: number, k: "x" | "z") =>
    [...new Set([a, b, ...hs.flatMap((h) => (k === "x" ? [h.x0, h.x1] : [h.z0, h.z1]))])].sort((p, q) => p - q);
  const xs = cuts(r.x0, r.x1, "x");
  const zs = cuts(r.z0, r.z1, "z");
  const rows: Rect[] = [];
  for (let j = 0; j < zs.length - 1; j++) {
    let run: Rect | null = null;
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2;
      const cz = (zs[j] + zs[j + 1]) / 2;
      if (hs.some((h) => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1)) {
        if (run) rows.push(run);
        run = null;
      } else if (run) run.x1 = xs[i + 1];
      else run = { x0: xs[i], x1: xs[i + 1], z0: zs[j], z1: zs[j + 1] };
    }
    if (run) rows.push(run);
  }
  // Stack strips with the same span along x into one.
  const out: Rect[] = [];
  for (const s of rows) {
    const above = out.find((o) => o.x0 === s.x0 && o.x1 === s.x1 && Math.abs(o.z1 - s.z0) < 1e-6);
    if (above) above.z1 = s.z1;
    else out.push({ ...s });
  }
  return out;
}
