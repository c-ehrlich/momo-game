import * as THREE from "three";
import { geo, mat, part, group, mergeChildren } from "../../../../engine/kit";
import type { Layer } from "../../../../engine/anim/animator";
import type { Player } from "../../../player";
import { t } from "../../../../i18n";
import { CLIPS } from "../../../anim/clips";
import { packProps, PLAIN } from "../bits";
import { FIELD_CLIPS } from "./clips";
import { Hold } from "./flow";
import type { FieldEnv } from "./index";
import { potato } from "./veg";

/** Pulls it takes before the vine gives. */
const PULLS = 3;
const REGROW = 60;

/**
 * Imo-hori: sweet potato vines sprawl along a row, with a big clump at a few spots. She grabs a
 * clump and pulls (one press per heave); on the last pull a whole string of potatoes whips out of
 * the ground over her head, longer every time, and she lands on her bottom. Then they hop into the
 * crate. The clump grows back after a minute.
 */
export function sweetPotatoes({ ctx, flow, jiji, harvest }: FieldEnv, x: number, zs: number[]) {
  const leaf = mat("#5a9a48", { rough: 0.85 });
  const leaf2 = mat("#6aab52", { rough: 0.85 });
  const stem = mat("#8a4a6a", { rough: 0.8 });
  // Vines all along the ridge (static).
  for (let z = zs[0] - 1; z < zs[zs.length - 1] + 1.2; z += 0.28) {
    const sx = Math.sin(z * 3.1) * 0.22;
    part(ctx.scene, geo.cyl(0.01, 0.01, 0.3, 4), stem, x + sx, 0.14, z, {
      rx: Math.PI / 2,
      rz: Math.sin(z) * 0.5,
      shadow: false,
    });
    part(ctx.scene, geo.sphere(0.09, 8, 6), Math.round(z * 10) % 2 ? leaf : leaf2, x + sx + 0.08, 0.17, z, {
      sx: 1,
      sy: 0.3,
      sz: 0.85,
      ry: z * 2,
    });
  }
  let digs = 0;

  zs.forEach((z) => {
    // The clump to pull: a dynamic group so it can shake and pop off.
    const clump = group(ctx.scene, x, 0.12, z);
    clump.userData.dynamic = true;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.17;
      const y = 0.1 + (i % 3) * 0.06;
      part(clump, geo.cyl(0.012, 0.014, y + 0.05, 4), stem, Math.cos(a) * r * 0.5, y / 2, Math.sin(a) * r * 0.5, {
        rz: Math.cos(a) * 0.5,
        rx: Math.sin(a) * 0.5,
        shadow: false,
      });
      part(clump, geo.sphere(0.12, 8, 6), i % 2 ? leaf : leaf2, Math.cos(a) * r, y + 0.04, Math.sin(a) * r, {
        sx: 1,
        sy: 0.35,
        sz: 0.85,
        ry: a,
      });
    }
    mergeChildren(clump, undefined, packProps);
    // A hole where it was pulled.
    const hole = part(ctx.scene, geo.sphere(0.2, 10, 6), mat("#6e4e33", { rough: 1 }), x, 0.12, z, {
      sy: 0.15,
      shadow: false,
    });
    hole.visible = false;
    hole.userData.dynamic = true;

    let state: "ready" | "pulling" | "dug" = "ready";
    let regrow = 0;
    let wob = 0;
    let wobV = 0;
    let pulls = 0;
    let hold: Hold | null = null;
    let grabLayer: Layer | null = null;
    let heaving = false;
    /** Her hands are on it and the first heave has gone: presses pull again. */
    let gripped = false;

    ctx.updaters.push((dt) => {
      wobV += (-wob * 180 - wobV * 7) * dt;
      wob += wobV * dt;
      clump.rotation.z = wob;
      clump.rotation.x = wob * 0.6;
      clump.position.y = 0.12 + Math.max(0, Math.abs(wob)) * 0.08;
      if (state === "dug") {
        regrow -= dt;
        if (regrow <= 0) {
          state = "ready";
          clump.visible = true;
          clump.scale.setScalar(0.05);
          hole.visible = false;
        }
      }
      if (clump.visible && clump.scale.x < 1) clump.scale.setScalar(Math.min(1, clump.scale.x + dt * 0.8));
    });

    const pull = async () => {
      const player = ctx.player?.();
      if (!player) return;
      if (state === "pulling") {
        if (gripped && !heaving && hold?.there && !hold.canceled) heave();
        return;
      }
      if (state !== "ready") return;
      state = "pulling";
      pulls = 0;
      gripped = false;
      // Stand on the row just past the clump, facing along it, and take hold of the stems.
      const side = player.pos.z > z ? 1 : -1;
      const stand = new THREE.Vector3(x, player.pos.y, z + side * 0.5);
      const h = new Hold(player, stand, side > 0 ? Math.PI : 0, () => letGo());
      hold = h;
      await flow.until(() => h.there, 3);
      if (h.canceled) return letGo();
      const target = new THREE.Vector3(x, 0.25, z);
      player.rig.reach.R.target.copy(target).add(new THREE.Vector3(0.06, 0, 0));
      player.rig.reach.L.target.copy(target).add(new THREE.Vector3(-0.06, 0, 0));
      grabLayer = player.play(FIELD_CLIPS.grab, { loops: 1e6 });
      await flow.sleep(0.35);
      if (h.canceled) return;
      heave();
      gripped = true;
    };

    const heave = () => {
      const player = ctx.player?.();
      if (!player) return;
      heaving = true;
      player.play(FIELD_CLIPS.heave, {
        onEvent: (e) => {
          if (e.name !== "heave") return;
          pulls++;
          wobV += 6 + pulls * 2;
          ctx.sfx.noise(0.18, { vol: 0.08, freq: 260, filter: "lowpass" });
          ctx.sfx.tone(180 + pulls * 30, 0.12, { type: "triangle", vol: 0.05, slideTo: 140 });
          dirt(ctx, new THREE.Vector3(x, 0.15, z), 6 + pulls * 3);
          if (pulls >= PULLS) void pop(player);
        },
        onDone: () => (heaving = false),
      });
    };

    const letGo = () => {
      grabLayer?.stop(0.25);
      grabLayer = null;
      hold?.release();
      hold = null;
      if (state === "pulling") state = "ready";
    };

    const pop = async (player: Player) => {
      state = "dug";
      regrow = REGROW;
      clump.visible = false;
      hole.visible = true;
      const n = 5 + Math.min(digs, 4) * 2;
      digs++;
      grabLayer?.stop(0.1);
      grabLayer = null;
      const h = hold;
      hold = null;
      h?.release();
      // She sits down hard, behind where she stood.
      const back = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
      player.sit(
        new THREE.Vector3(player.pos.x - back.x * 0.22, player.pos.y + 0.1, player.pos.z - back.z * 0.22),
        player.yaw,
        "sit",
      );
      player.bounce(-6);
      ctx.sfx.boing();
      ctx.sfx.twinkle(2);
      dirt(ctx, new THREE.Vector3(x, 0.15, z), 22);
      // The string of potatoes flies out over her head and lands in a line behind her.
      const chain = potatoChain(ctx, new THREE.Vector3(x, 0.1, z), back.clone().negate(), n);
      if (!jiji.busy)
        void jiji.react(player.pos.clone(), () => {
          jiji.player.play(CLIPS.cheer);
          jiji.say(["🍠", "😆"], 1.6);
        });
      await flow.sleep(1.4);
      if (player.seated) player.stand();
      await flow.sleep(0.4);
      chain.potatoes.forEach((p, i) => harvest.add("potato", p.getWorldPosition(new THREE.Vector3()), i * 0.12));
      chain.dispose();
    };

    // "Dig" to start, then "Pull!" for each heave.
    const at = new THREE.Vector3(x, 0, z);
    const dig = { icon: "🍠", label: t("field.dig") };
    const more = { icon: "💪", label: t("field.pull") };
    ctx.interactables.push({
      pos: () => at,
      radius: 0.85,
      get icon() {
        return state === "pulling" ? more.icon : dig.icon;
      },
      get label() {
        return state === "pulling" ? more.label : dig.label;
      },
      enabled: () => state === "ready" || (state === "pulling" && gripped && !heaving && !!hold?.there),
      act: () => void pull(),
      onUse: PLAIN,
    });
  });
}

