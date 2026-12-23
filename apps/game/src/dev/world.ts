import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { DEV_EVENTS, startScene } from "./events";
import type { DevHost } from "./host";
import type { ArrivalLevel } from "../game/arrivals";
import { DEV_ARRIVALS } from "./arrivals";
import { AIRPORTS, CITIES } from "../game/worlds";
import type { DevSpot } from "../game/worlds";
import { clearSave } from "../game/save";
import { LOCALES, locale, setLocale, t, type Locale } from "../i18n";
import type { Tab } from "./panel";
import { button, el, heading, hint, loadJson, loadUi, row, saveJson } from "./ui";
import { treeLineup } from "./trees";
import { TREE_KINDS, TREE_NAMES } from "../game/trees";

/** A place to jump to: her feet and facing; `cam`/`target` also aim the orbit camera. */
type Spot = DevSpot;

/** Hand-picked views (from the old style lab) for judging styles. */
const BUILT_IN: Record<string, Spot[]> = {
  japan: [
    { name: "Lane", x: -26.5, z: 0.3, yaw: -Math.PI / 2, cam: [-31.5, 2.1, 1.4], target: [-25, 0.9, 0.3] },
    { name: "Crossing", x: 4.6, z: 3.5, yaw: Math.PI, cam: [4.5, 2.4, 9], target: [4, 1.2, -6] },
    { name: "Paddies", x: -9, z: -15, yaw: -2.2, cam: [-5.5, 2.4, -14.3], target: [-19, 0.3, -22] },
    { name: "Station", x: 11.5, z: -28.6, yaw: Math.PI * 0.8, cam: [7.5, 3, -23], target: [16, 1, -29] },
    { name: "Shrine", x: 29.5, z: 3.5, yaw: Math.PI, cam: [29.5, 3.2, 0.8], target: [29.5, 2, 10] },
    { name: "Park", x: 11, z: 8, yaw: Math.PI * 0.75, cam: [6, 4, 3.5], target: [15, 1, 12] },
    { name: "Vending", x: 16.4, z: 1.5, yaw: Math.PI, cam: [17, 1.5, 3.2], target: [16.4, 1, -2.2] },
  ],
  // The Bangkok block: the key views of its walk (see worlds/bangkok-block/plan.ts).
  bangkok: [
    { name: "Landing", x: 29, y: 5, z: 18.2, yaw: Math.PI / 2, cam: [22, 9, 21], target: [34, 3, 16] },
    { name: "Stairs foot", x: 7.4, y: 0.15, z: 19.6, yaw: 1.23 },
    { name: "Carts", x: 24, y: 0.15, z: 20.2, yaw: -1.42 },
    { name: "Passage", x: 17.5, y: 0.15, z: 25.5, yaw: 0 },
    { name: "Bridge", x: 23.5, y: 0.35, z: 39.8, yaw: Math.PI, cam: [23.5, 1.8, 45], target: [23.5, 8, 20] },
    { name: "Soi mouth", x: 38.5, y: 0.15, z: 22, yaw: Math.PI },
    { name: "House deck", x: 28.6, y: -1.65, z: 41.5, yaw: 0 },
    { name: "Papa's condo", x: 32, y: 0.15, z: 7.6, yaw: Math.PI, cam: [29.5, 1.6, 12.5], target: [33, 3.2, 4] },
    { name: "Condo from crossing", x: 32, y: 0, z: 14, yaw: Math.PI, cam: [30.8, 2.2, 22.6], target: [33, 3.4, 4] },
    { name: "Overview", x: 23.5, y: 0.35, z: 39.8, yaw: Math.PI, cam: [-14, 42, 80], target: [25, 2, 24] },
    { name: "Top", x: 23.5, y: 0.35, z: 39.8, yaw: Math.PI, cam: [25, 72, 25.3], target: [25, 0, 25] },
  ],
};

const UI_KEY = "momo.dev.world.v1";
const SPOTS_KEY = "momo.dev.spots.v1";

