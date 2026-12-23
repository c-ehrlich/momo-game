import * as THREE from "three";
import { noDetailShadows } from "../../../../engine/kit";
import { t } from "../../../../i18n";
import { CLIPS } from "../../../anim/clips";
import type { GameCtx } from "../../../context";
import { buildPerson } from "../../../family/person";
import { personById } from "../../../family/specs";
import type { Person } from "../../../family/types";
import { PLAIN_USE } from "../../../items";
import { Music } from "../../../music";
import type { Player } from "../../../player";
import { FESTIVAL_CREW } from "../../../quests/festival";
import { QuestGiver, type GiverBody } from "../../../quests/giver";
import type { RailwayPort } from "../../../railway";
import { subjectOn } from "../../../snaps";
import { Flow, Npc } from "../../home/field/flow";
import { hearts, selfieLens, sparkles, turnTo, tween, v3 } from "../../vienna/quests/stage";
import { doorBubble } from "../trip";
import { Fireworks, KINDS, type FireworkKind } from "./fireworks";
import { games, type Stall } from "./games";
import { BEACON, DRUM, FRONT, NEAR, STALLS, beacon, buildGrounds, type Grounds } from "./grounds";

export { FESTIVAL_GROUND } from "./grounds";

/**
 * The Summer Festival in Konan (the quest is `game/quests/festival.ts`, the lines
 * `game/talk/festival.ts`, Baba and the yukata `worlds/home/festival.ts`):
 *
 * 1. At dusk Baba, Mama and Jiji wait on the platform, where they once waved her off; the train
 *    brings Papa, Omi and Tobi.
 * 2. At the shrine it's night: goldfish, rings and candy (`games.ts`), someone of the family at each.
 * 3. On the park's hill they all watch the fireworks (`fireworks.ts`), and the last one is hers.
 * 4. A photo of everyone, fireworks behind them. For a selfie they come and squeeze in.
 *
 * After that the big lantern by the shrine steps turns a festival night on or off whenever she likes.
 * Loading in the middle of the evening picks up at the same step. The stalls (`grounds.ts`) and
 * the family are only built once there's a festival to see.
 */

const DUSK = 18.5;
const NIGHT = 20.6;
/** Darker for the fireworks. */
const LATE = 21.4;
type Who = Person["id"];
interface Mark {
  pos: THREE.Vector3;
  yaw: number;
}
const mark = (x: number, y: number, z: number, yaw: number): Mark => ({ pos: v3(x, y, z), yaw });
const EAST = Math.PI / 2;

const PLATFORM: Partial<Record<Who, Mark>> = {
  baba: mark(10.7, 0.9, -28.9, -EAST),
  jiji: mark(11.15, 0.9, -29.5, -EAST),
  mama: mark(11.5, 0.9, -28.6, -EAST),
};
/** Off the train and up to her. */
const ARRIVE = {
  papa: mark(14.75, 0.9, -29.55, -EAST),
  omi: mark(14.55, 0.9, -28.75, -EAST),
  tobi: mark(15.35, 0.9, -29.1, -EAST),
} as const;
const HUG = mark(13.55, 0.9, -29.15, EAST);

/** At the festival: someone at each stall, Baba by the steps, Jiji at the drum. */
const FAIR: Record<Who, Mark> = {
  omi: mark(STALLS.fish.x - 1.75, 0, STALLS.fish.z - 1.6, 0.75),
  papa: mark(STALLS.rings.x - 2.05, 0, STALLS.rings.z - 1.7, 0.8),
  tobi: mark(STALLS.rings.x + 1.5, 0, STALLS.rings.z - 1.95, -0.6),
  mama: mark(STALLS.candy.x - 1.75, 0, STALLS.candy.z - 1.7, 0.75),
  baba: mark(28.7, 0, 3.5, Math.PI),
  jiji: mark(DRUM.x + 0.82, DRUM.y, DRUM.z, -EAST),
};
const AT_STALL: Record<Stall, readonly Who[]> = { fish: ["omi"], rings: ["papa", "tobi"], candy: ["mama"] };

