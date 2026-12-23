import { MIX, type Sfx } from "../engine/audio";
import { MUSIC, Music, TRACKS, type TrackId } from "../game/music";
import type { DevHost } from "./host";
import type { Tab } from "./panel";
import { button, copyText, el, heading, hint, loadUi, row, saveJson, slider } from "./ui";

const UI_KEY = "momo.dev.sound.v1";

/** `Sfx`'s named sounds: everything but the building blocks. */
type SoundId = Exclude<
  { [K in keyof Sfx]: Sfx[K] extends (...a: never[]) => void ? K : never }[keyof Sfx],
  "unlock" | "mix" | "tone" | "noise" | "speak"
>;
interface SoundDef {
  icon: string;
  group:
    | "Her"
    | "Buttons & prizes"
    | "Animals"
    | "Things"
    | "Trains & streets"
    | "Airport"
    | "Passport & camera"
    | "Festival";
  /** How to play it, or several ways (a button each). Default: without arguments. */
  play?: (s: Sfx) => void;
  ways?: Record<string, (s: Sfx) => void>;
}

/** Steps like she does: left, right, left, right. */
const steps = (surface: Parameters<Sfx["step"]>[1]) => (s: Sfx) => {
  for (let i = 0; i < 4; i++) setTimeout(() => s.step(i % 2 === 1, surface), i * 260);
};
const putts = (pitch: number) => (s: Sfx) => {
  for (let i = 0; i < 14; i++) setTimeout(() => s.engine(1, pitch), i * 100);
};

/** Every sound, by its name in `engine/audio.ts`. A new one there doesn't compile until it's here. */
const SOUNDS: Record<SoundId, SoundDef> = {
  step: {
    icon: "👣",
    group: "Her",
    ways: Object.fromEntries(
      (["grass", "asphalt", "stone", "wood", "paddy", "metal", "tatami"] as const).map((x) => [x, steps(x)]),
    ),
  },
  jump: { icon: "⤴️", group: "Her" },
  land: { icon: "⤵️", group: "Her", ways: { soft: (s) => s.land(0.2), hard: (s) => s.land(1) } },
  sit: { icon: "🪑", group: "Her" },
  yawn: { icon: "🥱", group: "Her" },
  yum: { icon: "😋", group: "Her" },

  pop: { icon: "🫧", group: "Buttons & prizes" },
  pickup: { icon: "🎁", group: "Buttons & prizes" },
  twinkle: {
    icon: "✨",
    group: "Buttons & prizes",
    ways: {
      one: (s) => s.twinkle(),
      scale: (s) => {
        for (let i = 0; i < 10; i++) setTimeout(() => s.twinkle(i), i * 130);
      },
    },
  },
  fanfare: { icon: "🎉", group: "Buttons & prizes" },
  morning: { icon: "🌅", group: "Buttons & prizes" },
  whoosh: { icon: "💨", group: "Buttons & prizes" },

  meow: { icon: "🐱", group: "Animals" },
  purr: { icon: "😺", group: "Animals" },
  bark: { icon: "🐶", group: "Animals" },
  flap: { icon: "🐦", group: "Animals" },
  coo: { icon: "🕊️", group: "Animals" },
  caw: { icon: "🐦‍⬛", group: "Animals" },
  honk: { icon: "🦢", group: "Animals" },
  gecko: { icon: "🦎", group: "Animals" },
  blep: { icon: "👅", group: "Animals" },

  splash: { icon: "💦", group: "Things", ways: { small: (s) => s.splash(0.5), big: (s) => s.splash(1.5) } },
  bell: { icon: "🔔", group: "Things" },
  clunk: { icon: "🥤", group: "Things" },
  boing: { icon: "🏀", group: "Things" },
  dingDong: { icon: "🏪", group: "Things" },

  chime: { icon: "🚉", group: "Trains & streets" },
  crossingBell: {
    icon: "🚸",
    group: "Trains & streets",
    play: (s) => {
      for (let i = 0; i < 6; i++) setTimeout(() => s.crossingBell(i % 2 === 1, 1), i * 420);
    },
  },
  trainThump: { icon: "🚃", group: "Trains & streets", play: (s) => s.trainThump(1) },
  tramBell: { icon: "🚋", group: "Trains & streets" },
  engine: { icon: "🛺", group: "Trains & streets", ways: { low: putts(0.8), high: putts(1.3) } },
  horn: { icon: "📯", group: "Trains & streets" },

  paChime: { icon: "📢", group: "Airport" },
  clack: { icon: "🔠", group: "Airport" },
  jet: { icon: "✈️", group: "Airport", play: (s) => s.jet(1) },

  bookOpen: { icon: "📕", group: "Passport & camera" },
  pageFlip: { icon: "📄", group: "Passport & camera" },
  windup: { icon: "🌀", group: "Passport & camera" },
  stamp: { icon: "🈴", group: "Passport & camera" },
  cameraUp: { icon: "📷", group: "Passport & camera" },
  cameraDown: { icon: "📴", group: "Passport & camera" },
  shutter: { icon: "📸", group: "Passport & camera" },
  flip: { icon: "🤳", group: "Passport & camera" },

  taiko: {
    icon: "🥁",
    group: "Festival",
    ways: { don: (s) => s.taiko("don"), ko: (s) => s.taiko("ko"), ka: (s) => s.taiko("ka") },
  },
  rocket: { icon: "🚀", group: "Festival" },
  firework: { icon: "🎆", group: "Festival", ways: { boom: (s) => s.firework(), crackle: (s) => s.firework(1, true) } },
};
const IDS = Object.keys(SOUNDS) as SoundId[];

