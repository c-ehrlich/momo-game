import * as THREE from "three";
import { t } from "../../i18n";
import { CLIPS } from "../anim/clips";
import type { GameCtx } from "../context";
import { NONE, type UseHandlers } from "../items";
import type { Player } from "../player";
import type { SpeakerId } from "../talk/types";
import { holds, questById, thingBeat, type QuestId, type ThingOf } from ".";
import type { QuestDef, QuestTalk, ThingDef } from "./types";

/** Someone in the world who gives a quest: an `Npc` (`worlds/home/field/flow.ts`) will do. */
export interface GiverBody {
  readonly player: Player;
  readonly pos: THREE.Vector3;
  /** A picture bubble over their head (`Infinity`: until replaced or `quiet()`). */
  say(icons: string[], seconds?: number): void;
  quiet(): void;
  /** The bubble up now (its icons, joined by commas), so a quest's bubble comes back after a short one. */
  readonly saying?: string | null;
}

export interface GiverOpts<K extends QuestId> {
  /** Who else is in the conversations (the giver and Momo always are). */
  cast?: Partial<Record<SpeakerId, Player>>;
  /** She has walked up to them (default: within 2.4 m): the opening conversation plays by itself. */
  near?: () => boolean;
  /** The level is in the middle of something with them: no talking, no taking. */
  busy?: () => boolean;
  /** They're not here for this quest yet (taking her somewhere first): no bubble either. */
  away?: () => boolean;
  /**
   * They're walking along with her: always within reach, so their hello button gives way to any
   * other one, and to what she holds.
   */
  along?: () => boolean;
  /** Nothing over their head right now, though they're here and can be talked to. */
  mute?: () => boolean;
  /** A thing was just done: stage it in the world (the tomato goes in the pot). Before the giver reacts. */
  onDone?: (thing: ThingOf<K>) => void;
  /**
   * Other places that take what she brings for a step whose `at` is that spot (the suitcase): she
   * hands it over there, and the giver reacts. Registers the spot for the marker.
   */
  drops?: readonly { spot: string; pos: () => THREE.Vector3; lift?: number; radius?: number }[];
  /** Their buttons win over others in reach (`Interactable.priority`): Jiji's over his 🤝. */
  priority?: number;
  /** She's picking from the cards (true), or has finished (false): hold them out, move the camera. */
  onChoosing?: (on: boolean) => void;
}

const PLAIN: UseHandlers = { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null };
const UP = new THREE.Vector3(0, 0.7, 0);

/**
 * The shared part of a quest giver: everything that's the same for every quest, so a level only
 * builds the person and the props and reports what happens.
 *
 * - The first time she walks up (once the quest is open), they talk: the first step's `start`.
 * - Over their head, a picture bubble of what's still missing (or the step's `bubble`), so she
 *   never needs to read.
 * - Their action button talks again: the step's `remind`, or `thanks` once it's all done.
 * - While she holds an item or a thing (`carry`) they want, the button takes it, and they react
 *   (`got`, then the next step's `start`, or the quest's `done`). `drops` are other places that
 *   take things (the suitcase).
 * - While she has a photo of a city they want one of (`photoIn`), a button opens her album on that
 *   city's photos, and the one she picks is theirs (kept as keepsake `<quest>.<thing>`).
 * - A step where she chooses (`StepDef.choose`): after its `start` the cards come up, and they say
 *   `picked` to her plan. Closing the cards is fine: their button asks again. Then `remind` of each
 *   thing is said when its turn comes.
 * - `complete(thing)` does the same for things the level sees happen (Jiji sat down, a photo).
 *
 * It also registers the giver's spot (`QuestDef.giver.at.spot`) for the quest marker.
 */
export class QuestGiver<K extends QuestId> {
  readonly def: QuestDef;
  /** Who is in its conversations (add people as they join). */
  readonly cast: Partial<Record<SpeakerId, Player>>;
  /** A conversation or a hand-over is going on. */
  busy = false;
  private met = false;
  private bubbleKey = "";
  /** Still talking about the thing they just did: the bubble doesn't show the next one yet. */
  private savoring = false;

