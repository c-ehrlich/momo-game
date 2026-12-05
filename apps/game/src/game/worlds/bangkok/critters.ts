import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bakeStatic, geo, mat, part, group, damp, rand } from "../../../engine/kit";
import { wrapAngle } from "../../../engine/camera";
import type { GameCtx } from "../../context";
import { CANAL_S, LIZARD_Z, WATER_Y, bakeModel, type WallSpot } from "./layout";
import { squirtTargets } from "./squirt";
import { t } from "../../../i18n";

const hearts = (ctx: GameCtx, p: THREE.Vector3, color = "#ff7a9c", n = 1) => {
  for (let i = 0; i < n; i++)
    ctx.fx.hearts.spawn(
      new THREE.Vector3(p.x + rand(-0.15, 0.15), p.y, p.z + rand(-0.15, 0.15)),
      new THREE.Vector3(rand(-0.25, 0.25), 0.9, rand(-0.25, 0.25)),
      {
        life: 1.1,
        size: 0.12,
        color,
      },
    );
};

const spray = (ctx: GameCtx, p: THREE.Vector3, n = 14) => {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    ctx.fx.dust.spawn(p.clone(), new THREE.Vector3(Math.cos(a) * 1.8, 1 + Math.random() * 1.2, Math.sin(a) * 1.8), {
      life: 0.5,
      size: 0.035,
      grav: 9,
      color: "#cdeeff",
    });
  }
};

/**
 * Soi cat asleep on a scooter seat. Petting makes it purr; honking the scooter horn only gets an
 * ear twitch and a tiny head lift before it dozes off again; a squirt makes it shake off.
 */
