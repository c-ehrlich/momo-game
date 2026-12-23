import * as THREE from "three";
import { bakeStatic, geo, glows, group, m4, mat, part, textTexture } from "../../../../engine/kit";
import { addsLight } from "./light";
import type { GameCtx, Rect } from "../../../context";
import { shopkeeper } from "../../../people";
import { CANDIES, candy, foxMask, paperLantern, teddy, toyBall, catPhoto } from "../../../quests/models";

/**
 * The festival's stalls and lanterns along the lane by the shrine (`docs`: `index.ts`). Everything
 * is under one group that is only there on festival nights: its static parts are merged per material
 * like a level's, the lanterns are instanced, and the light they throw on the ground is a painted
 * glow, not lamps.
 */

/** The stalls' middles. Their fronts look at the lane (north, −z). */
export const STALLS = {
  candy: { x: 17.6, z: 4.35 },
  fish: { x: 25.2, z: 4.35 },
  rings: { x: 33.2, z: 4.35 },
} as const;
/** How far in front of a stall's middle she stands. */
export const FRONT = 1.72;
/** The big lantern that turns the festival on and off. */
export const BEACON = new THREE.Vector3(27.5, 0, 4.5);
/** The drum by the shrine, its skins facing east and west. */
export const DRUM = new THREE.Vector3(31.7, 1.6, 11.2);
/** Water level of the goldfish tub, and its middle. */
export const TUB = { x: STALLS.fish.x, y: 0.42, z: STALLS.fish.z - 0.42, w: 1.9, d: 0.95 } as const;

/** Farther than this, the little things aren't drawn (meters). */
export const NEAR = 34;

/** No grass where the stalls stand. */
export const FESTIVAL_GROUND: Rect[] = [
  ...Object.values(STALLS).map(({ x, z }) => ({ x0: x - 1.5, x1: x + 1.5, z0: z - 1.3, z1: z + 1.2 })),
  { x0: BEACON.x - 0.5, x1: BEACON.x + 0.5, z0: BEACON.z - 0.5, z1: BEACON.z + 0.5 },
];

/** Where each prize stands on the shelves at the rings, and how big its ring is. */
export interface Prize {
  model: THREE.Object3D;
  /** On the shelf, in the world. */
  at: THREE.Vector3;
}

export interface Grounds {
  root: THREE.Group;
  /** Small things and the stallholders, only there while she's near enough to see them. */
  near: THREE.Group;
  prizes: Prize[];
  /** The people behind the counters. */
  keepers: { candy: Keeper; fish: Keeper; rings: Keeper };
  /** Hit the drum: its skin jumps. */
  thump(): void;
  /** Bring it all out, or put it all away (with its colliders). */
  show(on: boolean): void;
}
type Keeper = ReturnType<typeof shopkeeper>;

const WOOD = "#a87648";

