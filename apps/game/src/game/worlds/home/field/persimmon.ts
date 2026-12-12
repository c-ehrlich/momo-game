import * as THREE from "three";
import { geo, mat, part, group } from "../../../../engine/kit";
import { KAKI_SIZE, treeObject } from "../../../trees";
import { t } from "../../../../i18n";
import { CLIPS } from "../../../anim/clips";
import type { AvatarRig } from "../../../anim/avatarRig";
import { PLAIN, press } from "../bits";
import { FIELD_CLIPS } from "./clips";
import type { FieldEnv } from "./index";
import { persimmon } from "./veg";

const TOTAL = 10;
/** Fruit size: bigger than life, as on every kaki tree (`KAKI_SIZE`); `persimmon()` is life size. */
const FRUIT = KAKI_SIZE * 1.25;
/** How close (meters, sideways) to the basket a falling one has to come to land in it. */
const CATCH = 0.42;

interface Fruit {
  m: THREE.Object3D;
  ring: THREE.Mesh;
  x: number;
  z: number;
  y: number;
  vy: number;
  /** Seconds the ring shows before it drops. */
  warn: number;
  state: "warn" | "fall" | "ground" | "basket";
  /** The fruit on the tree it comes from. */
  src?: { m: THREE.Object3D; grown: number };
}

/**
 * The persimmon tree. Jiji shakes the trunk and persimmons drop one by one; a ring on the ground
 * shows where each will land, and she runs under it holding a basket. Misses just bounce and lie
 * there to be picked up, so every one ends up in the basket; when all ten are in, they go to the
 * crate.
 */
