import * as THREE from "three";
import { geo, mat, part, group } from "../../../../engine/kit";
import { sample } from "../../../../engine/anim/clip";
import type { Layer } from "../../../../engine/anim/animator";
import { t } from "../../../../i18n";
import { CLIPS } from "../../../anim/clips";
import { buildPerson } from "../../../family/person";
import { personById } from "../../../family/specs";
import type { Player } from "../../../player";
import { PLAIN, play, press, type Tune } from "../bits";
import { FIELD_CLIPS } from "./clips";
import { Hold, Npc } from "./flow";
import type { FieldEnv } from "./index";
import { turnip } from "./veg";

/** The big one: radius of the bulb, meters. */
const R = 0.42;
/** Where the family comes in from (the front corner of the field) and goes back to. */
const DOOR = new THREE.Vector3(-16.2, 0, 10.8);
/** うんとこしょ、どっこいしょ: [semitones above A4, beat, length]. */
const CHANT: Tune = [
  [-2, 0, 0.8],
  [-2, 1, 0.8],
  [0, 2, 0.8],
  [-2, 3, 1.4],
  [3, 5, 0.8],
  [0, 6, 0.8],
  [-2, 7, 1.8],
];

type Helper = { kind: "person"; npc: Npc; layers: Layer[]; gap: number } | { kind: "critter"; c: Critter; gap: number };

/**
 * おおきなかぶ, the giant turnip. She grabs the leaves and pulls (one press per heave). It won't
 * budge, so after each heave someone comes to help and takes hold of the one in front: Jiji, Baba,
 * Papa, Mama, Omi, a cat, and last of all a little mouse. With everyone pulling together it pops out,
 * everyone falls over backwards, and the giant turnip lies there. After a cheer the helpers wave
 * and go home.
 */
