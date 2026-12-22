import * as THREE from "three";
import { geo, mat, part } from "../../../../engine/kit";
import { t } from "../../../../i18n";
import { PLAIN, press } from "../bits";
import { FIELD_CLIPS } from "./clips";
import { Bubble, Hold, reachSpot } from "./flow";
import type { FieldEnv } from "./index";
import { TOMATO_STAGES, tomato } from "./veg";

interface Tomato {
  m: THREE.Object3D;
  /** 0 = green … 3 = red (ripe). */
  stage: number;
  /** Seconds to the next stage (or, once picked, until a new one grows). */
  next: number;
  picked: boolean;
  wobble: number;
  wobbleV: number;
}

const RIPEN = () => 14 + Math.random() * 16;

/**
 * Red, not green: tomato plants on stakes along a row. Picking a red one throws it in the crate; a
 * green one won't come off, and Jiji shakes his head (not yet!). Green ones turn yellow, orange and
 * red over half a minute or so, and picked ones grow back, so there's always something to look for.
 */
export function tomatoes({ ctx, flow, jiji, harvest }: FieldEnv, x: number, zs: number[]) {
  const stake = mat("#c9a978", { rough: 0.8 });
  const leaf = mat("#5f9e4a", { rough: 0.85 });
  const leaf2 = mat("#4f8c3f", { rough: 0.85 });
  let busy = false;
  /** Each plant, for the quest marker: where it stands and its tomatoes. */
  const plants: { at: THREE.Vector3; list: Tomato[] }[] = [];
  // Quests send her here for a tomato: the nearest plant with a red one on it (`Where` spot "tomatoes").
  ctx.quests.spot(
    "tomatoes",
    () => {
      const p = ctx.playerPos;
      const ripe = plants.filter((pl) => pl.list.some((tm) => tm.stage === 3 && !tm.picked && tm.m.visible));
      const pool = ripe.length ? ripe : plants;
      return pool.reduce((a, b) => (a.at.distanceToSquared(p) <= b.at.distanceToSquared(p) ? a : b)).at;
    },
    1.5,
  );

  zs.forEach((z, pi) => {
    // Stake, stem and leafy clumps (static: baked with the rest).
    part(ctx.scene, geo.cyl(0.018, 0.022, 1.3, 6), stake, x, 0.7, z);
    part(ctx.scene, geo.cyl(0.012, 0.016, 1.0, 5), leaf2, x + 0.03, 0.55, z + 0.02);
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + pi;
      const y = 0.35 + i * 0.13;
      part(ctx.scene, geo.sphere(0.15, 8, 6), i % 2 ? leaf : leaf2, x + Math.cos(a) * 0.11, y, z + Math.sin(a) * 0.11, {
        sx: 1.2,
        sy: 0.55,
        sz: 0.9,
        ry: a,
      });
    }
    // Tomatoes round the stake, in front of the leaves.
    const list: Tomato[] = [];
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + pi * 0.9;
      const ripe = (pi + i) % 3 === 0 || (pi * 7 + i * 3) % 5 === 0;
      const stage = ripe ? 3 : (pi + i * 2) % 3;
      const m = tomato(stage);
      m.position.set(x + Math.cos(a) * 0.2, 0.42 + i * 0.16, z + Math.sin(a) * 0.2);
      m.userData.dynamic = true;
      ctx.scene.add(m);
      list.push({ m, stage, next: RIPEN(), picked: false, wobble: 0, wobbleV: 0 });
    }

    const setStage = (tm: Tomato, s: number) => {
      tm.stage = s;
      const body = tm.m.children[0] as THREE.Mesh;
      body.material = TOMATO_STAGES[s];
      // The look adopts the new material on its next pass.
      delete body.userData.baseMat;
    };

    ctx.updaters.push((dt, time) => {
      for (const tm of list) {
        tm.next -= dt;
        if (tm.next <= 0) {
          tm.next = RIPEN();
          if (tm.picked) {
            // A new green one swells up where the last was picked.
            tm.picked = false;
            setStage(tm, 0);
            tm.m.visible = true;
            tm.m.scale.setScalar(0.01);
          } else if (tm.stage < 3) setStage(tm, tm.stage + 1);
        }
        if (tm.m.visible && tm.m.scale.x < 1) tm.m.scale.setScalar(Math.min(1, tm.m.scale.x + dt * 1.5));
        tm.wobbleV += (-tm.wobble * 200 - tm.wobbleV * 8) * dt;
        tm.wobble += tm.wobbleV * dt;
        tm.m.rotation.z = tm.wobble + Math.sin(time * 1.3 + tm.m.position.y * 5) * 0.03;
      }
    });

    const at = new THREE.Vector3(x, 0, z);
    plants.push({ at, list });
    press(
      ctx,
      at,
      "🍅",
      t("field.pick"),
      () => {
        if (busy) return;
        const player = ctx.player?.();
        if (!player) return;
        const hanging = list.filter((tm) => !tm.picked && tm.m.visible && tm.m.scale.x > 0.9);
        const red = hanging.filter((tm) => tm.stage === 3);
        // The nearest red one; if there are none, the nearest green one (which won't come off).
        const near = (a: Tomato, b: Tomato) =>
          a.m.position.distanceToSquared(player.pos) - b.m.position.distanceToSquared(player.pos);
        const pick = (red.length ? red : hanging).sort(near)[0];
        if (!pick) return;
        busy = true;
        const ripe = pick.stage === 3;
        const target = pick.m.getWorldPosition(new THREE.Vector3());
        const spot = reachSpot(player.pos, target, 0.42);
        const hold = new Hold(player, spot.pos, spot.yaw);
        void (async () => {
          await flow.until(() => hold.there, 3);
          if (hold.canceled) {
            busy = false;
            return;
          }
          player.rig.reach.R.target.copy(target);
          await new Promise<void>((done) => {
            player.play(ripe ? FIELD_CLIPS.pluck : FIELD_CLIPS.tug, {
              onEvent: (e) => {
                if (e.name === "pluck") {
                  pick.picked = true;
                  pick.next = RIPEN() + 6;
                  pick.m.visible = false;
                  ctx.sfx.pop();
                  harvest.add("tomato", target);
                  ctx.hold({ kind: "tomato" });
                  for (let i = 0; i < 6; i++)
                    ctx.fx.sparkle.spawn(
                      target.clone(),
                      new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.5 + Math.random(), (Math.random() - 0.5) * 1.5),
                      { life: 0.5, size: 0.03, grav: 4, color: i % 2 ? "#7cc45a" : "#ffe08a" },
                    );
                } else if (e.name === "tug") {
                  pick.wobbleV += 9;
                  ctx.sfx.tone(300, 0.06, { type: "triangle", vol: 0.04, slideTo: 260 });
                }
              },
              onDone: () => done(),
            });
          });
          hold.release();
          busy = false;
          if (!ripe) {
            // Not yet! Jiji shakes his head (if he's free), and the tomato's color is a hint.
            ctx.sfx.tone(392, 0.12, { type: "sine", vol: 0.06 });
            ctx.sfx.tone(330, 0.2, { type: "sine", vol: 0.06, delay: 0.14 });
            const hint = [pick.stage === 0 ? "🟢" : "🟠", "⏳"];
            const bubble = new Bubble(ctx, hint);
            bubble.follow(target, 0.35);
            bubble.life = 1.4;
            // Jiji shakes his head at her, if he's around to see.
            if (!jiji.busy && jiji.pos.distanceTo(player.pos) < 7)
              void jiji.react(player.pos.clone(), () => jiji.player.play(FIELD_CLIPS.shakeHead));
          }
        })();
      },
      { radius: 0.75, enabled: () => !busy, onUse: PLAIN },
    );
  });
}
