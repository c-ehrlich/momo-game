import * as THREE from "three";
import { RAPIER, type Physics } from "../../../engine/physics";

/**
 * Low-poly shape helpers for the Vienna kit (the same set as the Bangkok kit's, plus colliders,
 * arcs and ribbons). Profiles are drawn as a short list of points and extruded, so a silhouette
 * costs a few dozen triangles instead of a pile of rounded boxes.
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

/** A point on a circle in the xz plane: angle 0 points along +x, π/2 along -z (counterclockwise from above). */
export function onArc(cx: number, cz: number, r: number, a: number): [number, number] {
  return [cx + Math.cos(a) * r, cz - Math.sin(a) * r];
}

/**
 * A flat ribbon along `pts` (xz points at height `y`), `w` wide, 2 triangles per segment, facing up:
 * rail heads, curbs and painted lines that follow a curve.
 */
export function ribbon(pts: readonly THREE.Vector2[], w: number, y = 0, h = 0) {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x;
    const dz = b.y - a.y;
    const l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * (w / 2);
    const nz = (dx / l) * (w / 2);
    const p = pts[i];
    pos.push(p.x + nx, y + h, p.y + nz, p.x - nx, y + h, p.y - nz);
    if (h > 0) pos.push(p.x + nx, y, p.y + nz, p.x - nx, y, p.y - nz);
  }
  const stride = h > 0 ? 4 : 2;
  for (let i = 0; i < n - 1; i++) {
    const a = i * stride;
    const b = (i + 1) * stride;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
    if (h > 0) {
      // Two side walls, so a raised ribbon (a curb) has edges.
      idx.push(a + 2, b + 2, a, a, b + 2, b);
      idx.push(a + 1, b + 1, a + 3, a + 3, b + 1, b + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Points along a circular arc in xz (see `onArc`), `segs` segments. */
export function arcPoints(cx: number, cz: number, r: number, a0: number, a1: number, segs: number) {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i <= segs; i++) {
    const [x, z] = onArc(cx, cz, r, a0 + ((a1 - a0) * i) / segs);
    out.push(new THREE.Vector2(x, z));
  }
  return out;
}

// --- Colliders ---------------------------------------------------------------------------------

/**
 * A simple collision shape in a piece's own space: a box (center and half extents, optionally
 * turned by `ry`) or an upright cylinder (center, half height, radius). Pieces record a few of these
 * on their group (`userData.colliders`) instead of colliding with their meshes, so a whole building
 * costs one to three boxes.
 */
export type KitCollider =
  | { kind: "box"; x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number }
  | { kind: "cyl"; x: number; y: number; z: number; hh: number; r: number };

/** Record colliders on a piece (appends; pieces built from smaller pieces collect them all). */
export function collide(g: THREE.Object3D, ...cs: KitCollider[]) {
  const list = (g.userData.colliders as KitCollider[] | undefined) ?? [];
  list.push(...cs);
  g.userData.colliders = list;
  return g;
}

/** Box collider from min/max corners (easier to read in builders than center + half size). */
export function boxC(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ry = 0): KitCollider {
  return {
    kind: "box",
    x: (x0 + x1) / 2,
    y: (y0 + y1) / 2,
    z: (z0 + z1) / 2,
    hx: Math.abs(x1 - x0) / 2,
    hy: Math.abs(y1 - y0) / 2,
    hz: Math.abs(z1 - z0) / 2,
    ry,
  };
}

const cP = new THREE.Vector3();
const cQ = new THREE.Quaternion();
const cS = new THREE.Vector3();
const cE = new THREE.Euler();

/** World yaw, position and uniform scale of an object (pieces only ever turn about y). */
function placement(o: THREE.Object3D) {
  o.updateWorldMatrix(true, false);
  o.matrixWorld.decompose(cP, cQ, cS);
  cE.setFromQuaternion(cQ, "YXZ");
  return { p: cP.clone(), yaw: cE.y, s: cS.x };
}

function worldOf(c: KitCollider, o: THREE.Object3D) {
  const { p, yaw, s } = placement(o);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  // Rotate the local center about y, then scale and move it.
  const x = p.x + (c.x * cos + c.z * sin) * s;
  const z = p.z + (-c.x * sin + c.z * cos) * s;
  const y = p.y + c.y * s;
  return { x, y, z, yaw, s };
}

/**
 * Create static Rapier colliders for every `userData.colliders` under `root` (the root itself and
 * any descendant, so a row of modules or a corner with its café works), using each object's world
 * placement: position, turn about y and uniform scale. Call it after the piece is placed and added
 * to the scene. Returns how many colliders it made.
 */
export function addColliders(physics: Physics, root: THREE.Object3D) {
  let n = 0;
  root.traverse((o) => {
    if (o.userData.kinematic) return;
    const list = o.userData.colliders as KitCollider[] | undefined;
    if (!list) return;
    for (const c of list) {
      const w = worldOf(c, o);
      if (c.kind === "box") physics.box(w.x, w.y, w.z, c.hx * w.s, c.hy * w.s, c.hz * w.s, w.yaw + (c.ry ?? 0));
      else physics.cylinder(w.x, w.y, w.z, c.hh * w.s, c.r * w.s);
      n++;
    }
  });
  return n;
}

/** How many colliders a piece records (for the kit sheet's labels). */
export function colliderCount(root: THREE.Object3D) {
  let n = 0;
  root.traverse((o) => (n += (o.userData.colliders as KitCollider[] | undefined)?.length ?? 0));
  return n;
}

/**
 * Moving vehicles (the tram, the Fiaker) record colliders like any piece, but in a level they become
 * one kinematic body that follows the model: `sync()` it every frame after moving the group.
 * A kinematic body pushes nothing and the character controller only slides along it, so a vehicle
 * that drives into her would overlap her: the level should stop the vehicle while she stands in its
 * path (check her position against the vehicle's box ahead of it) rather than shove or trap her.
 * Static pieces should use `addColliders` instead.
 */
export function kinematicBody(physics: Physics, root: THREE.Object3D) {
  root.userData.kinematic = true;
  const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  const { s } = placement(root);
  for (const c of (root.userData.colliders as KitCollider[] | undefined) ?? []) {
    const desc =
      c.kind === "box"
        ? RAPIER.ColliderDesc.cuboid(c.hx * s, c.hy * s, c.hz * s).setRotation(
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.ry ?? 0),
          )
        : RAPIER.ColliderDesc.cylinder(c.hh * s, c.r * s);
    physics.world.createCollider(desc.setTranslation(c.x * s, c.y * s, c.z * s), body);
  }
  const sync = () => {
    const { p, yaw } = placement(root);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
    body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  };
  const { p, yaw } = placement(root);
  body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
  body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), true);
  return { body, sync };
}