  constructor(
    private ctx: GameCtx,
    readonly id: K,
    readonly body: GiverBody,
    private o: GiverOpts<K> = {},
  ) {
    this.def = questById(id)!;
    this.cast = { [this.def.giver.who]: body.player, ...o.cast };
    const lift = body.player.avatar.height + 0.75;
    ctx.quests.spot(this.def.giver.at.spot, () => body.pos, lift);
    ctx.quests.onChange(() => this.refresh(true));

    const reach = 1.6;
    ctx.interactables.push({
      pos: () => body.pos,
      radius: reach - 0.1,
      icon: this.def.giver.icon,
      label: t("act.hello"),
      enabled: () =>
        this.state.open &&
        !this.blocked() &&
        !this.wantsHeld() &&
        !this.wantsPhoto() &&
        !(o.along?.() && ctx.held().kind !== "none"),
      last: () => !!o.along?.(),
      act: () => void this.hello(),
      onUse: PLAIN,
      priority: o.priority,
    });
    for (const d of o.drops ?? []) ctx.quests.spot(d.spot, d.pos, d.lift);
    // One button per thing it takes, so the action button shows what she's giving.
    for (const step of this.def.steps)
      for (const thing of step.things) {
        const drop =
          step.at.spot === this.def.giver.at.spot
            ? { pos: () => body.pos, radius: reach }
            : o.drops?.find((d) => d.spot === step.at.spot);
        if (!drop) continue;
        if (thing.item || thing.carry) {
          const give = () => void this.take(thing);
          const kind = thing.carry ? "thing" : thing.item!;
          ctx.interactables.push({
            pos: drop.pos,
            radius: drop.radius ?? reach,
            icon: thing.icon,
            label: t("act.give"),
            enabled: () => !this.blocked() && holds(ctx.held(), this.def, thing) && this.wants(thing),
            act: give,
            onUse: { ...PLAIN, [kind]: () => (holds(ctx.held(), this.def, thing) ? give() : this.hello()) },
            priority: (o.priority ?? 0) + 1,
          });
        }
        const city = thing.photoIn;
        if (city)
          ctx.interactables.push({
            pos: drop.pos,
            radius: drop.radius ?? reach,
            icon: thing.icon,
            label: t("act.give"),
            enabled: () => !this.blocked() && this.wants(thing) && ctx.quests.hasPhotoIn(city),
            act: () => void this.takePhoto(thing, city),
            onUse: PLAIN,
            priority: (o.priority ?? 0) + 1,
          });
      }

    ctx.updaters.push(() => {
      this.refresh();
      const st = this.state;
      if (!this.met && st.open && !st.asked && !this.blocked() && ctx.story.free && this.near()) {
        this.met = true;
        void this.hello();
      }
    });
  }

  get state() {
    return this.ctx.quests.state(this.id);
  }

  private blocked() {
    return this.busy || !!this.o.busy?.() || !!this.o.away?.();
  }

  private near() {
    if (this.o.near) return this.o.near();
    const p = this.ctx.playerPos;
    const b = this.body.pos;
    return Math.hypot(p.x - b.x, p.z - b.z) < 2.4 && Math.abs(p.y - b.y) < 1;
  }

  /** It wants this thing now (it's in the step she's on and not done yet). */
  wants(thing: ThingDef) {
    return this.state.now.includes(thing);
  }

  /** She holds something it wants now. */
  private wantsHeld() {
    const held = this.ctx.held();
    return this.state.now.some((x) => holds(held, this.def, x));
  }

  /** It wants a photo she has. */
  private wantsPhoto() {
    return this.state.now.some((x) => x.photoIn && this.ctx.quests.hasPhotoIn(x.photoIn));
  }

  private talk(...ids: (QuestTalk | undefined)[]) {
    const list = ids.filter((x) => x !== undefined);
    return list.length ? this.ctx.talk(list, { cast: this.cast }) : Promise.resolve();
  }

  /**
   * The picture bubble over their head: what's still missing. Two quests can share a giver (Jiji):
   * one that has nothing to show leaves the bubble alone unless it was its own.
   */
  refresh(force = false) {
    const st = this.state;
    const step = this.def.steps[st.step];
    const icons =
      !st.open || st.done || !step || this.savoring || this.o.away?.() || this.o.mute?.()
        ? []
        : [...(st.choosing?.bubble ?? step.bubble ?? st.now.map((x) => x.icon))];
    const key = icons.join(",");
    // Someone else's short bubble went: put this one back.
    const lost = !!key && this.body.saying === null;
    if (!force && key === this.bubbleKey && !lost) return;
    const mine = this.bubbleKey !== "" && this.body.saying === this.bubbleKey;
    this.bubbleKey = key;
    if (icons.length) this.body.say(icons, Infinity);
    else if (mine || this.body.saying === undefined) this.body.quiet();
  }