function dirt(ctx: FieldEnv["ctx"], at: THREE.Vector3, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 0.6 + Math.random() * 1.2;
    ctx.fx.dust.spawn(at.clone(), new THREE.Vector3(Math.cos(a) * s, 1 + Math.random() * 1.5, Math.sin(a) * s), {
      life: 0.7,
      size: 0.035 + Math.random() * 0.03,
      grav: 7,
      color: Math.random() < 0.5 ? "#8a6448" : "#a57e5c",
    });
  }
}

/**
 * Potatoes on one vine: they fly out of the ground one after another over `dir` and land in a line,
 * the vine stretched between them. `dispose()` takes it all away (once they're thrown in the crate).
 */
function potatoChain(ctx: FieldEnv["ctx"], from: THREE.Vector3, dir: THREE.Vector3, n: number) {
  const root = group(ctx.scene);
  root.userData.dynamic = true;
  const vineMat = mat("#8a4a6a", { rough: 0.8 });
  const potatoes: THREE.Object3D[] = [];
  const vines: THREE.Mesh[] = [];
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const items = Array.from({ length: n }, (_, i) => {
    const m = potato(0.9 + (i % 3) * 0.15);
    root.add(m);
    m.position.copy(from);
    potatoes.push(m);
    // Land in a gentle S behind her.
    const to = from
      .clone()
      .addScaledVector(dir, 0.9 + i * 0.22)
      .addScaledVector(side, Math.sin(i * 0.9) * 0.25);
    to.y = 0.16;
    return { m, to, t: -i * 0.07, spin: (Math.random() - 0.5) * 10 };
  });
  for (let i = 0; i <= n - 1; i++) {
    const v = part(root, geo.cyl(0.008, 0.008, 1, 4), vineMat, 0, 0, 0, { shadow: false });
    vines.push(v);
  }
  const up = new THREE.Vector3(0, 1, 0);
  const d = new THREE.Vector3();
  const tick = (dt: number) => {
    for (const it of items) {
      it.t += dt;
      const u = THREE.MathUtils.clamp(it.t / 0.75, 0, 1);
      it.m.position.lerpVectors(from, it.to, u);
      it.m.position.y += 4 * u * (1 - u) * 1.9;
      if (u < 1) it.m.rotation.x += it.spin * dt;
      else if (it.t - dt < 0.75) ctx.sfx.noise(0.05, { vol: 0.04, freq: 400, filter: "lowpass" });
    }
    // Vine from the hole to the first potato, then potato to potato.
    for (let i = 0; i < vines.length; i++) {
      const a = i === 0 ? from : potatoes[i - 1].position;
      const b = potatoes[i].position;
      d.subVectors(b, a);
      const len = d.length();
      vines[i].position.copy(a).addScaledVector(d, 0.5);
      vines[i].scale.set(1, Math.max(0.001, len), 1);
      if (len > 1e-4) vines[i].quaternion.setFromUnitVectors(up, d.multiplyScalar(1 / len));
    }
  };
  ctx.updaters.push(tick);
  return {
    potatoes,
    dispose() {
      const i = ctx.updaters.indexOf(tick);
      if (i >= 0) ctx.updaters.splice(i, 1);
      root.removeFromParent();
    },
  };
}