export function soiCat(
  ctx: GameCtx,
  x: number,
  y: number,
  z: number,
  yaw: number,
  coat: { body: string; accent: string },
  horn: THREE.Vector3,
) {
  const root = group(ctx.scene, x, y, z, yaw);
  const body = group(root);
  const fur = mat(coat.body, { rough: 0.95 });
  const accent = mat(coat.accent, { rough: 0.95 });
  part(body, geo.capsule(0.11, 0.2), fur, 0, 0.11, -0.02, { rx: Math.PI / 2 });
  part(body, geo.sphere(0.09, 12, 8), accent, 0, 0.07, 0.08, { sx: 0.9, sz: 0.8 });
  for (const sx of [1, -1]) part(body, geo.sphere(0.045, 8, 6), accent, sx * 0.05, 0.03, 0.18, { sz: 1.5 });
  part(body, geo.torus(0.13, 0.032, Math.PI * 1.1), fur, 0.04, 0.04, -0.06, { rx: -Math.PI / 2, rz: 0.4 });
  const head = group(root, 0, 0.13, 0.19);
  head.userData.dynamic = true;
  part(head, geo.sphere(0.1, 14, 10), fur, 0, 0, 0, { sx: 1.1, sy: 0.92 });
  part(head, geo.sphere(0.055, 10, 8), accent, 0, -0.03, 0.065, { sy: 0.7, sz: 0.6 });
  part(head, geo.sphere(0.011, 6, 4), mat("#ff8fa3"), 0, -0.005, 0.105, { shadow: false });
  const ears: THREE.Group[] = [];
  for (const sx of [1, -1]) {
    const ear = group(head, sx * 0.06, 0.08, -0.01);
    part(ear, geo.cone(0.04, 0.08, 4), fur, 0, 0.03, 0, { rz: -sx * 0.3, ry: Math.PI / 4 });
    ears.push(ear);
    part(head, geo.box(0.035, 0.008, 0.01), mat("#2b1d1b"), sx * 0.04, 0.015, 0.093, { shadow: false });
  }
  bakeModel(root);
  head.rotation.set(0.3, 0, 0.25);

  let pet = 0;
  let startle = 0;
  let shake = 0;
  let zT = rand(1, 3);
  const at = new THREE.Vector3(x, y - 0.75, z);
  const top = new THREE.Vector3(x, y + 0.35, z);
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: 0.85,
    icon: "🐾",
    label: t("act.pet"),
    enabled: () => pet <= 0,
    act: () => {
      pet = 2.6;
      ctx.sfx.purr();
    },
  });
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => horn,
    radius: 0.7,
    icon: "📯",
    label: t("act.honk"),
    enabled: () => true,
    act: () => {
      ctx.sfx.tone(820, 0.12, { type: "square", vol: 0.05 });
      ctx.sfx.tone(820, 0.16, { type: "square", vol: 0.05, delay: 0.18 });
      startle = 1.1;
    },
  });
  squirtTargets.push({
    pos: top,
    r: 0.5,
    hit: () => {
      if (shake > 0) return;
      shake = 1.0;
      ctx.sfx.meow();
      spray(ctx, top);
    },
  });
  ctx.updaters.push((dt, t) => {
    pet -= dt;
    startle -= dt;
    shake -= dt;
    // Asleep: slow breathing, head on the paws.
    const breathe = Math.sin(t * 1.6);
    body.scale.set(1 + breathe * 0.025, 1 + breathe * 0.015, 1);
    let hx = 0.3;
    let hz = 0.25;
    let hy = 0.13;
    if (pet > 0) {
      hz = Math.sin(t * 5) * 0.25;
      hx = 0.1;
      if (Math.random() < dt * 5) hearts(ctx, top);
    }
    if (startle > 0) {
      // One ear flicks, the head lifts a tiny bit, then it's back to sleep.
      const k = Math.sin(Math.min(1, (1.1 - startle) / 0.5) * Math.PI);
      hx = 0.3 - 0.35 * k;
      hy = 0.13 + 0.03 * k;
      ears[0].rotation.z = Math.sin(t * 40) * 0.5 * (startle > 0.6 ? 1 : 0);
    } else ears[0].rotation.z = damp(ears[0].rotation.z, 0, 10, dt);
    if (shake > 0) {
      root.rotation.z = Math.sin(t * 45) * 0.25 * shake;
      hx = -0.1;
    } else root.rotation.z = 0;
    head.rotation.x = damp(head.rotation.x, hx, 8, dt);
    head.rotation.z = damp(head.rotation.z, hz, 8, dt);
    head.position.y = damp(head.position.y, hy, 8, dt);
    zT -= dt;
    if (zT < 0 && pet <= 0 && startle <= 0) {
      zT = rand(1.5, 3);
      ctx.fx.sparkle.spawn(
        top.clone().add(new THREE.Vector3(Math.sin(yaw) * 0.15, -0.05, Math.cos(yaw) * 0.15)),
        new THREE.Vector3(0.08, 0.3, 0),
        {
          life: 1.6,
          size: 0.035,
          color: "#ffffff",
        },
      );
    }
  });
}

/**
 * A goofy, slow water monitor lizard. Swims up and down the canal with its head up, stops to flick
 * its tongue, sometimes climbs out to sunbathe on the bank, and ducks when the boat goes by.
 */
