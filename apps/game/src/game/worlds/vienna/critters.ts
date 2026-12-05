import * as THREE from "three";
import { geo, mat, part, group, damp, rand } from "../../../engine/kit";
import { wrapAngle } from "../../../engine/camera";
import type { GameCtx } from "../../context";
import type { Area } from "../types";
import { NONE, type Target } from "../../items";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { t } from "../../../i18n";

/**
 * Critters are built from many small parts, and each part is a draw call. Merge every mesh under
 * `g` (except inside the `keep` groups, which animate on their own) into one mesh in `g`'s space,
 * with the parts' colors as vertex colors.
 */
export function flatten(
  g: THREE.Object3D,
  material: THREE.Material,
  cast: boolean,
  keep: Set<THREE.Object3D> = new Set(),
) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  const geoms: THREE.BufferGeometry[] = [];
  const visit = (o: THREE.Object3D) => {
    for (const c of [...o.children]) {
      if (keep.has(c)) continue;
      const mesh = c as THREE.Mesh;
      if (mesh.isMesh) {
        let gg = mesh.geometry.clone();
        for (const name of Object.keys(gg.attributes))
          if (name !== "position" && name !== "normal") gg.deleteAttribute(name);
        if (gg.index) gg = gg.toNonIndexed();
        gg.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
        const col = (mesh.material as THREE.MeshStandardMaterial).color;
        const n = gg.attributes.position.count;
        const arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) arr.set([col.r, col.g, col.b], i * 3);
        gg.setAttribute("color", new THREE.BufferAttribute(arr, 3));
        geoms.push(gg);
        mesh.removeFromParent();
      } else visit(c);
    }
  };
  visit(g);
  if (!geoms.length) return;
  const merged = new THREE.Mesh(mergeGeometries(geoms)!, material);
  merged.castShadow = cast;
  merged.receiveShadow = true;
  g.add(merged);
}

/** One vertex-colored material for flattened critters. */
export const critterMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });

const SWEATERS = [
  { body: "#c8102e", stripe: "#ffffff" },
  { body: "#3f7fd6", stripe: "#ffd166" },
  { body: "#3fa37a", stripe: "#ffffff" },
];
const COATS = ["#8a4a24", "#3a2620", "#c47a3a"];

type DogState = "sniff" | "trot" | "hello" | "petted" | "follow" | "chase";

/**
 * A tiny dachshund in a knitted sweater. Trots between spots in its area, sniffs around, comes
 * over to say hi when she stands still, wiggles and barks when petted, then follows her for a bit.
 */
export class Dachshund {
  readonly pos: THREE.Vector3;
  private root: THREE.Group;
  private body: THREE.Group;
  private head: THREE.Group;
  private tail: THREE.Group;
  private ears: THREE.Group[] = [];
  private legs: THREE.Group[] = [];
  private yaw = rand(0, 6);
  private state: DogState = "sniff";
  private timer = rand(1, 3);
  private target = new THREE.Vector3();
  private phase = 0;
  private barkT = rand(8, 16);
  private wag = 0;
  private at = new THREE.Vector3();
  private chaseTarget: THREE.Vector3 | null = null;
  private chaseNear = 0.35;

