import * as THREE from "three";
import { AIRPORTS, CITIES, PLACES, levelById, worldOf } from "../worlds";
import type { LevelId } from "../worlds/types";
import { brings, type Carrying } from ".";
import type { Quest } from "./log";
import type { QuestDef, QuestPic, QuestState, Where } from "./types";

/**
 * Which way to go next: the routing behind the quest marker. Levels link up like this: a place
 * (her house) and the world it's in (Konan) through a door; a city and its airport by train;
 * airports with each other by plane. Each level registers its own ways out (`Quests.exit`: doors and
 * trains do it themselves), so a target in another level is reached through the exit to the next
 * level on the way.
 */

/** The levels next to each one. */
function links(): Map<LevelId, LevelId[]> {
  const m = new Map<LevelId, LevelId[]>();
  const link = (a: LevelId, b: LevelId) => {
    m.set(a, [...(m.get(a) ?? []), b]);
    m.set(b, [...(m.get(b) ?? []), a]);
  };
  for (const p of PLACES) link(p.id, p.world);
  for (const c of CITIES) link(c.id, c.airport);
  for (const a of AIRPORTS) for (const b of AIRPORTS) if (a.id < b.id) link(a.id, b.id);
  return m;
}
let graph: Map<LevelId, LevelId[]> | null = null;

/** The next level on the shortest way from `from` to `to` (null: already there, or no way). */
export function nextHop(from: LevelId, to: LevelId): LevelId | null {
  if (from === to) return null;
  graph ??= links();
  const back = new Map<LevelId, LevelId>();
  const queue: LevelId[] = [from];
  while (queue.length) {
    const at = queue.shift()!;
    for (const n of graph.get(at) ?? []) {
      if (n === from || back.has(n)) continue;
      back.set(n, at);
      if (n === to) {
        let hop = n;
        while (back.get(hop) !== from) hop = back.get(hop)!;
        return hop;
      }
      queue.push(n);
    }
  }
  return null;
}

/** Where a quest wants her now: one of these is enough (the nearest wins). */
export interface Goal {
  quest: QuestDef;
  where: Where;
  /** The sticker on the marker: what it's for. */
  pic: QuestPic;
}

/**
 * Where she should go next. The quest she last got further with, if she's on one: each thing still
 * missing in its step, at the thing's place, or at the step's place once she brings it (in her hand,
 * a photo of its city, or `bringing`). A photo of a city with no place given is anywhere in that
 * city. What she brings goes first. Otherwise someone who has a quest for her, in this level or another of its world (Mama at
 * home, seen from Konan; the marker prefers one here).
 */
export function goals(
  log: readonly Quest[],
  offers: readonly QuestState[],
  carrying: Carrying,
  bringing: ReadonlySet<string>,
  level: LevelId,
): Goal[] {
  const on = log.find((q) => !q.done);
  if (on) {
    const step = on.def.steps[on.step];
    const list = on.now
      .filter((l) => !l.done)
      .map((l) => {
        const has = brings(carrying, on.def, l.def) || bringing.has(`${on.def.id}.${l.def.id}`);
        const at = l.def.at ?? (l.def.photoIn ? { level: l.def.photoIn } : undefined);
        return { goal: { quest: on.def, where: has || !at ? step.at : at, pic: has ? step.to : l.def.pic }, has };
      });
    // Bringing something: take it there first.
    const bring = list.filter((g) => g.has);
    return (bring.length ? bring : list).map((g) => g.goal);
  }
  const world = (id: LevelId) => {
    const def = levelById(id);
    return def ? worldOf(def).id : id;
  };
  return offers
    .filter((s) => s.open && !s.asked && world(s.def.giver.at.level) === world(level))
    .map((s) => ({ quest: s.def, where: s.def.giver.at, pic: s.def.giver.pic }));
}

/** A spot or an exit of the loaded level. */
export interface Mark {
  pos: () => THREE.Vector3 | null;
  lift: number;
}

/**
 * The point the marker floats over, for the nearest goal: in this level, a spot; elsewhere, the way
 * out toward it. Null when nothing can be found (a level without a registered exit).
 */
export function aim(
  list: readonly Goal[],
  level: LevelId,
  from: THREE.Vector3,
  spots: ReadonlyMap<string, Mark>,
  exits: readonly { to: LevelId; mark: Mark }[],
  out = new THREE.Vector3(),
): { goal: Goal; pos: THREE.Vector3; away: boolean } | null {
  let best: { goal: Goal; pos: THREE.Vector3; away: boolean; d: number } | null = null;
  const consider = (goal: Goal, m: Mark, away: boolean) => {
    const p = m.pos();
    if (!p) return;
    // Something here always beats a way out.
    const d = Math.hypot(p.x - from.x, p.z - from.z) + (away ? 1e4 : 0);
    if (best && d >= best.d) return;
    best = { goal, pos: out.copy(p).setY(p.y + m.lift), away, d };
  };
  for (const g of list) {
    if (g.where.level === level) {
      // Anywhere here: she's there.
      const s = g.where.spot === undefined ? undefined : spots.get(g.where.spot);
      if (s) consider(g, s, false);
      continue;
    }
    const hop = nextHop(level, g.where.level);
    for (const e of exits) if (e.to === hop) consider(g, e.mark, true);
  }
  return best;
}
