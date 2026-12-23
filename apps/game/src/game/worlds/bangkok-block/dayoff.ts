import * as THREE from "three";
import { t } from "../../../i18n";
import { CLIPS } from "../../anim/clips";
import type { GameCtx } from "../../context";
import { buildPerson } from "../../family/person";
import { personById } from "../../family/specs";
import type { ThingOf } from "../../quests";
import { QuestGiver } from "../../quests/giver";
import { mangoRice, planCards } from "../../quests/props";
import { subjectOn } from "../../snaps";
import { PLAIN } from "../home/bits";
import { Flow, Npc } from "../home/field/flow";
import type { BoatPort, SkytrainPort } from "./index";
import { BRIDGE, CONDO, CURB, ROOF, WATER_DECK } from "./plan";

/**
 * Papa's Day Off, the block's part of it (the quest is `game/quests/dayoff.ts`, the lines
 * `game/talk/dayoff.ts`, the talking and the cards `QuestGiver`):
 *
 * 1. Papa waits outside his building with a hand of picture cards. She picks three and their order.
 * 2. He follows her (up the stairs, in the lift, over the roofs) and at each place they do the thing
 *    together, in her order: ride the canal boat, jump in the kiddie pool, eat mango sticky rice at
 *    the pink stools, a water fight at the Songkran stand, wave at the Skytrain from the footbridge,
 *    sit up on the roof.
 * 3. A selfie of the two of them: while she holds the camera out he comes to her shoulder and bends
 *    down. It hangs in his flat (`interiors/condo.ts`).
 *
 * What's next is only the thing whose turn it is, so each place keeps its everyday button otherwise.
 * After a reload in the middle of the day he's beside her again.
 */

type Thing = ThingOf<"dayoff">;

/** Outside the lobby door, facing the street. */
const POST = new THREE.Vector3(CONDO.x + CONDO.lobbyX + 1.6, CURB, CONDO.z + 0.9);
const POST_YAW = 0;
/** The glass lift (`interiors/condo.ts`): the middle of the cabin, and in front of its doors per stop. */
const LIFT = { x: 44.55, z: 2.05 };
const LOBBY_DOOR = new THREE.Vector3(CONDO.x + CONDO.lobbyX, CURB, CONDO.z - 1.5);
/** Where they jump into the kiddie pool from (its south edge), and where they land. */
const POOL = {
  y: 9.45,
  from: [new THREE.Vector3(33.0, 9.45, -5.15), new THREE.Vector3(34.4, 9.45, -5.1)],
  to: [new THREE.Vector3(32.85, 9.3, -6.55), new THREE.Vector3(34.45, 9.3, -6.6)],
};
const MANGO_CART = new THREE.Vector3(20.4, CURB, 20.75);
/** Two of the pink stools, across the table from each other. */
const STOOLS = [
  { seat: new THREE.Vector3(26.5, CURB + 0.45, 21.7), by: new THREE.Vector3(26.35, CURB, 21.15), yaw: 1.3 },
  { seat: new THREE.Vector3(28.4, CURB + 0.45, 21.8), by: new THREE.Vector3(28.5, CURB, 21.2), yaw: -1.45 },
];
const TABLE = new THREE.Vector3(27.3, CURB + 0.7, 22.05);
const GUNS = new THREE.Vector3(5.6, CURB, 21.25);
/** Where Papa stands in the water fight, and how many squirts soak him. */
const FIGHT = new THREE.Vector3(9, CURB, 21.8);
const SOAKED = 3;
const ON_BRIDGE = new THREE.Vector3((BRIDGE.x0 + BRIDGE.x1) / 2, BRIDGE.top, 39.2);
const BOARDING = new THREE.Vector3((WATER_DECK.x0 + WATER_DECK.x1) / 2 + 0.9, WATER_DECK.y, 40.95);
/** The stairs up the passage, and the hangout's two chairs at the table (`rooftops.ts`). */
const ROOF_STAIRS = new THREE.Vector3(18.57, -0.1, 30.6);
const CHAIRS = [
  { seat: new THREE.Vector3(32.53, ROOF.hang + 0.46, 25.06), by: new THREE.Vector3(32.2, ROOF.hang, 25.6), yaw: 1.1 },
  { seat: new THREE.Vector3(33.95, ROOF.hang + 0.46, 24.57), by: new THREE.Vector3(34.2, ROOF.hang, 25.2), yaw: -0.7 },
];
const HANGOUT = new THREE.Vector3(33.2, ROOF.hang, 25.4);