  constructor(
    private ctx: GameCtx,
    private area: Area,
    idx: number,
  ) {
    this.pos = new THREE.Vector3(area.x + rand(-1, 1), 0, area.z + rand(-1, 1));
    const fur = mat(COATS[idx % COATS.length], { rough: 0.9 });
    const sw = SWEATERS[idx % SWEATERS.length];
    const knit = mat(sw.body, { rough: 1 });
    const stripe = mat(sw.stripe, { rough: 1 });
    this.root = group(ctx.scene);
    this.body = group(this.root, 0, 0.17, 0);
    part(this.body, geo.capsule(0.075, 0.36), fur, 0, 0, 0, { rx: Math.PI / 2 });
    // The sweater: a fatter knit tube around the middle with two stripes.
    part(this.body, geo.capsule(0.088, 0.2), knit, 0, 0.005, 0.0, { rx: Math.PI / 2 });
    for (const zz of [-0.06, 0.06])
      part(this.body, geo.cyl(0.091, 0.091, 0.03, 12), stripe, 0, 0.005, zz, { rx: Math.PI / 2, shadow: false });
    // (Small parts below skip the shadow pass: they're too small to see in it.)
    for (const [x, z] of [
      [0.045, 0.16],
      [-0.045, 0.16],
      [0.045, -0.16],
      [-0.045, -0.16],
    ]) {
      const leg = group(this.body, x, -0.05, z);
      part(leg, geo.capsule(0.026, 0.05), fur, 0, -0.05, 0, { shadow: false });
      this.legs.push(leg);
    }
    this.head = group(this.body, 0, 0.07, 0.27);
    part(this.head, geo.sphere(0.075, 14, 10), fur, 0, 0, 0);
    part(this.head, geo.capsule(0.042, 0.09), fur, 0, -0.02, 0.09, { rx: Math.PI / 2, shadow: false });
    part(this.head, geo.sphere(0.024, 8, 6), mat("#1e1a1a", { rough: 0.3 }), 0, -0.015, 0.17, { shadow: false });
    for (const s of [1, -1]) {
      part(this.head, geo.sphere(0.014, 6, 4), mat("#1e1a1a", { rough: 0.3 }), s * 0.035, 0.025, 0.06, {
        shadow: false,
      });
      const ear = group(this.head, s * 0.06, 0.03, -0.01);
      part(ear, geo.sphere(0.045, 8, 6), mat(COATS[(idx + 1) % COATS.length], { rough: 0.9 }), 0, -0.05, 0, {
        sx: 0.35,
        sy: 1.2,
        sz: 0.8,
        shadow: false,
      });
      this.ears.push(ear);
    }
    this.tail = group(this.body, 0, 0.03, -0.25);
    part(this.tail, geo.capsule(0.016, 0.13), fur, 0, 0.06, -0.03, { rx: -0.6, shadow: false });

    // Few draw calls: everything that doesn't move on its own is one mesh.
    const cm = critterMat();
    flatten(this.body, cm, true, new Set([...this.legs, this.head, this.tail]));
    flatten(this.head, cm, true, new Set(this.ears));
    this.root.userData.dynamic = true;

    ctx.interactables.push({
      // Holding bread: he gets a bite (and is very happy about it).
      onUse: {
        bread: (b) => {
          ctx.hold(b.bites > 1 ? { kind: "bread", bites: b.bites - 1 } : NONE);
          ctx.sfx.bark();
          ctx.sfx.yum();
          this.pet();
        },
        squirtGun: null,
        snowball: null,
      },
      pos: () => this.at.copy(this.pos),
      radius: 0.9,
      icon: "🐕",
      label: t("act.pet"),
      enabled: () => this.state !== "petted",
      act: () => this.pet(),
    });
  }

  /** Run after something (a ball, a piece of bread). `target` is read every frame, so it can move. */
  chase(target: THREE.Vector3, near = 0.35) {
    this.chaseTarget = target;
    this.chaseNear = near;
    this.state = "chase";
  }

  stopChase() {
    this.chaseTarget = null;
    if (this.state === "chase") this.toSniff(2);
  }

  /** Hit by a snowball or a squirt of water: a happy shake-off, then he follows her around. */
  splash(color: string) {
    if (this.state === "chase") return;
    this.pet();
    for (let i = 0; i < 16; i++) {
      const a = rand(0, Math.PI * 2);
      this.ctx.fx.dust.spawn(
        new THREE.Vector3(this.pos.x, this.pos.y + 0.25, this.pos.z),
        new THREE.Vector3(Math.cos(a) * 1.6, rand(0.8, 1.8), Math.sin(a) * 1.6),
        { life: 0.6, size: 0.04, grav: 8, color },
      );
    }
  }

  /** What snowballs and water can hit. */
  readonly hitTarget: Target = {
    pos: () => this.at.set(this.pos.x, this.pos.y + 0.2, this.pos.z),
    radius: 0.35,
    onHit: { snowball: () => this.splash("#ffffff"), squirtGun: () => this.splash("#8fd8ff") },
  };

