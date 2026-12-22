import * as THREE from "three";
import { Pane } from "tweakpane";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Sfx } from "../engine/audio";
import type { Layer } from "../engine/anim/animator";
import { Player } from "../game/player";
import { buildAvatar, DEFAULT_AVATAR } from "../game/avatar";
import type { Cat } from "../game/critters";
import { CAT_MODELS, CAT_MODEL_IDS, catModel, setCatModel, type CatModelId } from "../game/cats";
import { RIG_TUNING } from "../game/anim/avatarRig";
import { PET } from "../game/anim/petting";
import { PET_ORDER, PET_STYLES, petClips, petClipsChanged, type PetStyleId } from "../game/anim/petClips";
import { CLIPS } from "../game/anim/clips";
import type { DevHost } from "./host";
import type { Tab } from "./panel";
import { button, copyText, el, heading, hint, loadJson, row, saveJson, toast } from "./ui";

const UI_KEY = "momo.dev.anim.v1";
type Style = PetStyleId | "classic";
const SPEEDS: [string, number][] = [
  ["1×", 1],
  ["½", 0.5],
  ["¼", 0.25],
  ["⅒", 0.1],
];
/** What each switch takes away, to see what it adds. */
const SWITCHES: [string, string, () => boolean, (v: boolean) => void][] = [
  [
    "Hand IK",
    "Her hand goes to the cat and her body follows. Off: only the keyed pose.",
    () => RIG_TUNING.ik,
    (v) => (RIG_TUNING.ik = v),
  ],
  ["Look", "Her head turns to the cat.", () => RIG_TUNING.look, (v) => (RIG_TUNING.look = v)],
  ["Cat acts", "The cat plays its half of the animation.", () => PET.react, (v) => (PET.react = v)],
  ["Springs", "The dip under her hand, ears folding as it passes.", () => PET.springs, (v) => (PET.springs = v)],
  ["Hearts", "Hearts on the beats.", () => PET.hearts, (v) => (PET.hearts = v)],
  ["Sound", "Pats, purring and meows on the beats.", () => PET.sound, (v) => (PET.sound = v)],
  ["Camera", "The game camera comes round to the side and closer.", () => PET.camera, (v) => (PET.camera = v)],
];

type Saved = {
  pet?: Partial<typeof PET>;
  rig?: Partial<typeof RIG_TUNING>;
  params?: Partial<Record<PetStyleId, Record<string, number>>>;
  repeat?: boolean;
};

/** One pair in the line-up: a copy of Momo and a cat, playing one style. */
type Pair = { style: Style; player: Player; cat: Cat; label: HTMLElement; mine: boolean };

/**
 * Anim: the animation lab. Bring a cat, play each way of petting it (alone or all side by side),
 * scrub and slow the clip, switch off one ingredient at a time, and tune every number live.
 * Changes are kept in this browser; "Copy JSON" exports them to paste into `petClips.ts`,
 * `petting.ts` and `avatarRig.ts`.
 */