export function giantTurnip(env: FieldEnv, x: number, z: number) {
  const { ctx, flow, jiji, harvest } = env;
  // The turnip, mostly underground: just its shoulders and the leaves show.
  const root = group(ctx.scene, x, 0, z);
  root.userData.dynamic = true;
  const bulb = turnip(R);
  bulb.position.y = R * 0.15;
  root.add(bulb);
  const mound = part(ctx.scene, geo.torus(R * 1.05, 0.09), mat("#8a6448", { rough: 1 }), x, 0.04, z, {
    rx: Math.PI / 2,
    sz: 0.5,
  });
  ctx.physics.cylinder(x, 0.4, z, 0.4, R * 0.9);

  let wob = 0;
  let wobV = 0;
  let rise = 0;
  /** Flying out and landing, once pulled. */
  let fly: { t: number; from: THREE.Vector3; to: THREE.Vector3 } | null = null;
  ctx.updaters.push((dt) => {
    wobV += (-wob * 120 - wobV * 6) * dt;
    wob += wobV * dt;
    if (fly) {
      fly.t += dt;
      const u = Math.min(1, fly.t / 1.1);
      root.position.lerpVectors(fly.from, fly.to, u);
      root.position.y += 4 * u * (1 - u) * 2.6;
      // Tumbles over once and lands on its side.
      bulb.rotation.set(0, 0, -u * (Math.PI * 2 + 1.3));
      if (u >= 1 && fly.t - dt < 1.1) {
        ctx.sfx.noise(0.3, { vol: 0.14, freq: 180, filter: "lowpass" });
        ctx.sfx.boing();
        dust(ctx, root.position, 24);
      }
      return;
    }
    bulb.rotation.z = wob * 0.12;
    bulb.rotation.x = wob * 0.05;
    bulb.position.y = R * 0.15 + rise + Math.abs(wob) * 0.02;
  });

  // --- The scene ---
  let state: "idle" | "waiting" | "heaving" | "coming" | "done" = "idle";
  let hold: Hold | null = null;
  let grab: Layer | null = null;
  let helpers: Helper[] = [];
  const camAt = new THREE.Vector3();
  const facing = Math.PI / 2; // everyone faces +x, toward the turnip
  const spot = (gapSum: number) => new THREE.Vector3(x - R - 0.48 - gapSum, 0, z);

  const order: { who: "jiji" | "baba" | "papa" | "mama" | "omi" | "cat" | "mouse"; gap: number }[] = [
    { who: "jiji", gap: 0.5 },
    { who: "baba", gap: 0.55 },
    { who: "papa", gap: 0.62 },
    { who: "mama", gap: 0.6 },
    { who: "omi", gap: 0.6 },
    { who: "cat", gap: 0.5 },
    { who: "mouse", gap: 0.3 },
  ];
  const lineLength = () => helpers.reduce((s, h) => s + h.gap, 0);
  const stage = () => {
    // The camera looks at the middle of the line from the side, and backs off as it grows.
    const len = lineLength();
    camAt.set(x - R - 0.4 - len / 2, 0, z);
    ctx.stageCamera?.({ at: camAt, yaw: 0.5, pitch: 0.42, zoom: 0.62 + len * 0.1, height: 0.8 + len * 0.04 });
  };

  /** The person in front of helper `i` (-1 = her). */
  const frontOf = (i: number, me: Player): Player | null => {
    if (i === 0) return me;
    const h = helpers[i - 1];
    return h?.kind === "person" ? h.npc.player : null;
  };

  const start = async () => {
    const player = ctx.player?.();
    if (!player) return;
    state = "coming";
    hold = new Hold(player, spot(0), facing, () => void giveUp());
    const h = hold;
    await flow.until(() => h.there, 4);
    if (h.canceled) return;
    // Both hands in the leaves.
    player.rig.reach.R.target.set(x - R * 0.3, R * 1.15, z + 0.1);
    player.rig.reach.L.target.set(x - R * 0.3, R * 1.15, z - 0.1);
    grab = player.play(FIELD_CLIPS.grab, { loops: 1e6 });
    stage();
    await flow.sleep(0.4);
    void heave();
  };

  const heave = async () => {
    const player = ctx.player?.();
    if (!player || !hold || hold.canceled) return;
    state = "heaving";
    const n = helpers.length;
    const pop = n >= order.length;
    // Everyone pulls at once, chanting (louder the more there are).
    play(ctx.sfx, CHANT, { beat: 0.12, vol: 0.05 + n * 0.012, type: "triangle" });
    if (n >= 2) play(ctx.sfx, CHANT, { beat: 0.12, vol: 0.03 + n * 0.008, type: "sine", octave: -1 });
    player.play(FIELD_CLIPS.heave, {
      onEvent: (e) => {
        if (e.name !== "heave") return;
        wobV += 3 + n * 1.6;
        rise = Math.min(0.12, rise + 0.015);
        ctx.sfx.noise(0.25, { vol: 0.06 + n * 0.015, freq: 200, filter: "lowpass" });
        dust(ctx, new THREE.Vector3(x, 0.1, z), 5 + n * 3);
        if (pop) void popOut(player);
      },
    });
    for (const h of helpers) {
      if (h.kind === "person") h.layers.push(h.npc.player.play(FIELD_CLIPS.heave));
      else h.c.heave();
    }
    await flow.sleep(1.25);
    if (pop || !hold || hold.canceled) return;
    // It won't come! Someone comes to help.
    state = "coming";
    await addHelper(player);
    if (hold && !hold.canceled) state = "waiting";
  };

  const addHelper = async (me: Player) => {
    const { who, gap } = order[helpers.length];
    const i = helpers.length;
    const at = spot(lineLength() + gap);
    if (who === "cat" || who === "mouse") {
      const c = new Critter(ctx, who, DOOR.clone().add(new THREE.Vector3(0.6, 0, -0.4)));
      helpers.push({ kind: "critter", c, gap });
      stage();
      await c.runTo(at, flow);
      c.setHold(true);
      ctx.sfx.tone(who === "cat" ? 560 : 1200, 0.15, {
        type: "triangle",
        vol: 0.06,
        slideTo: who === "cat" ? 900 : 1600,
      });
      return;
    }
    let npc: Npc;
    if (who === "jiji") {
      npc = jiji;
      // Jiji leaves his hoe in the soil and comes over.
      jiji.borrow();
    } else {
      const p = personById(who)!;
      npc = new Npc(ctx, buildPerson(p.look, p.outfits[0]), DOOR, Math.PI / 2, (v) => v);
    }
    const helper: Helper = { kind: "person", npc, layers: [], gap };
    helpers.push(helper);
    stage();
    npc.say([who === "jiji" ? "💪" : "🙋"], 1.4);
    await npc.walkTo(at, facing);
    // Hands round the waist of the one in front.
    const front = frontOf(i, me);
    const pl = npc.player;
    pl.pose = (rig) => {
      if (!front) return;
      front.avatar.body.getWorldPosition(waist);
      const k = front.avatar.height / 1.1;
      waist.y += 0.08 * k;
      rig.reach.R.target.set(waist.x - 0.05, waist.y, waist.z + 0.14 * k);
      rig.reach.L.target.set(waist.x - 0.05, waist.y, waist.z - 0.14 * k);
    };
    helper.layers.push(pl.play(FIELD_CLIPS.grab, { loops: 1e6 }));
  };
  const waist = new THREE.Vector3();

  const popOut = async (me: Player) => {
    state = "done";
    fly = { t: 0, from: root.position.clone(), to: new THREE.Vector3(x + 1.5, R * 0.6, z + 0.3) };
    mound.visible = false;
    harvest.addTurnip();
    ctx.sfx.fanfare();
    ctx.sfx.whoosh();
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      ctx.fx.sparkle.spawn(
        new THREE.Vector3(x, 1.2, z),
        new THREE.Vector3(Math.cos(a) * 2.5, 2 + Math.random() * 3, Math.sin(a) * 2.5),
        {
          life: 1.6,
          size: 0.06,
          grav: 5,
          drag: 0.8,
          color: ["#ff7a9c", "#ffd23f", "#7fd3ff", "#9be38a", "#ffffff"][i % 5],
        },
      );
    }
    // Everyone falls over backwards, front to back, like dominoes.
    grab?.stop(0.08);
    grab = null;
    hold?.release();
    hold = null;
    const fall = (p: Player, delay: number) =>
      flow.sleep(delay).then(() => {
        const back = 0.25 * (p.avatar.height / 1.1);
        p.sit(
          new THREE.Vector3(p.pos.x - back, p.pos.y + 0.09 * (p.avatar.height / 1.1), p.pos.z),
          facing,
          "sit",
          p !== me,
        );
        p.bounce(-6);
      });
    void fall(me, 0);
    helpers.forEach((h, i) => {
      if (h.kind === "person") {
        for (const l of h.layers) l.stop(0.08);
        h.layers = [];
        h.npc.player.pose = null;
        h.npc.free();
        void fall(h.npc.player, 0.08 * (i + 1));
      } else void flow.sleep(0.08 * (i + 1)).then(() => h.c.tumble());
    });
    await flow.sleep(1.8);
    // Up again, and a cheer.
    me.stand();
    me.play(CLIPS.cheer);
    for (const h of helpers) {
      if (h.kind === "person") {
        h.npc.player.stand();
        h.npc.player.play(CLIPS.cheer);
      } else h.c.upright();
    }
    jiji.say(["🎉", "😆"], 2);
    ctx.stageCamera?.({ at: camAt.set(x - 1.2, 0, z), yaw: 0.5, pitch: 0.45, zoom: 1.1, height: 0.9 });
    await flow.sleep(2.0);
    await goHome(true);
  };

  /** The helpers wave and walk off (or, if she let go early, just walk off). */
  const goHome = async (wave: boolean) => {
    ctx.stageCamera?.(null);
    const gone = helpers;
    helpers = [];
    for (const h of gone) {
      if (h.kind === "critter") {
        void h.c.runTo(DOOR.clone().add(new THREE.Vector3(-1, 0, 1)), flow).then(() => h.c.dispose());
        continue;
      }
      for (const l of h.layers) l.stop(0.2);
      h.npc.player.pose = null;
      h.npc.free();
      if (h.npc === jiji) {
        jiji.giveBack();
        continue;
      }
      void (async () => {
        if (wave) {
          await h.npc.faceTo(ctx.playerPos);
          h.npc.player.play(CLIPS.wave, { loops: 1 });
          await flow.sleep(1.4);
        }
        await h.npc.walkTo(DOOR, -Math.PI * 0.75);
        h.npc.dispose();
      })();
    }
    if (state !== "done") state = "idle";
  };

  const giveUp = async () => {
    grab?.stop(0.25);
    grab = null;
    hold = null;
    if (state === "done") return;
    state = "idle";
    await goHome(false);
  };

  press(
    ctx,
    new THREE.Vector3(x - R - 0.45, 0, z),
    "💪",
    t("field.pull"),
    () => {
      if (state === "idle") {
        if (jiji.busy) return;
        void start();
      } else if (state === "waiting") void heave();
    },
    {
      radius: 1.0,
      enabled: () => (state === "idle" && !jiji.busy) || state === "waiting",
      onUse: PLAIN,
    },
  );
}