  private pet() {
    this.state = "petted";
    this.timer = 2.4;
    this.ctx.sfx.bark();
    setTimeout(() => this.ctx.sfx.bark(), 350);
    const p = this.ctx.playerPos;
    this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
  }

  update(dt: number, t: number) {
    const p = this.ctx.playerPos;
    const v = this.ctx.playerVel;
    const toP = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    this.timer -= dt;
    let speed = 0;
    let goal: THREE.Vector3 | null = null;

    switch (this.state) {
      case "sniff":
        if (toP < 5 && toP > 1.0 && Math.hypot(v.x, v.z) < 0.3 && Math.random() < dt * 0.6) this.state = "hello";
        if (this.timer <= 0) {
          const a = rand(0, Math.PI * 2);
          const r = Math.sqrt(Math.random()) * this.area.r;
          this.target.set(this.area.x + Math.cos(a) * r, 0, this.area.z + Math.sin(a) * r);
          this.state = "trot";
          this.timer = 8;
        }
        break;
      case "trot":
        goal = this.target;
        speed = 0.9;
        if (this.timer <= 0) this.toSniff();
        break;
      case "hello":
        goal = this.target.set(p.x, 0, p.z);
        speed = 1.3;
        if (toP < 0.75) this.toSniff(3);
        if (toP > 7) this.toSniff();
        break;
      case "petted":
        if (Math.random() < dt * 5) {
          this.ctx.fx.hearts.spawn(
            new THREE.Vector3(this.pos.x + rand(-0.1, 0.1), this.pos.y + 0.4, this.pos.z + rand(-0.1, 0.1)),
            new THREE.Vector3(rand(-0.2, 0.2), 0.9, rand(-0.2, 0.2)),
            { life: 1.1, size: 0.12, color: "#ff7a9c" },
          );
        }
        if (this.timer <= 0) {
          this.state = "follow";
          this.timer = 10;
        }
        break;
      case "chase": {
        const tg = this.chaseTarget;
        if (!tg) {
          this.toSniff();
          break;
        }
        if (Math.hypot(tg.x - this.pos.x, tg.z - this.pos.z) > this.chaseNear) {
          goal = this.target.set(tg.x, 0, tg.z);
          speed = 2.6;
        }
        break;
      }
      case "follow": {
        // Trot along behind her for a while, then go home.
        if (toP > 1.1) {
          goal = this.target.set(p.x, 0, p.z);
          speed = Math.min(4.2, 0.8 + toP * 1.2);
        }
        if (this.timer <= 0 || toP > 14) this.toSniff();
        break;
      }
    }

    if (goal) {
      const dx = goal.x - this.pos.x;
      const dz = goal.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.15 && this.state === "trot") this.toSniff();
      else if (d > 0.01) {
        this.yaw += wrapAngle(Math.atan2(dx, dz) - this.yaw) * (1 - Math.exp(-dt * 6));
        const step = Math.min(d, speed * dt);
        this.pos.x += Math.sin(this.yaw) * step;
        this.pos.z += Math.cos(this.yaw) * step;
      } else speed = 0;
    }
    this.pos.y = damp(this.pos.y, this.ctx.physics.groundY(this.pos.x, this.pos.z, this.pos.y + 0.6), 14, dt);

    if (toP < 4 && this.state !== "petted") {
      this.barkT -= dt;
      if (this.barkT < 0) {
        this.ctx.sfx.bark();
        this.barkT = rand(9, 18);
      }
    }

    // Pose: short legs going like mad, ears flapping, tail wagging.
    const moving = goal !== null && speed > 0;
    this.phase += (moving ? speed * 26 : 0) * dt;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.body.position.y = 0.17 + (moving ? Math.abs(Math.sin(this.phase)) * 0.02 : 0);
    this.legs.forEach(
      (leg, i) => (leg.rotation.x = moving ? Math.sin(this.phase + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.8 : 0),
    );
    const happy =
      this.state === "petted" || this.state === "follow" || this.state === "hello" || this.state === "chase";
    this.wag = damp(this.wag, happy ? 1 : 0.3, 4, dt);
    this.tail.rotation.y = Math.sin(t * (happy ? 18 : 6)) * 0.7 * this.wag;
    this.body.rotation.z = this.state === "petted" ? Math.sin(t * 14) * 0.08 : 0;
    const sniff = this.state === "sniff" ? Math.max(0, Math.sin(t * 2.3)) * 0.5 : 0;
    this.head.rotation.x = sniff + (this.state === "petted" ? -0.3 : 0);
    for (const [i, e] of this.ears.entries())
      e.rotation.z = (i ? -1 : 1) * (moving ? 0.25 + Math.sin(this.phase) * 0.25 : 0.1);
  }

