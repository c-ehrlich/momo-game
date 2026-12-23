import * as THREE from "three";
import { geo, mat, part } from "../../../engine/kit";
import { t } from "../../../i18n";
import { CLIPS } from "../../anim/clips";
import type { GameCtx } from "../../context";
import { buildPerson } from "../../family/person";
import { personById } from "../../family/specs";
import { PLAIN_USE } from "../../items";
import type { Player } from "../../player";
import { QuestGiver } from "../../quests/giver";
import { rollingSuitcase, strawBundle } from "../../quests/models";
import { questPickup } from "../../quests/pickup";
import { subjectOn } from "../../snaps";
import { Bubble, Flow, Npc } from "../home/field/flow";

/** Konan station's ticket machine, at the foot of the platform steps, facing the town. */
const MACHINE = new THREE.Vector3(8.1, 0, -26.75);
/** Where Baba, Jiji and (after the ticket) Mama wait on the platform, by the top of the steps. */
const WAITING = {
  baba: { pos: new THREE.Vector3(11.4, 0.9, -28.2), yaw: -Math.PI / 2 - 0.3 },
  jiji: { pos: new THREE.Vector3(12.3, 0.9, -29.0), yaw: -Math.PI / 2 },
  mama: { pos: new THREE.Vector3(11.6, 0.9, -29.6), yaw: -Math.PI / 2 + 0.3 },
};
/** Mama's way up: round the foot of the steps, then up them. */
const UP = [new THREE.Vector3(8.5, 0, -28.85), new THREE.Vector3(10.7, 0.9, -28.85)];
/** A stack of rice straw by the north paddies (the scarecrow's arms). */
const STRAW = new THREE.Vector3(-15.6, 0, -14.6);

/**
 * Konan's part of the quests at home: the straw for Jiji's scarecrow, and Mama's trip
 * (`game/quests/packing.ts`). Until she has packed, the train doesn't take her: when she walks up
 * to its doors, a picture bubble shows her suitcase and Mama (`locked`, `onLocked`, for
 * `railway()`). On the trip, Mama follows her from home with the suitcase; at the ticket machine
 * she buys her own ticket (`hud.buyTicket`), Baba and Jiji are waiting on the platform, and a
 * photo of them all ends it. Then Jiji asks for pictures from her trip (`travelWall`).
 */
