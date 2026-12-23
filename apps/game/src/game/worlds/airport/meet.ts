import * as THREE from "three";
import type { GameCtx } from "../../context";
import { ESCORTS, Escort, escortCity, escortLanded, escortStage, turnToHer } from "../../escort";
import type { Npc } from "../home/field/flow";
import { cityById } from "../index";
import type { Spot } from "../types";
import { person } from "../vienna/quests/stage";
import { BAG_X, ESC_ARR, ESC_Z, F2, FLOOR, STATION, WELCOME_Z, ZB } from "./layout";
import type { AirportTheme } from "./themes";

const at = (x: number, z: number, y = FLOOR) => new THREE.Vector3(x, y, z);

/** Where they wait: right outside the welcome doors, facing them. */
const WAIT = at(BAG_X - 1.9, WELCOME_Z + 0.1);
/** To the train: past the people waiting, round the buffers onto the east platform, beside its first door. */
const TO_TRAIN = [at(8.6, 0.1), at(5, 0.7), at(STATION.edge + 1.6, 2.4), at(STATION.edge + 1.45, 3.1)];

export interface Meeting {
  /** At the train: she can get on, and they get on with her. */
  ready(): boolean;
  readonly npc: Npc;
  readonly who: Escort["who"];
  /** They're on the train together. */
  boarded(): void;
  /** Where she goes on after a reload: about to walk out of the welcome doors. */
  readonly spawn: Spot;
}

/**
 * The first time she lands here, someone waits for her outside the welcome doors (`game/escort.ts`):
 * they say hello, walk her to the train and get on with her. Null when nobody does.
 */
export function meeting(
  ctx: GameCtx,
  th: AirportTheme,
  door: THREE.Vector3,
  bounds: (p: THREE.Vector3) => void,
): Meeting | null {
  const { story } = ctx;
  const city = th.city;
  // Her stamp comes a few steps further on, at passport control: without it, this is her first time.
  if (ctx.landed && escortStage(story, city) === "none" && !ctx.progress.hasStamp(cityById(city).stamp.id))
    void story.add(escortLanded(city));
  if (escortStage(story, city) !== "airport") return null;

  const { who, outfit } = ESCORTS[city];
  const npc = person(ctx, who, outfit, WAIT, Math.PI / 2, bounds);
  const escort = new Escort(ctx, who, npc);
  let state: "waiting" | "leading" | "ready" = "waiting";
  let waveIn = 0;

  // The way out to them: past passport control, down the escalator, through the baggage hall.
  const down = at((ESC_ARR.up + ESC_ARR.down) / 2 - 0.8, ZB - 0.6, F2);
  const hall = at(ESC_ARR.down, ESC_Z);
  escort.guide(() => {
    const p = ctx.playerPos;
    if (state === "ready") return door;
    if (state === "waiting") return p.y > F2 - 0.6 ? down : p.y > 1 ? hall : npc.pos;
    return escort.distance() > 6 ? npc.pos : null;
  });

  ctx.updaters.push((dt) => {
    if (state !== "waiting" || !story.free || ctx.playerPos.y > 1) return;
    // She's in the baggage hall: they see her through the doors and wave.
    const d = escort.distance();
    if (d > 17) return;
    turnToHer(ctx, npc, dt);
    waveIn -= dt;
    if (waveIn <= 0) {
      waveIn = 5;
      escort.wave();
    }
  });
  void (async () => {
    await escort.comes(3.6);
    state = "leading";
    await escort.talk(`escort.${city}.meet`, {
      yaw: 0.12,
      // Out through the doors, so the glass isn't between them.
      mark: { pos: at(WAIT.x + 1.2, WAIT.z), yaw: -Math.PI / 2 },
    });
    await escort.walk(TO_TRAIN);
    state = "ready";
    npc.say(["🚆"], Infinity);
  })();

  return {
    ready: () => state === "ready",
    npc,
    who,
    boarded: () => void story.add(escortCity(city)),
    spawn: { pos: at(BAG_X + 3.4, WELCOME_Z), yaw: Math.PI / 2 },
  };
}
