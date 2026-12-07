import * as THREE from "three";
import { geo, mat, part, group } from "../../../../engine/kit";
import { t } from "../../../../i18n";
import { CLIPS } from "../../../anim/clips";
import { PLAIN, press } from "../bits";
import { FIELD_CLIPS } from "./clips";
import { Hold } from "./flow";
import type { FieldEnv } from "./index";
import { writeField } from "./state";
import { flatten } from "./veg";

/** Seconds after watering until it's a sprout with leaves, and until it's ready to pull. */
const LEAFY = 40;
const READY = 120;
const GAP = 1.1;

/**
 * The planting bed. Ask Jiji (🌱 at the end of the row) and he hoes a hole at each bare plot; she
 * drops a seed in each hole, then waters it. Sprouts come up at once, and the carrots keep growing
 * by the clock (saved, so they grow while she's off traveling). Ready ones she pulls up.
 */
export function plantingBed({ ctx, flow, jiji, harvest }: FieldEnv, x: number, z0: number, signZ: number) {
  const save = harvest.save;
  const plots = save.plots;
  const soil = mat("#7d5a3d", { rough: 1 });
  const wet = mat("#5e4430", { rough: 1 });
  const top = mat("#6aab52", { rough: 0.85 });
  const top2 = mat("#4f8c3f", { rough: 0.85 });
  const shoulder = mat("#f08a2a", { rough: 0.6 });
  let busy = false;

  const views = plots.map((_, i) => {
    const z = z0 + i * GAP;
    const g = group(ctx.scene, x, 0.12, z);
    g.userData.dynamic = true;
    const hole = part(g, geo.cyl(0.13, 0.1, 0.04, 12), mat("#4a3423", { rough: 1 }), 0, 0.005, 0, { shadow: false });
    const rim = part(g, geo.torus(0.15, 0.04), soil, 0, 0.01, 0, { rx: Math.PI / 2, sz: 0.6, shadow: false });
    const mound = part(g, geo.sphere(0.12, 10, 6), soil, 0, 0, 0, { sy: 0.35, shadow: false });
    const plant = group(g);
    // Leaves: three sizes of carrot top, scaled by growth.
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const stem = group(plant, 0, 0.02, 0, a);
      stem.rotation.x = 0.35;
      part(stem, geo.cyl(0.006, 0.008, 0.2, 4), top2, 0, 0.1, 0, { shadow: false });
      part(stem, geo.sphere(0.05, 8, 6), k % 2 ? top : top2, 0, 0.21, 0, { sx: 0.8, sy: 1.2, sz: 0.4 });
    }
    flatten(plant);
    const head = part(g, geo.cyl(0.05, 0.04, 0.05, 10), shoulder, 0, 0.02, 0, { shadow: false });
    return { g, z, hole, rim, mound, plant, head, pop: 0 };
  });

  /** Growth stage from the clock: 0 sprout, 1 leafy, 2 ready. */
  const stageOf = (i: number) => {
    const age = (Date.now() - plots[i].watered) / 1000;
    return age >= READY ? 2 : age >= LEAFY ? 1 : 0;
  };
  const show = (i: number) => {
    const v = views[i];
    const s = plots[i].state;
    v.hole.visible = v.rim.visible = s === "hole";
    v.mound.visible = s === "seeded" || s === "growing";
    v.mound.material = s === "growing" ? wet : soil;
    delete v.mound.userData.baseMat;
    v.plant.visible = s === "growing";
    const st = s === "growing" ? stageOf(i) : -1;
    v.head.visible = st === 2;
    v.plant.scale.setScalar(st === 2 ? 1.5 : st === 1 ? 1 : 0.45);
  };
  plots.forEach((_, i) => show(i));

  // The clock moves on: check each plot's stage now and then.
  let check = 0;
  ctx.updaters.push((dt, time) => {
    check -= dt;
    if (check <= 0) {
      check = 1;
      plots.forEach((_, i) => show(i));
    }
    for (const v of views) {
      v.pop = Math.max(0, v.pop - dt * 2.5);
      const k = 1 + Math.sin(v.pop * 9) * v.pop * 0.5;
      v.g.scale.set(k, 2 - k, k);
      v.plant.rotation.z = Math.sin(time * 1.6 + v.z) * 0.06;
    }
  });

  const save$ = () => writeField(save);
  const groundAt = (i: number) => new THREE.Vector3(x, 0.16, views[i].z);

  // Ask Jiji to dig: he hoes a hole at every bare plot, and she follows him with seeds.
  press(
    ctx,
    new THREE.Vector3(x, 0, signZ),
    "🌱",
    t("field.plant"),
    () => {
      // From the near end (by the sign), so she can follow him down the row.
      const todo = plots
        .map((p, i) => (p.state === "empty" ? i : -1))
        .filter((i) => i >= 0)
        .reverse();
      if (!todo.length) return;
      void jiji.job(async () => {
        jiji.say(["🕳️", "🫘"], 1.6);
        for (const i of todo) {
          if (plots[i].state !== "empty") continue;
          const at = new THREE.Vector3(x + 0.95, 0, views[i].z);
          await jiji.dig(at, -Math.PI / 2, 2, (n) => {
            dirt(ctx, groundAt(i), 6);
            if (n === 1) {
              plots[i].state = "hole";
              views[i].pop = 1;
              show(i);
            }
          });
        }
        await jiji.faceTo(ctx.playerPos);
        jiji.player.play(CLIPS.wave, { loops: 0 });
        await flow.sleep(1.2);
      });
    },
    {
      radius: 1.0,
      enabled: () => !jiji.busy && plots.some((p) => p.state === "empty"),
      onUse: PLAIN,
    },
  );

  /** Bring her next to plot `i` (on the west side, facing it), play `clip`, run `onEvent`. */
  const tend = async (
    i: number,
    clip: (typeof FIELD_CLIPS)[keyof typeof FIELD_CLIPS],
    target: THREE.Vector3,
    onEvent: (name: string) => void,
    prep?: () => () => void,
  ) => {
    const player = ctx.player?.();
    if (!player || busy) return;
    busy = true;
    const hold = new Hold(player, new THREE.Vector3(x - 0.5, player.pos.y, views[i].z + 0.12), Math.PI / 2 + 0.35);
    await flow.until(() => hold.there, 3);
    if (!hold.canceled) {
      player.rig.reach.R.target.copy(target);
      const undo = prep?.();
      await new Promise<void>((done) => player.play(clip, { onEvent: (e) => onEvent(e.name), onDone: () => done() }));
      undo?.();
    }
    hold.release();
    busy = false;
  };

  views.forEach((v, i) => {
    const plot = plots[i];
    const icon = () => (plot.state === "hole" ? "🫘" : plot.state === "seeded" ? "💧" : "🥕");
    const item = {
      pos: () => new THREE.Vector3(x - 0.2, 0, v.z),
      radius: 0.75,
      get icon() {
        return icon();
      },
      get label() {
        return t(plot.state === "hole" ? "field.seed" : plot.state === "seeded" ? "field.water" : "field.pull");
      },
      enabled: () =>
        !busy && (plot.state === "hole" || plot.state === "seeded" || (plot.state === "growing" && stageOf(i) === 2)),
      act: () => {
        if (plot.state === "hole") {
          void tend(i, FIELD_CLIPS.seed, groundAt(i), (e) => {
            if (e !== "drop") return;
            seedFall(ctx, groundAt(i).setY(0.4));
            plot.state = "seeded";
            v.pop = 0.6;
            show(i);
            save$();
          });
        } else if (plot.state === "seeded") {
          const player = ctx.player?.();
          if (!player) return;
          let pouring = false;
          const spout = new THREE.Vector3();
          const tick = () => {
            if (!pouring) return;
            can.spout.getWorldPosition(spout);
            for (let k = 0; k < 2; k++)
              ctx.fx.sparkle.spawn(
                spout.clone(),
                new THREE.Vector3((Math.random() - 0.5) * 0.3, -0.3, (Math.random() - 0.5) * 0.3),
                { life: 0.45, size: 0.03, grav: 7, color: k ? "#8fd8ff" : "#ffffff" },
              );
          };
          const can = wateringCan();
          void tend(
            i,
            FIELD_CLIPS.water,
            groundAt(i).add(new THREE.Vector3(-0.25, 0.45, 0)),
            (e) => {
              if (e === "pour") {
                pouring = true;
                ctx.sfx.noise(1.0, { vol: 0.06, freq: 2500, q: 0.6, slideTo: 1800 });
              } else if (e === "stop") {
                pouring = false;
                plot.state = "growing";
                plot.watered = Date.now();
                v.pop = 1;
                show(i);
                save$();
                ctx.sfx.twinkle(1);
              }
            },
            () => {
              // The can rides in her right hand, tipping forward as the clip pours.
              const arm = player.avatar.armR;
              arm.add(can.root);
              can.root.position.set(0, player.avatar.handY, 0.03);
              const lean = () => {
                can.root.rotation.set(-arm.rotation.x - player.rig.get("can.tilt") * 0.9, 0, -arm.rotation.z);
                tick();
              };
              ctx.updaters.push(lean);
              return () => {
                can.root.removeFromParent();
                const k = ctx.updaters.indexOf(lean);
                if (k >= 0) ctx.updaters.splice(k, 1);
              };
            },
          );
        } else {
          const top = groundAt(i).setY(0.3);
          void tend(i, FIELD_CLIPS.pluck, top, (e) => {
            if (e !== "pluck") return;
            plot.state = "empty";
            plot.watered = 0;
            show(i);
            save$();
            ctx.sfx.pop();
            dirt(ctx, groundAt(i), 10);
            harvest.add("carrot", top);
          });
        }
      },
      onUse: PLAIN,
    };
    ctx.interactables.push(item);
  });

  // For checking by hand: everything that's growing is ready at once.
  const w = window as unknown as { __field?: Record<string, unknown> };
  w.__field = {
    ...w.__field,
    grow() {
      for (const p of plots) if (p.state === "growing") p.watered = Date.now() - READY * 1000;
      save$();
    },
  };
}