export function trip(ctx: GameCtx, bounds: (p: THREE.Vector3) => void) {
  const { quests, story, sfx } = ctx;
  const flow = new Flow(ctx);
  const state = () => quests.state("packing");

  // --- Straw for the scarecrow ---
  strawStack(ctx);
  const bundle = strawBundle();
  bundle.position.copy(STRAW).add(new THREE.Vector3(0.75, 0.08, 0.35));
  bundle.rotation.set(0, 0.6, 0);
  ctx.scene.add(bundle);
  questPickup(ctx, "scarecrow", "straw", {
    pos: STRAW.clone().add(new THREE.Vector3(0, 0, 0.9)),
    model: bundle,
    radius: 1.4,
  });

  // --- The ticket machine ---
  ticketMachine(ctx);
  quests.spot("ticketMachine", () => MACHINE, 2.3);
  quests.spot("platform", () => WAITING.jiji.pos, 2.2);

  const locked = () => !state().done;
  const show = doorBubble(ctx);
  const onLocked = (door: THREE.Vector3) => show(["🧳", "👩"], door);

  const st = state();
  // On the trip: Mama came along, Baba and Jiji are on the platform.
  if (!st.open || st.step === 0 || st.done) return { locked, onLocked };

  const person = (id: "mama" | "baba" | "jiji", at: { pos: THREE.Vector3; yaw: number }) => {
    const d = personById(id)!;
    const n = new Npc(ctx, buildPerson(d.look, d.outfits[0]), at.pos, at.yaw, bounds);
    subjectOn(ctx, id, n.player.avatar.root, 0.5, new THREE.Vector3(0, n.player.avatar.height - 0.3, 0));
    return n;
  };
  const mama = person("mama", WAITING.mama);
  const baba = person("baba", WAITING.baba);
  const jiji = person("jiji", WAITING.jiji);
  // Her suitcase rolls along beside Mama.
  const roll = rollingSuitcase();
  roll.scale.setScalar(0.85);
  roll.position.set(0.42, 0, -0.12);
  mama.player.avatar.root.add(roll);
  // On the way to the ticket machine, Mama came along (her player is made after the level builds).
  if (st.step === 1)
    void flow
      .until(() => !!ctx.player?.(), 30)
      .then(() => {
        const me = ctx.player?.();
        if (!me) return;
        const at = me.pos.clone().add(new THREE.Vector3(-Math.sin(me.yaw) * 1.1 - 0.6, 0, -Math.cos(me.yaw) * 1.1));
        mama.player.teleport(at.x, me.pos.y, at.z);
        mama.player.yaw = me.yaw;
        mama.followLeader(me, { slot: [0.95, -0.6] });
      });

  let busy = false;
  const giver = new QuestGiver(ctx, "packing", mama, {
    cast: { baba: baba.player, jiji: jiji.player },
    busy: () => busy,
  });

  // Baba and Jiji wave when she comes near.
  const waveCd = new Map<Npc, number>();
  ctx.updaters.push((dt) => {
    for (const n of [baba, jiji, ...(mama.following ? [] : [mama])]) {
      const cd = Math.max(0, (waveCd.get(n) ?? 2) - dt);
      waveCd.set(n, cd);
      const d = Math.hypot(ctx.playerPos.x - n.pos.x, ctx.playerPos.z - n.pos.z);
      if (cd === 0 && d < 7 && story.free && !giver.busy) {
        waveCd.set(n, 7 + Math.random() * 4);
        void n.faceTo(ctx.playerPos);
        n.player.play(CLIPS.wave, { loops: 1 });
        if (state().done) n.say(["👋"], 1.6);
      }
    }
  });

  /** Mama walks up onto the platform (or pops there if something's in her way). */
  const upTo = async (to: { pos: THREE.Vector3; yaw: number }) => {
    for (const p of mama.pos.y < 0.5 ? [...UP, to.pos] : [to.pos]) {
      const there = await Promise.race([mama.walkTo(p, to.yaw).then(() => true), flow.sleep(5).then(() => false)]);
      if (!there) mama.player.teleport(p.x, p.y, p.z);
    }
    await mama.face(to.yaw);
  };

  // --- She buys her own ticket ---
  ctx.interactables.push({
    pos: () => MACHINE.clone().setZ(MACHINE.z + 0.55),
    radius: 1.2,
    icon: "🎫",
    label: t("act.buy"),
    priority: 1,
    enabled: () => state().step === 1 && !busy && !giver.busy,
    act: () =>
      void (async () => {
        busy = true;
        // She stands at the machine while she buys it.
        story.cutscene(true);
        const bought = await ctx.hud.buyTicket("✈️");
        story.cutscene(false);
        if (!bought) {
          busy = false;
          return;
        }
        // Mama goes up to the others; she follows for the photo.
        mama.followLeader(null);
        await giver.complete("ticket");
        busy = false;
        await upTo(WAITING.mama);
      })(),
    onUse: PLAIN_USE,
  });

  // --- The photo on the platform: the keepsake; then Jiji asks for pictures of her trip ---
  story.onPhoto(["mama", "baba", "jiji"], (shot) => {
    const s = state();
    if (s.step !== 2 || s.done || shot.subjects.size === 0) return;
    story.setKeepsake("packing", shot.id, shot.canvas);
    sfx.fanfare();
    ctx.hud.toast("🧳", t("quest.packing"));
    for (const n of [mama, baba, jiji]) n.player.play(CLIPS.cheer, { loops: 1 });
    void (async () => {
      busy = true;
      await giver.complete("photo");
      if (!quests.state("travelWall").asked) {
        await ctx.talk("travelWall.ask", { cast: { jiji: jiji.player } });
        quests.ask("travelWall");
      }
      busy = false;
    })();
  });

  const w = window as unknown as { __trip?: Record<string, unknown> };
  w.__trip = { mama, baba, jiji, giver, follow: (p: Player) => mama.followLeader(p) };
  return { locked, onLocked };
}

