import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { GameCtx } from "./context";

/** Grass edge of the island. The beach runs a few meters past this. */
export const ISLAND_R = 40;
export const BOUNDS_R = 43;

/** Keep her within `r` of the center. */
export function circleBounds(r: number) {
  return (p: THREE.Vector3) => {
    const d = Math.hypot(p.x, p.z);
    if (d > r) {
      p.x *= r / d;
      p.z *= r / d;
    }
  };
}

/** Keep her inside a rectangle. */
export function rectBounds(x0: number, x1: number, z0: number, z1: number) {
  return (p: THREE.Vector3) => {
    p.x = Math.min(x1, Math.max(x0, p.x));
    p.z = Math.min(z1, Math.max(z0, p.z));
  };
}

/**
 * Ground from a height function, for islands that aren't a flat disc (canals, ponds, square
 * airport islands). Builds a vertex-colored grid mesh and a matching triangle-mesh collider.
 * The grid has a line every `step` meters plus at each of `extraX` / `extraZ`: put two lines a few
 * centimeters apart where the height jumps (a canal wall) to get a sharp edge.
 */
export function buildTerrain(
  ctx: GameCtx,
  o: {
    half: number;
    step: number;
    extraX?: number[];
    extraZ?: number[];
    height: (x: number, z: number) => number;
    color: (x: number, z: number, y: number, out: THREE.Color) => void;
  },
) {
  const axis = (extra: number[] = []) => {
    const v = new Set<number>();
    for (let a = -o.half; a <= o.half + 1e-6; a += o.step) v.add(Math.round(a * 1000) / 1000);
    for (const e of extra) if (Math.abs(e) <= o.half) v.add(e);
    return [...v].sort((a, b) => a - b);
  };
  const xs = axis(o.extraX);
  const zs = axis(o.extraZ);
  const nx = xs.length;
  const nz = zs.length;
  const pos = new Float32Array(nx * nz * 3);
  const col = new Float32Array(nx * nz * 3);
  const c = new THREE.Color();
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const x = xs[i];
      const z = zs[j];
      const y = o.height(x, z);
      pos.set([x, y, z], k * 3);
      o.color(x, z, y, c);
      col.set([c.r, c.g, c.b], k * 3);
    }
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let n = 0;
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const d = a + nx;
      const e = d + 1;
      idx.set([a, d, b, b, d, e], n);
      n += 6;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  ctx.scene.add(ground);
  ctx.physics.trimesh(pos, idx);
  return ground;
}

export function isBlocked(ctx: GameCtx, x: number, z: number, pad = 0) {
  for (const b of ctx.blocked) if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) return true;
  return false;
}

export function buildGround(ctx: GameCtx) {
  // Island profile: flat grass, a gentle beach, then a drop under the water.
  const pts: THREE.Vector2[] = [];
  for (let r = 0; r <= ISLAND_R; r += 2) pts.push(new THREE.Vector2(r, 0));
  pts.push(new THREE.Vector2(ISLAND_R + 1.5, -0.04));
  pts.push(new THREE.Vector2(ISLAND_R + 3, -0.1));
  pts.push(new THREE.Vector2(ISLAND_R + 4.5, -0.3));
  pts.push(new THREE.Vector2(ISLAND_R + 6, -0.8));
  pts.push(new THREE.Vector2(ISLAND_R + 8, -2.5));
  pts.reverse(); // LatheGeometry wants bottom-to-top for outward normals.
  const g = new THREE.LatheGeometry(pts, 96);
  const p = g.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const grassA = new THREE.Color("#a6d97a");
  const grassB = new THREE.Color("#8fcc68");
  const sand = new THREE.Color("#f4e3b5");
  const wet = new THREE.Color("#d9c08f");
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const r = Math.hypot(x, z);
    const n = Math.sin(x * 0.21 + Math.sin(z * 0.13) * 2) * Math.cos(z * 0.17 + Math.sin(x * 0.09) * 2);
    c.copy(grassA).lerp(grassB, 0.5 + 0.5 * n);
    if (r > ISLAND_R - 0.5) c.copy(sand);
    if (r > ISLAND_R + 4) c.copy(wet);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  ctx.scene.add(ground);
  ctx.physics.cylinder(0, -1, 0, 1, BOUNDS_R + 1);
}