export function buildGrounds(ctx: GameCtx): Grounds {
  const root = new THREE.Group();
  root.userData.dynamic = true;
  root.visible = false;
  ctx.scene.add(root);
  const near = group(root);
  ctx.updaters.push(() => {
    near.visible = Math.hypot(ctx.playerPos.x - STALLS.fish.x, ctx.playerPos.z - STALLS.fish.z) < NEAR;
  });
  /** Merged once it's all built. */
  const still = new THREE.Group();
  const colliders: ReturnType<GameCtx["physics"]["box"]>[] = [];

  // --- Stalls ---
  const stall = (at: { x: number; z: number }, w: number, colors: [string, string], sign: string, signBg: string) => {
    const g = group(still, at.x, 0, at.z, Math.PI);
    const wood = mat(WOOD, { rough: 0.8 });
    for (const sx of [-1, 1]) {
      part(g, geo.box(0.07, 2.45, 0.07), wood, sx * (w / 2), 1.225, 0.85);
      part(g, geo.box(0.07, 2.15, 0.07), wood, sx * (w / 2), 1.075, -0.85);
    }
    // A striped awning, sloping back, with a scalloped edge.
    const n = 9;
    const sw = (w + 0.5) / n;
    for (let i = 0; i < n; i++) {
      const c = mat(colors[i % 2], { rough: 0.85 });
      const x = (i - (n - 1) / 2) * sw;
      part(g, geo.box(sw, 0.04, 2.3), c, x, 2.36, 0.1, { rx: -0.16 });
      part(g, geo.box(sw, 0.2, 0.03), c, x, 2.44, 1.24, { shadow: false });
      part(g, geo.cyl(sw / 2, sw / 2, 0.03, 12), c, x, 2.34, 1.24, { rx: Math.PI / 2, shadow: false });
    }
    // The lit sign over it.
    const tex = textTexture(sign, { bg: signBg, fg: "#fff6e0", w: 512, h: 128 });
    const face = glows(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: "#ffffff",
        emissiveIntensity: 0.25,
        roughness: 0.7,
      }),
      0.8,
    );
    part(g, geo.rbox(w * 0.78, 0.5, 0.08, 0.03), wood, 0, 2.86, 1.16);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.74, w * 0.185), face);
    plate.position.set(0, 2.86, 1.205);
    g.add(plate);
    // A lantern at each front corner.
    for (const sx of [-1, 1]) {
      const l = paperLantern(0.42, sx < 0 ? "#ff5a45" : "#ffb347");
      l.position.set(sx * (w / 2 + 0.12), 2.0, 1.05);
      g.add(l);
    }
    return g;
  };
  /** A counter with a cloth, in a stall's space (its front at +z). */
  const counter = (g: THREE.Group, at: { x: number; z: number }, w: number, h: number, cloth: string) => {
    part(g, geo.rbox(w, 0.06, 0.8, 0.02), mat("#d9b98a", { rough: 0.7 }), 0, h, 0.42);
    part(g, geo.box(w - 0.06, h - 0.05, 0.7), mat(cloth, { rough: 0.9 }), 0, (h - 0.05) / 2, 0.42);
    part(g, geo.box(w - 0.04, 0.08, 0.71), mat("#fff6e0", { rough: 0.9 }), 0, h - 0.13, 0.42, { shadow: false });
    colliders.push(ctx.physics.box(at.x, h / 2, at.z - 0.42, w / 2, h / 2, 0.4));
  };

  // Candy apples: a row of them stuck in a straw roll, and more in a crate.
  const sweet = stall(STALLS.candy, 2.6, ["#ff8fa8", "#fff6ee"], "りんごあめ", "#d9404f");
  counter(sweet, STALLS.candy, 2.5, 0.72, "#e8627a");
  for (const [row, z, y] of [
    [0, 0.62, 0.86],
    [1, 0.3, 1.0],
  ] as const) {
    part(sweet, geo.cyl(0.07, 0.07, 2.2, 10), mat("#dcc27c", { rough: 0.95 }), 0, y - 0.05, z, { rz: Math.PI / 2 });
    for (let i = 0; i < 9; i++) {
      const c = candy(CANDIES[(i + row) % 3]);
      c.position.set((i - 4) * 0.25, y + 0.05, z - 0.04);
      c.scale.setScalar(1.15);
      sweet.add(c);
    }
  }

  // Goldfish: a wide blue tub on the ground, with water to look into.
  const tubStall = stall(STALLS.fish, 2.6, ["#5fb3e8", "#fffaf0"], "きんぎょ", "#2f7fc4");
  const blue = mat("#3f8fd6", { rough: 0.5 });
  const { w, d, y } = TUB;
  part(tubStall, geo.box(w + 0.16, 0.06, d + 0.16), mat("#2f6fae", { rough: 0.6 }), 0, 0.2, 0.42);
  for (const s of [-1, 1]) {
    part(tubStall, geo.rbox(w + 0.2, 0.52, 0.09, 0.03), blue, 0, 0.26, 0.42 + s * (d / 2 + 0.05));
    part(tubStall, geo.rbox(0.09, 0.52, d + 0.1, 0.03), blue, s * (w / 2 + 0.05), 0.26, 0.42);
  }
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({
      color: "#8fdcf0",
      transparent: true,
      opacity: 0.5,
      roughness: 0.1,
      depthWrite: false,
      emissive: "#3fb6d9",
      emissiveIntensity: 0.25,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(TUB.x, y, TUB.z);
  root.add(water);
  colliders.push(ctx.physics.box(TUB.x, 0.26, TUB.z, w / 2 + 0.1, 0.26, d / 2 + 0.1));

  // Rings: a low counter, and prizes on two shelves behind it.
  const hoop = stall(STALLS.rings, 2.7, ["#7ccf8a", "#fffaf0"], "わなげ", "#3f9a58");
  part(hoop, geo.rbox(2.6, 0.5, 0.3, 0.04), mat("#8fd3a0", { rough: 0.9 }), 0, 0.25, 0.72);
  part(hoop, geo.rbox(2.4, 0.62, 0.42, 0.03), mat("#e9b872", { rough: 0.8 }), 0, 0.31, 0.12);
  part(hoop, geo.rbox(2.4, 0.95, 0.42, 0.03), mat("#d9a35c", { rough: 0.8 }), 0, 0.475, -0.3);
  colliders.push(ctx.physics.box(STALLS.rings.x, 0.45, STALLS.rings.z - 0.2, 1.3, 0.45, 0.7));
  const prizes = (
    [
      [teddy, -0.75, 0, 2.1],
      [foxMask, 0, 1, 1.7],
      [toyBall, 0.75, 0, 1.9],
      [daruma, 0.7, 1, 1],
      [catPhoto, -0.7, 1, 2.2],
    ] as const
  ).map(([make, x, shelf, s]): Prize => {
    const m = make();
    m.scale.setScalar(s);
    // The models hang off a hand at the origin: stand them on the shelf by their lowest point.
    const box = new THREE.Box3().setFromObject(m);
    const g = new THREE.Group();
    m.position.set(0, -box.min.y, -(box.min.z + box.max.z) / 2);
    g.add(m);
    // One mesh per material.
    bakeStatic(g);
    const at = new THREE.Vector3(STALLS.rings.x - x, shelf ? 0.95 : 0.62, STALLS.rings.z - (shelf ? -0.3 : 0.12));
    g.position.copy(at);
    g.rotation.y = Math.PI;
    near.add(g);
    return { model: g, at };
  });

  // --- The drum by the shrine ---
  const drum = group(root, DRUM.x, DRUM.y, DRUM.z);
  const barrel = group(drum, 0, 0.98, 0);
  part(barrel, geo.cyl(0.4, 0.4, 0.3, 22), mat("#a8412f", { rough: 0.45 }), -0.15, 0, 0, { rz: Math.PI / 2 });
  part(barrel, geo.cyl(0.4, 0.4, 0.3, 22), mat("#a8412f", { rough: 0.45 }), 0.15, 0, 0, { rz: Math.PI / 2 });
  part(barrel, geo.cyl(0.46, 0.46, 0.34, 22), mat("#b84a36", { rough: 0.45 }), 0, 0, 0, { rz: Math.PI / 2 });
  for (const s of [-1, 1]) {
    part(barrel, geo.cyl(0.385, 0.385, 0.02, 22), mat("#f4e6cc", { rough: 0.8 }), s * 0.31, 0, 0, { rz: Math.PI / 2 });
    part(barrel, geo.torus(0.39, 0.022), mat("#2b2226"), s * 0.3, 0, 0, { ry: Math.PI / 2, shadow: false });
  }
  for (const s of [-1, 1]) {
    part(drum, geo.box(0.08, 0.8, 0.1), mat(WOOD), 0, 0.35, s * 0.42, { rx: s * 0.2 });
    part(drum, geo.box(0.7, 0.08, 0.12), mat(WOOD), 0, 0.05, s * 0.48);
  }
  colliders.push(ctx.physics.box(DRUM.x, DRUM.y + 0.7, DRUM.z, 0.36, 0.7, 0.45));
  let jump = 0;
  ctx.updaters.push((dt) => {
    if (jump <= 0) return;
    jump = Math.max(0, jump - dt * 5);
    barrel.scale.set(1 + jump * 0.12, 1 - jump * 0.05, 1 - jump * 0.05);
  });

  // --- Strings of lanterns over the lane, from pole to pole ---
  const TOP = 4.1;
  const north = [14.4, 20.6, 25.4, 32.6, 37.4].map((x) => new THREE.Vector3(x, TOP, -2.72));
  const south = [15.2, 20.3, 23.2, 29.5, 35.9].map((x) => new THREE.Vector3(x, TOP, x === 29.5 ? 4.9 : 2.75));
  // Over the shrine steps the string hangs from the torii's side instead of a pole in the way.
  south[3].set(31.35, TOP, 3.1);
  for (const p of [...north, ...south]) {
    part(still, geo.cyl(0.035, 0.05, TOP + 0.1, 8), mat("#b9a05e", { rough: 0.8 }), p.x, (TOP + 0.1) / 2, p.z);
    colliders.push(ctx.physics.cylinder(p.x, 1, p.z, 1, 0.06));
  }
  const lamps: { p: THREE.Vector3; red: boolean }[] = [];
  const wires: THREE.Matrix4[] = [];
  const string = (a: THREE.Vector3, b: THREE.Vector3) => {
    const L = a.distanceTo(b);
    const n = Math.max(3, Math.round(L / 1.15));
    const at = (k: number) =>
      a
        .clone()
        .lerp(b, k)
        .setY(TOP - Math.sin(k * Math.PI) * L * 0.075);
    let last = a;
    for (let i = 1; i <= n + 1; i++) {
      const p = at(i / (n + 1));
      const mid = last.clone().add(p).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), p.clone().sub(last).normalize());
      wires.push(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(last.distanceTo(p), 1, 1)));
      if (i <= n) lamps.push({ p: p.clone().setY(p.y - 0.3), red: lamps.length % 2 === 0 });
      last = p;
    }
  };
  for (let i = 0; i < north.length; i++) {
    string(north[i], south[i]);
    if (i + 1 < north.length) string(south[i], north[i + 1]);
  }
  // Two more up the shrine steps to the torii.
  const steps = [new THREE.Vector3(28.05, TOP, 5.2), new THREE.Vector3(30.95, TOP, 5.2)];
  for (const [i, s] of steps.entries()) {
    part(still, geo.cyl(0.035, 0.05, TOP + 0.1, 8), mat("#b9a05e", { rough: 0.8 }), s.x, (TOP + 0.1) / 2, s.z);
    string(s, new THREE.Vector3(i ? 30.95 : 28.05, TOP + 0.35, 8.3));
  }
  const instanced = (g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[]) => {
    const mesh = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((x, i) => mesh.setMatrixAt(i, x));
    mesh.computeBoundingSphere();
    mesh.castShadow = false;
    root.add(mesh);
    return mesh;
  };
  const paper = (c: string) => glows(mat(c, { rough: 0.8, emissive: c, emissiveIntensity: 0.4 }), 2.2);
  const H = 0.44;
  const lampAt = (l: { p: THREE.Vector3 }) => m4(l.p.x, l.p.y, l.p.z, 0, H * 0.8, H, H * 0.8);
  instanced(geo.sphere(0.5, 14, 10), paper("#ff5a45"), lamps.filter((l) => l.red).map(lampAt));
  instanced(geo.sphere(0.5, 14, 10), paper("#ffd9a0"), lamps.filter((l) => !l.red).map(lampAt));
  const rim = geo.cyl(0.18, 0.18, 0.08, 12);
  instanced(
    rim,
    mat("#2b2226", { rough: 0.6 }),
    lamps.flatMap(({ p }) => [-1, 1].map((s) => m4(p.x, p.y + s * H * 0.47, p.z, 0, H, H, H))),
  );
  instanced(geo.box(1, 0.012, 0.012), mat("#2b2226", { rough: 0.8 }), wires);

  // --- Warm light on the ground under it all ---
  const pools: [number, number, number, number][] = [
    ...Object.values(STALLS).map(({ x, z }): [number, number, number, number] => [x, z - 1.6, 6.4, 1]),
    ...[...north, ...south].map((p): [number, number, number, number] => [p.x, p.z * 0.4, 5.6, 0.6]),
  ];
  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), addsLight(), pools.length);
  pools.forEach(([x, z, r, k], i) => {
    glow.setMatrixAt(
      i,
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, 0.05 + i * 0.0015, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2),
        new THREE.Vector3(r, r * 0.85, 1),
      ),
    );
    glow.setColorAt(i, new THREE.Color("#ff9a4a").multiplyScalar(0.6 * k));
  });
  glow.computeBoundingSphere();
  glow.renderOrder = 1;
  root.add(glow);

  bakeStatic(still);
  root.add(still);

  // --- Who runs the stalls (they look at the lane) ---
  const happi = (c: string, x: number, z: number, hat: string) => {
    const k = shopkeeper(ctx, x, 0, z, Math.PI, { shirt: c, apron: "#fff6e0", hat: "cap", hatColor: hat });
    near.attach(k.root);
    return k;
  };
  const keepers = {
    candy: happi("#d9404f", STALLS.candy.x, STALLS.candy.z + 0.35, "#fff6e0"),
    fish: happi("#2f7fc4", STALLS.fish.x - 0.45, STALLS.fish.z + 0.5, "#fff6e0"),
    rings: happi("#3f9a58", STALLS.rings.x + 0.3, STALLS.rings.z + 0.85, "#fff6e0"),
  };

  const show = (on: boolean) => {
    root.visible = on;
    for (const c of colliders) c.setEnabled(on);
  };
  show(false);
  return { root, near, prizes, keepers, thump: () => (jump = 1), show };
}

