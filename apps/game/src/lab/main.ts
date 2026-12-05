import "./lab.css";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createRenderer } from "../engine/renderer";
import { Input } from "../engine/input";
import { FollowCamera } from "../engine/camera";
import { Sfx } from "../engine/audio";
import { Physics } from "../engine/physics";
import { Particles, heartGeometry } from "../engine/particles";
import { Instancer, bakeStatic } from "../engine/kit";
import type { Hud } from "../ui/hud";
import type { GameCtx, Interactable } from "../game/context";
import { buildWorld, BOUNDS_R } from "../game/world";
import { Player } from "../game/player";
import { DEFAULT_AVATAR } from "../game/avatar";
import { Cat, PigeonFlock, Butterflies, EGRET } from "../game/critters";
import { Pickup, OMIYAGE } from "../game/pickups";
import { Look } from "../style/look";
import { StyleRenderer, type Rect } from "../style/render";
import { PRESETS, CLASSIC, mergeStyle } from "../style/presets";
import { saveActiveStyle } from "../style/active";
import type { Style } from "../style/types";
import { formatHour } from "../style/cycle";
import { buildPane, paletteFromScene, type PaletteEntry } from "./pane";

/**
 * Style lab: the sandbox town rendered in several views at once, each with its own style preset,
 * all sharing one orbit camera. Click a view to edit its preset in the side panel.
 */

const LIB_KEY = "momo.lab.styles.v1";
const UI_KEY = "momo.lab.ui.v1";

type Spot = { name: string; cam: [number, number, number]; target: [number, number, number]; player?: [number, number, number] };
const SPOTS: Spot[] = [
  { name: "Lane", cam: [-31.5, 2.1, 1.4], target: [-25, 0.9, 0.3], player: [-26.5, 0.3, -Math.PI / 2] },
  { name: "Momo", cam: [-28.6, 1.05, 1.2], target: [-26.5, 0.65, 0.3], player: [-26.5, 0.3, -Math.PI / 2 - 0.5] },
  { name: "Crossing", cam: [4.5, 2.4, 9], target: [4, 1.2, -6], player: [4.6, 3.5, Math.PI] },
  { name: "Paddies", cam: [-5.5, 2.4, -14.3], target: [-19, 0.3, -22], player: [-9, -15, -2.2] },
  { name: "Station", cam: [7.5, 3, -23], target: [16, 1, -29], player: [11.5, -28.6, Math.PI * 0.8] },
  { name: "Shrine", cam: [29.5, 3.2, 0.8], target: [29.5, 2, 10], player: [29.5, 3.5, Math.PI] },
  { name: "Park", cam: [6, 4, 3.5], target: [15, 1, 12], player: [11, 8, Math.PI * 0.75] },
  { name: "Overview", cam: [-48, 38, 44], target: [0, 0, -2] },
];

const LAYOUTS: Record<number, [number, number]> = { 1: [1, 1], 2: [2, 1], 4: [2, 2], 6: [3, 2] };

type Ui = {
  layout: number;
  views: string[];
  spot: string;
  focus: number;
  mode: "walk" | "orbit";
  /** Time of day for every view, or null to show each preset as authored. */
  hour: number | null;
  play: boolean;
};

/** Game hours per real second while the clock plays. */
const CLOCK_SPEED = 0.5;

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function saveJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // Ignore: edits just won't persist.
  }
}

function toast(msg: string) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 1600);
}