function dirt(ctx: FieldEnv["ctx"], at: THREE.Vector3, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    ctx.fx.dust.spawn(at.clone(), new THREE.Vector3(Math.cos(a) * 0.7, 0.6 + Math.random() * 0.6, Math.sin(a) * 0.7), {
      life: 0.5,
      size: 0.04,
      grav: 5,
      color: i % 2 ? "#8a6448" : "#a57e5c",
    });
  }
}

/** A seed drops from her hand into the hole. */
function seedFall(ctx: FieldEnv["ctx"], from: THREE.Vector3) {
  ctx.fx.dust.spawn(from, new THREE.Vector3(0, -0.5, 0), { life: 0.35, size: 0.035, grav: 9, color: "#e8d9a8" });
  ctx.sfx.tone(880, 0.06, { type: "sine", vol: 0.05, delay: 0.3 });
}

/** A little green watering can, its handle at the origin; `spout` is where the water comes out. */
function wateringCan() {
  const root = new THREE.Group();
  root.userData.dynamic = true;
  const body = mat("#5fb36b", { rough: 0.45 });
  part(root, geo.cyl(0.07, 0.08, 0.13, 12), body, 0, -0.07, 0.04, { shadow: false });
  part(root, geo.torus(0.05, 0.012, Math.PI), body, 0, -0.0, 0.04, { shadow: false });
  part(root, geo.cyl(0.012, 0.016, 0.2, 6), body, 0, -0.06, 0.16, { rx: 1.0, shadow: false });
  const spout = new THREE.Object3D();
  spout.position.set(0, 0.02, 0.24);
  root.add(spout);
  part(root, geo.cyl(0.03, 0.018, 0.03, 8), mat("#e8e2cf"), 0, 0.02, 0.24, { rx: 1.0, shadow: false });
  return { root, spout };
}
