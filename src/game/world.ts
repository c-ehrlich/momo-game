import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, mat, part, seeded } from "../engine/kit";
import type { GameCtx } from "./context";
import { house, shop, crate, bench, lamp, postBox, utilityPoles, vendingMachine, ball, tree, rock, shrine, station } from "./props";

/** Grass edge of the island. The beach runs a few meters past this. */
export const ISLAND_R = 40;
export const BOUNDS_R = 43;

/**
 * A generic sandbox neighborhood for tuning the feel: a street, houses, a shop with a climbable
 * roof, a park with a hill, a shrine on a raised platform, and a station. Real places come later.
 */
export function buildWorld(ctx: GameCtx, onStamp: () => boolean) {
  const rnd = seeded(7);
  const { scene, physics, inst } = ctx;

  inst.define("trunk", geo.cyl(0.13, 0.2, 1.5, 8), mat("#a87a55"));
  inst.define("canopy", new THREE.IcosahedronGeometry(1, 2), mat("#ffffff", { rough: 0.9 }));
  inst.define("rock", new THREE.IcosahedronGeometry(1, 1), mat("#ffffff", { rough: 0.95 }));

  buildGround(ctx);
  buildWater(ctx);
  buildClouds(ctx, rnd);

  // --- Street ---
  part(scene, geo.rbox(70, 0.04, 6, 0.02), mat("#7c8592", { rough: 0.95 }), 0, 0.02, 0, { shadow: false });
  for (let x = -32; x <= 32; x += 3) {
    if (Math.abs(x) < 3) continue;
    part(scene, geo.rbox(1.4, 0.02, 0.14, 0.01), mat("#f5f1e8"), x, 0.045, 0, { shadow: false });
  }
  for (let i = -2; i <= 2; i++) part(scene, geo.rbox(0.5, 0.02, 5, 0.01), mat("#f5f1e8"), i * 1.0, 0.045, 0, { shadow: false });
  for (const s of [1, -1]) {
    part(scene, geo.rbox(70, 0.14, 1.5, 0.04), mat("#e7dfd0"), 0, 0.07, s * 3.75, { shadow: false });
    physics.box(0, 0.07, s * 3.75, 35, 0.07, 0.75);
  }
  ctx.blocked.push({ x0: -36, x1: 36, z0: -4.8, z1: 4.8 });

  // --- North side (fronts face the street, +z) ---
  house(ctx, -26, -8, { w: 6, d: 5, h: 3.4, rot: 0, wall: "#f4ead8", roof: "#5b6f99" });
  house(ctx, -17, -8, { w: 5.5, d: 5, h: 5.4, rot: 0, wall: "#fbe3d0", roof: "#8c4a3c" });
  shop(ctx, -6, -8.7, { w: 7, d: 6, h: 3.0, wall: "#fffaf2", stripe: ["#3fa37a", "#ffffff"], sign: "おみせ" });
  // Crates up to the shop roof: 0.7 → 1.4 → 2.1 → roof at 3.0.
  const sx = -6 - 3.5;
  crate(ctx, sx - 2.0, 0, -6.2);
  crate(ctx, sx - 1.25, 0, -7.0);
  crate(ctx, sx - 1.25, 0.7, -7.0);
  crate(ctx, sx - 0.4, 0, -7.8);
  crate(ctx, sx - 0.4, 0.7, -7.8);
  crate(ctx, sx - 0.4, 1.4, -7.8);
  vendingMachine(ctx, -1.7, -5.25, 0, "#e94b4b");
  vendingMachine(ctx, -0.6, -5.25, 0, "#3f7fd6");
  house(ctx, 7, -8, { w: 6, d: 5, h: 5.4, rot: 0, wall: "#e3eef2", roof: "#4a5a73" });
  house(ctx, 16, -8, { w: 5, d: 5, h: 3.4, rot: 0, wall: "#fff3c4", roof: "#c0563f" });
  station(ctx, 28, -7.6, onStamp);
  postBox(ctx, 22.5, -5.0);
  utilityPoles(ctx, [-30, -20, -10, 0, 10, 20, 30], -4.25);

  // --- South side (fronts face the street, −z) ---
  house(ctx, -2, 8, { w: 5.5, d: 5, h: 5.4, rot: Math.PI, wall: "#f2dccb", roof: "#6b5b95" });
  house(ctx, 4.8, 8, { w: 5, d: 5, h: 3.4, rot: Math.PI, wall: "#e9f2df", roof: "#3f6f5a" });
  house(ctx, 27, 8, { w: 6, d: 5, h: 3.4, rot: Math.PI, wall: "#fde2e4", roof: "#5b6f99" });
  shrine(ctx, 16, 16, rnd);
  vendingMachine(ctx, -8.6, 5.3, Math.PI, "#ffffff");
  for (const x of [-26, -14, 10, 22]) lamp(ctx, x, 4.1);

  // --- Park ---
  const hill = { x: -21, z: 15, r: 6, top: 1.4 };
  buildHill(ctx, hill.x, hill.z, hill.r, hill.top);
  bench(ctx, -12.5, 7.2, Math.PI);
  bench(ctx, -27, 23, 0.6);
  bench(ctx, -10, 18, -Math.PI / 2);
  flowerBed(ctx, -13.5, 13.5, 1.7, rnd);
  ball(ctx, -11.5, 10.5, 0.35, ["#ff6b6b", "#ffd166", "#4ecdc4", "#7aa6ff"]);
  ball(ctx, -17, 8.5, 0.22, ["#ff9fd2", "#ffffff"]);
  const parkTrees: [number, number, number, "green" | "sakura"][] = [
    [-29, 8, 1.1, "sakura"],
    [-30, 14, 1.2, "green"],
    [-28.5, 20, 1.0, "sakura"],
    [-22, 23.5, 1.3, "green"],
    [-15.5, 23, 1.0, "sakura"],
    [-9.5, 22.5, 1.2, "green"],
    [-8.5, 10, 0.9, "sakura"],
    [-16, 18, 0.9, "green"],
  ];
  for (const [x, z, s, k] of parkTrees) tree(ctx, x, z, s, k, rnd);

  // Shrine grove.
  for (const [x, z, s, k] of [
    [10.5, 21, 1.4, "green"],
    [21.5, 21.5, 1.3, "sakura"],
    [22, 12, 1.1, "green"],
    [10, 12.5, 1.0, "sakura"],
  ] as const)
    tree(ctx, x, z, s, k, rnd);

  // Backyard and coastline trees, scattered around the edge.
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 18 + rnd() * (ISLAND_R - 20);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (isBlocked(ctx, x, z, 1.2)) continue;
    tree(ctx, x, z, 0.8 + rnd() * 0.6, rnd() < 0.25 ? "sakura" : "green", rnd);
  }
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2;
    const r = ISLAND_R - 1 + rnd() * 3.5;
    rock(ctx, Math.cos(a) * r, Math.sin(a) * r, 0.3 + rnd() * 0.9, rnd);
  }

  ctx.inst.flush(scene);
  plantGrass(ctx, rnd);

  return {
    spawn: new THREE.Vector3(-21, 0.2, 1.5),
    spawnYaw: -Math.PI / 2,
    omiyageSpots: [
      new THREE.Vector3(-6, 3.0, -9.2), // shop roof
      new THREE.Vector3(hill.x, hill.top, hill.z), // top of the hill
      new THREE.Vector3(17.8, 1.6, 19.2), // behind the shrine
      new THREE.Vector3(34, 0, 15), // east beach
      new THREE.Vector3(-37, 0, -6), // west beach
    ],
    cats: [
      { x: -15, z: 13, r: 5 },
      { x: -5, z: 1, r: 3.5 },
      { x: 14, z: 15, r: 2, y: 1.6 },
    ],
    pigeons: { x: -12, z: 11, r: 5 },
    butterflies: [new THREE.Vector3(-13.5, 0, 13.5), new THREE.Vector3(-24, 0, 8), new THREE.Vector3(14, 0, 22)],
  };
}

