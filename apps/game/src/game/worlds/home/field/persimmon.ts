import * as THREE from "three";
import { geo, mat, part, group } from "../../../../engine/kit";
import { t } from "../../../../i18n";
import { CLIPS } from "../../../anim/clips";
import type { AvatarRig } from "../../../anim/avatarRig";
import { PLAIN, press } from "../bits";
import { FIELD_CLIPS } from "./clips";
import type { FieldEnv } from "./index";
import { flatten, persimmon } from "./veg";

const TOTAL = 10;
const TOP = 2.7;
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
}

/**
 * The persimmon tree. Jiji shakes the trunk and persimmons drop one by one; a ring on the ground
 * shows where each will land, and she runs under it holding a basket. Misses just bounce and lie
 * there to be picked up, so every one ends up in the basket; when all ten are in, they go to the
 * crate.
 */
export function persimmonTree({ ctx, flow, jiji, harvest }: FieldEnv, x: number, z: number) {
  // Trunk, a few branches, a round crown with fruit in it (static).
  const bark = mat("#7a5a43", { rough: 0.9 });
  part(ctx.scene, geo.cyl(0.13, 0.2, 1.7, 9), bark, x, 0.85, z);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7;
    part(ctx.scene, geo.cyl(0.05, 0.08, 1.0, 6), bark, x + Math.cos(a) * 0.3, 1.85, z + Math.sin(a) * 0.3, {
      rz: Math.cos(a) * 0.7,
      rx: -Math.sin(a) * 0.7,
    });
  }
  const crown = group(ctx.scene, x, 0, z);
  crown.userData.dynamic = true;
  const leafCols = ["#6f9e45", "#7fae4e", "#5d8e3c"];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.85;
    part(
      crown,
      geo.sphere(0.75, 10, 8),
      mat(leafCols[i % 3], { rough: 0.9 }),
      Math.cos(a) * r,
      2.55 + (i % 3) * 0.18,
      Math.sin(a) * r,
      {
        sy: 0.75,
      },
    );
  }
  for (let i = 0; i < 12; i++) {
    const a = i * 2.39;
    const f = persimmon();
    f.position.set(Math.cos(a) * 1.35, 2.2 + (i % 4) * 0.15, Math.sin(a) * 1.35);
    crown.add(f);
  }
  flatten(crown);
  // The crown fades while she's under it, so the camera (looking down from above) can see her.
  const leaves = crown.children.map((c) => {
    const m = c as THREE.Mesh;
    const own = (m.material as THREE.MeshStandardMaterial).clone();
    own.transparent = true;
    m.material = own;
    return own;
  });
  let fade = 1;
  ctx.physics.cylinder(x, 0.85, z, 0.85, 0.22);

  let running = false;
  let shake = 0;
  ctx.updaters.push((dt, time) => {
    const under = Math.hypot(ctx.playerPos.x - x, ctx.playerPos.z - z) < 2.4 || running;
    fade += ((under ? 0.3 : 1) - fade) * Math.min(1, dt * 5);
    for (const m of leaves) {
      m.opacity = fade;
      m.depthWrite = fade > 0.95;
    }
    shake = Math.max(0, shake - dt * 2);
    crown.rotation.z = Math.sin(time * 30) * 0.02 * shake;
    crown.rotation.x = Math.cos(time * 27) * 0.015 * shake;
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
          // Somewhere under the crown, away from the trunk, and not too far from where she is.
          let fx = 0;
          let fz = 0;
          for (let k = 0; k < 10; k++) {
            const a = Math.random() * Math.PI * 2;
            const r = 0.8 + Math.random() * 1.1;
            fx = x + Math.cos(a) * r;
            fz = z + Math.sin(a) * r;
            if (Math.hypot(fx - jiji.pos.x, fz - jiji.pos.z) > 0.6 && fx > -16.6 && fz > -4.6) break;
          }
          const m = persimmon();
          m.userData.dynamic = true;
          m.position.set(fx, TOP, fz);
          m.visible = false;
          ctx.scene.add(m);
          const ring = new THREE.Mesh(geo.torus(CATCH * 0.85, 0.04), ringMat);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(fx, 0.03, fz);
          ring.userData.dynamic = true;
          ctx.scene.add(ring);
          fruits.push({ m, ring, x: fx, z: fz, y: TOP, vy: 0, warn: 1.3, state: "warn" });
          shake = 1;
          ctx.sfx.noise(0.25, { vol: 0.05, freq: 1200, q: 0.5 });
        }
        basket.root.getWorldPosition(at);
        for (const f of fruits) {
          if (f.state === "warn") {
            f.warn -= dt;
            const s = 1 + Math.sin(f.warn * 14) * 0.08;
            f.ring.scale.set(s, s, s);
            // Leaves rustle where it'll come from.
            if (Math.random() < dt * 10)
              ctx.fx.dust.spawn(
                new THREE.Vector3(f.x, TOP - 0.1, f.z),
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