const HILL = v3(15.5, 1.4, 12);
/** Watching: a row along the top, looking out over the water (+z), with her in the middle. */
const WATCH: Record<Who, Mark> = {
  papa: mark(HILL.x - 0.85, 0, HILL.z + 0.05, 0),
  omi: mark(HILL.x - 1.65, 0, HILL.z + 0.25, 0),
  tobi: mark(HILL.x - 2.45, 0, HILL.z + 0.55, 0),
  baba: mark(HILL.x + 0.85, 0, HILL.z + 0.05, 0),
  mama: mark(HILL.x + 1.65, 0, HILL.z + 0.25, 0),
  jiji: mark(HILL.x + 2.45, 0, HILL.z + 0.55, 0),
};
/** For the photo: the tall ones behind, her grandparents in front, backs to the fireworks. */
const POSE: Record<Who, Mark> = {
  tobi: mark(HILL.x - 1.75, 0, HILL.z + 1.2, Math.PI),
  papa: mark(HILL.x - 0.45, 0, HILL.z + 1.35, Math.PI),
  omi: mark(HILL.x + 0.45, 0, HILL.z + 1.35, Math.PI),
  mama: mark(HILL.x + 1.75, 0, HILL.z + 1.2, Math.PI),
  jiji: mark(HILL.x - 1.02, 0, HILL.z + 0.55, Math.PI),
  baba: mark(HILL.x + 1.02, 0, HILL.z + 0.55, Math.PI),
};
const PHOTOGRAPHER = mark(HILL.x, 0, HILL.z - 2.9, 0);
/** From the lane round the candy stall up to the hill. */
const TO_HILL = [v3(20.9, 0, 1.4), v3(20.0, 0, 6.6)];
/**
 * In a selfie: how far to her side, and how far behind her, as the lens sees it. Three heads fit
 * on each side of hers.
 */
const SQUEEZE: Record<Who, [number, number]> = {
  papa: [0.89, 1.37],
  omi: [-0.89, 1.37],
  mama: [1.21, 1.12],
  tobi: [-1.21, 1.12],
  baba: [1.4, 0.85],
  jiji: [-1.4, 0.85],
};