export function animTab(host: DevHost): Tab {
  // The versions in code, to reset to.
  const codePet = { ...PET };
  const codeRig = { ...RIG_TUNING };
  const codeParams = Object.fromEntries(PET_ORDER.map((id) => [id, { ...PET_STYLES[id].params }])) as Record<
    PetStyleId,
    Record<string, number>
  >;

  const saved = loadJson<Saved>(UI_KEY, {});
  Object.assign(PET, saved.pet);
  Object.assign(RIG_TUNING, saved.rig);
  for (const id of PET_ORDER) Object.assign(PET_STYLES[id].params, saved.params?.[id]);
  petClipsChanged();
  // The close-up isn't saved: it pauses her controls, and it frames a stage that a reload or a trip clears.
  const ui = { repeat: saved.repeat ?? false, closeUp: false, compare: false, last: "pat" as Style };
  let saveT = 0;
  const save = () => {
    clearTimeout(saveT);
    saveT = window.setTimeout(() => {
      const params = Object.fromEntries(PET_ORDER.map((id) => [id, PET_STYLES[id].params]));
      saveJson(UI_KEY, { pet: PET, rig: RIG_TUNING, params, repeat: ui.repeat } satisfies Saved);
    }, 200);
  };

  // --- The stage: a cat of the lab's own, and (for the line-up) copies of Momo with their cats ---
  const silent = new Proxy({}, { get: () => () => {} }) as unknown as Sfx;
  let labCat: Cat | null = null;
  let pairs: Pair[] = [];
  let solo: Layer | null = null;
  let repeatAt = 0;
  let framed: Style | null = null;
  const overlay = el("div", "dev-cells");
  const tmp = new THREE.Vector3();

  const ahead = (p: Player, dist: number, side = 0) => {
    const x = p.pos.x + Math.sin(p.yaw) * dist + Math.cos(p.yaw) * side;
    const z = p.pos.z + Math.cos(p.yaw) * dist - Math.sin(p.yaw) * side;
    return new THREE.Vector3(x, host.session.physics.groundY(x, z, p.pos.y + 1), z);
  };
  const nearestCat = () => {
    const p = host.session.player.pos;
    let best: Cat | null = null;
    for (const c of host.session.cats)
      if (!pairs.some((x) => x.cat === c) && (!best || c.pos.distanceTo(p) < best.pos.distanceTo(p))) best = c;
    return best;
  };
  /** Put the lab's cat in front of her, on the ground or `up` meters in the air (as if on a wall). */
  const bringCat = (up = 0) => {
    const s = host.session;
    if (labCat) s.removeCat(labCat);
    const at = ahead(s.player, 0.95);
    labCat = s.addCat(
      { x: at.x, z: at.z, y: at.y + up, r: 0, stay: true, perch: up > 0, yaw: s.player.yaw + Math.PI },
      0,
    );
    render();
  };
  const goToCat = () => {
    const c = nearestCat();
    if (!c) return toast("No cat in this world: bring one");
    const p = host.session.player;
    const x = c.pos.x + 0.9;
    p.teleport(x, host.session.physics.groundY(x, c.pos.z, c.pos.y + 1), c.pos.z);
    p.yaw = -Math.PI / 2;
    host.cam.yaw = 0;
    host.cam.snap(p.visualPos);
  };

  /** Every cat in the world gets this model, and new ones too (kept in this browser). */
  const useModel = (id: CatModelId) => {
    setCatModel(id);
    for (const c of host.session.cats) c.setModel(id);
    render();
  };
  /** One cat of each model in a row in front of her, all in the same coat; `coat` null takes them away. */
  let row4: Cat[] = [];
  let rowCoat = -1;
  const lineUpModels = (coat: number | null) => {
    const s = host.session;
    for (const c of row4) if (s.cats.includes(c)) s.removeCat(c);
    row4 = [];
    rowCoat = coat ?? -1;
    if (coat !== null)
      row4 = CAT_MODEL_IDS.map((id, i) => {
        const at = ahead(s.player, 1.3, [1.05, 0.5, -0.5, -1.05][i]);
        return s.addCat({ x: at.x, z: at.z, y: at.y, r: 0, stay: true, yaw: s.player.yaw + Math.PI }, coat, id);
      });
    render();
  };

  const setCompare = (on: boolean) => {
    const s = host.session;
    for (const p of pairs) {
      s.removeCat(p.cat);
      if (!p.mine) p.player.dispose();
      p.label.remove();
    }
    pairs = [];
    ui.compare = on;
    if (on) {
      const me = s.player;
      const styles: Style[] = [...PET_ORDER];
      styles.forEach((style, i) => {
        // A row to her right; she is the first.
        const at = ahead(me, 0, -i * 1.5);
        const player =
          i === 0
            ? me
            : new Player(
                s.physics,
                s.root,
                buildAvatar(DEFAULT_AVATAR),
                at,
                host.fx,
                silent,
                s.world.surfaceAt,
                s.world.conveyor,
              );
        player.yaw = me.yaw;
        const c = ahead(me, 0.95, -i * 1.5);
        const cat = s.addCat({ x: c.x, z: c.z, y: c.y, r: 0, stay: true, yaw: me.yaw + Math.PI }, i);
        const label = el("div", "dev-badge", style === "classic" ? "Classic" : PET_STYLES[style].name);
        overlay.append(label);
        pairs.push({ style, player, cat, label, mine: i === 0 });
      });
      host.hudRoot.append(overlay);
      if (!ui.closeUp) setCloseUp(true);
      else frame();
    } else overlay.remove();
    render();
  };

  /** Everything being petted right now. */
  const scenes = () =>
    (pairs.length ? pairs.map((p) => p.cat) : host.session.cats).flatMap((c) => (c.scene ? [c.scene] : []));

  const play = (style: Style) => {
    ui.last = style;
    repeatAt = 0;
    if (pairs.length) {
      for (const p of pairs) p.cat.pet(p.style, p.player, p.mine);
    } else {
      const cat = labCat ?? nearestCat();
      if (!cat) return toast("No cat here: bring one");
      const p = host.session.player;
      if (cat.pos.distanceTo(p.pos) > 3) return toast("Too far from the cat: bring one, or go to it");
      const fresh = !cat.scene;
      cat.pet(style, p);
      // The close-up goes where the game's camera would for this style.
      if (fresh && cat.scene && style !== framed) frame(cat.scene.camYaw);
      framed = style;
    }
    render();
  };
  const stop = () => {
    for (const s of scenes()) s.stop();
    solo?.stop();
    repeatAt = 0;
  };

  // --- Close-up camera: orbits the pair (or the row) ---
  let controls: OrbitControls | null = null;
  const focus = (out: THREE.Vector3) => {
    const p = host.session.player;
    if (pairs.length) {
      out.set(0, 0, 0);
      for (const x of pairs) out.add(x.player.pos).add(x.cat.pos);
      return out.multiplyScalar(0.5 / pairs.length).setY(p.pos.y + 0.4);
    }
    const cat = labCat ?? nearestCat();
    if (cat && cat.pos.distanceTo(p.pos) < 3)
      return out
        .copy(p.pos)
        .add(cat.pos)
        .multiplyScalar(0.5)
        .setY(p.pos.y + 0.4);
    return out.copy(p.pos).setY(p.pos.y + 0.5);
  };
  /** Point the close-up at the stage from direction `a` (default: beyond the cat, a little to her right). */
  const frame = (a = host.session.player.yaw - 0.3) => {
    if (!controls) return;
    focus(controls.target);
    let dist = 1.9;
    if (pairs.length) {
      // Far enough that the whole row fits the width of the view, whatever its shape.
      const half = (pairs.length - 1) * 0.75 + 1;
      const tan = Math.tan(THREE.MathUtils.degToRad(host.camera.fov / 2)) * host.camera.aspect;
      dist = Math.max(3, half / tan + 1);
    }
    host.camera.position.set(
      controls.target.x + Math.sin(a) * dist,
      controls.target.y + dist * 0.32,
      controls.target.z + Math.cos(a) * dist,
    );
    controls.update();
  };
  const setCloseUp = (on: boolean) => {
    ui.closeUp = on;
    save();
    if (on && !controls) {
      controls = new OrbitControls(host.camera, host.canvas);
      controls.enableDamping = true;
      controls.minDistance = 0.6;
      controls.maxPolarAngle = Math.PI * 0.495;
      frame();
    } else if (!on && controls) {
      host.cam.yaw = Math.atan2(host.camera.position.x - controls.target.x, host.camera.position.z - controls.target.z);
      host.cam.snap(host.session.player.visualPos);
      controls.dispose();
      controls = null;
    }
    render();
  };

  // --- Panel ---
  const root = el("div");
  const controlsEl = el("div");
  const timeline = el("div", "dev-timeline");
  const paneHolder = el("div", "dev-pane");
  root.append(controlsEl, timeline, paneHolder);

  // Timeline: scrub, pause, slow down.
  const scrub = el("input", "dev-hour");
  scrub.type = "range";
  scrub.min = "0";
  scrub.step = "0.005";
  const marks = el("div", "dev-marks");
  const readout = el("div", "dev-hint");
  let speed = 1;
  let paused = false;
  let dragging = false;
  const speedRow = el("div", "dev-row");
  const renderSpeeds = () => {
    speedRow.replaceChildren(
      button(paused ? "▶" : "⏸", paused, () => {
        paused = !paused;
        renderSpeeds();
      }),
      ...SPEEDS.map(([label, v]) =>
        button(label, speed === v, () => {
          speed = v;
          renderSpeeds();
        }),
      ),
      button("⏹", false, stop, "Stop"),
    );
  };
  scrub.oninput = () => {
    paused = true;
    dragging = true;
    for (const s of scenes()) s.head.seek(Math.min(+scrub.value, s.head.length));
    renderSpeeds();
  };
  scrub.onchange = () => (dragging = false);
  timeline.append(heading("Timeline"), speedRow, scrub, marks, readout);
  let marksFor = "";
  const drawMarks = (id: PetStyleId) => {
    const c = petClips(id).actor;
    const key = `${id}|${c.length}`;
    if (key === marksFor) return;
    marksFor = key;
    marks.replaceChildren();
    if (c.loop) {
      const l = el("i", "loop");
      l.style.left = `${(c.loop[0] / c.length) * 100}%`;
      l.style.width = `${((c.loop[1] - c.loop[0]) / c.length) * 100}%`;
      marks.append(l);
    }
    for (const clip of [c, petClips(id).partner]) {
      for (const e of clip.events) {
        const m = el("i", clip === c ? "ev" : "ev cat");
        m.style.left = `${(e.t / c.length) * 100}%`;
        m.title = `${e.name} @ ${e.t.toFixed(2)}s`;
        marks.append(m);
      }
    }
  };

  const render = () => {
    const s = host.session;
    controlsEl.replaceChildren(
      heading("Cat model"),
      row(
        ...CAT_MODEL_IDS.map((id) =>
          button(CAT_MODELS[id].name, catModel() === id, () => useModel(id), CAT_MODELS[id].about),
        ),
      ),
      row(
        button(
          rowCoat < 0 ? "Line up all four" : "Next coat",
          rowCoat >= 0,
          () => lineUpModels((rowCoat + 1) % 3),
          "One of each in front of her (two on either side), in the same coat; press again for the next coat",
        ),
        rowCoat >= 0 && button("Clear", false, () => lineUpModels(null)),
      ),
      heading("Cat"),
      row(
        button("Bring a cat", false, () => bringCat(), "A cat that stays put, in front of her"),
        button(
          "…on a wall",
          false,
          () => bringCat(1.07),
          "The same cat 1.07 m up, as on a block wall: it hops down to her",
        ),
        button("Go to nearest", false, goToCat),
        labCat &&
          button("Remove", false, () => {
            s.removeCat(labCat!);
            labCat = null;
            render();
          }),
      ),
      heading("Pet it"),
      row(
        ...PET_ORDER.map((id) => button(PET_STYLES[id].name, ui.last === id, () => play(id), PET_STYLES[id].about)),
        button("Classic", ui.last === "classic", () => play("classic"), "How it was: no animation, a stream of hearts"),
      ),
      row(
        button("↻ Repeat", ui.repeat, () => {
          ui.repeat = !ui.repeat;
          save();
          render();
        }),
        button(
          "Side by side",
          ui.compare,
          () => setCompare(!ui.compare),
          "Four copies of her, one style each, petting at the same time",
        ),
        button(
          "Close-up",
          ui.closeUp,
          () => setCloseUp(!ui.closeUp),
          "A camera that orbits the two of them (drag to turn, scroll to zoom). She stands still.",
        ),
      ),
      hint(ui.last === "classic" ? "Classic: how it was before." : PET_STYLES[ui.last].about),
      heading("Ingredients"),
      row(
        ...SWITCHES.map(([label, title, get, set]) =>
          button(
            label,
            get(),
            () => {
              set(!get());
              save();
              render();
            },
            title,
          ),
        ),
      ),
      heading("The game uses"),
      row(
        ...(["auto", ...PET_ORDER, "classic"] as const).map((id) =>
          button(
            id === "auto" ? "Each in turn" : id === "classic" ? "Classic" : PET_STYLES[id].name,
            PET.style === id,
            () => {
              PET.style = id;
              save();
              render();
            },
          ),
        ),
      ),
      heading("Other clips"),
      row(
        ...Object.entries(CLIPS).map(([id, c]) =>
          button(
            id,
            false,
            () => {
              solo?.stop();
              solo = s.player.play(c, { loops: c.loop ? 2 : 0 });
            },
            "Plays over walking: try it while she runs",
          ),
        ),
        ...(["morning", "quick"] as const).map((kind) =>
          button(
            `get up (${kind})`,
            false,
            () => {
              // Lay her down on the floor behind where she stands, then get up: she hops back to this spot.
              const p = s.player;
              const back = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)).multiplyScalar(0.6);
              p.sit(
                p.pos
                  .clone()
                  .add(back)
                  .setY(p.pos.y + 0.22),
                p.yaw,
                "lie",
                true,
              );
              p.getUp(kind === "morning");
            },
            "Out of bed: the morning wake-up, or the quick one when the stick gets her up",
          ),
        ),
      ),
    );
  };

  // The knobs (Tweakpane).
  let pane: Pane | null = null;
  const renderPane = () => {
    pane?.dispose();
    paneHolder.replaceChildren();
    pane = new Pane({ container: paneHolder, title: "Numbers" });
    const meta = pane.addFolder({ title: "Save", expanded: false });
    meta.addButton({ title: "Copy JSON" }).on("click", () => {
      const params = Object.fromEntries(PET_ORDER.map((id) => [id, PET_STYLES[id].params]));
      void copyText(JSON.stringify({ PET, RIG_TUNING, params }, null, 2), "JSON");
    });
    meta.addButton({ title: "Reset to code version" }).on("click", () => {
      if (!confirm("Reset every animation number to the version in code?")) return;
      Object.assign(PET, codePet);
      Object.assign(RIG_TUNING, codeRig);
      for (const id of PET_ORDER) Object.assign(PET_STYLES[id].params, codeParams[id]);
      petClipsChanged();
      save();
      render();
      renderPane();
    });
    const all = pane.addFolder({ title: "Every style" });
    all.addBinding(PET, "loops", { min: 1, max: 4, step: 1, label: "rounds per press" }).on("change", save);
    all.addBinding(PET, "maxLoops", { min: 1, max: 8, step: 1, label: "rounds at most" }).on("change", save);
    all.addBinding(PET, "speed", { min: 0.4, max: 2, step: 0.05 }).on("change", save);
    all.addBinding(PET, "palm", { min: 0, max: 0.1, step: 0.005, label: "palm to fur" }).on("change", save);
    all.addBinding(PET, "dist", { min: -0.3, max: 0.4, step: 0.01, label: "stand further" }).on("change", save);
    all.addBinding(PET, "aside", { min: 0, max: 1.3, step: 0.01, label: "cat to her side" }).on("change", save);
    const body = pane.addFolder({ title: "Her body" });
    body
      .addBinding(RIG_TUNING, "crouch", { options: { "shorter legs": "squash", "legs out": "frog", kneel: "kneel" } })
      .on("change", save);
    body.addBinding(RIG_TUNING, "drop", { min: 0.2, max: 0.9, step: 0.01, label: "crouch depth" }).on("change", save);
    body.addBinding(RIG_TUNING, "reach", { min: 1, max: 1.8, step: 0.01, label: "arm reach" }).on("change", save);
    body.addBinding(RIG_TUNING, "stretch", { min: 1, max: 2, step: 0.01, label: "arm stretch max" }).on("change", save);
    const cam = pane.addFolder({ title: "Game camera", expanded: false });
    cam.addBinding(PET, "camZoom", { min: 0.3, max: 1, step: 0.01, label: "zoom" }).on("change", save);
    cam.addBinding(PET, "camHeight", { min: 0.2, max: 1.2, step: 0.01, label: "height" }).on("change", save);
    for (const id of PET_ORDER) {
      const st = PET_STYLES[id];
      const f = pane.addFolder({ title: st.name, expanded: id === ui.last });
      for (const k of st.knobs) {
        f.addBinding(st.params, k.key, { min: k.min, max: k.max, step: k.step, label: k.label }).on("change", () => {
          // The clips are written again from the numbers; they apply from the next time it plays.
          petClipsChanged(id);
          save();
        });
      }
    }
  };

  Object.assign(window, {
    __anim: {
      PET,
      RIG_TUNING,
      PET_STYLES,
      ui,
      play,
      stop,
      bringCat,
      goToCat,
      setCompare,
      setCatModel: useModel,
      lineUpModels,
      setCloseUp,
      scenes,
      get cat() {
        return labCat;
      },
      get pairs() {
        return pairs;
      },
      set speed(v: number) {
        speed = v;
        renderSpeeds();
      },
      set paused(v: boolean) {
        paused = v;
        renderSpeeds();
      },
    },
  });

  let builtPane = false;
  renderSpeeds();

  return {
    id: "anim",
    title: "Anim",
    el: root,
    shown: () => {
      render();
      if (!builtPane) {
        builtPane = true;
        renderPane();
      }
    },
    ownsCamera: () => controls !== null,
    camera: () => {
      if (!controls) return;
      // Follow the stage as it shifts, keeping the angle she chose.
      const t = focus(tmp);
      const d = t.sub(controls.target).multiplyScalar(0.1);
      controls.target.add(d);
      host.camera.position.add(d);
      controls.update();
    },
    beforePhysics: (dt) => {
      for (const p of pairs) if (!p.mine) p.player.update(dt, zero, false, false, 0, host.session.world.bounds);
    },
    afterPhysics: (dt, t) => {
      for (const p of pairs) if (!p.mine) p.player.animate(dt, t);
      const active = scenes();
      for (const s of active) {
        s.head.paused = paused;
        s.head.rate = PET.speed * speed;
      }
      // Timeline readout (only while the tab shows).
      if (root.isConnected) {
        const s = active[0];
        if (s) {
          drawMarks(s.styleId);
          scrub.max = String(s.head.length);
          if (!dragging) scrub.value = String(s.head.t);
          readout.textContent = `${PET_STYLES[s.styleId].name} · ${s.head.t.toFixed(2)} / ${s.head.length.toFixed(2)} s · ${s.head.section}${s.head.loops ? ` · ${s.head.loops} more` : ""}`;
        } else readout.textContent = "Nothing playing";
      }
      // Repeat: once everything has finished, wait a moment and go again.
      if (ui.repeat && !paused && ui.last !== "classic") {
        const busy =
          active.length > 0 ||
          (pairs.length ? pairs : [{ player: host.session.player }]).some((p) => p.player.anim.busy);
        if (busy) repeatAt = 0;
        else if (!repeatAt) repeatAt = t + 0.7;
        else if (t >= repeatAt) play(ui.last);
      }
      // Labels over the line-up.
      for (const p of pairs) {
        tmp.copy(p.player.pos).add(p.cat.pos).multiplyScalar(0.5);
        tmp.y = p.player.pos.y + p.player.avatar.height + 0.3;
        tmp.project(host.camera);
        const w = host.canvas.clientWidth;
        const h = host.canvas.clientHeight;
        p.label.style.display = tmp.z < 1 ? "" : "none";
        p.label.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px) translate(-50%, -100%)`;
      }
    },
    entered: () => {
      // The old world took the cats and the copies with it.
      labCat = null;
      row4 = [];
      rowCoat = -1;
      for (const p of pairs) p.label.remove();
      pairs = [];
      ui.compare = false;
      overlay.remove();
      // Nothing left to look at: give her the controls back (the game already pointed its camera).
      if (controls) {
        controls.dispose();
        controls = null;
        ui.closeUp = false;
      }
      if (root.isConnected) render();
    },
  };
}

const zero = new THREE.Vector2();