// --- Arches and frames ---------------------------------------------------------------------------

/** Outline of a round-headed opening `w` wide whose semicircle starts at `spring` (x, y points, bottom at y = 0). */
export function roundArchPts(w: number, spring: number, segs = 8): [number, number][] {
  const r = w / 2;
  const pts: [number, number][] = [[-r, 0]];
  for (let i = 0; i <= segs; i++) {
    const a = Math.PI - (Math.PI * i) / segs;
    pts.push([Math.cos(a) * r, spring + Math.sin(a) * r]);
  }
  pts.push([r, 0]);
  return pts;
}

/** Outline of a Gothic (equilateral) pointed opening `w` wide, its arcs starting at `spring`. */
export function pointedArchPts(w: number, spring: number, segs = 4): [number, number][] {
  const pts: [number, number][] = [[-w / 2, 0]];
  // Left arc: centered on the right springing point, radius w, from 180° to 120°.
  for (let i = 0; i <= segs; i++) {
    const a = Math.PI - ((Math.PI / 3) * i) / segs;
    pts.push([w / 2 + Math.cos(a) * w, spring + Math.sin(a) * w]);
  }
  for (let i = segs - 1; i >= 0; i--) {
    const a = Math.PI - ((Math.PI / 3) * i) / segs;
    pts.push([-(w / 2 + Math.cos(a) * w), spring + Math.sin(a) * w]);
  }
  pts.push([w / 2, 0]);
  return pts;
}

/** A front profile (x, y points) with holes, extruded `depth` along z and centered on z = 0: frames and tracery. */
export function frontWithHoles(
  outer: readonly (readonly [number, number])[],
  holes: readonly (readonly (readonly [number, number])[])[],
  depth: number,
) {
  return cached(`fh${depth}|${outer.join(";")}|${holes.map((h) => h.join(";")).join("/")}`, () => {
    const s = shapeOf(outer);
    for (const h of holes) {
      const p = new THREE.Path();
      h.forEach(([a, b], i) => (i ? p.lineTo(a, b) : p.moveTo(a, b)));
      p.closePath();
      s.holes.push(p);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, steps: 1 });
    g.deleteAttribute("uv");
    g.translate(0, 0, -depth / 2);
    return g;
  });
}

/**
 * Inside of a barrel vault (a carriage passage's ceiling): a half cylinder of radius `r` whose axis
 * runs along z from 0 to -len at y = 0, faces pointing in. `segs` facets.
 */
export function vault(r: number, len: number, segs = 8) {
  return cached(`vault${r},${len},${segs}`, () => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (Math.PI * i) / segs;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      pos.push(x, y, 0, x, y, -len);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

/** A lathe (profile of (radius, y) points, bottom to top) with few sides: domes, urns, figures. */
export function lathe(pts: readonly (readonly [number, number])[], seg = 8) {
  return cached(`lathe${seg}|${pts.join(";")}`, () => {
    const g = new THREE.LatheGeometry(
      pts.map(([r, y]) => new THREE.Vector2(r, y)),
      seg,
    );
    g.deleteAttribute("uv");
    return g;
  });
}

/**
 * Boxes standing in for a curved wall: `n` chords of the arc around (cx, cz) from angle a0 to a1
 * (see `onArc`), each reaching `depth` inward from the curve, between heights y0 and y1.
 */
export function arcColliders(
  cx: number,
  cz: number,
  r: number,
  a0: number,
  a1: number,
  n: number,
  depth: number,
  y0: number,
  y1: number,
): KitCollider[] {
  const out: KitCollider[] = [];
  const half = Math.abs(a1 - a0) / n / 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / n;
    const d = r - depth / 2;
    const [x, z] = onArc(cx, cz, d, a);
    out.push({
      kind: "box",
      x,
      y: (y0 + y1) / 2,
      z,
      hx: r * Math.sin(half) + 0.05,
      hy: (y1 - y0) / 2,
      hz: depth / 2,
      ry: Math.atan2(Math.cos(a), -Math.sin(a)),
    });
  }
  return out;
}