export function festival(
  ctx: GameCtx,
  o: { bounds: (p: THREE.Vector3) => void; train: RailwayPort; clouds: readonly THREE.Object3D[] },
): { locked: () => boolean; onLocked: (door: THREE.Vector3) => void } {
  const { quests, story, sfx } = ctx;
  const flow = new Flow(ctx);
  const state = () => quests.state("festival");
  /** The evening of the quest: from the yukata to the photo. */
  const evening = () => state().step > 0 && !state().done;
  /** It's festival night (the quest's, or one she turned on at the lantern). */
  let on = false;
  let busy = false;

  const lamp = beacon(ctx);
  lamp.show(false);
  let built: ReturnType<typeof build> | null = null;

  /** Everything that's only there for the festival. */
  const build = () => {
    const grounds: Grounds = buildGrounds(ctx);
    const sky = new Fireworks(ctx);
    const crew = {} as Record<Who, Npc>;
    /** Who is out tonight (and drawn, unless she's too far off to see them). */
    const there = new Set<Who>();
    for (const id of FESTIVAL_CREW) {
      const d = personById(id)!;
      const avatar = buildPerson(d.look, d.outfits.find((x) => x.id === "yukata") ?? d.outfits[0]);
      noDetailShadows(avatar.root, 0.2);
      const n = new Npc(ctx, avatar, v3(0, -40, 0), 0, o.bounds);
      crew[id] = n;
      subjectOn(ctx, id, avatar.root, 0.4, v3(0, avatar.height - 0.3, 0));
    }
    const cast = Object.fromEntries(FESTIVAL_CREW.map((id) => [id, crew[id].player])) as Record<Who, Player>;
    /** No picture bubble over Baba while something is being staged, or in a photo. */
    const hushed = () => busy || photoUp();
    const body: GiverBody = {
      player: crew.baba.player,
      pos: crew.baba.pos,
      say: (icons, seconds) => void (hushed() || crew.baba.say(icons, seconds)),
      quiet: () => crew.baba.quiet(),
      get saying() {
        return hushed() ? undefined : crew.baba.saying;
      },
    };
    const giver = new QuestGiver(ctx, "festival", body, {
      cast,
      busy: () => busy || !on || !there.has("baba"),
    });

    // --- Who is where ---
    /** Where each belongs now (they turn back to it when she walks off). */
    const home = new Map<Who, Mark>();
    const ground = (m: Mark) =>
      m.pos.y > 0.1 ? m.pos.clone() : m.pos.clone().setY(ctx.physics.groundY(m.pos.x, m.pos.z, 3));
    const put = (marks: Partial<Record<Who, Mark>>) => {
      for (const id of FESTIVAL_CREW) {
        const n = crew[id];
        const m = marks[id];
        if (m) there.add(id);
        else there.delete(id);
        n.free();
        if (!m) {
          n.quiet();
          n.player.ride(v3(0, -40, 0));
          continue;
        }
        n.player.ride(null);
        const p = ground(m);
        n.player.teleport(p.x, p.y, p.z);
        n.player.yaw = m.yaw;
        home.set(id, { pos: p, yaw: m.yaw });
      }
    };
    /** Walk there by `via`; anyone who gets stuck on something is there after `most` seconds a leg. */
    const send = async (id: Who, to: Mark, via: readonly THREE.Vector3[] = [], most = 6) => {
      const n = crew[id];
      const end = ground(to);
      home.set(id, { pos: end, yaw: to.yaw });
      for (const p of [...via, end]) {
        const there = await Promise.race([
          n.walkTo(p, p === end ? to.yaw : Math.atan2(p.x - n.pos.x, p.z - n.pos.z)).then(() => true),
          flow.sleep(most).then(() => false),
        ]);
        // Sent somewhere else meanwhile.
        if (home.get(id)?.pos !== end) return;
        if (!there) n.player.teleport(p.x, p.y + 0.02, p.z);
      }
      n.free();
    };
    const cheerAll = () => {
      for (const id of FESTIVAL_CREW)
        void flow.sleep(Math.random() * 0.25).then(() => crew[id].player.play(CLIPS.cheer, { loops: 1 }));
    };

    // Jiji plays the drum: an arm comes down with every beat.
    const arms = [0, 0];
    let side = 0;
    const drumming = () => on && home.get("jiji")?.pos.distanceTo(FAIR.jiji.pos) === 0;
    crew.jiji.player.pose = (rig) => {
      if (photoUp()) return pose(rig, "jiji");
      if (!drumming()) return;
      rig.set("armR.rx", -1.75 + arms[0] * 0.85);
      rig.set("armL.rx", -1.75 + arms[1] * 0.85);
      rig.set("smile", 1);
    };
    // It's softer farther from the drum, and steps back while people talk.
    const loudness = () => {
      if (!on) return 0;
      const d = Math.hypot(ctx.playerPos.x - DRUM.x, ctx.playerPos.z - DRUM.z);
      const near = THREE.MathUtils.clamp(1.1 - d / 34, 0.08, 1);
      return near * (watching ? 0.2 : story.free ? 0.75 : 0.42) * (state().step === 1 ? 0.45 : 1);
    };
    const music = new Music(sfx, "festival", {
      onBeat: (beat) => {
        side = 1 - side;
        arms[side] = 1;
        if (beat === "big") arms[1 - side] = 1;
        if (drumming()) grounds.thump();
      },
    });
    ctx.updaters.push((dt) => music.update(dt, loudness()));

    // --- The photo ---
    const photoTime = () => state().step === 4;
    const photoUp = () => on && ctx.firstPerson;
    /** They look into her camera and smile. */
    const pose = (rig: Player["rig"], id: Who) => {
      const n = crew[id];
      if (n.pos.distanceTo(ctx.playerPos) > 9) return;
      const lens = selfieLens(ctx);
      if (lens) rig.lookAt.copy(lens);
      else rig.lookAt.copy(ctx.playerPos).y += 0.9;
      rig.set("look", 1);
      rig.set("smile", 0.8);
    };
    for (const id of FESTIVAL_CREW)
      if (id !== "jiji")
        crew[id].player.pose = (rig) => {
          if (photoUp()) pose(rig, id);
        };

    // For a selfie they come and squeeze in behind her, wherever she holds the camera up.
    const from = new THREE.Vector3();
    let fromYaw = 0;
    let gathered = false;
    const gather = () => {
      const me = ctx.player?.();
      const lens = selfieLens(ctx);
      if (!me || !lens) return;
      // Everyone faces the lens, which is a little to her side.
      const yaw = Math.atan2(lens.x - me.pos.x, lens.z - me.pos.z);
      const moved = Math.hypot(me.pos.x - from.x, me.pos.z - from.z) > 0.5;
      const turned = Math.abs(Math.atan2(Math.sin(yaw - fromYaw), Math.cos(yaw - fromYaw))) > 0.45;
      if (gathered && !moved && !turned) return;
      gathered = true;
      from.copy(me.pos);
      fromYaw = yaw;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      for (const id of FESTIVAL_CREW) {
        const [s, back] = SQUEEZE[id];
        const to = (k: number) => mark(me.pos.x - fx * back * k - fz * s, 0, me.pos.z - fz * back * k + fx * s, yaw);
        // They're quick: from right behind their places.
        const start = ground(to(1.9));
        const n = crew[id];
        if (n.pos.distanceTo(start) > 0.9) n.player.teleport(start.x, start.y, start.z);
        void send(id, to(1), [], 1.4);
      }
    };

    // --- Fireworks ---
    /** The show is on. */
    let watching = false;
    /** Out over the water from the hill, `right` and `up` meters, or wherever her camera looks. */
    const out = (right: number, up: number, yaw = 0) =>
      v3(HILL.x + Math.sin(yaw) * 52 - Math.cos(yaw) * right, up, HILL.z + Math.cos(yaw) * 52 + Math.sin(yaw) * right);
    const fire = (kind: FireworkKind, right: number, up: number, size = 1, yaw = 0) =>
      sky.launch(kind, { at: out(right, up, yaw), size, face: yaw + Math.PI });
    const random = (yaw = 0) => {
      const kind = KINDS[Math.floor(Math.random() * KINDS.length)];
      return fire(kind, (Math.random() - 0.5) * 30, 19 + Math.random() * 10, 0.75 + Math.random() * 0.35, yaw);
    };
    /** Which way her camera looks. */
    const lensYaw = () => {
      const me = ctx.player?.();
      if (!me || !ctx.firstPerson) return 0;
      const lens = selfieLens(ctx);
      return lens ? Math.atan2(me.pos.x - lens.x, me.pos.z - lens.z) : me.yaw;
    };
    let nextIn = 2;

    const show = async () => {
      const me = ctx.player?.();
      if (!me) return;
      busy = watching = true;
      const hour = ctx.clock.hour;
      void tween(ctx, 3, (k) => ctx.clock.set(hour + (LATE - hour) * k));
      story.cutscene(true);
      me.direct({ pos: v3(HILL.x, HILL.y, HILL.z), yaw: 0 });
      for (const id of FESTIVAL_CREW) {
        // Still on the way: they're just coming up behind.
        const to = ground(WATCH[id]);
        if (crew[id].pos.distanceTo(to) > 3)
          crew[id].player.teleport(to.x, ctx.physics.groundY(to.x, to.z - 1.4, 3), to.z - 1.4);
        void send(id, WATCH[id], [], 3);
      }
      ctx.stageCamera?.({ at: v3(HILL.x, 3.5, HILL.z), yaw: Math.PI, pitch: -0.17, zoom: 1.45 });
      await flow.sleep(2);
      await fire("peony", -7, 24);
      cheerAll();
      await flow.sleep(1.1);
      void fire("ring", 9, 27);
      await flow.sleep(0.9);
      await fire("flower", -3, 22);
      await flow.sleep(1.3);
      await fire("heart", 2, 26, 1.15);
      for (const id of FESTIVAL_CREW) hearts(ctx, crew[id].pos.clone().setY(crew[id].pos.y + 1.8), 2);
      await flow.sleep(1.6);
      await fire("cat", -1, 25, 1.2);
      sfx.meow();
      cheerAll();
      await flow.sleep(1.8);
      void fire("willow", -10, 26);
      await flow.sleep(0.35);
      await fire("willow", 10, 28);
      await flow.sleep(2.4);
      await ctx.talk("festival.yourTurn", { cast });
      await story.promptAction("🎆", t("act.firework"));
      me.play(CLIPS.cheer, { loops: 1 });
      sfx.windup();
      // The big one: hers goes up, and the whole sky follows.
      await fire("peony", 0, 27, 1.9);
      cheerAll();
      for (const [kind, x, y, wait] of [
        ["flower", -14, 20, 0.35],
        ["ring", 13, 22, 0.3],
        ["willow", -8, 29, 0.35],
        ["peony", 9, 18, 0.3],
        ["heart", -13, 26, 0.35],
        ["flower", 15, 28, 0.3],
        ["cat", 0, 24, 0.5],
        ["willow", 7, 30, 0.35],
      ] as const) {
        void fire(kind, x, y, 1.05);
        await flow.sleep(wait);
      }
      await flow.sleep(1.2);
      await fire("heart", 0, 26, 1.7);
      sfx.fanfare();
      cheerAll();
      me.play(CLIPS.cheer, { loops: 1 });
      await flow.sleep(2.2);
      // Everyone gets into place for the picture, and she steps back to where they all fit.
      for (const id of FESTIVAL_CREW) void send(id, POSE[id], [], 3);
      me.direct({ pos: PHOTOGRAPHER.pos.clone(), yaw: PHOTOGRAPHER.yaw });
      ctx.stageCamera?.({ yaw: Math.PI, pitch: 0.12, zoom: 1.1 });
      nextIn = 0.6;
      watching = false;
      await giver.complete("fireworks");
      me.direct(null);
      ctx.stageCamera?.(null);
      story.cutscene(false);
      busy = false;
    };

    story.onPhoto(FESTIVAL_CREW, (shot) => {
      if (!on || !photoTime() || busy || shot.subjects.size === 0) return;
      busy = true;
      story.setKeepsake("festival", shot.id, shot.canvas);
      sfx.fanfare();
      ctx.hud.toast("🏮", t("quest.festival"));
      cheerAll();
      void giver.complete("photo").then(() => {
        busy = gathered = false;
        // They stay on the hill: there's more to see.
        for (const id of FESTIVAL_CREW) void send(id, WATCH[id], [], 3);
      });
    });

    // --- The stalls ---
    games({
      ctx,
      flow,
      grounds,
      open: () => on && !busy && !giver.busy && state().step >= 2,
      busy: (x) => (busy = x),
      cheer: (at) => {
        for (const id of AT_STALL[at]) {
          crew[id].player.play(CLIPS.cheer, { loops: 1 });
          hearts(ctx, crew[id].pos.clone().setY(crew[id].player.avatar.height + 0.1), 3);
        }
      },
      won: async (at) => {
        if (state().step !== 2 || state().has(at)) return;
        await giver.complete(at);
        // All three: they're off to the hill, and she can walk up after them.
        if (state().step === 3) toHill();
      },
    });
    const toHill = () => {
      const down = [v3(29.5, 1.6, 9.4), v3(29.5, 0, 4.4)];
      FESTIVAL_CREW.forEach(
        (id, i) =>
          void flow.sleep(i * 0.35).then(() => send(id, WATCH[id], id === "jiji" ? [...down, ...TO_HILL] : TO_HILL, 9)),
      );
    };

    // She can play the drum too.
    const drumAt = v3(DRUM.x - 0.85, DRUM.y, DRUM.z);
    ctx.interactables.push({
      pos: () => drumAt,
      radius: 1.1,
      icon: "🥁",
      label: t("act.drum"),
      enabled: () => on && !busy,
      act: () => {
        grounds.thump();
        sfx.taiko("don", 1.5);
        ctx.player?.().bounce(2.5);
        sparkles(ctx, drumAt.clone().add(v3(0.5, 1, 0)), ["#ffd166", "#ff8a5c", "#ffffff"], 8, 0.9);
      },
      onUse: PLAIN_USE,
    });
    // On later nights the fireworks are hers to set off.
    let fuse = 0;
    /** How long the camera still looks up at the sky after she set one off. */
    let gazing = 0;
    ctx.interactables.push({
      pos: () => HILL,
      radius: 3,
      icon: "🎆",
      label: t("act.firework"),
      enabled: () => on && !busy && !giver.busy && state().done,
      act: () => {
        if (fuse > 0) return;
        fuse = 0.4;
        nextIn = 6;
        gazing = 5;
        ctx.stageCamera?.({ at: v3(HILL.x, 2.7, HILL.z), yaw: Math.PI, pitch: -0.17, zoom: 1.3 });
        void random();
      },
      onUse: PLAIN_USE,
    });

    // --- Off the train ---
    const meet = async () => {
      const me = ctx.player?.();
      if (!me) return;
      busy = true;
      story.cutscene(true);
      const door = o.train.doors.reduce((a, b) => (Math.abs(b.x - 14.6) < Math.abs(a.x - 14.6) ? b : a));
      const newcomers = ["papa", "omi", "tobi"] as const;
      me.direct({ pos: HUG.pos.clone(), yaw: HUG.yaw });
      for (const id of ["baba", "jiji", "mama"] as const) {
        const p = PLATFORM[id]!;
        home.set(id, { pos: p.pos.clone(), yaw: EAST });
        void crew[id].face(EAST);
      }
      ctx.stageCamera?.({ at: v3(14.35, 0.75, -29.1), yaw: -EAST + 0.12, pitch: 0.26, zoom: 0.56 });
      await flow.sleep(0.8);
      sfx.chime();
      const steps = newcomers.map(async (id, i) => {
        await flow.sleep(i * 0.55);
        const n = crew[id];
        n.player.ride(null);
        n.player.teleport(door.x, door.y, door.z + 0.1);
        n.player.yaw = 0;
        there.add(id);
        sfx.pop();
        n.say(["😊"], 1.4);
        await send(id, ARRIVE[id], [], 3);
      });
      await Promise.all(steps);
      hearts(ctx, me.pos.clone().setY(2.2), 7);
      sfx.morning();
      cheerAll();
      await flow.sleep(0.7);
      await ctx.talk("festival.meet", { cast });
      ctx.stageCamera?.(null);
      me.direct(null);
      o.train.call(false);
      story.cutscene(false);
      // The way to the shrine goes by behind the curtain, and it's night when they get there.
      ctx.goTo({
        to: "japan",
        entry: "festival",
        icon: "🏮",
        label: t("act.festival"),
        during: () => {
          ctx.clock.set(NIGHT);
          put(FAIR);
        },
      });
      await flow.sleep(0.5);
      await flow.until(() => story.free, 12);
      await giver.complete("meet");
      busy = false;
    };

    // --- Every frame ---
    const waved = new Map<Who, number>();
    let hush = false;
    ctx.updaters.push((dt) => {
      if (hush !== hushed()) {
        hush = !hush;
        if (hush) crew.baba.quiet();
        else giver.refresh(true);
      }
      fuse = Math.max(0, fuse - dt);
      for (const id of FESTIVAL_CREW)
        crew[id].player.avatar.root.visible = there.has(id) && crew[id].pos.distanceTo(ctx.playerPos) < NEAR;
      for (const i of [0, 1]) arms[i] = Math.max(0, arms[i] - dt * 6);
      if (gazing > 0) {
        gazing -= dt;
        const off = !on || busy || ctx.firstPerson || ctx.playerPos.distanceTo(HILL) > 3.2;
        if (off) gazing = 0;
        if (gazing <= 0 && !busy) ctx.stageCamera?.(null);
      }
      if (!on) return;
      const p = ctx.playerPos;
      const st = state();
      if (st.step === 1 && !busy) {
        const dist = Math.hypot(p.x - 13, p.z + 29);
        o.train.call(dist < 24);
        const up = p.y > 0.6 && p.z < -27 && p.x > 9.3 && p.x < 22.6;
        if (up && o.train.stopped && story.free && !giver.busy) return void meet();
      }
      if (st.step === 3 && !busy && !giver.busy && story.free && p.y > 0.85 && p.distanceTo(HILL) < 3.4)
        return void show();
      // Someone or other always has a wave for her, and they turn to her when she's near.
      if (!busy && !photoUp())
        for (const id of FESTIVAL_CREW) {
          const n = crew[id];
          const h = home.get(id);
          if (!h || !there.has(id) || n.player.directed || (id === "jiji" && drumming())) continue;
          turnTo(ctx, n, dt, h.yaw, 3.2);
          const cd = Math.max(0, (waved.get(id) ?? Math.random() * 3) - dt);
          waved.set(id, cd);
          if (cd === 0 && story.free && n.pos.distanceTo(p) < 5) {
            waved.set(id, 9 + Math.random() * 8);
            n.player.play(CLIPS.wave, { loops: 1 });
          }
        }
      // In place for the photo, or behind her for a selfie.
      if (photoTime() && !busy) {
        if (selfieLens(ctx)) gather();
        else if (gathered && !ctx.firstPerson) {
          gathered = false;
          for (const id of FESTIVAL_CREW) void send(id, POSE[id], [], 3);
        }
      }
      // More fireworks: plenty while there's a picture to take, one now and then later.
      if (!watching && (st.step === 4 || st.done)) {
        nextIn -= dt;
        if (nextIn <= 0) {
          nextIn = photoTime() ? 0.9 + Math.random() * 0.8 : ctx.firstPerson ? 1.8 : 6 + Math.random() * 6;
          void random(lensYaw());
        }
      }
    });

    return { grounds, sky, crew, giver, put };
  };

  /** Festival night on (as far as the quest is), or back to an ordinary day. */
  const turn = (to: boolean) => {
    on = to;
    if (to) built ??= build();
    if (!built) return;
    const { grounds, put, giver } = built;
    grounds.show(to);
    lamp.show(to || state().done);
    // Nothing between them and the fireworks.
    for (const c of o.clouds) c.visible = !to;
    if (!to) {
      put({});
      ctx.clock.set(null);
      return;
    }
    const st = state();
    ctx.clock.set(st.step === 1 ? DUSK : st.step === 4 ? LATE : NIGHT);
    put(st.step === 1 ? PLATFORM : st.step === 3 ? WATCH : st.step === 4 ? POSE : FAIR);
    giver.refresh(true);
  };

  // The dev panel's quest buttons can start or forget the evening while she's here.
  quests.onChange(() => {
    if (!busy && !state().done && on !== evening()) turn(evening());
  });
  if (evening()) turn(true);
  else if (state().done) lamp.show(true);

  const front = BEACON.clone().add(v3(0, 0, -0.75));
  for (const night of [true, false])
    ctx.interactables.push({
      pos: () => front,
      radius: 1.35,
      icon: night ? "🏮" : "☀️",
      label: t(night ? "act.festival" : "act.morning"),
      enabled: () => state().done && !busy && on !== night,
      act: () =>
        ctx.goTo({
          to: "japan",
          entry: "festival",
          icon: night ? "🏮" : "☀️",
          label: t(night ? "act.festival" : "act.morning"),
          during: () => turn(night),
        }),
      onUse: PLAIN_USE,
    });

  // --- Where the marker leads ---
  const spot = (name: string, at: THREE.Vector3, lift: number) => quests.spot(name, () => at, lift);
  spot("festivalPlatform", PLATFORM.jiji!.pos, 2.2);
  spot("festivalGate", v3(29.5, 0, 3.5), 2.4);
  for (const [name, id] of [
    ["festivalFish", "fish"],
    ["festivalRings", "rings"],
    ["festivalCandy", "candy"],
  ] as const)
    spot(name, v3(STALLS[id].x, 0, STALLS[id].z - FRONT), 2.3);
  spot("festivalHill", HILL, 2.4);

  const w = window as unknown as { __festival?: unknown };
  w.__festival = {
    turn,
    get parts() {
      return built;
    },
    get busy() {
      return busy;
    },
  };

  const show = doorBubble(ctx);
  // Tonight nobody's leaving.
  return { locked: evening, onLocked: (door) => show(["🏮", "✨"], door) };
}
