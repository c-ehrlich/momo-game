import type { GameCtx } from "../../../context";

/**
 * Festival music, synthesized: a big drum, its rim, a little bell and a bamboo flute, in a loop of
 * eight bars. It gets softer with distance from the drum and steps back while people talk.
 */

const STEP = 60 / 112 / 4;
/** Sixteenths: `D` a big beat, `d` a small one, `k` the rim. */
const DRUM = ["D..d..D.k.k.D...", "D..d..D.k.kkD.d.", "D..d..D.k.k.D...", "D.D.D.k.D.k.kkkk"];
/** Eighths: scale steps of a festival tune (la-do-re-mi-so), `-` holds, `.` rests. */
const FLUTE = "7-9-7-5- 4-5-7--. 9-97 5-7- 4-2-0--. 0-2-4-5- 7-75 4-5- 7-9-7-5- 4-2-0--.".replace(/ /g, "").split("");
const SCALE = [0, 3, 5, 7, 10];
const hz = (step: number) => 587.33 * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5) - 9) / 12);

/** Runs while `volume()` is above 0. `onBeat` hears every drum beat (whoever plays the drum moves to it). */
export function festivalMusic(ctx: GameCtx, volume: () => number, onBeat: (big: boolean) => void) {
  const { sfx } = ctx;
  let clock = 0;
  let step = 0;
  let eased = 0;
  ctx.updaters.push((dt) => {
    eased += (volume() - eased) * (1 - Math.exp(-2.5 * dt));
    if (eased < 0.02) return;
    clock += dt;
    while (clock >= STEP) {
      clock -= STEP;
      const v = eased;
      const bar = Math.floor(step / 16);
      const hit = DRUM[bar % DRUM.length][step % 16];
      if (hit === "D") {
        sfx.tone(105, 0.34, { vol: 0.16 * v, slideTo: 58, attack: 0.004 });
        sfx.noise(0.07, { vol: 0.05 * v, freq: 420, filter: "lowpass" });
      } else if (hit === "d") sfx.tone(120, 0.2, { vol: 0.075 * v, slideTo: 72, attack: 0.004 });
      else if (hit === "k") sfx.noise(0.035, { vol: 0.055 * v, freq: 1900, q: 4 });
      if (hit === "D" || hit === "d") onBeat(hit === "D");
      if (step % 4 === 2) sfx.tone(2350, 0.12, { vol: 0.01 * v, attack: 0.002 });
      if (step % 2 === 0) {
        // The flute rests every other time round, or it gets to be a lot.
        const i = (step / 2) % (FLUTE.length * 2);
        const n = i < FLUTE.length ? FLUTE[i] : ".";
        if (n !== "." && n !== "-") {
          let len = 1;
          while (FLUTE[i + len] === "-") len++;
          const f = hz(Number(n));
          const dur = len * STEP * 2 * 0.95;
          sfx.tone(f * 0.97, dur, { vol: 0.03 * v, slideTo: f, attack: 0.03, type: "triangle" });
          sfx.tone(f * 2, dur * 0.8, { vol: 0.007 * v, attack: 0.05 });
          sfx.noise(0.08, { vol: 0.008 * v, freq: f * 2, q: 5 });
        }
      }
      step = (step + 1) % (16 * DRUM.length * FLUTE.length);
    }
  });
}