export function isBlocked(ctx: GameCtx, x: number, z: number, pad = 0) {
  for (const b of ctx.blocked) if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) return true;
  return false;
}

function buildGround(ctx: GameCtx) {
  // Island profile: flat grass, a gentle beach, then a drop under the water.
  const pts: THREE.Vector2[] = [];
  for (let r = 0; r <= ISLAND_R; r += 2) pts.push(new THREE.Vector2(r, 0));
  pts.push(new THREE.Vector2(ISLAND_R + 1.5, -0.04));
  pts.push(new THREE.Vector2(ISLAND_R + 3, -0.1));
  pts.push(new THREE.Vector2(ISLAND_R + 4.5, -0.3));
  pts.push(new THREE.Vector2(ISLAND_R + 6, -0.8));
  pts.push(new THREE.Vector2(ISLAND_R + 8, -2.5));
  // LatheGeometry wants the profile from bottom to top for outward-facing normals.
  pts.reverse();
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

function buildWater(ctx: GameCtx) {
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(600, 64),
    new THREE.MeshStandardMaterial({ color: "#5cc6dc", roughness: 0.2, metalness: 0, transparent: true, opacity: 0.88 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.35;
  ctx.scene.add(water);

  // Foam line that breathes in and out along the shore.
  const foam = new THREE.Mesh(
    new THREE.RingGeometry(ISLAND_R + 4.2, ISLAND_R + 5.0, 96),
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.7 }),
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = -0.3;
  ctx.scene.add(foam);
  ctx.updaters.push((_dt, t) => {
    const s = 1 + Math.sin(t * 0.9) * 0.012;
    foam.scale.set(s, s, 1);
    (foam.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(t * 0.9 + 1) * 0.25;
  });
}

function buildClouds(ctx: GameCtx, rnd: () => number) {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, emissive: "#ffffff", emissiveIntensity: 0.35, fog: false });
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
    const r = 110 + rnd() * 120;
    c.position.set(Math.cos(a) * r, 35 + rnd() * 35, Math.sin(a) * r);
    c.scale.setScalar(4 + rnd() * 5);
    c.rotation.y = rnd() * Math.PI;
    c.userData.dynamic = true;
    ctx.scene.add(c);
    clouds.push(c);
  }
  ctx.updaters.push((dt) => {
    for (const c of clouds) {
      c.position.x += dt * 1.2;
      if (c.position.x > 260) c.position.x = -260;
    }
  });
}