export function monitorLizard(ctx: GameCtx, boat: THREE.Vector3) {
  const root = group(ctx.scene, -12, WATER_Y - 0.02, LIZARD_Z);
  const skin = mat("#55623f", { rough: 0.85 });
  const belly = mat("#c9b46a", { rough: 0.85 });
  const spot = mat("#e6cf6a", { rough: 0.85 });
  const segs: THREE.Group[] = [];
  // Body chain from the shoulders back: two body segments, then the tail.
  const lens = [0.3, 0.3, 0.24, 0.22, 0.2, 0.18, 0.16, 0.14];
  const rads = [0.17, 0.16, 0.11, 0.09, 0.075, 0.06, 0.045, 0.03];
  let parent: THREE.Object3D = root;
  for (let i = 0; i < lens.length; i++) {
    // Built detached at the origin and merged per material, then hung on the chain.
    const s = new THREE.Group();
    part(s, geo.sphere(rads[i], 12, 8), skin, 0, 0, -lens[i] / 2, {
      sx: 1.25,
      sy: 0.75,
      sz: (lens[i] / rads[i]) * 0.62,
    });
    if (i <= 1) part(s, geo.sphere(rads[i] * 0.3, 6, 4), spot, rads[i] * 0.45, rads[i] * 0.55, -lens[i] / 2);
    if (i <= 1) {
      part(s, geo.sphere(rads[i] * 0.9, 10, 6), belly, 0, -rads[i] * 0.35, -lens[i] / 2, { sx: 1.2, sy: 0.5, sz: 1.3 });
      for (const sx of [1, -1]) {
        const leg = group(s, sx * rads[i] * 1.1, -0.04, -lens[i] * (i === 0 ? 0.2 : 0.8));
        part(leg, geo.capsule(0.035, 0.14), skin, sx * 0.06, -0.04, 0, { rz: sx * 1.0 });
        part(leg, geo.sphere(0.04, 6, 4), skin, sx * 0.14, -0.1, 0.03);
      }
    }
    bakeStatic(s);
    s.position.set(0, 0, i === 0 ? 0.2 : -lens[i - 1]);
    s.userData.dynamic = true;
    parent.add(s);
    segs.push(s);
    parent = s;
  }
  const neckAnchor = group(root, 0, 0.02, 0.2);
  neckAnchor.userData.dynamic = true;
  part(neckAnchor, geo.sphere(0.1, 10, 8), skin, 0, 0.02, 0.1, { sx: 1.1, sy: 0.8, sz: 1.6 });
  const head = new THREE.Group();
  part(head, geo.sphere(0.12, 14, 10), skin, 0, 0.02, 0, { sx: 0.95, sy: 0.7, sz: 1.5 });
  part(head, geo.sphere(0.09, 10, 8), belly, 0, -0.04, 0.03, { sx: 0.9, sy: 0.45, sz: 1.4 });
  for (const sx of [1, -1]) {
    part(head, geo.sphere(0.045, 10, 8), mat("#ffffff"), sx * 0.075, 0.08, 0.02);
    part(head, geo.sphere(0.024, 8, 6), mat("#2b1d1b"), sx * 0.09, 0.09, 0.045, { shadow: false });
  }
  bakeStatic(head);
  head.position.set(0, 0.06, 0.3);
  neckAnchor.add(head);
  const tongue = new THREE.Group();
  part(tongue, geo.box(0.025, 0.008, 0.2), mat("#ff5a8a"), 0, 0, 0.1, { shadow: false });
  for (const sx of [1, -1])
    part(tongue, geo.box(0.012, 0.008, 0.06), mat("#ff5a8a"), sx * 0.015, 0, 0.21, { ry: sx * 0.4, shadow: false });
  bakeStatic(tongue);
  tongue.position.set(0, -0.01, 0.17);
  tongue.scale.z = 0.01;
  head.add(tongue);

  type State = "swim" | "float" | "climb" | "bask" | "descend";
  let state: State = "swim";
  let timer = rand(3, 6);
  let targetX = rand(-20, 20);
  let yaw = Math.PI / 2;
  const pos = root.position;
  let phase = 0;
  let flick = 0;
  let happy = 0;
  let duck = 0;
  let climbT = 0;
  let baskZ = CANAL_S + 1.6;
  const baseY = WATER_Y - 0.02;
  const at = new THREE.Vector3();
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at.set(pos.x, pos.y + 0.2, pos.z),
    radius: 1.6,
    icon: "🦎",
    label: t("act.pet"),
    enabled: () => happy <= 0,
    act: () => {
      happy = 3;
      ctx.sfx.blep();
      setTimeout(() => ctx.sfx.blep(), 250);
      flick = 1;
    },
  });
  squirtTargets.push({
    pos: pos,
    r: 0.8,
    hit: () => {
      happy = 2;
      flick = 1;
      ctx.sfx.blep();
    },
  });
  let blepCd = 0;
  ctx.updaters.push((dt, t) => {
    timer -= dt;
    happy -= dt;
    blepCd -= dt;
    let speed = 0;
    const inWater = state === "swim" || state === "float";
    const boatNear = Math.abs(boat.x - pos.x) < 6;
    duck = damp(duck, inWater && boatNear ? 1 : 0, 3, dt);
    if (happy > 0) {
      // Happy wiggle with a goofy little roll.
      if (Math.random() < dt * 4) hearts(ctx, new THREE.Vector3(pos.x, pos.y + 0.5, pos.z), "#9be36a");
    } else if (state === "swim") {
      const dx = targetX - pos.x;
      yaw += wrapAngle((dx > 0 ? Math.PI / 2 : -Math.PI / 2) - yaw) * (1 - Math.exp(-dt * 1.5));
      speed = 0.35;
      pos.x += Math.sin(yaw) * speed * dt;
      if (Math.abs(dx) < 0.3 || timer < 0) {
        if (Math.random() < 0.3 && Math.abs(pos.x) < 26 && !boatNear) {
          state = "climb";
          climbT = 0;
          baskZ = CANAL_S + 1.4 + Math.random();
        } else {
          state = "float";
          timer = rand(3, 6);
        }
      }
    } else if (state === "float") {
      if (timer < 0) {
        state = "swim";
        targetX = THREE.MathUtils.clamp(pos.x + rand(-14, 14), -30, 30);
        timer = 25;
      }
    } else if (state === "climb" || state === "descend") {
      climbT += dt / 3;
      const k = THREE.MathUtils.smoothstep(Math.min(1, climbT), 0, 1);
      const up = state === "climb" ? k : 1 - k;
      yaw += wrapAngle((state === "climb" ? 0 : Math.PI) - yaw) * (1 - Math.exp(-dt * 3));
      pos.z = THREE.MathUtils.lerp(LIZARD_Z, baskZ, up);
      pos.y = THREE.MathUtils.lerp(baseY, 0.12, Math.min(1, up * 1.6));
      speed = 0.3;
      if (climbT >= 1) {
        if (state === "climb") {
          state = "bask";
          timer = rand(12, 20);
        } else {
          state = "swim";
          timer = 20;
          targetX = THREE.MathUtils.clamp(pos.x + rand(-14, 14), -30, 30);
        }
      }
    } else if (state === "bask") {
      yaw += wrapAngle(Math.PI / 2 + 0.3 - yaw) * (1 - Math.exp(-dt * 1));
      if (timer < 0) {
        state = "descend";
        climbT = 0;
      }
    }
    if (inWater) pos.y = baseY - duck * 0.18 + Math.sin(t * 1.3) * 0.02;
    // Tongue flicks now and then.
    if (Math.random() < dt * (state === "float" || state === "bask" ? 0.5 : 0.12)) {
      flick = 1;
      const p = ctx.playerPos;
      if (blepCd <= 0 && Math.hypot(p.x - pos.x, p.z - pos.z) < 8) {
        ctx.sfx.blep();
        blepCd = 2;
      }
    }
    flick = Math.max(0, flick - dt * 2.5);
    tongue.scale.z = flick > 0 ? 0.01 + Math.sin(flick * Math.PI) * (0.6 + 0.4 * Math.sin(t * 50)) : 0.01;
    root.rotation.y = yaw;
    root.rotation.z = happy > 0 ? Math.sin(t * 6) * 0.25 : state === "bask" ? 0.08 : 0;
    root.rotation.x =
      state === "climb"
        ? -0.35 * Math.sin(Math.min(1, climbT) * Math.PI)
        : state === "descend"
          ? 0.3 * Math.sin(Math.min(1, climbT) * Math.PI)
          : 0;
    phase += dt * (speed > 0 ? 3 + speed * 6 : happy > 0 ? 9 : 1);
    const amp = speed > 0 ? 0.28 : happy > 0 ? 0.4 : 0.06;
    for (let i = 0; i < segs.length; i++) segs[i].rotation.y = Math.sin(phase - i * 0.7) * amp * (0.5 + i * 0.1);
    neckAnchor.rotation.y = -Math.sin(phase) * amp * 0.4;
    head.rotation.x = state === "bask" ? 0.1 : -0.25 - duck * 0.1;
  });
}