/** The sea, with a ring of foam around a round island (`foamR` = null for no ring). */
export function buildWater(ctx: GameCtx, o: { y?: number; color?: string; foamR?: number | null } = {}) {
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(700, 64),
    new THREE.MeshStandardMaterial({
      color: o.color ?? "#5cc6dc",
      roughness: 0.2,
      metalness: 0,
      transparent: true,
      opacity: 0.9,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = o.y ?? -0.35;
  ctx.scene.add(water);
  const foamR = o.foamR === undefined ? ISLAND_R + 4.2 : o.foamR;
  if (foamR === null) return water;

  const foam = new THREE.Mesh(
    new THREE.RingGeometry(foamR, foamR + 0.8, 96),
    // No depth, or the ink outlines would trace its soft edge.
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.7, depthWrite: false }),
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = -0.3;
  foam.userData.dynamic = true;
  ctx.scene.add(foam);
  ctx.updaters.push((_dt, t) => {
    const s = 1 + Math.sin(t * 0.9) * 0.012;
    foam.scale.set(s, s, 1);
    (foam.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(t * 0.9 + 1) * 0.25;
  });
  return water;
}

/** Drifting clouds. Returns them, for a level that wants a clear sky for a while. */
export function buildClouds(ctx: GameCtx, rnd: () => number): THREE.Mesh[] {
  const m = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 1,
    emissive: "#ffffff",
    emissiveIntensity: 0.35,
    fog: false,
  });
  m.userData.cloud = true;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.IcosahedronGeometry(1, 2);
    s.scale(1.6 - Math.abs(i - 2) * 0.3, 1.0 - Math.abs(i - 2) * 0.15, 1.1);
    s.translate((i - 2) * 1.4, Math.abs(i - 2) * -0.2, (rnd() - 0.5) * 0.6);
    parts.push(s);
  }
  const cloudGeo = mergeGeometries(parts)!;
  const clouds: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) {
    const c = new THREE.Mesh(cloudGeo, m);
    const a = rnd() * Math.PI * 2;
    const r = 120 + rnd() * 140;
    c.position.set(Math.cos(a) * r, 45 + rnd() * 40, Math.sin(a) * r);
    c.scale.setScalar(4 + rnd() * 5);
    c.rotation.y = rnd() * Math.PI;
    c.userData.dynamic = true;
    ctx.scene.add(c);
    clouds.push(c);
  }
  ctx.updaters.push((dt) => {
    for (const c of clouds) {
      c.position.x += dt * 1.2;
      if (c.position.x > 300) c.position.x = -300;
    }
  });
  return clouds;
}

/**
 * Forested mountains across the water, like the hills that ring Konan. Open water stays to the
 * north-west (where Lake Biwa would be). Layers fade toward the sky color with distance.
 */
export function buildMountains(ctx: GameCtx, rnd: () => number) {
  const haze = new THREE.Color("#cfe3ea");
  const layers = [
    { r: 175, h: [28, 45], col: "#5f9a5f", fade: 0.12, n: 9 },
    { r: 235, h: [40, 70], col: "#6b9c78", fade: 0.38, n: 9 },
    { r: 300, h: [55, 90], col: "#86aa98", fade: 0.6, n: 8 },
  ];
  const meshes: THREE.BufferGeometry[] = [];
  for (const [li, L] of layers.entries()) {
    const base = new THREE.Color(L.col).lerp(haze, L.fade);
    for (let i = 0; i < L.n; i++) {
      // Arc from roughly north-east, around the east and south, to the west. Skip the north-west.
      const a = -0.6 + (i / L.n) * Math.PI * 1.35 + (rnd() - 0.5) * 0.25 + li * 0.13;
      const h = L.h[0] + rnd() * (L.h[1] - L.h[0]);
      const w = h * (2.4 + rnd() * 1.4);
      const g = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const p = g.attributes.position;
      const colors = new Float32Array(p.count * 3);
      const c = new THREE.Color();
      const seed = rnd() * 100;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k);
        const y = p.getY(k);
        const z = p.getZ(k);
        const n = 1 + 0.18 * Math.sin(x * 5 + seed) * Math.cos(z * 4 + seed) + 0.08 * Math.sin(x * 13 + z * 11 + seed);
        p.setXYZ(k, x * w * n, y * h * n, z * w * 0.55 * n);
        c.copy(base).multiplyScalar(0.85 + 0.25 * y);
        colors.set([c.r, c.g, c.b], k * 3);
      }
      g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      g.deleteAttribute("uv");
      g.rotateY(-a + Math.PI / 2);
      g.translate(Math.cos(a) * L.r, -1, Math.sin(a) * L.r);
      g.computeVertexNormals();
      meshes.push(g);
    }
  }
  const merged = mergeGeometries(meshes)!;
  const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false }));
  m.userData.dynamic = true; // already one mesh; keep it out of static batching
  ctx.scene.add(m);
}

const uTime = { value: 0 };