  private toSniff(time = rand(1.5, 4)) {
    this.state = "sniff";
    this.timer = time;
  }
}

/** Swans gliding on the pond. They drift away from her if she wades close, with a honk. */
export class Swans {
  private birds: {
    root: THREE.Group;
    neck: THREE.Group;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    yaw: number;
    t: number;
  }[] = [];
  private honkT = 0;

  constructor(
    private ctx: GameCtx,
    private pond: { x: number; z: number; rx: number; rz: number; y: number },
    count: number,
  ) {
    const cm = critterMat();
    const white = mat("#fbfbf6", { rough: 0.8 });
    const beak = mat("#f08a2a", { rough: 0.5 });
    const black = mat("#22201e", { rough: 0.5 });
    for (let i = 0; i < count; i++) {
      const root = group(ctx.scene);
      part(root, geo.sphere(0.24, 16, 10), white, 0, 0.1, 0, { sx: 0.85, sy: 0.6, sz: 1.3 });
      // Folded wings raised a little at the back, and a tail tip.
      for (const s of [1, -1])
        part(root, geo.sphere(0.18, 12, 8), white, s * 0.12, 0.2, -0.06, {
          sx: 0.45,
          sy: 0.55,
          sz: 1.2,
          rx: 0.3,
          shadow: false,
        });
      part(root, geo.cone(0.09, 0.2, 8), white, 0, 0.17, -0.34, { rx: -2.0, shadow: false });
      // S-shaped neck from three segments.
      const neck = group(root, 0, 0.18, 0.22);
      let parent: THREE.Object3D = neck;
      const bends = [-0.5, 0.55, 0.45];
      for (const [k, b] of bends.entries()) {
        const seg = group(parent, 0, k === 0 ? 0 : 0.16, 0);
        seg.rotation.x = b;
        part(seg, geo.capsule(0.045, 0.12), white, 0, 0.08, 0, { shadow: false });
        parent = seg;
      }
      const head = group(parent, 0, 0.17, 0);
      head.rotation.x = 0.9;
      part(head, geo.sphere(0.065, 10, 8), white, 0, 0, 0, { sz: 1.3, shadow: false });
      part(head, geo.cone(0.035, 0.12, 8), beak, 0, -0.01, 0.12, { rx: Math.PI / 2, shadow: false });
      part(head, geo.sphere(0.025, 6, 4), black, 0, 0.0, 0.07, { shadow: false });
      const a = (i / count) * Math.PI * 2;
      const pos = new THREE.Vector3(pond.x + Math.cos(a) * pond.rx * 0.5, pond.y, pond.z + Math.sin(a) * pond.rz * 0.5);
      flatten(root, cm, true, new Set([neck]));
      flatten(neck, cm, false);
      root.userData.dynamic = true;
      this.birds.push({ root, neck, pos, vel: new THREE.Vector3(), yaw: a, t: rand(0, 5) });
    }
  }

  /** One target per swan: a snowball or water makes it honk and paddle off in a hurry. */
  targets(): Target[] {
    return this.birds.map((b) => {
      const at = new THREE.Vector3();
      const startle = () => {
        this.ctx.sfx.honk();
        const p = this.ctx.playerPos;
        const dx = b.pos.x - p.x;
        const dz = b.pos.z - p.z;
        const d = Math.hypot(dx, dz) + 0.01;
        b.vel.set((dx / d) * 0.9, 0, (dz / d) * 0.9);
        for (let i = 0; i < 10; i++) {
          this.ctx.fx.sparkle.spawn(at.clone(), new THREE.Vector3(rand(-1, 1), rand(1, 2), rand(-1, 1)), {
            life: 0.6,
            size: 0.04,
            grav: 7,
            color: "#bfe8ff",
          });
        }
      };
      return {
        pos: () => at.set(b.pos.x, this.pond.y + 0.25, b.pos.z),
        radius: 0.4,
        onHit: { snowball: startle, squirtGun: startle },
      };
    });
  }