export function worldTab(host: DevHost): Tab & {
  setCamera(mode: "follow" | "orbit"): void;
  go(spot: Spot): void;
  trees: ReturnType<typeof treeLineup>;
} {
  const ui = loadUi(UI_KEY, { camera: "follow" as "follow" | "orbit" });
  const saved = loadJson<Record<string, Spot[]>>(SPOTS_KEY, {});
  const root = el("div");
  let controls: OrbitControls | null = null;
  const trees = treeLineup(host);

  const setCamera = (mode: "follow" | "orbit") => {
    ui.camera = mode;
    saveJson(UI_KEY, ui);
    const { camera, cam, session } = host;
    const p = session.player.visualPos;
    if (mode === "orbit" && !controls) {
      controls = new OrbitControls(camera, host.canvas);
      controls.enableDamping = true;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.target.copy(p).setY(p.y + session.player.avatar.height * 0.75);
      controls.update();
    } else if (mode === "follow" && controls) {
      // Keep looking the same way.
      cam.yaw = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
      cam.snap(p);
      controls.dispose();
      controls = null;
    }
    render();
  };

  const go = (s: Spot) => {
    const { session } = host;
    const y = s.y ?? session.physics.groundY(s.x, s.z);
    session.player.teleport(s.x, y, s.z);
    session.player.yaw = s.yaw;
    if (controls && s.cam && s.target) {
      host.camera.position.set(...s.cam);
      controls.target.set(...s.target);
      controls.update();
    } else {
      host.cam.yaw = s.yaw + Math.PI;
      host.cam.snap(session.player.visualPos);
      if (controls) {
        controls.target.set(s.x, y + 0.8, s.z);
        controls.update();
      }
    }
  };

  const render = () => {
    const { session, worlds } = host;
    const here = session.def.id;
    root.replaceChildren();

    root.append(heading("Language"));
    root.append(
      row(...(Object.keys(LOCALES) as Locale[]).map((l) => button(LOCALES[l], l === locale(), () => setLocale(l)))),
    );

    root.append(heading("Travel"));
    root.append(
      row(
        ...worlds.map((w) =>
          button(`${w.icon} ${t(w.name)}`, w.id === here, () => void host.travel(w.id).then(render)),
        ),
      ),
    );

    root.append(heading("Arrive"));
    root.append(
      hint(
        "Land the way the game does, and see what plays. 1st: start this save over as if she got there for the first time.",
      ),
    );
    for (const [level, ways] of Object.entries(DEV_ARRIVALS)) {
      const id = level as ArrivalLevel;
      const def = worlds.find((x) => x.id === id)!;
      root.append(
        row(
          el("span", "dev-where", `${def.icon} ${t(def.name)}`),
          ...Object.entries(ways).map(([how, a]) => {
            const chip = el("span", "dev-chip");
            const first = button(
              "1st",
              false,
              () => {
                if (
                  confirm(`Start this save over at "${t(def.name)}: ${a.name}"? Its progress and photos are replaced.`)
                )
                  void host.arrive(id, how, a.first).then(render);
              },
              "Her first time here: what the story needs is done, nothing after it",
            );
            first.className = "x";
            chip.append(
              button(a.name, false, () => void host.arrive(id, how).then(render), "With her progress as it is"),
              first,
            );
            return chip;
          }),
        ),
      );
    }

    root.append(heading("Events"));
    root.append(
      hint("Start a big moment of the story from any scene. Her save goes along: the quests before it are done."),
    );
    for (const ev of DEV_EVENTS)
      root.append(
        row(
          el("span", "dev-where", `${ev.icon} ${ev.name}`),
          ...ev.scenes.map((s) =>
            button(s.name, false, () => void startScene(host, ev.quest, s).then(render), s.about),
          ),
        ),
      );

    root.append(heading("Spots"));
    const mine = (saved[here] ??= []);
    const w = session.world;
    root.append(
      row(
        button("Start", false, () =>
          go({ name: "", x: w.spawn.x, y: w.spawn.y, z: w.spawn.z, yaw: w.spawnYaw + Math.PI }),
        ),
        w.arrival &&
          button("Arrival", false, () =>
            go({
              name: "",
              x: w.arrival!.pos.x,
              y: w.arrival!.pos.y,
              z: w.arrival!.pos.z,
              yaw: w.arrival!.yaw + Math.PI,
            }),
          ),
        ...(BUILT_IN[here] ?? []).map((s) => button(s.name, false, () => go(s))),
      ),
    );
    // Views the level itself offers (kit sheets: rows and a 10 m view of every piece).
    for (const grp of w.devSpots ?? []) {
      root.append(hint(grp.group));
      root.append(row(...grp.spots.map((s) => button(s.name, false, () => go(s)))));
    }
    const savedRow = row(
      ...mine.map((s, i) => {
        const wrap = el("span", "dev-chip");
        const b = button(s.name, false, () => go(s));
        const x = button("×", false, () => {
          mine.splice(i, 1);
          saveJson(SPOTS_KEY, saved);
          render();
        });
        x.className = "x";
        wrap.append(b, x);
        return wrap;
      }),
      button("+ Save this spot", false, () => {
        const p = session.player.pos;
        const name = prompt("Name for this spot", `Spot ${mine.length + 1}`);
        if (!name) return;
        const spot: Spot = {
          name,
          x: +p.x.toFixed(2),
          y: +p.y.toFixed(2),
          z: +p.z.toFixed(2),
          yaw: +session.player.yaw.toFixed(3),
        };
        if (controls) {
          const c = host.camera.position;
          const t = controls.target;
          spot.cam = [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2)];
          spot.target = [+t.x.toFixed(2), +t.y.toFixed(2), +t.z.toFixed(2)];
        }
        mine.push(spot);
        saveJson(SPOTS_KEY, saved);
        render();
      }),
    );
    root.append(savedRow);
    const p = session.player.pos;
    root.append(hint(`She is at x ${p.x.toFixed(1)}, y ${p.y.toFixed(1)}, z ${p.z.toFixed(1)}`));

    root.append(heading("Camera"));
    root.append(
      row(
        button("Follow", ui.camera === "follow", () => setCamera("follow"), "The game's own camera"),
        button(
          "Orbit",
          ui.camera === "orbit",
          () => setCamera("orbit"),
          "Free camera: drag to orbit, right-drag to pan, scroll to zoom. She stands still.",
        ),
      ),
    );

    root.append(heading("Trees"));
    root.append(hint("Plants trees in front of her to compare: every kind, or the variants of one."));
    root.append(
      row(
        button("All kinds", false, () => trees.kinds()),
        button("Clear", false, () => trees.clear()),
      ),
    );
    root.append(row(...TREE_KINDS.map((k) => button(k, false, () => trees.variants(k), TREE_NAMES[k]))));

    root.append(heading("Trips"));
    root.append(hint("Plays a ride over the game without going anywhere. Tap it to skip ahead."));
    for (const c of CITIES)
      root.append(
        row(
          button(
            `🚃 ${c.icon} → ${c.airport.toUpperCase()}`,
            false,
            () => void host.previewTrip({ by: "train", city: c.id, toAirport: true }),
          ),
          button(
            `🚃 ${c.airport.toUpperCase()} → ${c.icon}`,
            false,
            () => void host.previewTrip({ by: "train", city: c.id, toAirport: false }),
          ),
        ),
      );
    for (const a of AIRPORTS)
      root.append(
        row(
          ...CITIES.filter((c) => c.id !== a.city).map((c) =>
            button(
              `✈ ${a.id.toUpperCase()} → ${c.icon}`,
              false,
              () => void host.previewTrip({ by: "plane", from: a.id, to: c.id }),
            ),
          ),
        ),
      );

    root.append(heading("Story"));
    const st = host.story;
    const name = el("input");
    name.value = st.name;
    name.maxLength = 8;
    name.style.cssText = "flex:1;min-width:0;font:inherit;padding:4px 6px";
    name.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && !e.isComposing) void st.rename(name.value).then(render);
    });
    root.append(
      row(
        name,
        button("Rename", false, () => void st.rename(name.value).then(render)),
      ),
    );
    root.append(
      row(
        button(
          "▶ Intro",
          false,
          () => void st.replayIntro().then(render),
          "Start the first day at home again: she wakes up and Mama brings her the camera",
        ),
      ),
    );
    const fin = st.finale;
    root.append(
      hint(
        fin.exists
          ? `This world's finale ${fin.played ? "has played" : "hasn't played yet"}.`
          : "This world has no finale yet: finishing its wishes only plays the celebration.",
      ),
    );
    root.append(
      row(
        button(
          "✓ All wishes here",
          false,
          () => {
            st.finishWishes();
            render();
          },
          "Tick off every photo wish of this world; the celebration and the finale follow",
        ),
        fin.exists && button("▶ Finale", false, () => st.replayFinale(), "Play this world's finale again"),
      ),
    );

    root.append(heading("Quests"));
    const qs = host.quests;
    root.append(
      row(
        button(qs.marker ? "📍 Marker on" : "📍 Marker off", qs.marker, () => {
          qs.marker = !qs.marker;
          render();
        }),
      ),
    );
    root.append(
      hint("Jump to a step (the steps before it done) or start a quest over. The level is rebuilt around her."),
    );
    for (const q of qs.list()) {
      const where = q.done
        ? "done"
        : !q.asked
          ? "not asked yet"
          : `step ${q.step + 1}/${q.steps}: ${q.missing.join(", ")}`;
      root.append(hint(`${q.icon} ${q.title} (${q.id}): ${where}`));
      root.append(
        row(
          ...Array.from({ length: q.steps }, (_, i) =>
            button(
              `${i + 1}`,
              q.asked && !q.done && q.step === i,
              () => void qs.jump(q.id, i).then(render),
              `Jump to step ${i + 1}`,
            ),
          ),
          button("✓", q.done, () => void qs.jump(q.id, q.steps).then(render), "All done"),
          button("↺", false, () => void qs.reset(q.id).then(render), "Forget it: she hasn't been asked yet"),
        ),
      );
    }

    root.append(heading("Progress"));
    root.append(
      row(
        button(
          "▶ Stamp",
          false,
          () => host.previewPassport(),
          "Play the passport moment with her next stamp (not saved)",
        ),
        button("Reset stamps & photos", false, () => {
          if (confirm("Forget every stamp and photo wish in this browser?")) void host.resetProgress().then(render);
        }),
        button(
          "New game",
          false,
          () => void newGame(),
          "Start over like the first time: no progress, title screen, she wakes up at home. Settings and dev edits stay.",
        ),
      ),
    );
  };

  /** Wipe the save and reload into a fresh game. Drops `?world=` and `?reset` so it starts at home. */
  const newGame = async () => {
    if (!confirm("Start a new game? Every stamp, photo and where she was is forgotten.")) return;
    await clearSave();
    const url = new URL(location.href);
    url.searchParams.delete("world");
    url.searchParams.delete("reset");
    location.replace(url);
  };

  return {
    id: "world",
    title: "World",
    el: root,
    setCamera,
    go,
    trees,
    ownsCamera: () => controls !== null,
    camera: () => controls?.update(),
    shown: render,
    entered: () => {
      if (controls) {
        const p = host.session.player.visualPos;
        controls.target.copy(p).setY(p.y + 0.8);
        host.camera.position.set(p.x + 4, p.y + 3, p.z + 4);
        controls.update();
      }
      if (root.isConnected) render();
    },
    // Restore the saved camera mode once the panel loads.
    beforePhysics: (() => {
      let first = true;
      return () => {
        if (!first) return;
        first = false;
        if (ui.camera === "orbit") setCamera("orbit");
      };
    })(),
  };
}
