import type { Track } from "./types";

/** Sixteenths: `D` a big beat, `d` a small one, `k` the rim. A bar each. */
const DRUM = ["D..d..D.k.k.D...", "D..d..D.k.kkD.d.", "D..d..D.k.k.D...", "D.D.D.k.D.k.kkkk"];
/** Eighths: scale steps of a festival tune (la-do-re-mi-so), `-` holds, `.` rests. A bar each. */
const FLUTE = ["7-9-7-5-", "4-5-7--.", "9-975-7-", "4-2-0--.", "0-2-4-5-", "7-754-5-", "7-9-7-5-", "4-2-0--."].join("");
const SCALE = [0, 3, 5, 7, 10];
const hz = (step: number) => 587.33 * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5) - 9) / 12);

/** The Summer Festival (`worlds/japan/festival/`): a big drum and its rim, a little bell and a bamboo flute. */
export const FESTIVAL = {
  name: "Summer Festival",
  icon: "🏮",
  bpm: 112,
  // The flute rests every other time round, or it gets to be a lot.
  bars: 16,
  layers: ["drum", "rim", "bell", "flute"],
  play: ({ sfx, step, sixteenth, vol }) => {
    const hit = DRUM[Math.floor(step / 16) % DRUM.length][step % 16];
    if (hit === "D") sfx.taiko("don", vol("drum"), "music");
    else if (hit === "d") sfx.taiko("ko", vol("drum"), "music");
    else if (hit === "k") sfx.taiko("ka", vol("rim"), "music");
    if (step % 4 === 2) sfx.tone(2350, 0.12, { vol: 0.01 * vol("bell"), attack: 0.002, bus: "music" });
    const i = step / 2;
    const n = step % 2 === 0 ? FLUTE[i] : undefined;
    if (n !== undefined && n !== "." && n !== "-") {
      const v = vol("flute");
      let len = 1;
      while (FLUTE[i + len] === "-") len++;
      const f = hz(Number(n));
      const dur = len * sixteenth * 2 * 0.95;
      sfx.tone(f * 0.97, dur, { vol: 0.03 * v, slideTo: f, attack: 0.03, type: "triangle", bus: "music" });
      sfx.tone(f * 2, dur * 0.8, { vol: 0.007 * v, attack: 0.05, bus: "music" });
      sfx.noise(0.08, { vol: 0.008 * v, freq: f * 2, q: 5, bus: "music" });
    }
    return hit === "D" ? "big" : hit === "d" ? "small" : null;
  },
} satisfies Track;