function dust(ctx: FieldEnv["ctx"], at: THREE.Vector3, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 0.8 + Math.random() * 1.5;
    ctx.fx.dust.spawn(
      at.clone().setY(0.1),
      new THREE.Vector3(Math.cos(a) * s, 0.8 + Math.random() * 1.2, Math.sin(a) * s),
      {
        life: 0.7,
        size: 0.04 + Math.random() * 0.03,
        grav: 6,
        color: i % 2 ? "#8a6448" : "#a57e5c",
      },
    );
  }
}

/**
 * The cat and the mouse who help at the end: little upright animals (as in the picture book) that
 * run in, hold on to the one in front (a hem, a tail) and lean back with every heave.
 */
class Critter {
  readonly root = new THREE.Group();
  private lean = new THREE.Group();
  private arms: THREE.Group[] = [];
  private heaveT = -1;
  private holding = false;
  private tumbled = 0;
  private target: THREE.Vector3 | null = null;
  private arrive: (() => void) | null = null;
  private phase = 0;
  private tick: (dt: number) => void;
  private yaw = Math.PI / 2;

  constructor(
    private ctx: FieldEnv["ctx"],
    readonly kind: "cat" | "mouse",
    at: THREE.Vector3,
  ) {
    const cat = kind === "cat";
    const s = cat ? 1 : 0.45;
    const fur = mat(cat ? "#f2b36b" : "#a9a4a0", { rough: 0.95 });
    const belly = mat(cat ? "#fff3e0" : "#e9e2dc", { rough: 0.95 });
    const dark = mat("#2b1d1b", { rough: 0.3 });
    const pink = mat("#ff9fb2", { rough: 0.8 });
    this.root.position.copy(at);
    this.root.userData.dynamic = true;
    ctx.scene.add(this.root);
    this.root.add(this.lean);
    const body = group(this.lean, 0, 0.17 * s, 0);
    part(body, geo.sphere(0.12 * s, 12, 10), fur, 0, 0, 0, { sy: 1.3 });
    part(body, geo.sphere(0.09 * s, 10, 8), belly, 0, -0.01 * s, 0.05 * s, { sy: 1.2, sz: 0.7 });
    const head = group(body, 0, 0.21 * s, 0.01 * s);
    part(head, geo.sphere(0.11 * s, 14, 10), fur, 0, 0, 0, { sx: 1.1 });
    for (const sx of [1, -1]) {
      if (cat)
        part(head, geo.cone(0.045 * s, 0.09 * s, 4), fur, sx * 0.065 * s, 0.09 * s, 0, {
          rz: -sx * 0.3,
          ry: Math.PI / 4,
        });
      else part(head, geo.sphere(0.06, 10, 8), pink, sx * 0.08 * s * 1.6, 0.08 * s * 1.4, -0.01, { sz: 0.35 });
      part(head, geo.sphere(0.016 * Math.max(s, 0.7), 8, 6), dark, sx * 0.042 * s, 0.015 * s, 0.098 * s, {
        sy: 1.3,
        shadow: false,
      });
    }
    part(head, geo.sphere(0.014 * Math.max(s, 0.7), 6, 4), pink, 0, -0.012 * s, 0.11 * s, { shadow: false });
    for (const sx of [1, -1]) {
      const arm = group(body, sx * 0.09 * s, 0.06 * s, 0.03 * s);
      part(arm, geo.capsule(0.028 * s, 0.09 * s), fur, 0, -0.06 * s, 0);
      this.arms.push(arm);
      part(this.lean, geo.sphere(0.045 * s, 8, 6), belly, sx * 0.06 * s, 0.03 * s, 0.03 * s, { sy: 0.6, sz: 1.4 });
    }
    // Tail out behind, along the ground (the mouse holds on to the cat's).
    let parent: THREE.Object3D = group(body, 0, -0.1 * s, -0.1 * s);
    for (let i = 0; i < 5; i++) {
      const seg = group(parent, 0, 0, -0.05 * s * (cat ? 1 : 1.6));
      part(seg, geo.sphere((0.026 - i * 0.003) * s * (cat ? 1 : 0.6), 8, 6), fur, 0, 0, 0, { sz: 1.6 });
      seg.rotation.x = 0.12;
      parent = seg;
    }
    this.tick = (dt) => this.update(dt);
    ctx.updaters.push(this.tick);
  }