/** Wind sway done in the vertex shader for instanced plants, so thousands of them cost nothing on the CPU. */
export function swayMaterial(color: THREE.ColorRepresentation, rough = 1, strength = 0.6) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      vec2 wp = instanceMatrix[3].xz;
      float w = sin(uTime * 1.8 + wp.x * 0.35 + wp.y * 0.25) * 0.5 + sin(uTime * 3.1 + wp.x) * 0.15;
      transformed.x += w * position.y * ${strength.toFixed(2)};
      transformed.z += w * position.y * ${(strength * 0.5).toFixed(2)};`,
      );
  };
  // The shader text depends on strength, so programs must not be shared across strengths.
  m.customProgramCacheKey = () => `sway${strength.toFixed(2)}`;
  m.userData.foliage = true; // styles can keep ink outlines off thin plants
  return m;
}

export function startSway(ctx: GameCtx) {
  ctx.updaters.push((_dt, t) => (uTime.value = t));
}

export type FlowerSpot = { x: number; z: number; y: number; color: string; s: number };

/**
 * Grass tufts and wildflowers scattered over the island, avoiding `ctx.blocked`. `r` is the radius
 * to scatter in; `inside` can restrict it further (only in the park, say).
 */
export function plantGrass(
  ctx: GameCtx,
  rnd: () => number,
  extraFlowers: FlowerSpot[],
  count = 1300,
  o: { r?: number; inside?: (x: number, z: number) => boolean; flowers?: number; greens?: string[] } = {},
) {
  const R = o.r ?? ISLAND_R - 1;
  const ok = (x: number, z: number) => !isBlocked(ctx, x, z) && (!o.inside || o.inside(x, z));
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const b = new THREE.ConeGeometry(0.035, 0.32, 4, 1);
    b.translate(0, 0.16, 0);
    b.rotateZ((i - 1) * 0.35);
    b.rotateY(i * 2.1);
    blades.push(b);
  }
  const tuftGeo = mergeGeometries(blades)!;
  const spots: { x: number; z: number; y: number }[] = [];
  let tries = 0;
  while (spots.length < count && tries < count * 6) {
    tries++;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * R;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!ok(x, z)) continue;
    spots.push({ x, z, y: ctx.physics.groundY(x, z, 3) });
  }
  const tufts = new THREE.InstancedMesh(tuftGeo, swayMaterial("#ffffff"), spots.length);
  const greens = (o.greens ?? ["#86c75f", "#9bd46f", "#78bb55", "#a9dc7c"]).map((c) => new THREE.Color(c));
  const d = new THREE.Object3D();
  spots.forEach((s, i) => {
    d.position.set(s.x, s.y, s.z);
    d.rotation.set(0, rnd() * 6, 0);
    d.scale.setScalar(0.7 + rnd() * 0.8);
    d.updateMatrix();
    tufts.setMatrixAt(i, d.matrix);
    tufts.setColorAt(i, greens[Math.floor(rnd() * greens.length)]);
  });
  tufts.receiveShadow = true;
  ctx.scene.add(tufts);

  const flowers = [...extraFlowers];
  const wild = ["#ffffff", "#ffd166", "#ff9fc0", "#c9b6ff"];
  for (let i = 0; i < (o.flowers ?? 220); i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * R;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!ok(x, z)) continue;
    flowers.push({
      x,
      z,
      y: ctx.physics.groundY(x, z, 3),
      color: wild[Math.floor(rnd() * wild.length)],
      s: 0.8 + rnd() * 0.5,
    });
  }
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.26, 4).translate(0, 0.13, 0);
  const headGeo = new THREE.CylinderGeometry(0.065, 0.04, 0.025, 7).translate(0, 0.27, 0);
  const stems = new THREE.InstancedMesh(stemGeo, swayMaterial("#6fb24f"), flowers.length);
  const heads = new THREE.InstancedMesh(headGeo, swayMaterial("#ffffff", 0.8), flowers.length);
  const centers = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.026, 0).translate(0, 0.29, 0),
    swayMaterial("#ffc93c", 0.8),
    flowers.length,
  );
  const col = new THREE.Color();
  flowers.forEach((f, i) => {
    d.position.set(f.x, f.y, f.z);
    d.rotation.set(0, rnd() * 6, 0);
    d.scale.setScalar(f.s);
    d.updateMatrix();
    stems.setMatrixAt(i, d.matrix);
    heads.setMatrixAt(i, d.matrix);
    centers.setMatrixAt(i, d.matrix);
    heads.setColorAt(i, col.set(f.color));
  });
  for (const m of [stems, heads, centers]) {
    m.receiveShadow = true;
    ctx.scene.add(m);
  }
}

/** Rice plants: thin blades in rows, swaying together like a field in the wind. */
export function plantRice(ctx: GameCtx, spots: { x: number; z: number; s: number }[], rnd: () => number) {
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.ConeGeometry(0.022, 0.55, 3, 1);
    b.translate(0, 0.27, 0);
    b.rotateZ(0.22 + rnd() * 0.1);
    b.rotateY((i / 4) * Math.PI * 2);
    blades.push(b);
  }
  const g = mergeGeometries(blades)!;
  const mesh = new THREE.InstancedMesh(g, swayMaterial("#ffffff", 0.9, 0.35), spots.length);
  const cols = ["#9cc95a", "#a9d062", "#b8d46c", "#c6d674"].map((c) => new THREE.Color(c));
  const d = new THREE.Object3D();
  spots.forEach((s, i) => {
    d.position.set(s.x, 0.02, s.z);
    d.rotation.set(0, rnd() * 6, 0);
    d.scale.set(s.s, s.s * (0.9 + rnd() * 0.25), s.s);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
    mesh.setColorAt(i, cols[Math.floor(rnd() * cols.length)]);
  });
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);
}