  /** Talk to them: the opening the first time, then a reminder, or thanks once it's all done. */
  async hello() {
    if (this.blocked()) return;
    this.busy = true;
    this.met = true;
    const st = this.state;
    if (!st.asked) {
      await this.talk(this.def.steps[0].start);
      this.ctx.quests.ask(this.id);
      await this.choose();
    } else if (st.done) {
      await this.talk(this.def.thanks);
    } else if (st.choosing) {
      await this.talk(this.def.steps[st.step].start);
      await this.choose();
    } else {
      const step = this.def.steps[st.step];
      const things = st.now.map((x) => x.remind).filter((x) => x !== undefined);
      if (step.remind || things.length) await this.talk(step.remind, ...things);
      else await this.talk(step.start);
    }
    this.busy = false;
  }

  /** If this step is hers to plan: the cards, then what they say to her plan and where to go first. */
  private async choose() {
    const c = this.state.choosing;
    if (!c) return;
    this.o.onChoosing?.(true);
    const picked = await this.ctx.quests.choose(this.id);
    this.o.onChoosing?.(false);
    if (!picked) return;
    this.cheer();
    await this.talk(c.picked, this.state.now[0]?.remind);
  }

  /** She hands over what's in her hand. */
  private async take(thing: ThingDef) {
    if (this.blocked() || !this.wants(thing)) return;
    this.ctx.hold(NONE);
    await this.complete(thing.id as ThingOf<K>);
  }

  /** She picks a photo of `city` from her album and hands it over. */
  private async takePhoto(thing: ThingDef, city: NonNullable<ThingDef["photoIn"]>) {
    if (this.blocked() || !this.wants(thing)) return;
    this.busy = true;
    const id = await this.ctx.quests.pickPhoto(city);
    this.busy = false;
    if (!id || !this.wants(thing)) return;
    this.ctx.story.setKeepsake(thingBeat(this.def, thing), id);
    await this.complete(thing.id as ThingOf<K>);
  }

  /**
   * A thing is done (the level saw it happen, or she handed it over): saved at once, then they
   * react and ask for what's next. Resolves when they've finished talking.
   */
  async complete(thing: ThingOf<K>) {
    const before = this.state;
    if (before.has(thing)) return;
    // An option she didn't pick, or one whose turn hasn't come: nice, but not the plan.
    const planned = this.def.steps.some((s) => s.choose && s.things.some((x) => x.id === thing));
    if (planned && !before.now.some((x) => x.id === thing)) return;
    const wasBusy = this.busy;
    this.busy = true;
    // Being given something before she was asked: they still say what it's for first.
    if (!before.asked && !wasBusy) {
      await this.talk(this.def.steps[0].start);
      this.ctx.quests.ask(this.id);
    }
    this.savoring = planned;
    this.ctx.quests.done(this.id, thing);
    this.o.onDone?.(thing);
    this.cheer();
    const def = this.def.steps.flatMap((s) => s.things).find((x) => x.id === thing)!;
    // A photo: the talk waits until the camera is down.
    await this.ctx.story.putCameraAway();
    await this.talk(def.got);
    this.savoring = false;
    this.refresh(true);
    const after = this.state;
    if (after.done) await this.talk(this.def.done);
    else if (after.step > before.step) {
      await this.talk(this.def.steps[after.step].start);
      await this.choose();
    } else if (planned) await this.talk(after.now[0]?.remind);
    if (!wasBusy) this.busy = false;
    this.refresh(true);
  }

  /** Hearts, a little tune and a cheer. */
  private cheer() {
    const { sfx, fx } = this.ctx;
    sfx.pop();
    for (const [n, at] of [
      [0, 0],
      [4, 0.8],
      [7, 1.6],
    ])
      sfx.tone(440 * 2 ** ((n + 12) / 12), 0.3, { type: "triangle", vol: 0.09, delay: at * 0.14 });
    this.body.player.play(CLIPS.cheer, { loops: 1 });
    const top = this.body.pos.clone().add(new THREE.Vector3(0, this.body.player.avatar.height + 0.3, 0));
    for (let i = 0; i < 3; i++)
      fx.hearts.spawn(top.clone().add(new THREE.Vector3((i - 1) * 0.18, i * 0.05, 0)), UP, {
        life: 1.2,
        size: 0.13,
        color: "#ff7aa8",
      });
  }
}