async function main() {
  await RAPIER.init();
  await Promise.race([document.fonts.load('900 64px "Zen Maru Gothic"'), new Promise((r) => setTimeout(r, 1500))]);

  const canvas = document.getElementById("lab") as HTMLCanvasElement;
  const viewsEl = document.getElementById("views")!;
  const overlays = document.getElementById("overlays")!;
  const side = document.getElementById("side")!;
  const bar = document.getElementById("bar")!;

  const { renderer, scene, camera, env } = createRenderer(canvas, { resize: false });
  renderer.info.autoReset = false;
  const styler = new StyleRenderer(renderer, env);
  const physics = new Physics();
  const sfx = new Sfx(); // never unlocked, so the lab is silent
  const fx = {
    dust: new Particles(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 }), 120),
    sparkle: new Particles(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 200),
    hearts: new Particles(heartGeometry(), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 40, camera),
  };
  for (const p of Object.values(fx)) scene.add(p.mesh);
  // The world only talks to the HUD when the player interacts, which never happens here.
  const hud = new Proxy({}, { get: () => () => {} }) as unknown as Hud;
  const ctx: GameCtx = {
    scene,
    physics,
    inst: new Instancer(),
    fx,
    sfx,
    hud,
    interactables: [],
    updaters: [],
    dynamics: [],
    blocked: [],
    playerPos: new THREE.Vector3(),
    playerVel: new THREE.Vector3(),
  };
  const world = buildWorld(ctx, { stamped: false }, () => false);
  bakeStatic(scene);
  world.omiyageSpots.forEach((pos, i) => new Pickup(ctx, pos, OMIYAGE[i % OMIYAGE.length], () => {}));
  const cats = world.cats.map((home, i) => new Cat(ctx, home, i));
  const pigeons = new PigeonFlock(ctx, world.pigeons, 9);
  const egrets = new PigeonFlock(ctx, world.egrets, 7, EGRET);
  const butterflies = new Butterflies(ctx, world.butterflies);
  const player = new Player(physics, scene, DEFAULT_AVATAR, world.spawn, fx, sfx, world.surfaceAt);
  ctx.movePlayer = (x, y, z) => player.teleport(x, y, z);
  ctx.sitPlayer = (seat, yaw) => player.sit(seat, yaw);
  ctx.isSeated = () => player.seated;
  physics.step(1 / 60);
  const palette: PaletteEntry[] = paletteFromScene(scene);

  // --- Style library: presets from code, with lab edits and custom presets on top ---
  const edits = loadJson<Record<string, Style>>(LIB_KEY, {});
  const codeIds = new Set(PRESETS.map((p) => p.id));
  const library = new Map<string, Style>();
  for (const p of PRESETS) library.set(p.id, edits[p.id] ? mergeStyle(CLASSIC, edits[p.id]) : structuredClone(p));
  for (const [id, s] of Object.entries(edits)) if (!codeIds.has(id)) library.set(id, mergeStyle(CLASSIC, s));
  const looks = new Map<string, Look>();
  const lookFor = (id: string) => {
    let l = looks.get(id);
    if (!l) {
      l = new Look(library.get(id) ?? library.get(CLASSIC.id)!);
      looks.set(id, l);
    }
    return l;
  };
  let saveTimer = 0;
  const persist = (s: Style) => {
    edits[s.id] = s;
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => saveJson(LIB_KEY, edits), 300);
  };

  // --- UI state ---
  const defaults: Ui = {
    layout: 4,
    views: ["classic", "ink-toon", "storybook", "summer-day", "picture-book", "evening-walk"],
    spot: "Lane",
    focus: 1,
    mode: "walk",
    hour: null,
    play: false,
  };
  const ui: Ui = { ...defaults, ...loadJson<Partial<Ui>>(UI_KEY, {}) };
  while (ui.views.length < 6) ui.views.push(CLASSIC.id);
  ui.views = ui.views.map((id, i) => (library.has(id) ? id : (defaults.views[i] ?? CLASSIC.id)));
  const saveUi = () => saveJson(UI_KEY, ui);
  window.addEventListener("pagehide", saveUi);
  /** The view shown alone after a double-click, or null for the grid. */
  let solo: number | null = null;

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.495;

  // Walk mode: the game's own controls and follow camera, shared by every view.
  const joyRoot = document.createElement("div");
  joyRoot.id = "joy";
  document.body.append(joyRoot);
  const input = new Input(canvas, joyRoot);
  const follow = new FollowCamera(camera);
  const castCam = (o: THREE.Vector3, d: THREE.Vector3, max: number) => physics.castStatic(o, d, max);
  const jumpBtn = document.createElement("button");
  jumpBtn.id = "jump";
  jumpBtn.textContent = "⤴";
  jumpBtn.addEventListener("pointerdown", (e) => (e.preventDefault(), input.pressJump(true)));
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) jumpBtn.addEventListener(ev, () => input.pressJump(false));
  viewsEl.append(jumpBtn);
  // Sounds need a user gesture on iOS; the first tap or key press turns them on.
  const unlock = () => sfx.unlock();
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });

  const setMode = (mode: Ui["mode"]) => {
    ui.mode = mode;
    const walk = mode === "walk";
    input.enabled = walk;
    controls.enabled = !walk;
    joyRoot.style.display = jumpBtn.style.display = walk ? "" : "none";
    if (walk) {
      // Keep the current viewing direction when switching from orbit.
      follow.yaw = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
      follow.snap(player.visualPos);
    } else {
      controls.target.copy(player.visualPos).setY(player.visualPos.y + 0.8);
      controls.update();
    }
    saveUi();
    renderBar();
  };

  const goSpot = (name: string) => {
    const s = SPOTS.find((x) => x.name === name) ?? SPOTS[0];
    ui.spot = s.name;
    camera.position.set(...s.cam);
    controls.target.set(...s.target);
    if (s.player) {
      const [x, z, yaw] = s.player;
      player.teleport(x, physics.groundY(x, z), z);
      player.yaw = yaw;
    }
    controls.update();
    saveUi();
    if (!s.player && ui.mode === "walk") setMode("orbit");
    else if (ui.mode === "walk") setMode("walk");
    else renderBar();
  };

  const nearest = (): Interactable | null => {
    let best: Interactable | null = null;
    let bestD = Infinity;
    const p = player.pos;
    for (const it of ctx.interactables) {
      if (!it.enabled()) continue;
      const q = it.pos();
      if (Math.abs(q.y - p.y) > 1.2) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < it.radius && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    return best;
  };

  // --- Top bar ---
  let fpsEl: HTMLElement;
  let clockEl: HTMLElement;
  let hourEl: HTMLInputElement;
  const showClock = () => {
    clockEl.textContent = ui.hour === null ? "🕐 as authored" : `🕐 ${formatHour(ui.hour)}`;
    hourEl.classList.toggle("off", ui.hour === null);
  };
  const renderBar = () => {
    bar.replaceChildren();
    const add = (el: HTMLElement) => (bar.append(el), el);
    const btn = (label: string, on: boolean, fn: () => void) => {
      const b = document.createElement("button");
      b.textContent = label;
      if (on) b.className = "on";
      b.onclick = fn;
      return add(b);
    };
    const t = document.createElement("span");
    t.className = "title";
    t.textContent = "Style lab";
    add(t);
    btn("Walk", ui.mode === "walk", () => setMode("walk"));
    btn("Orbit", ui.mode === "orbit", () => setMode("orbit"));
    add(Object.assign(document.createElement("span"), { className: "sep" }));
    for (const n of [1, 2, 4, 6]) btn(`${n}`, solo === null && ui.layout === n, () => ((solo = null), (ui.layout = n), (ui.focus = Math.min(ui.focus, n - 1)), saveUi(), layout()));
    add(Object.assign(document.createElement("span"), { className: "sep" }));
    for (const s of SPOTS) btn(s.name, ui.spot === s.name, () => goSpot(s.name));
    add(Object.assign(document.createElement("span"), { className: "sep" }));
    // Clock: a time of day for every view. "As authored" shows each preset at its own hour.
    clockEl = btn("", ui.hour !== null, () => {
      ui.hour = ui.hour === null ? 12 : null;
      ui.play = false;
      saveUi();
      renderBar();
    });
    clockEl.classList.add("clock");
    clockEl.title = "Click to switch between a time of day and each preset as authored";
    hourEl = document.createElement("input");
    hourEl.type = "range";
    hourEl.className = "hour";
    hourEl.min = "0";
    hourEl.max = "24";
    hourEl.step = "0.05";
    hourEl.value = String(ui.hour ?? 12);
    hourEl.oninput = () => {
      ui.hour = Number(hourEl.value) % 24;
      clockEl.classList.add("on");
      showClock();
      saveUi();
    };
    add(hourEl);
    btn(ui.play ? "⏸" : "▶", ui.play, () => {
      ui.play = !ui.play;
      if (ui.play && ui.hour === null) ui.hour = 12;
      saveUi();
      renderBar();
    }).title = "Play the day (a day takes 48 seconds)";
    showClock();
    add(Object.assign(document.createElement("span"), { className: "sep" }));
    btn(side.classList.contains("hidden") ? "Show panel" : "Hide panel", false, () => {
      side.classList.toggle("hidden");
      renderBar();
      layout();
    });
    const play = document.createElement("a");
    play.textContent = "Play with this style ↗";
    play.href = "/";
    play.target = "_blank";
    play.onclick = () => saveActiveStyle(lookFor(ui.views[ui.focus]).style);
    add(play);
    fpsEl = add(Object.assign(document.createElement("span"), { className: "fps" }));
  };

  // --- Views ---
  // `view` is the index into ui.views; with a solo (double-clicked) view there's one full-size cell.
  let cells: { rect: Rect; el: HTMLElement; stats: HTMLElement; view: number }[] = [];
  const layout = () => {
    const w = viewsEl.clientWidth;
    const h = viewsEl.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    const [cols, rows] = solo === null ? LAYOUTS[ui.layout] : [1, 1];
    const cw = Math.floor(w / cols);
    const ch = Math.floor(h / rows);
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
    overlays.replaceChildren();
    cells = [];
    const shown = solo === null ? [...Array(ui.layout).keys()] : [solo];
    shown.forEach((i, slot) => {
      const rect = { x: (slot % cols) * cw, y: Math.floor(slot / cols) * ch, w: cw, h: ch };
      const el = document.createElement("div");
      el.className = "cell" + (i === ui.focus && solo === null ? " focus" : "");
      Object.assign(el.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
      const head = document.createElement("div");
      head.className = "head";
      const sel = document.createElement("select");
      for (const s of library.values()) sel.add(new Option(s.name, s.id, false, s.id === ui.views[i]));
      sel.onchange = () => {
        ui.views[i] = sel.value;
        ui.focus = i;
        saveUi();
        layout();
        renderPane();
      };
      sel.onpointerdown = () => focus(i);
      const stats = document.createElement("span");
      stats.className = "stats";
      head.append(sel, stats);
      el.append(head);
      if (solo !== null) {
        const back = document.createElement("button");
        back.className = "back";
        back.textContent = "▦ Grid";
        back.title = "Back to the grid (Esc)";
        back.onclick = () => setSolo(null);
        el.append(back);
      }
      overlays.append(el);
      cells.push({ rect, el, stats, view: i });
    });
    renderBar();
  };
  const setSolo = (i: number | null) => {
    solo = i;
    if (i !== null && i !== ui.focus) {
      ui.focus = i;
      saveUi();
      renderPane();
    }
    layout();
  };
  const focus = (i: number) => {
    if (i === ui.focus) return;
    ui.focus = i;
    saveUi();
    cells.forEach((c) => c.el.classList.toggle("focus", c.view === i));
    renderPane();
  };
  const cellAt = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    return cells.find((c) => x >= c.rect.x && x < c.rect.x + c.rect.w && y >= c.rect.y && y < c.rect.y + c.rect.h);
  };
  canvas.addEventListener("pointerdown", (e) => {
    const c = cellAt(e);
    if (c && solo === null) focus(c.view);
  });
  // Double-click a view to fill the stage with it; double-click again (or Esc, or the button) for the grid.
  canvas.addEventListener("dblclick", (e) => {
    const c = cellAt(e);
    if (c) setSolo(solo === null ? c.view : null);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && solo !== null) setSolo(null);
  });
  new ResizeObserver(layout).observe(viewsEl);

  // --- Side panel ---
  let disposePane: (() => void) | null = null;
  const renderPane = () => {
    disposePane?.();
    side.replaceChildren();
    const hint = document.createElement("div");
    hint.className = "hint";
    hint.textContent = "Editing the highlighted view. Edits save in this browser. Copy JSON to send a preset back.";
    side.append(hint);
    const id = ui.views[ui.focus];
    const look = lookFor(id);
    disposePane = buildPane(side, look, palette, {
      isCode: codeIds.has(id),
      onChange: () => {
        look.refresh();
        persist(look.style);
      },
      onCopy: async () => {
        const json = JSON.stringify(look.style, null, 2);
        try {
          await navigator.clipboard.writeText(json);
          toast("Copied preset JSON");
        } catch {
          console.log(json);
          toast("Clipboard blocked: JSON printed to console");
        }
      },
      onPaste: () => {
        const raw = prompt("Paste a preset JSON");
        if (!raw) return;
        try {
          const s = mergeStyle(CLASSIC, JSON.parse(raw) as Style);
          s.id ||= `custom-${Date.now().toString(36)}`;
          library.set(s.id, s);
          looks.get(s.id)?.dispose();
          looks.delete(s.id);
          persist(s);
          ui.views[ui.focus] = s.id;
          saveUi();
          layout();
          renderPane();
        } catch {
          toast("That isn't valid JSON");
        }
      },
      onDuplicate: () => {
        const s = structuredClone(look.style);
        s.id = `${look.style.id}-${Date.now().toString(36).slice(-4)}`;
        s.name = `${look.style.name} copy`;
        library.set(s.id, s);
        persist(s);
        ui.views[ui.focus] = s.id;
        saveUi();
        layout();
        renderPane();
      },
      onReset: () => {
        delete edits[id];
        saveJson(LIB_KEY, edits);
        looks.get(id)?.dispose();
        looks.delete(id);
        if (codeIds.has(id)) library.set(id, structuredClone(PRESETS.find((p) => p.id === id)!));
        else {
          library.delete(id);
          ui.views = ui.views.map((v) => (v === id ? CLASSIC.id : v));
          saveUi();
        }
        layout();
        renderPane();
      },
      onRename: () => layout(),
    });
  };

  renderBar();
  layout();
  goSpot(ui.spot);
  setMode(ui.mode);
  renderPane();

  // --- Loop ---
  const timer = new THREE.Timer();
  const zero = new THREE.Vector2();
  let fpsT = 0;
  let frames = 0;
  const tick = (now: number) => {
    timer.update(now);
    const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 1 / 30);
    const t = timer.getElapsed();
    const walk = ui.mode === "walk";
    const presses = input.consume();
    if (ui.play && ui.hour !== null) {
      ui.hour = (ui.hour + dt * CLOCK_SPEED) % 24;
      hourEl.value = String(ui.hour);
      showClock();
    }
    if (dt > 0) {
      if (walk) player.update(dt, input.move, presses.jump, input.jumpHeld, follow.yaw, BOUNDS_R);
      else player.update(dt, zero, false, false, 0, BOUNDS_R);
      physics.step(dt);
      player.animate(dt, t);
      ctx.playerPos.copy(player.pos);
      ctx.playerVel.copy(player.vel);
      for (const d of ctx.dynamics) {
        const tr = d.body.translation();
        const r = d.body.rotation();
        d.mesh.position.set(tr.x, tr.y, tr.z);
        d.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      }
      for (const c of cats) c.update(dt, t);
      pigeons.update(dt, t);
      egrets.update(dt, t);
      butterflies.update(t);
      for (const u of ctx.updaters) u(dt, t);
      fx.dust.update(dt);
      fx.sparkle.update(dt);
      fx.hearts.update(dt);
    }
    if (walk) {
      if (presses.action) nearest()?.act();
      follow.update(dt, t, player.visualPos, player.vel, input.look, castCam);
    } else controls.update();
    input.endFrame();
    const focusPt = walk ? player.visualPos : controls.target;

    renderer.setClearColor(0x000000);
    renderer.clear();
    cells.forEach((c) => {
      renderer.info.reset();
      const t0 = performance.now();
      const look = lookFor(ui.views[c.view]);
      look.setHour(ui.hour);
      styler.render(look, camera, focusPt, c.rect, c.view);
      const ms = performance.now() - t0;
      const info = renderer.info.render;
      if (frames % 15 === 0) c.stats.textContent = `${info.calls} calls · ${Math.round(info.triangles / 1000)}k tris · ${ms.toFixed(1)} ms cpu`;
    });

    frames++;
    fpsT += dt;
    if (fpsT > 0.5) {
      fpsEl.textContent = `${Math.round(frames / fpsT)} fps`;
      frames = 0;
      fpsT = 0;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  Object.assign(window, { __lab: { renderer, camera, controls, follow, input, looks, library, ui, player, goSpot, setMode } });
}

void main();