  runTo(to: THREE.Vector3, flow: { until: (p: () => boolean, t?: number) => Promise<void> }) {
    this.target = to.clone();
    this.holding = false;
    let arrived = false;
    this.arrive = () => (arrived = true);
    return flow.until(() => arrived, 10);
  }

  setHold(on: boolean) {
    this.holding = on;
    this.yaw = Math.PI / 2;
  }

  heave() {
    this.heaveT = 0;
  }

  tumble() {
    this.holding = false;
    this.tumbled = 1;
    this.ctx.sfx.tone(this.kind === "cat" ? 500 : 1300, 0.12, { type: "triangle", vol: 0.05, slideTo: 300 });
  }

  upright() {
    this.tumbled = 0;
  }

  private update(dt: number) {
    const r = this.root;
    let moving = false;
    if (this.target) {
      const dx = this.target.x - r.position.x;
      const dz = this.target.z - r.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.04) {
        this.target = null;
        const a = this.arrive;
        this.arrive = null;
        a?.();
      } else {
        const sp = Math.min(d * 6, this.kind === "cat" ? 2.6 : 2.2);
        r.position.x += (dx / d) * sp * dt;
        r.position.z += (dz / d) * sp * dt;
        this.yaw = Math.atan2(dx, dz);
        moving = true;
      }
    }
    r.rotation.y += wrapA(this.yaw - r.rotation.y) * Math.min(1, dt * 12);
    this.phase += dt * (moving ? 18 : 0);
    // Upright, hopping as it runs; leaning back while holding on; flat on its back when tumbled.
    let lean = this.holding ? -0.35 : 0;
    if (this.heaveT >= 0) {
      this.heaveT += dt;
      lean += sample(FIELD_CLIPS.heave.tracks["body.rx"], this.heaveT) * 1.2;
      if (this.heaveT > FIELD_CLIPS.heave.length) this.heaveT = -1;
    }
    const tumble = this.tumbled ? -1.4 : 0;
    this.lean.rotation.x += (lean + tumble - this.lean.rotation.x) * Math.min(1, dt * (this.tumbled ? 10 : 14));
    r.position.y = moving ? Math.abs(Math.sin(this.phase)) * 0.06 * (this.kind === "cat" ? 1 : 0.5) : 0;
    for (const [i, a] of this.arms.entries())
      a.rotation.x = this.holding ? -1.4 : moving ? Math.sin(this.phase + i * Math.PI) * 0.7 : -0.2;
  }

  dispose() {
    const i = this.ctx.updaters.indexOf(this.tick);
    if (i >= 0) this.ctx.updaters.splice(i, 1);
    this.root.removeFromParent();
  }
}

function wrapA(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