/** How many of the last sounds the log keeps. */
const LOG = 8;
const DEFAULT_MIX = { ...MIX };

/** The sound lab: the mix, every piece of music and every sound, and what the game just played. */
export function soundTab(host: DevHost): Tab & { playTrack(id: TrackId | null): void } {
  const { sfx } = host;
  const root = el("div");
  const saved = loadUi(UI_KEY, { mix: {} as Partial<typeof MIX>, muted: false, speed: 1, off: [] as string[] });
  /** The mix as set here; `MIX` is silent while muted. */
  const mix = { ...DEFAULT_MIX, ...saved.mix };
  let muted = saved.muted;
  MUSIC.speed = saved.speed;
  for (const x of saved.off) MUSIC.off.add(x);
  const apply = () => {
    Object.assign(MIX, mix, muted ? { master: 0 } : null);
    sfx.mix();
    saveJson(UI_KEY, { mix, muted, speed: MUSIC.speed, off: [...MUSIC.off] });
  };
  apply();

  // --- What the game plays ---
  // Each named sound reports itself. One made of others (steps in a paddy splash) counts once.
  const log: { id: SoundId; n: number; again: () => void }[] = [];
  const logEl = el("div", "dev-list");
  let depth = 0;
  let stale = true;
  for (const id of IDS) {
    const play = (sfx[id] as (...a: unknown[]) => void).bind(sfx);
    (sfx as unknown as Record<string, unknown>)[id] = (...args: unknown[]) => {
      // The music's drum isn't news.
      if (depth === 0 && args[2] !== "music") {
        if (log[0]?.id === id) log[0].n++;
        else log.unshift({ id, n: 1, again: () => play(...args) });
        if (log[0].id === id) log[0].again = () => play(...args);
        log.length = Math.min(log.length, LOG);
        stale = true;
      }
      depth++;
      try {
        play(...args);
      } finally {
        depth--;
      }
    };
  }
  const renderLog = () => {
    stale = false;
    logEl.replaceChildren(
      ...(log.length
        ? log.map((x) =>
            row(
              button(`▶ ${SOUNDS[x.id].icon} ${x.id}`, false, x.again, "Play it again, just like that"),
              x.n > 1 && el("span", "dev-hint", `× ${x.n}`),
            ),
          )
        : [hint("Nothing yet.")]),
    );
  };

  // --- Music ---
  let playing: Music | null = null;
  let bars: HTMLElement[] = [];
  const playTrack = (id: TrackId | null) => {
    sfx.unlock();
    playing = id && new Music(sfx, id, { preview: true });
    MUSIC.preview = id;
    render();
  };

  const render = () => {
    root.replaceChildren();

    root.append(heading("Volume"));
    root.append(
      row(
        button(muted ? "🔇 Muted" : "🔊 Sound on", muted, () => {
          muted = !muted;
          apply();
          render();
        }),
        button("Reset", false, () => {
          Object.assign(mix, DEFAULT_MIX);
          apply();
          render();
        }),
        button("Copy mix", false, () => void copyText(JSON.stringify(mix), "the mix (MIX in engine/audio.ts)")),
      ),
    );
    for (const [k, name] of [
      ["master", "All"],
      ["music", "Music"],
      ["effects", "Sounds"],
      ["voices", "Voices"],
    ] as const)
      root.append(
        slider(name, mix[k], 0, k === "master" ? 1 : 2, 0.05, (v) => {
          mix[k] = v;
          apply();
        }),
      );

    root.append(heading("Music"));
    root.append(hint("Plays here on its own; the level's music waits meanwhile. Tempo and instruments change both."));
    bars = [];
    for (const id of Object.keys(TRACKS) as TrackId[]) {
      const track = TRACKS[id];
      const mine = playing?.id === id;
      root.append(
        row(
          button(`${mine ? "■" : "▶"} ${track.icon} ${track.name}`, mine, () => playTrack(mine ? null : id)),
          el("span", "dev-hint", `${Math.round(track.bpm * MUSIC.speed)} bpm`),
        ),
      );
      root.append(
        row(
          ...track.layers.map((layer) => {
            const key = `${id}.${layer}`;
            const on = !MUSIC.off.has(key);
            return button(layer, on, () => {
              if (on) MUSIC.off.add(key);
              else MUSIC.off.delete(key);
              apply();
              render();
            });
          }),
        ),
      );
      if (!mine) continue;
      const strip = el("div", "dev-bars");
      bars = Array.from({ length: track.bars }, (_, i) =>
        button(`${i + 1}`, false, () => playing?.seek(i), `From bar ${i + 1}`),
      );
      strip.append(...bars);
      root.append(strip);
    }
    root.append(
      slider("Tempo", MUSIC.speed, 0.5, 1.5, 0.05, (v) => {
        MUSIC.speed = v;
        apply();
      }),
    );

    root.append(heading("Just played"));
    root.append(hint("What was that sound? The last ones the game played, newest first."));
    root.append(logEl);
    renderLog();

    root.append(heading("Sounds"));
    root.append(hint("The names are the functions in src/engine/audio.ts. People's voices are in the Talk tab."));
    const groups = [...new Set(IDS.map((id) => SOUNDS[id].group))];
    for (const g of groups) {
      root.append(el("span", "dev-where", g));
      const list = row();
      for (const id of IDS.filter((x) => SOUNDS[x].group === g)) {
        const { icon, play, ways } = SOUNDS[id];
        const hit = (fn: (s: Sfx) => void) => () => {
          sfx.unlock();
          fn(sfx);
        };
        if (ways)
          for (const [way, fn] of Object.entries(ways)) list.append(button(`${icon} ${id}: ${way}`, false, hit(fn)));
        else list.append(button(`${icon} ${id}`, false, hit(play ?? ((s) => (s[id] as () => void)()))));
      }
      root.append(list);
    }
  };

  return {
    id: "sound",
    title: "Sound",
    el: root,
    shown: render,
    playTrack,
    beforePhysics: (dt) => {
      if (playing) {
        playing.update(dt, 0.8);
        const bar = playing.bar;
        bars.forEach((b, i) => b.classList.toggle("on", i === bar));
      }
      if (stale && root.isConnected) renderLog();
    },
  };
}