/** A daruma: round, red and stubborn. */
function daruma() {
  const g = new THREE.Group();
  const red = mat("#d9353a", { rough: 0.5 });
  part(g, geo.sphere(0.13, 16, 12), red, 0, 0.12, 0, { shadow: false });
  part(g, geo.sphere(0.085, 14, 10), mat("#ffe9d2", { rough: 0.8 }), 0, 0.145, 0.062, { sz: 0.9, shadow: false });
  for (const s of [-1, 1]) {
    part(g, geo.sphere(0.022, 8, 6), mat("#ffffff"), s * 0.034, 0.16, 0.128, { sz: 0.6, shadow: false });
    part(g, geo.sphere(0.01, 6, 4), mat("#2b1d1b"), s * 0.034, 0.16, 0.141, { shadow: false });
    part(g, geo.box(0.04, 0.012, 0.01), mat("#2b1d1b"), s * 0.034, 0.192, 0.125, { rz: s * 0.3, shadow: false });
  }
  part(g, geo.box(0.05, 0.008, 0.01), mat("#2b1d1b"), 0, 0.115, 0.136, { shadow: false });
  return g;
}

/**
 * The big lantern on its post by the shrine steps: まつり on it, all year round once the festival has
 * been. It turns festival nights on and off.
 */
export function beacon(ctx: GameCtx) {
  const root = group(ctx.scene, BEACON.x, 0, BEACON.z);
  root.userData.dynamic = true;
  const wood = mat("#8a4a33", { rough: 0.6 });
  part(root, geo.box(0.5, 0.12, 0.5), mat("#cfc7bb"), 0, 0.06, 0);
  for (const s of [-1, 1]) part(root, geo.box(0.07, 2.3, 0.07), wood, s * 0.52, 1.2, 0);
  part(root, geo.box(1.1, 0.12, 0.12), wood, 0, 0.16, 0);
  part(root, geo.box(1.35, 0.09, 0.14), wood, 0, 2.3, 0);
  part(root, geo.box(1.5, 0.06, 0.5), mat("#2b2226", { rough: 0.6 }), 0, 2.39, 0);
  // Written down its front (and back), one kana under the other.
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f04a38";
  g.fillRect(0, 0, 1024, 512);
  g.fillStyle = "rgba(120, 20, 10, 0.22)";
  for (let y = 0; y < 512; y += 32) g.fillRect(0, y, 1024, 4);
  g.fillStyle = "#fff3d6";
  g.font = `900 104px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const x of [256, 768]) [..."まつり"].forEach((k, i) => g.fillText(k, x, 146 + i * 110));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const paper = glows(
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: "#ffffff",
      emissiveIntensity: 0.12,
      roughness: 0.8,
    }),
    0.85,
  );
  const body = part(root, new THREE.SphereGeometry(0.5, 28, 18), paper, 0, 1.35, 0, { sx: 0.88, sy: 1.5, sz: 0.88 });
  body.rotation.y = Math.PI;
  for (const s of [-1, 1]) part(root, geo.cyl(0.24, 0.24, 0.1, 18), mat("#2b2226"), 0, 1.35 + s * 0.73, 0);
  const collider = ctx.physics.box(BEACON.x, 1.2, BEACON.z, 0.55, 1.2, 0.25);
  const show = (on: boolean) => {
    root.visible = on;
    collider.setEnabled(on);
  };
  return { root, show };
}