function buildHill(ctx: GameCtx, x: number, z: number, r: number, top: number) {
  const cy = top - r;
  const g = new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.acos(cy / -r) + 0.05);
  const p = g.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const a = new THREE.Color("#a6d97a");
  const b = new THREE.Color("#93cf6c");
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(p.getX(i) * 1.3) * Math.cos(p.getZ(i) * 1.1));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  mesh.position.set(x, cy, z);
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);
  // A fixed ball collider, mostly underground: the exposed cap is the hill.
  ctx.physics.ball(x, cy, z, r);
}

function flowerBed(ctx: GameCtx, x: number, z: number, r: number, rnd: () => number) {
  part(ctx.scene, geo.torus(r, 0.12), mat("#cfc7bb"), x, 0.05, z, { rx: Math.PI / 2 });
  part(ctx.scene, new THREE.CircleGeometry(r, 32), mat("#9a7458", { rough: 1 }), x, 0.03, z, { rx: -Math.PI / 2, shadow: false });
  ctx.physics.cylinder(x, 0.08, z, 0.08, r + 0.1);
  ctx.blocked.push({ x0: x - r - 0.2, x1: x + r + 0.2, z0: z - r - 0.2, z1: z + r + 0.2 });
  const cols = ["#ff6b8b", "#ffd166", "#ffffff", "#c79bff", "#ff9f5a"];
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * (r - 0.15);
    flowers.push({ x: x + Math.cos(a) * rr, z: z + Math.sin(a) * rr, y: 0.12, color: cols[Math.floor(rnd() * cols.length)], s: 1.2 });
  }
}

const flowers: { x: number; z: number; y: number; color: string; s: number }[] = [];

/** Grass tufts and flowers that sway in the wind (done in the vertex shader, so it's free). */
function plantGrass(ctx: GameCtx, rnd: () => number) {
  const uTime = { value: 0 };
  ctx.updaters.push((_dt, t) => (uTime.value = t));
  const sway = (m: THREE.Material) => {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec2 wp = instanceMatrix[3].xz;
          float w = sin(uTime * 1.8 + wp.x * 0.35 + wp.y * 0.25) * 0.5 + sin(uTime * 3.1 + wp.x) * 0.15;
          transformed.x += w * position.y * 0.6;
          transformed.z += w * position.y * 0.3;`,
        );
    };
    return m;
  };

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
  while (spots.length < 1600 && tries < 8000) {
    tries++;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * (ISLAND_R - 1);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (isBlocked(ctx, x, z)) continue;
    spots.push({ x, z, y: ctx.physics.groundY(x, z, 3) });
  }
  const tufts = new THREE.InstancedMesh(tuftGeo, sway(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 })), spots.length);
  const greens = ["#86c75f", "#9bd46f", "#78bb55", "#a9dc7c"].map((c) => new THREE.Color(c));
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

  // Wild flowers scattered on the grass, plus the flower bed.
  const wild = ["#ffffff", "#ffd166", "#ff9fc0", "#c9b6ff"];
  for (let i = 0; i < 260; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * (ISLAND_R - 1);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (isBlocked(ctx, x, z)) continue;
    flowers.push({ x, z, y: ctx.physics.groundY(x, z, 3), color: wild[Math.floor(rnd() * wild.length)], s: 0.8 + rnd() * 0.5 });
  }
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.26, 4).translate(0, 0.13, 0);
  const headGeo = new THREE.CylinderGeometry(0.065, 0.04, 0.025, 7).translate(0, 0.27, 0);
  const stems = new THREE.InstancedMesh(stemGeo, sway(new THREE.MeshStandardMaterial({ color: "#6fb24f", roughness: 1 })), flowers.length);
  const heads = new THREE.InstancedMesh(headGeo, sway(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8 })), flowers.length);
  const centers = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.026, 0).translate(0, 0.29, 0),
    sway(new THREE.MeshStandardMaterial({ color: "#ffc93c", roughness: 0.8 })),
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