const WATER = ["#8fd8ff", "#d8f6fa", "#ffffff"];

export interface DayoffOpts {
  bounds: (p: THREE.Vector3) => void;
  /** Whoever the traffic stops for: Papa joins. */
  walkers: THREE.Vector3[];
  train: SkytrainPort;
  boat: BoatPort;
  /** On the pool deck (`pool.ts`). */
  onDeck: (p: THREE.Vector3) => boolean;
  /** He's taking her home from the airport (`welcome.ts`): his day off waits until he says so (`home`). */
  away: boolean;
}

export function dayoff(ctx: GameCtx, o: DayoffOpts) {
  const { fx, sfx, story, quests } = ctx;
  const flow = new Flow(ctx);
  const state = () => quests.state("dayoff");
  /** It's this thing's turn in her plan. */
  const turn = (thing: Thing) => state().now.some((x) => x.id === thing);

  // --- Papa, in his Bangkok clothes ---
  const def = personById("papa")!;
  const outfit = def.outfits.find((x) => x.id === "bangkok") ?? def.outfits[0];
  const papa = new Npc(ctx, buildPerson(def.look, outfit), POST, POST_YAW, o.bounds);
  subjectOn(ctx, "papa", papa.player.avatar.root, 0.5, new THREE.Vector3(0, 1.5, 0));
  o.walkers.push(papa.pos);

  /** Taking her home: none of this yet. */
  let away = o.away;
  /** In the middle of doing something together. */
  let busy = false;
  let choosing = false;
  /** Seconds he keeps dripping. */
  let wet = 0;

  const giver = new QuestGiver(ctx, "dayoff", papa, {
    busy: () => busy || away,
    away: () => away,
    along: () => papa.following,
    onChoosing: (on) => {
      choosing = on;
      // Close on him and the cards he holds out, high enough for the tray below.
      ctx.stageCamera?.(on ? { at: papa.pos, yaw: papa.player.yaw + 0.35, pitch: 0.1, zoom: 0.62, height: 1.3 } : null);
    },
  });

  // --- He holds out the cards until she has a plan ---
  const cards = planCards();
  cards.userData.dynamic = true;
  cards.visible = false;
  ctx.scene.add(cards);
  const offering = () => {
    const st = state();
    return !busy && !away && !papa.following && st.open && (!st.asked || !!st.choosing);
  };

  // --- Helpers for the moments ---
  const spray = (at: THREE.Vector3, n: number, strength: number) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random()) * strength;
      fx.dust.spawn(
        at.clone().add(new THREE.Vector3(Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15)),
        new THREE.Vector3(Math.cos(a) * sp, (1.4 + Math.random() * 1.8) * strength, Math.sin(a) * sp),
        { life: 0.7, size: 0.035 + Math.random() * 0.04, grav: 9, color: WATER[i % 3] },
      );
    }
  };
  const hearts = (who: { pos: THREE.Vector3; up: number }[], n = 3) => {
    for (const { pos, up } of who)
      for (let i = 0; i < n; i++)
        fx.hearts.spawn(
          pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, up + i * 0.06, (Math.random() - 0.5) * 0.4)),
          new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.7 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3),
          { life: 1.3, size: 0.12, color: "#ff7aa8" },
        );
  };
  const me = () => ctx.player!();
  /** The top of someone's head, standing or sitting. */
  const heads = () => {
    const at = new THREE.Vector3();
    return [me(), papa.player].map((p) => ({ pos: p.avatar.head.getWorldPosition(at.clone()), up: 0.35 }));
  };
  const cheer = () => {
    me().play(CLIPS.cheer, { loops: 1 });
    papa.player.play(CLIPS.cheer, { loops: 1 });
  };
  /** She walks to her mark (she can't be steered meanwhile). Never waits long: something may be in the way. */
  const walkHer = async (pos: THREE.Vector3, yaw: number, seconds = 3) => {
    const p = me();
    p.direct({ pos, yaw });
    await flow.until(() => Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < 0.1, seconds);
  };
  const walkHim = (pos: THREE.Vector3, yaw: number, seconds = 3) =>
    Promise.race([papa.walkTo(pos, yaw), flow.sleep(seconds)]);

  // Beside her in the lift, on the side of the cabin where she isn't.
  const follow = () =>
    papa.followLeader(me(), {
      aboard: (lead, out) => out.set(LIFT.x + (lead.pos.x > LIFT.x ? -0.42 : 0.42), lead.pos.y, LIFT.z + 0.12),
    });

  /**
   * One thing of the plan, together: her controls rest while `play` runs, then it's ticked off and
   * Papa says something (still where they are), and he follows her to the next.
   */
  const together = async (thing: Thing, play: () => Promise<void>, after?: () => void) => {
    if (busy || giver.busy || !turn(thing)) return;
    busy = true;
    story.cutscene(true);
    papa.followLeader(null);
    papa.quiet();
    await play();
    await giver.complete(thing);
    after?.();
    me().direct(null);
    papa.free();
    ctx.stageCamera?.(null);
    story.cutscene(false);
    follow();
    busy = false;
    giver.refresh(true);
  };
  /** A button that starts a thing when it's its turn, with Papa there. */
  const button = (
    thing: Thing,
    at: () => THREE.Vector3,
    icon: string,
    label: string,
    start: () => void,
    more: { radius?: number; ready?: () => boolean } = {},
  ) =>
    ctx.interactables.push({
      pos: at,
      radius: more.radius ?? 1.4,
      icon,
      label,
      enabled: () => !busy && !giver.busy && papa.following && turn(thing) && (more.ready?.() ?? true),
      act: start,
      onUse: PLAIN,
    });

  // --- 🛶 The canal boat: along the canal into the haze and back round to the deck ---
  o.boat.wanted = () => turn("boat") && papa.following;
  let aboard = false;
  const seat = new THREE.Vector3();
  const rideBoat = () =>
    together("boat", async () => {
      sfx.dingDong();
      ctx.stageCamera?.({ yaw: 0.95, pitch: 0.2, zoom: 0.95 });
      await Promise.all([
        walkHer(BOARDING.clone().add(new THREE.Vector3(0.3, 0, -0.3)), Math.PI, 1.2),
        walkHim(BOARDING.clone().add(new THREE.Vector3(-0.6, 0, -0.3)), Math.PI, 1.2),
      ]);
      me().direct(null);
      papa.free();
      sfx.jump();
      aboard = true;
      await flow.sleep(0.9);
      sfx.horn();
      o.boat.riding = true;
      await flow.sleep(1.4);
      cheer();
      hearts(heads());
      await flow.until(() => o.boat.x > 52, 12);
      await ctx.hud.curtain(true, "🛶", "");
      o.boat.x = 4;
      await flow.sleep(0.2);
      await ctx.hud.curtain(false);
      papa.player.play(CLIPS.wave, { loops: 1 });
      await flow.until(() => o.boat.docked(), 14);
      sfx.dingDong();
      aboard = false;
      for (const [p, dx] of [
        [me(), -0.7],
        [papa.player, 0.3],
      ] as const) {
        p.stand();
        p.teleport(BOARDING.x + dx, BOARDING.y, BOARDING.z);
        p.yaw = dx > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
      o.boat.riding = false;
      cheer();
      hearts(heads());
    });
  button(
    "boat",
    () => BOARDING,
    "🛶",
    t("act.ride"),
    () => void rideBoat(),
    {
      radius: 1.7,
      ready: () => o.boat.docked(),
    },
  );

  // --- 🏊 The kiddie pool: one, two, three, jump ---
  const splashIn = (p: THREE.Vector3) => {
    sfx.splash(1.4);
    spray(new THREE.Vector3(p.x, POOL.y, p.z), 34, 1.5);
  };
  const jumpIn = () =>
    together("pool", async () => {
      ctx.stageCamera?.({ yaw: -0.5, pitch: 0.42, zoom: 0.95 });
      await Promise.all([
        walkHer(POOL.from[0], Math.PI, 2.5).then(() => (me().yaw = Math.PI)),
        walkHim(POOL.from[1], Math.PI, 2.5),
      ]);
      // They look at each other, and hop in together.
      for (let i = 0; i < 2; i++) {
        sfx.twinkle(i);
        me().bounce(-5);
        papa.player.bounce(-5);
        await flow.sleep(0.4);
      }
      const both = [me(), papa.player];
      both.forEach((p, i) => {
        p.launch({ vy: 7.5 });
        p.direct({ pos: POOL.to[i], yaw: Math.PI });
      });
      sfx.jump();
      await flow.sleep(0.25);
      await flow.until(() => both.every((p) => p.grounded), 1.5);
      both.forEach((p) => splashIn(p.pos));
      wet = 9;
      await flow.sleep(0.35);
      both.forEach((p, i) => p.direct({ pos: POOL.to[i], yaw: i ? -0.5 : 0.3 }));
      await flow.sleep(0.5);
      cheer();
      for (let i = 0; i < 3; i++) {
        both.forEach((p) => spray(new THREE.Vector3(p.pos.x, POOL.y, p.pos.z), 12, 1.1));
        sfx.splash(0.6);
        await flow.sleep(0.4);
      }
      hearts(heads());
    });
  const poolEdge = new THREE.Vector3(33.6, POOL.y, -5.4);
  button(
    "pool",
    () => poolEdge,
    "🏊",
    t("act.splash"),
    () => void jumpIn(),
    { radius: 2.2 },
  );

  // --- 🥭 Mango sticky rice for two, at the pink stools ---
  const plates = STOOLS.map((s) => {
    const p = mangoRice();
    p.userData.dynamic = true;
    p.position.lerpVectors(s.seat, TABLE, 0.68).setY(TABLE.y);
    p.scale.setScalar(1.25);
    p.visible = false;
    ctx.scene.add(p);
    return p;
  });
  const sitBoth = (seats: typeof STOOLS) => {
    const [a, b] = seats;
    for (const [p, s] of [
      [me(), a],
      [papa.player, b],
    ] as const) {
      p.direct(null);
      p.teleport(s.by.x, s.by.y, s.by.z);
      p.sit(s.seat, s.yaw, "sit", p !== me());
    }
  };
  const standBoth = () => {
    me().stand();
    papa.player.stand();
  };
  const eatMango = () =>
    together(
      "mango",
      async () => {
        // She pays; the vendor hands over two plates.
        sfx.pop();
        sfx.twinkle(2);
        // Over to the stools, the camera with her, then both of them across the table.
        ctx.stageCamera?.({ yaw: Math.PI - 0.6, pitch: 0.3 });
        await Promise.all([walkHer(STOOLS[0].by, 1.3, 3.4), walkHim(STOOLS[1].by, -1.4, 3.4)]);
        ctx.stageCamera?.({ at: TABLE.clone().setY(CURB), yaw: Math.PI - 0.25, pitch: 0.3, zoom: 0.8, height: 0.9 });
        papa.free();
        sitBoth(STOOLS);
        for (const [i, p] of plates.entries()) {
          await flow.sleep(0.3);
          p.visible = true;
          sfx.pop();
          for (let k = 0; k < 6; k++)
            fx.sparkle.spawn(
              p.position.clone(),
              new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.8 + Math.random(), (Math.random() - 0.5) * 1.2),
              { life: 0.7, size: 0.04, grav: 2, color: i ? "#ffd166" : "#fff3c4" },
            );
        }
        // Three bites each: the plates get emptier.
        for (let bite = 1; bite <= 3; bite++) {
          await flow.sleep(0.75);
          sfx.yum();
          me().bounce(-3);
          papa.player.bounce(-3);
          for (const p of plates) {
            p.children.slice(1).forEach((c, i) => (c.visible = i >= bite * 2 - 1));
            for (let k = 0; k < 4; k++)
              fx.dust.spawn(
                p.position.clone().setY(TABLE.y + 0.1),
                new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.9 + Math.random() * 0.5, (Math.random() - 0.5) * 0.9),
                { life: 0.5, size: 0.02, grav: 6, color: k % 2 ? "#ffae22" : "#fffdf6" },
              );
          }
        }
        hearts(heads());
        await flow.sleep(0.6);
      },
      () => {
        standBoth();
        for (const p of plates) p.visible = false;
      },
    );
  button(
    "mango",
    () => MANGO_CART,
    "🥭",
    t("act.buy"),
    () => void eatMango(),
  );

  // --- 🚝 The Skytrain from the footbridge (its camera zone frames the trains) ---
  const waveTrain = () =>
    together("skytrain", async () => {
      ctx.stageCamera?.({ yaw: 0, pitch: -0.12, zoom: 1.2, height: 2.2 });
      const p = me();
      await Promise.all([
        walkHer(ON_BRIDGE.clone().add(new THREE.Vector3(-0.5, 0, 0)), Math.PI, 2),
        walkHim(ON_BRIDGE.clone().add(new THREE.Vector3(0.55, 0, 0.1)), Math.PI, 2),
      ]);
      if (!o.train.passing()) o.train.call();
      await flow.until(() => o.train.passing(), 14);
      const waving = [p.play(CLIPS.wave), papa.player.play(CLIPS.wave)];
      await flow.sleep(0.8);
      // It has seen them!
      sfx.horn();
      hearts(heads(), 4);
      await flow.sleep(0.7);
      sfx.horn();
      await flow.sleep(1.1);
      for (const w of waving) w.stop(0.3);
      p.direct({ yaw: 0.5 });
      void papa.face(-0.5);
      await flow.sleep(0.3);
      cheer();
      ctx.stageCamera?.({ yaw: 0, pitch: 0.12, zoom: 0.8, height: 1.2 });
      await flow.sleep(0.9);
    });
  button(
    "skytrain",
    () => ON_BRIDGE,
    "👋",
    t("act.wave"),
    () => void waveTrain(),
    { radius: 1.9 },
  );

  // --- 🌇 Up on the roof, on the plastic chairs ---
  const sitUp = () =>
    together(
      "rooftop",
      async () => {
        ctx.stageCamera?.({ at: HANGOUT, yaw: 0.35, pitch: 0.16, zoom: 0.95 });
        await Promise.all([walkHer(CHAIRS[0].by, 1.3, 2.5), walkHim(CHAIRS[1].by, -0.9, 2.5)]);
        papa.free();
        sitBoth(CHAIRS);
        await flow.sleep(1);
        // A breeze, and birds far off.
        sfx.noise(1.6, { vol: 0.04, freq: 500, q: 0.5, filter: "lowpass" });
        hearts(heads());
        await flow.sleep(1.3);
      },
      standBoth,
    );
  button(
    "rooftop",
    () => HANGOUT,
    "🌇",
    t("act.sit"),
    () => void sitUp(),
    { radius: 2.2 },
  );

  // --- 💦 The water fight: she takes a gun, he takes one, and she wins ---
  let fighting = false;
  let hits = 0;
  let shootT = 0;
  const gun = () => ctx.held().kind === "squirtGun";
  const nearHer = (d: number) => Math.hypot(ctx.playerPos.x - papa.pos.x, ctx.playerPos.z - papa.pos.z) < d;
  const startFight = () => {
    fighting = true;
    busy = true;
    hits = 0;
    shootT = 2.6;
    papa.quiet();
    papa.player.hand.set({ kind: "squirtGun" });
    sfx.pop();
    // From behind her, so he's in front of her (and in front of her water gun).
    ctx.stageCamera?.({ yaw: -1.5, pitch: 0.3, zoom: 0.95 });
    void walkHim(FIGHT, -1.8, 4).then(() => papa.free());
  };
  const endFight = () => {
    ctx.stageCamera?.(null);
    fighting = false;
    busy = false;
    papa.player.hand.set({ kind: "none" });
  };
  const win = async () => {
    endFight();
    wet = 12;
    spray(papa.pos.clone().setY(papa.pos.y + 1.7), 40, 1.3);
    sfx.splash(1.2);
    await together("squirt", async () => {
      ctx.stageCamera?.({ yaw: -1.5, pitch: 0.2, zoom: 0.85 });
      papa.player.play(CLIPS.cheer, { loops: 1 });
      me().play(CLIPS.cheer, { loops: 1 });
      hearts(heads());
      await flow.sleep(1.1);
    });
  };
  const chest = new THREE.Vector3();
  const soak = () => {
    if (giver.busy || (busy && !fighting)) return;
    spray(chest.copy(papa.pos).setY(papa.pos.y + 1.3), 16, 0.9);
    sfx.splash(0.6);
    papa.player.bounce(-6);
    wet = Math.max(wet, 4);
    if (!fighting) {
      hearts([{ pos: papa.pos, up: papa.player.avatar.height + 0.2 }], 1);
      return;
    }
    if (++hits >= SOAKED) void win();
    else
      for (let i = 0; i <= hits; i++) sfx.tone(520 + 130 * i, 0.12, { type: "triangle", vol: 0.07, delay: i * 0.08 });
  };
  ctx.targets.push({
    pos: () => chest.copy(papa.pos).setY(papa.pos.y + 1),
    // Easy to hit: she only has to face him roughly.
    radius: 0.9,
    onHit: { squirtGun: soak, snowball: soak },
  });
  /** He squirts back: it lands on her, and only tickles. */
  const squirtBack = () => {
    const from = papa.player.rig.hand("R", new THREE.Vector3());
    const to = ctx.playerPos.clone().setY(ctx.playerPos.y + 0.7);
    const d = Math.max(0.5, Math.hypot(to.x - from.x, to.z - from.z));
    const T = d / 6;
    sfx.noise(0.3, { vol: 0.08, freq: 2000, q: 0.7, slideTo: 1100 });
    for (let i = 0; i < 20; i++)
      fx.sparkle.spawn(
        from.clone(),
        new THREE.Vector3(
          ((to.x - from.x) / d) * 6 + (Math.random() - 0.5) * 0.7,
          (to.y - from.y) / T + 4.5 * T + (Math.random() - 0.5) * 0.6,
          ((to.z - from.z) / d) * 6 + (Math.random() - 0.5) * 0.7,
        ),
        { life: T + 0.1, size: 0.045, grav: 9, color: WATER[i % 3] },
      );
    void flow.sleep(T).then(() => {
      if (!nearHer(6)) return;
      spray(ctx.playerPos.clone().setY(ctx.playerPos.y + 0.8), 8, 0.6);
      sfx.splash(0.3);
      me().bounce(-4);
    });
  };

  // --- 🤳 The selfie: he comes to her shoulder and looks into the camera with her ---
  let posing = 0;
  const mark = { pos: new THREE.Vector3(), yaw: 0 };
  const lens = new THREE.Vector3();
  const dir = new THREE.Vector3();
  let side = 0.58;
  let atMark = false;
  /** She's holding the camera out at arm's length (in the eye view it's at her face). */
  const selfieUp = () => {
    if (!ctx.firstPerson) return false;
    const p = ctx.playerPos;
    const dx = ctx.camPos.x - p.x;
    const dz = ctx.camPos.z - p.z;
    const yaw = ctx.player?.().yaw ?? 0;
    const ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    return ahead > 0.35 && ahead < 2.5;
  };
  const poseForSelfie = (dt: number) => {
    const want = papa.following && !busy && !giver.busy && selfieUp();
    if (want) {
      const p = ctx.playerPos;
      const d = Math.hypot(ctx.camPos.x - p.x, ctx.camPos.z - p.z) || 1;
      const fx0 = (ctx.camPos.x - p.x) / d;
      const fz0 = (ctx.camPos.z - p.z) / d;
      // Her camera arm is on her right, so he's at her left shoulder, a step back (his head fits in
      // the picture there); on the other side when there's a wall in the way.
      if (!atMark) {
        dir.set(fz0, 0, -fx0);
        const free = (s: number) =>
          ctx.physics.castStatic(chest.copy(p).setY(p.y + 0.8), dir.clone().multiplyScalar(s), 0.95) === null;
        // Closer on that side: the picture reaches less far there.
        side = free(1) || !free(-1) ? 0.58 : -0.36;
      }
      mark.pos.set(p.x + fz0 * side - fx0 * 0.5, p.y, p.z - fx0 * side - fz0 * 0.5);
      mark.yaw = Math.atan2(ctx.camPos.x - mark.pos.x, ctx.camPos.z - mark.pos.z);
      lens.copy(ctx.camPos);
      if (!atMark) {
        atMark = true;
        papa.followLeader(null);
        papa.quiet();
        papa.player.direct(mark);
      }
    } else if (atMark) {
      atMark = false;
      papa.player.direct(null);
      if (!busy && !giver.busy) {
        follow();
        giver.refresh(true);
      }
    }
    posing += ((want ? 1 : 0) - posing) * (1 - Math.exp(-6 * dt));
  };

  papa.player.pose = (rig) => {
    const p = papa.player;
    if (cards.visible) {
      // The cards in front of his chest, tilted toward her.
      const y = p.yaw;
      rig.reach.R.target.set(
        p.visualPos.x + Math.sin(y) * 0.42 - Math.cos(y) * 0.08,
        p.visualPos.y + 0.98,
        p.visualPos.z + Math.cos(y) * 0.42 + Math.sin(y) * 0.08,
      );
      rig.set("reachR", 1);
      rig.lookAt.copy(ctx.playerPos).setY(ctx.playerPos.y + 0.9);
      rig.set("look", 0.7);
    }
    if (posing > 0.01) {
      rig.set("crouch", posing);
      rig.lookAt.copy(lens);
      rig.set("look", posing);
      rig.set("smile", posing);
      rig.set("head.rz", rig.get("head.rz") + 0.17 * posing * side);
    }
  };

  story.onPhoto(["papa"], (shot) => {
    // Only the selfie he asked for: a later one mustn't replace it, and an earlier one isn't it yet.
    if (!turn("photo") || shot.view !== "selfie" || !shot.subjects.has("papa")) return;
    story.setKeepsake("dayoff", shot.id, shot.canvas);
    sfx.fanfare();
    ctx.hud.toast("🤳", t("quest.dayoff"));
    hearts(heads(), 5);
    void giver.complete("photo");
  });

  // --- Where the marker points: the next leg of the way ---
  const at = new THREE.Vector3();
  const lift = (y: number) => at.set(LIFT.x, y, LIFT.z);
  /** Back down from Papa's floor or the pool deck: the lift. Null when she's already down. */
  const down = () =>
    ctx.playerPos.z < 6 && ctx.playerPos.x > 27 && ctx.playerPos.y > 3 ? lift(ctx.playerPos.y) : null;
  quests.spot("boat", () => down() ?? BOARDING, 2);
  quests.spot(
    "pool",
    () => {
      const p = ctx.playerPos;
      if (o.onDeck(p)) return poolEdge;
      if (down()) return at;
      // Through the lobby door first, then to the lift.
      return p.z < 4.5 && p.x > 27 ? lift(CURB) : LOBBY_DOOR;
    },
    1.9,
  );
  quests.spot("mango", () => down() ?? MANGO_CART, 2.6);
  quests.spot("squirt", () => down() ?? (gun() && fighting ? papa.pos : GUNS), 2.7);
  quests.spot("skytrain", () => down() ?? ON_BRIDGE, 1.9);
  quests.spot("rooftop", () => down() ?? (ctx.playerPos.y > ROOF.low - 0.7 ? HANGOUT : ROOF_STAIRS), 1.9);

  // --- Every frame ---
  let begun = false;
  /** He's in his flat, where he took her when she first came. */
  let upstairs = false;
  let waveCd = 0;
  let dripT = 0;
  ctx.updaters.push((dt) => {
    const st = state();
    const p = ctx.playerPos;
    if (away) return void (cards.visible = false);
    // She went off without hearing what he has planned: he's back at his door, where the marker leads.
    if (
      upstairs &&
      !st.asked &&
      !giver.busy &&
      story.free &&
      papa.pos.distanceTo(p) > 9 &&
      Math.abs(p.y - papa.pos.y) > 3
    ) {
      upstairs = false;
      papa.free();
      papa.player.teleport(POST.x, POST.y, POST.z);
      papa.player.yaw = POST_YAW;
    }
    if (!begun && ctx.player) {
      begun = true;
      // In the middle of her day (a reload, or back from another place): he's right beside her.
      if (st.asked && !st.done && !st.choosing) {
        papa.hopBehind(me());
        follow();
      }
    }
    // Her plan is made: off they go.
    if (begun && !busy && !giver.busy && !papa.following && !atMark && st.asked && !st.done && !st.choosing) follow();
    // The day is over: he stays with her until she goes, then he's back at his door.
    if (st.done && !giver.busy && !busy) {
      if (papa.following) papa.followLeader(null);
      if (papa.pos.distanceTo(POST) > 1 && !nearHer(18)) {
        papa.free();
        papa.player.teleport(POST.x, POST.y, POST.z);
        papa.player.yaw = POST_YAW;
      }
    }
    // Starting over from the dev panel while he follows her.
    if (papa.following && !st.asked) {
      papa.followLeader(null);
      papa.player.teleport(POST.x, POST.y, POST.z);
      papa.player.yaw = POST_YAW;
    }

    poseForSelfie(dt);

    // Waiting: he turns to her and waves her over now and then.
    waveCd = Math.max(0, waveCd - dt);
    if (!busy && !papa.following && !atMark && !papa.player.directed) {
      const near = nearHer(8) && Math.abs(p.y - papa.pos.y) < 2;
      const yaw = near ? Math.atan2(p.x - papa.pos.x, p.z - papa.pos.z) : POST_YAW;
      papa.player.yaw += wrap(yaw - papa.player.yaw) * (1 - Math.exp(-5 * dt));
      if (near && waveCd === 0 && st.open && !st.asked && !giver.busy) {
        waveCd = 7;
        papa.player.play(CLIPS.wave, { loops: 1, mirror: true });
      }
    }
    cards.visible = choosing || offering();
    if (cards.visible) {
      papa.player.rig.hand("R", cards.position);
      cards.rotation.set(-0.15, papa.player.yaw, 0, "YXZ");
    }

    // On the boat: both sit on the bench in its bow.
    if (aboard)
      for (const [who, side] of [
        [me(), 1],
        [papa.player, -1],
      ] as const) {
        o.boat.seat(side, seat);
        who.teleport(seat.x, seat.y - 0.3, seat.z);
        who.sit(seat, Math.PI / 2, "sit", true);
        // Right on the bench this frame, not where the boat was the last one.
        who.avatar.root.position.set(seat.x, seat.y - who.avatar.hipY, seat.z);
        who.visualPos.copy(who.pos);
      }

    // The water fight.
    if (!fighting && !busy && !giver.busy && papa.following && turn("squirt") && gun() && nearHer(7)) startFight();
    if (fighting) {
      if (!gun() || !nearHer(16)) {
        endFight();
        follow();
        giver.refresh(true);
      } else if (!papa.player.directed) {
        papa.player.yaw +=
          wrap(Math.atan2(p.x - papa.pos.x, p.z - papa.pos.z) - papa.player.yaw) * (1 - Math.exp(-6 * dt));
        // Standing still she faces him, so she only has to press.
        if (Math.hypot(ctx.playerVel.x, ctx.playerVel.z) < 0.3)
          me().yaw += wrap(Math.atan2(papa.pos.x - p.x, papa.pos.z - p.z) - me().yaw) * (1 - Math.exp(-8 * dt));
        shootT -= dt;
        if (shootT <= 0 && nearHer(5.5)) {
          shootT = 2.8 + Math.random();
          squirtBack();
        }
      }
    }

    // Dripping wet.
    if (wet > 0) {
      wet -= dt;
      dripT -= dt;
      if (dripT <= 0) {
        dripT = 0.09;
        fx.dust.spawn(
          papa.player.visualPos
            .clone()
            .add(
              new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.6 + Math.random() * 1, (Math.random() - 0.5) * 0.45),
            ),
          new THREE.Vector3(0, -0.2, 0),
          { life: 0.5, size: 0.025, grav: 7, color: WATER[0] },
        );
      }
    }
  });

  // For the console and automated checks.
  (window as unknown as { __dayoff?: Record<string, unknown> }).__dayoff = {
    papa,
    giver,
    boat: o.boat,
    train: o.train,
    state: () => ({ busy, fighting, hits, following: papa.following, now: state().now.map((x) => x.id) }),
    rideBoat,
    jumpIn,
    eatMango,
    waveTrain,
    sitUp,
    win,
  };

  return {
    /** Buying mango is part of the plan now: the cart's everyday button steps aside. */
    mango: () => turn("mango") && papa.following,
    papa,
    /** He has brought her home (`DayoffOpts.away`): now he has a day off, up in his flat. */
    home: () => {
      away = false;
      upstairs = true;
      giver.refresh(true);
    },
  };
}

const wrap = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