  update(dt: number, t: number) {
    const p = this.ctx.playerPos;
    const pd = this.pond;
    this.honkT -= dt;
    for (const b of this.birds) {
      b.t -= dt;
      const dx = b.pos.x - p.x;
      const dz = b.pos.z - p.z;
      const d = Math.hypot(dx, dz);
      let ax = 0;
      let az = 0;
      if (d < 2.6) {
        ax += (dx / (d + 0.01)) * 1.2;
        az += (dz / (d + 0.01)) * 1.2;
        if (this.honkT <= 0) {
          this.ctx.sfx.honk();
          this.honkT = 3;
        }
      } else if (b.t < 0) {
        b.t = rand(3, 7);
        const a = rand(0, Math.PI * 2);
        b.vel.x += Math.cos(a) * 0.25;
        b.vel.z += Math.sin(a) * 0.25;
      }
      // Stay inside the pond.
      const ex = (b.pos.x - pd.x) / (pd.rx - 0.8);
      const ez = (b.pos.z - pd.z) / (pd.rz - 0.8);
      const e = ex * ex + ez * ez;
      if (e > 0.8) {
        ax -= ex * (e - 0.8) * 3;
        az -= ez * (e - 0.8) * 3;
      }
      b.vel.x += ax * dt;
      b.vel.z += az * dt;
      b.vel.multiplyScalar(Math.exp(-dt * 0.8));
      const sp = Math.hypot(b.vel.x, b.vel.z);
      if (sp > 0.9) b.vel.multiplyScalar(0.9 / sp);
      b.pos.x += b.vel.x * dt;
      b.pos.z += b.vel.z * dt;
      if (sp > 0.05) b.yaw += wrapAngle(Math.atan2(b.vel.x, b.vel.z) - b.yaw) * (1 - Math.exp(-dt * 2));
      b.root.position.set(b.pos.x, pd.y + Math.sin(t * 1.3 + b.t) * 0.01, b.pos.z);
      b.root.rotation.y = b.yaw;
      b.neck.rotation.x = Math.sin(t * 0.7 + b.t) * 0.08;
    }
  }
}

/** Gentle snowfall in a box that follows her around. */
export function snowfall(ctx: GameCtx, count = 700) {
  const S = 34;
  const H = 18;
  const pos = new Float32Array(count * 3);
  const speed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([(Math.random() - 0.5) * S, Math.random() * H, (Math.random() - 0.5) * S], i * 3);
    speed[i] = 0.5 + Math.random() * 0.5;
  }
  const g = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(pos, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("position", attr);
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const cg = c.getContext("2d")!;
  const grad = cg.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.8)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  cg.fillStyle = grad;
  cg.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.PointsMaterial({ size: 0.11, map: tex, transparent: true, depthWrite: false, color: "#ffffff" });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.userData.dynamic = true;
  ctx.scene.add(pts);
  // Flakes live in world space; any that drift too far from her wrap to the other side.
  const center = ctx.playerPos;
  ctx.updaters.push((dt, t) => {
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      pos[k] += Math.sin(t * 0.6 + i) * 0.25 * dt;
      pos[k + 1] -= speed[i] * dt;
      pos[k + 2] += Math.cos(t * 0.5 + i * 1.3) * 0.2 * dt;
      if (pos[k + 1] < 0) pos[k + 1] += H;
      // Wrap around her as she walks.
      if (pos[k] - center.x > S / 2) pos[k] -= S;
      else if (pos[k] - center.x < -S / 2) pos[k] += S;
      if (pos[k + 2] - center.z > S / 2) pos[k + 2] -= S;
      else if (pos[k + 2] - center.z < -S / 2) pos[k + 2] += S;
    }
    attr.needsUpdate = true;
  });
}