export function persimmonTree({ ctx, flow, jiji, harvest }: FieldEnv, x: number, z: number) {
  // The tree (see `trees/`): wood, a crown that fades, and its fruit, which really drop.
  const tree = treeObject(ctx, "kaki", 0, { fruit: false, transparentCrown: true });
  tree.group.position.set(x, 0, z);
  ctx.scene.add(tree.group);
  const leaves = tree.crown.material as THREE.MeshStandardMaterial;
  const hanging = tree.model.fruit.map((at) => {
    const m = persimmon();
    m.position.copy(at);
    m.scale.setScalar(FRUIT);
    m.rotation.y = at.x * 7;
    tree.group.add(m);
    return { m, at, grown: 1 };
  });
  const worldOf = (f: (typeof hanging)[number]) => f.m.getWorldPosition(new THREE.Vector3());
  let fade = 1;
  ctx.physics.cylinder(x, tree.model.trunk.h / 2, z, tree.model.trunk.h / 2, tree.model.trunk.r);

  let running = false;
  let shake = 0;
  ctx.updaters.push((dt, time) => {
    const under = Math.hypot(ctx.playerPos.x - x, ctx.playerPos.z - z) < 2.4 || running;
    fade += ((under ? 0.3 : 1) - fade) * Math.min(1, dt * 5);
    leaves.opacity = fade;
    leaves.depthWrite = fade > 0.95;
    shake = Math.max(0, shake - dt * 2);
    tree.group.rotation.z = Math.sin(time * 30) * 0.015 * shake;
    tree.group.rotation.x = Math.cos(time * 27) * 0.012 * shake;
    // Picked fruit grows back once the game is over, each with a little pop.
    for (const f of hanging) {
      if (f.grown >= 1 || running) continue;
      f.grown = Math.min(1, f.grown + dt * 0.8);
      const k = THREE.MathUtils.clamp(f.grown * 2 - 1, 0, 1);
      f.m.visible = k > 0;
      f.m.scale.setScalar(FRUIT * (k < 1 ? Math.sin(k * Math.PI * 0.75) / Math.sin(Math.PI * 0.75) : 1));
    }
  });

  const ringMat = new THREE.MeshBasicMaterial({ color: "#ff7a3c", transparent: true, opacity: 0.5, depthWrite: false });

  const play = () =>
    jiji.job(async () => {
      const player = ctx.player?.();
      if (!player) return;
      running = true;
      // Her basket, held out in front with both hands.
      const basket = makeBasket();
      player.avatar.body.add(basket.root);
      basket.root.position.set(0, 0.12, 0.3 * (player.avatar.height / 1.1));
      const pose = (rig: AvatarRig) => {
        rig.set("armR.rx", -0.85);
        rig.set("armL.rx", -0.85);
        rig.set("armR.rz", 0.42);
        rig.set("armL.rz", -0.42);
      };
      player.pose = pose;
      // A lower camera from the field side, so she and the rings show under the branches.
      ctx.stageCamera?.({ yaw: 0.7, pitch: 0.42, zoom: 1.0 });

      // Jiji to the trunk, hands on it.
      const side = new THREE.Vector3(ctx.playerPos.x - x, 0, ctx.playerPos.z - z).normalize();
      const spot = new THREE.Vector3(x + side.x * 0.62, 0, z + side.z * 0.62);
      await jiji.walkTo(spot, Math.atan2(-side.x, -side.z));
      const rig = jiji.player.rig;
      rig.reach.R.target.set(x - side.z * 0.12, 1.15, z + side.x * 0.12);
      rig.reach.L.target.set(x + side.z * 0.12, 1.15, z - side.x * 0.12);
      const shaking = jiji.player.play(FIELD_CLIPS.shakeTree, { loops: 1e6 });
      jiji.say(["🧺", "👀"], 1.8);

      const fruits: Fruit[] = [];
      let dropped = 0;
      let inBasket = 0;
      let next = 1.2;
      const at = new THREE.Vector3();
      const tick = (dt: number) => {
        // Drop the next one while there are some left (two in the air at most).
        next -= dt;
        const airborne = fruits.filter((f) => f.state === "warn" || f.state === "fall").length;
        if (dropped < TOTAL && next <= 0 && airborne < 2) {
          dropped++;
          next = dropped < 4 ? 2.2 : 1.5;
          // One of the fruit still on the tree, not right over Jiji, landing inside the field.
          const left = hanging.filter((f) => f.grown >= 1 && f.m.visible);
          const fine = left.filter((f) => {
            const p = worldOf(f);
            return Math.hypot(p.x - jiji.pos.x, p.z - jiji.pos.z) > 0.6 && p.x > -16.6 && p.z > -4.6;
          });
          const pool = fine.length ? fine : left;
          const src = pool[Math.floor(Math.random() * pool.length)];
          const from = src ? worldOf(src) : new THREE.Vector3(x + 1, 2.4, z + 1);
          const fx = from.x;
          const fz = from.z;
          const m = persimmon();
          m.userData.dynamic = true;
          m.scale.setScalar(FRUIT);
          m.position.copy(from);
          m.visible = false;
          ctx.scene.add(m);
          const ring = new THREE.Mesh(geo.torus(CATCH * 0.85, 0.04), ringMat);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(fx, 0.03, fz);
          ring.userData.dynamic = true;
          ctx.scene.add(ring);
          fruits.push({ m, ring, x: fx, z: fz, y: from.y, vy: 0, warn: 1.3, state: "warn", src });
          shake = 1;
          ctx.sfx.noise(0.25, { vol: 0.05, freq: 1200, q: 0.5 });
        }
        basket.root.getWorldPosition(at);
        for (const f of fruits) {
          if (f.state === "warn") {
            f.warn -= dt;
            const s = 1 + Math.sin(f.warn * 14) * 0.08;
            f.ring.scale.set(s, s, s);
            // It wiggles on its stem, and leaves rustle where it'll come from.
            if (f.src) f.src.m.rotation.z = Math.sin(f.warn * 30) * 0.35;
            if (Math.random() < dt * 10)
              ctx.fx.dust.spawn(
                new THREE.Vector3(f.x, f.y + 0.1, f.z),
                new THREE.Vector3(Math.random() - 0.5, -0.4, Math.random() - 0.5),
                {
                  life: 0.6,
                  size: 0.04,
                  grav: 1,
                  color: "#7fae4e",
                },
              );
            if (f.warn <= 0) {
              f.state = "fall";
              f.m.visible = true;
              if (f.src) {
                f.src.m.visible = false;
                f.src.m.rotation.z = 0;
                f.src.grown = -Math.random() * 0.8;
              }
            }
          } else if (f.state === "fall") {
            const y0 = f.y;
            f.vy -= 14 * dt;
            f.y += f.vy * dt;
            f.m.position.set(f.x, f.y, f.z);
            f.m.rotation.x += dt * 6;
            // Through the basket's rim this frame, and close enough sideways: caught!
            if (y0 >= at.y + 0.05 && f.y < at.y + 0.05 && Math.hypot(f.x - at.x, f.z - at.z) < CATCH) {
              f.state = "basket";
              into(f);
              ctx.sfx.tone(660, 0.08, { type: "triangle", vol: 0.07, slideTo: 990 });
              ctx.sfx.twinkle(inBasket);
              burst(ctx, at, "#ffd27a");
              player.bounce(4);
            } else if (f.y <= 0.06) {
              // Plop: it lands and lies there to be picked up.
              f.state = "ground";
              f.y = 0.06;
              f.m.position.y = 0.06;
              f.m.rotation.set(0.3, Math.random() * 6, 0);
              f.ring.visible = false;
              ctx.sfx.noise(0.06, { vol: 0.05, freq: 500, filter: "lowpass" });
            }
          } else if (f.state === "ground") {
            if (Math.hypot(ctx.playerPos.x - f.x, ctx.playerPos.z - f.z) < 0.45) {
              f.state = "basket";
              into(f);
              ctx.sfx.pickup();
            }
          }
        }
      };
      /** Into the basket: a pile that grows. */
      const into = (f: Fruit) => {
        f.ring.removeFromParent();
        f.m.removeFromParent();
        const k = inBasket++;
        const m = persimmon();
        m.position.set(((k % 4) - 1.5) * 0.07, 0.06 + Math.floor(k / 4) * 0.045, ((k * 0.37) % 0.1) - 0.05);
        m.scale.setScalar(0.85);
        basket.pile.add(m);
      };
      ctx.updaters.push(tick);
      // Every one ends up in the basket; if she wanders off for long, the leftovers roll in by themselves.
      await flow.until(() => inBasket >= TOTAL, 75);
      for (const f of fruits) if (f.state !== "basket") into(f);
      const i = ctx.updaters.indexOf(tick);
      if (i >= 0) ctx.updaters.splice(i, 1);

      shaking.stop(0.3);
      ctx.sfx.fanfare();
      player.play(CLIPS.cheer);
      jiji.player.play(CLIPS.cheer);
      jiji.say(["🧺", "💯"], 1.8);
      await flow.sleep(1.4);
      // Into the crate they go.
      basket.root.getWorldPosition(at);
      for (let k = 0; k < inBasket; k++)
        harvest.add("persimmon", at.clone().add(new THREE.Vector3(0, 0.1, 0)), k * 0.1);
      basket.pile.clear();
      await flow.sleep(0.6);
      basket.root.removeFromParent();
      if (player.pose === pose) player.pose = null;
      ctx.stageCamera?.(null);
      running = false;
    });

  press(ctx, new THREE.Vector3(x + 1.0, 0, z + 0.9), "🧺", t("field.catch"), () => void play(), {
    radius: 1.1,
    enabled: () => !running && !jiji.busy,
    onUse: PLAIN,
  });
}

function burst(ctx: FieldEnv["ctx"], at: THREE.Vector3, color: string) {
  for (let i = 0; i < 8; i++)
    ctx.fx.sparkle.spawn(
      at.clone(),
      new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2),
      {
        life: 0.6,
        size: 0.04,
        grav: 5,
        color: i % 2 ? color : "#ffffff",
      },
    );
}

/** A round bamboo basket, open at the top; `pile` holds what she caught. */
function makeBasket() {
  const root = new THREE.Group();
  root.userData.dynamic = true;
  const cane = mat("#d2b072", { rough: 0.8 });
  part(root, geo.cyl(0.17, 0.12, 0.12, 14), cane, 0, 0.0, 0, { shadow: false });
  part(root, geo.torus(0.17, 0.018), mat("#b8935a", { rough: 0.8 }), 0, 0.06, 0, { rx: Math.PI / 2, shadow: false });
  part(root, geo.cyl(0.13, 0.13, 0.01, 14), mat("#9c7a48"), 0, 0.03, 0, { shadow: false });
  const pile = group(root, 0, 0, 0);
  return { root, pile };
}