/**
 * Geckos (ตุ๊กแก) on the walls, one instanced mesh for all of them. They dart about in little
 * bursts and call "tuk-kae" when she's nearby.
 */
export function geckos(ctx: GameCtx, spots: (WallSpot & { n?: number })[]) {
  const parts: THREE.BufferGeometry[] = [];
  const color = (g: THREE.BufferGeometry, c: string) => {
    const col = new THREE.Color(c);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    g.deleteAttribute("uv");
    return g.index ? g.toNonIndexed() : g;
  };
  const skin = "#e8c9a0";
  parts.push(color(new THREE.SphereGeometry(0.05, 10, 6).scale(1, 0.55, 2.0).translate(0, 0.03, 0), skin));
  parts.push(color(new THREE.SphereGeometry(0.045, 10, 6).scale(1.1, 0.6, 1.2).translate(0, 0.03, 0.12), skin));
  parts.push(color(new THREE.ConeGeometry(0.03, 0.2, 6).rotateX(-Math.PI / 2).translate(0, 0.025, -0.18), skin));
  for (const [x, z, r] of [
    [0.06, 0.06, 0.7],
    [-0.06, 0.06, -0.7],
    [0.06, -0.05, 2.3],
    [-0.06, -0.05, -2.3],
  ])
    parts.push(color(new THREE.BoxGeometry(0.07, 0.015, 0.02).rotateY(r).translate(x, 0.015, z), skin));
  for (const s of [1, -1])
    parts.push(color(new THREE.SphereGeometry(0.016, 6, 4).translate(s * 0.035, 0.055, 0.14), "#2b1d1b"));
  const g = mergeGeometries(parts)!;
  const mesh = new THREE.InstancedMesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
    spots.length,
  );
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.userData.dynamic = true;
  mesh.frustumCulled = false;
  ctx.scene.add(mesh);
  const items = spots.map((s) => ({ s, n: s.n ?? 1, u: 0, v: 0, tu: 0, tv: 0, h: rand(0, 6), wait: rand(0.5, 3) }));
  const m = new THREE.Matrix4();
  const base = [
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2),
  ];
  const qh = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const scale = new THREE.Vector3(1.6, 1.6, 1.6);
  const P = new THREE.Vector3();
  let callCd = rand(2, 5);
  ctx.updaters.push((dt) => {
    const pp = ctx.playerPos;
    let near = Infinity;
    items.forEach((it, i) => {
      it.wait -= dt;
      const du = it.tu - it.u;
      const dv = it.tv - it.v;
      const d = Math.hypot(du, dv);
      if (d > 0.02) {
        const step = Math.min(d, dt * 1.4);
        it.u += (du / d) * step;
        it.v += (dv / d) * step;
        it.h = it.n > 0 ? Math.atan2(du, -dv) : Math.atan2(du, dv);
      } else if (it.wait < 0) {
        it.tu = THREE.MathUtils.clamp(it.tu + rand(-0.6, 0.6), -0.8, 0.8);
        it.tv = THREE.MathUtils.clamp(it.tv + rand(-0.5, 0.5), -0.6, 0.6);
        it.wait = rand(1, 4);
      }
      P.set(it.s.x + it.u, it.s.y + it.v, it.s.z + it.n * 0.02);
      qh.setFromAxisAngle(Y, it.h).premultiply(base[it.n > 0 ? 0 : 1]);
      m.compose(P, qh, scale);
      mesh.setMatrixAt(i, m);
      near = Math.min(near, P.distanceTo(pp));
    });
    mesh.instanceMatrix.needsUpdate = true;
    callCd -= dt;
    if (callCd < 0) {
      callCd = rand(5, 11);
      if (near < 9) ctx.sfx.gecko(Math.max(0.3, 1 - near / 9));
    }
  });
}