/** Pictures at the train's door, for why it doesn't take her now. */
export function doorBubble(ctx: GameCtx) {
  let bubble: Bubble | null = null;
  return (icons: string[], door: THREE.Vector3) => {
    bubble?.dispose();
    bubble = new Bubble(ctx, icons);
    bubble.life = 2.6;
    bubble.follow(door, 1.9);
    bubble.onGone = () => (bubble = null);
    ctx.sfx.tone(220, 0.14, { type: "triangle", vol: 0.05 });
    ctx.sfx.tone(196, 0.2, { type: "triangle", vol: 0.05, delay: 0.14 });
  };
}

/** Bundles of rice straw stacked into a little hut, the way they dry by the paddies. */
function strawStack(ctx: GameCtx) {
  const g = new THREE.Group();
  g.position.copy(STRAW);
  ctx.scene.add(g);
  const straw = mat("#dcc27c", { rough: 0.95 });
  const dark = mat("#c9ad66", { rough: 0.95 });
  // Bundles leaning in on each other, tops gathered under a little straw cap.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    part(g, geo.cyl(0.05, 0.11, 1.25, 8), i % 2 ? straw : dark, Math.cos(a) * 0.26, 0.6, Math.sin(a) * 0.26, {
      rx: -Math.sin(a) * 0.2,
      rz: Math.cos(a) * 0.2,
    });
  }
  part(g, geo.cone(0.3, 0.55, 10), straw, 0, 1.38, 0);
  part(g, geo.torus(0.13, 0.03), mat("#8a5a3c"), 0, 1.12, 0, { rx: Math.PI / 2, shadow: false });
  ctx.physics.cylinder(STRAW.x, 0.6, STRAW.z, 0.6, 0.45);
}

/** A ticket machine: a teal box with a little screen, big buttons, a coin slot and a ticket tray. */
function ticketMachine(ctx: GameCtx) {
  const g = new THREE.Group();
  g.position.copy(MACHINE);
  ctx.scene.add(g);
  part(g, geo.rbox(0.8, 1.55, 0.5, 0.06), mat("#3f8f8a", { rough: 0.5 }), 0, 0.775, 0);
  part(g, geo.rbox(0.86, 0.12, 0.56, 0.04), mat("#2f6f6b", { rough: 0.5 }), 0, 1.6, 0);
  part(
    g,
    geo.box(0.5, 0.28, 0.02),
    mat("#1f3b40", { rough: 0.3, emissive: "#3a8f86", emissiveIntensity: 0.35 }),
    0,
    1.25,
    0.251,
    {
      shadow: false,
    },
  );
  for (const [i, c] of ["#ffd35c", "#ff9fb8", "#9fd3ff"].entries())
    part(g, geo.rbox(0.15, 0.12, 0.04, 0.02), mat(c, { rough: 0.5 }), -0.18 + i * 0.18, 0.98, 0.26, { shadow: false });
  part(g, geo.box(0.12, 0.02, 0.03), mat("#1f3b40"), 0.24, 0.8, 0.255, { shadow: false });
  part(g, geo.box(0.3, 0.06, 0.06), mat("#1f3b40"), 0, 0.5, 0.25, { shadow: false });
  part(g, geo.box(0.16, 0.01, 0.05), mat("#ffb347"), 0, 0.53, 0.26, { shadow: false });
  ctx.physics.box(MACHINE.x, 0.8, MACHINE.z, 0.4, 0.8, 0.25);
}
