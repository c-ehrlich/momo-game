import "../lab/lab.css";
import "./family.css";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Pane } from "tweakpane";
import { createRenderer } from "../engine/renderer";
import { Input } from "../engine/input";
import { FollowCamera, wrapAngle } from "../engine/camera";
import { Sfx } from "../engine/audio";
import { Particles, heartGeometry } from "../engine/particles";
import { disposeTree, geo, mat, part } from "../engine/kit";
import type { Hud } from "../ui/hud";
import { DEFAULT_AVATAR, buildAvatar, type Avatar } from "../game/avatar";
import { WorldSession } from "../game/session";
import { Player } from "../game/player";
import { worldById } from "../game/worlds";
import * as japan from "../game/worlds/japan";
import { Look } from "../style/look";
import { StyleRenderer, type Rect } from "../style/render";
import { PRESETS, presetById } from "../style/presets";
import { loadActiveStyle } from "../style/active";
import { FAMILY } from "../game/family/specs";
import { buildPerson } from "../game/family/person";
import { KNOBS, knobHost, vary, applyPatch, type KnobGroup, type Variation } from "../game/family/knobs";
import type { Extra, Outfit, Person, PersonLook } from "../game/family/types";

/**
 * Family workshop: design Papa, Mama and Omi next to Momo.
 *
 * - Faces: a grid of variations of one person. The first cell is the current look; the others each
 *   nudge a few knobs. Click one to make it current, and new variations grow around it.
 * - Lineup: everyone side by side in Konan, in front of the vending machines, to judge scale.
 * - Walk: play as anyone (the camera scales with their height); the others follow.
 *
 * Edits save in this browser. "Copy JSON" exports a person to paste into `game/family/specs.ts`.
 */

type Id = Person["id"];
type Who = Id | "momo";
type Mode = "faces" | "lineup" | "walk";
type Framing = "head" | "bust" | "full";

type Ui = {
  mode: Mode;
  who: Who;
  outfit: Record<Id, string>;
  grid: number;
  framing: Framing;
  angle: number;
  spin: boolean;
  /** Show Momo next to them in Full framing. */
  momo: boolean;
  strength: number;
  groups: KnobGroup[];
  seed: number;
  style: string | null;
};

const LOOKS_KEY = "momo.family.looks.v1";
const OUTFITS_KEY = "momo.family.outfits.v1";
const UI_KEY = "momo.family.ui.v1";
const REFS_KEY = "momo.family.refs.v1";

const NAMES: Record<Who, string> = { papa: "パパ", mama: "ママ", omi: "オミ", momo: "もも" };
const GRIDS: Record<number, [number, number]> = { 1: [1, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3] };
const ANGLES: [string, number][] = [
  ["Front", 0],
  ["¾", 0.45],
  ["Side", 1.45],
];
const STRENGTHS: [string, number][] = [
  ["Subtle", 0.5],
  ["Normal", 1],
  ["Wild", 2],
];
const GROUP_NAMES: [KnobGroup, string][] = [
  ["face", "Face"],
  ["hair", "Hair"],
  ["extras", "Glasses & beard"],
  ["body", "Body"],
  ["colors", "Colors"],
];
const EXTRAS: Extra[] = ["pearls", "goldChain", "scarf", "sunHat", "beanie", "cap", "tote"];
/** In front of the vending machines on the crossing road: a wall, a door and Momo for scale. */
const LINEUP = { x: 16.4, z: -2.2, gap: 0.95, order: ["papa", "mama", "omi", "momo"] as Who[] };
/** Out on the open water to the north-west, where there are no mountains. */
const STUDIO = new THREE.Vector3(-95, 0, -95);
const CELL_GAP = 6;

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
    toast("Couldn't save (storage full?)");
  }
}
function toast(msg: string) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 1800);
}

/** Saved values over code defaults, so fields added later get their defaults. */
function fill<T>(def: T, saved: unknown): T {
  if (saved === undefined || saved === null) return structuredClone(def);
  if (typeof def !== "object" || def === null || Array.isArray(def)) return (typeof saved === typeof def ? saved : def) as T;
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(def)) out[k] = fill(v, (saved as Record<string, unknown>)[k]);
  return out as T;
}

/** Copy `src` into `dst` in place, so panel bindings stay attached. */
function assignLook(dst: PersonLook, src: PersonLook) {
  for (const [k, v] of Object.entries(src)) {
    const d = dst as unknown as Record<string, unknown>;
    if (typeof v === "object" && v !== null) Object.assign(d[k] as object, v);
    else d[k] = v;
  }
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
  const sfx = new Sfx();
  const silent = new Proxy({}, { get: () => () => {} }) as unknown as Sfx;
  const fx = {
    dust: new Particles(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 }), 120),
    sparkle: new Particles(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 200),
    hearts: new Particles(heartGeometry(), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 40, camera),
  };
  for (const p of Object.values(fx)) scene.add(p.mesh);
  const hud = new Proxy({}, { get: () => () => {} }) as unknown as Hud;
  const session = new WorldSession(
    worldById("japan")!,
    japan,
    {
      scene,
      fx,
      sfx,
      hud,
      avatar: DEFAULT_AVATAR,
      progress: { hasGift: () => true, addGift: () => {}, hasStamp: () => true, stamp: () => false },
      travel: () => {},
    },
    false,
  );
  const { physics } = session;

  // --- Data: looks and outfits from code, with this browser's edits on top ---
  const savedLooks = loadJson<Record<string, unknown>>(LOOKS_KEY, {});
  const savedOutfits = loadJson<Record<string, unknown[]>>(OUTFITS_KEY, {});
  const looks = {} as Record<Id, PersonLook>;
  const outfits = {} as Record<Id, Outfit[]>;
  for (const p of FAMILY) {
    looks[p.id] = fill(p.look, savedLooks[p.id]);
    outfits[p.id] = p.outfits.map((o) => fill(o, savedOutfits[p.id]?.find((s) => (s as Outfit).id === o.id)));
  }
  const history: Record<Id, PersonLook[]> = { papa: [], mama: [], omi: [] };
  let saveTimer = 0;
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveJson(LOOKS_KEY, looks);
      saveJson(OUTFITS_KEY, outfits);
    }, 300);
  };

  const defaults: Ui = {
    mode: "faces",
    who: "papa",
    outfit: { papa: "everyday", mama: "knit", omi: "navy" },
    grid: 9,
    framing: "head",
    angle: 0,
    spin: false,
    momo: true,
    strength: 1,
    groups: ["face", "hair", "extras"],
    seed: 1,
    style: null,
  };
  const ui: Ui = { ...defaults, ...loadJson<Partial<Ui>>(UI_KEY, {}) };
  ui.outfit = { ...defaults.outfit, ...ui.outfit };
  const saveUi = () => saveJson(UI_KEY, ui);
  const outfitOf = (id: Id) => outfits[id].find((o) => o.id === ui.outfit[id]) ?? outfits[id][0];
  const editing = (): Id => (ui.who === "momo" ? "papa" : ui.who);

  let look = new Look(ui.style ? presetById(ui.style) : loadActiveStyle("classic", true));

  // --- Characters in Konan: Momo is the session's player, the others are added next to her ---
  const players = new Map<Who, Player>();
  players.set("momo", session.player);
  const lineupSpot = (who: Who) => {
    const i = LINEUP.order.indexOf(who);
    const x = LINEUP.x + (i - 1.5) * LINEUP.gap;
    return new THREE.Vector3(x, physics.groundY(x, LINEUP.z), LINEUP.z);
  };
  const makePlayer = (id: Id, at: THREE.Vector3, yaw: number) => {
    const p = new Player(physics, session.root, buildPerson(looks[id], outfitOf(id)), at, fx, silent, session.world.surfaceAt, session.world.conveyor);
    p.yaw = yaw;
    return p;
  };
  for (const p of FAMILY) players.set(p.id, makePlayer(p.id, lineupSpot(p.id), 0));
  const rebuildPlayer = (id: Id) => {
    const old = players.get(id)!;
    const p = makePlayer(id, old.pos.clone(), old.yaw);
    if (session.player === old) {
      session.control(p);
      p.sfx = sfx;
    }
    old.dispose();
    players.set(id, p);
  };
  const toLineup = () => {
    for (const who of LINEUP.order) {
      const p = players.get(who)!;
      const s = lineupSpot(who);
      p.teleport(s.x, s.y, s.z);
      p.yaw = 0;
    }
  };

  // --- Studio: a floor far out at sea where the face variations stand ---
  const studio = new THREE.Group();
  studio.position.copy(STUDIO);
  scene.add(studio);
  part(studio, geo.cyl(1, 1, 1, 64), mat("#efe5d6", { rough: 0.95 }), 0, -0.05, 0, { sx: 34, sy: 0.1, sz: 34 });
  // A soft backdrop all around, so the background stays calm.
  const backdrop = new THREE.Mesh(
    new THREE.SphereGeometry(32, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#d7e7ee", emissive: "#d7e7ee", emissiveIntensity: 0.55, roughness: 1, side: THREE.BackSide }),
  );
  backdrop.receiveShadow = false;
  studio.add(backdrop);

  type Cell = { root: THREE.Group; person: Avatar; momo: Avatar; eyeY: number[]; momoEyeY: number[]; look: PersonLook };
  let cells: Cell[] = [];
  let variants: Variation[] = [];
  const cellLook = (i: number) => (i === 0 ? looks[editing()] : applyPatch(looks[editing()], variants[i - 1]?.patch ?? []));
  const buildCell = (i: number): Cell => {
    const id = editing();
    const l = cellLook(i);
    const root = new THREE.Group();
    root.position.set((i - (ui.grid - 1) / 2) * CELL_GAP, 0, 0);
    studio.add(root);
    const person = buildPerson(l, outfitOf(id));
    root.add(person.root);
    const momo = buildAvatar(DEFAULT_AVATAR);
    // On their right, so the ¾ and side cameras (on their left) see past her.
    momo.root.position.set(-0.85, 0, 0.05);
    root.add(momo.root);
    return { root, person, momo, eyeY: person.eyes.map((e) => e.scale.y), momoEyeY: momo.eyes.map((e) => e.scale.y), look: l };
  };
  const disposeCell = (c: Cell) => {
    c.root.removeFromParent();
    disposeTree(c.root);
  };
  const reroll = () => {
    const id = editing();
    const groups = new Set(ui.groups);
    variants = [];
    for (let i = 1; i < ui.grid; i++) variants.push(vary(looks[id], groups, ui.strength, ui.seed * 977 + i * 31 + id.length));
  };
  /** 0 = up to date, 1 = rebuild the current look only, 2 = rebuild every cell. */
  let dirtyCells = 2;
  const dirtyPlayers = new Set<Id>();
  const rebuildCells = () => {
    if (dirtyCells === 2) {
      for (const c of cells) disposeCell(c);
      cells = [];
      for (let i = 0; i < ui.grid; i++) cells.push(buildCell(i));
    } else if (cells[0]) {
      disposeCell(cells[0]);
      cells[0] = buildCell(0);
    }
    dirtyCells = 0;
    labelCells();
  };

  const adopt = (i: number) => {
    if (i === 0) return;
    const id = editing();
    history[id].push(structuredClone(looks[id]));
    if (history[id].length > 60) history[id].shift();
    assignLook(looks[id], cells[i].look);
    ui.seed++;
    saveUi();
    persist();
    reroll();
    dirtyCells = 2;
    dirtyPlayers.add(id);
    pane?.refresh();
  };
  const undo = () => {
    const id = editing();
    const prev = history[id].pop();
    if (!prev) return toast("Nothing to undo");
    assignLook(looks[id], prev);
    persist();
    reroll();
    dirtyCells = 2;
    dirtyPlayers.add(id);
    pane?.refresh();
  };
  const onLookChange = (id: Id, last: boolean) => {
    persist();
    if (id === editing()) dirtyCells = Math.max(dirtyCells, last ? 2 : 1);
    if (last) dirtyPlayers.add(id);
  };

  // --- Cameras and controls ---
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.495;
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
  const unlock = () => sfx.unlock();
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
  const refView = document.createElement("img");
  refView.id = "refview";
  refView.title = "Click to hide";
  refView.onclick = () => (refView.style.display = "none");
  viewsEl.append(refView);

  /** Put the controls on `who` (walk mode): swap sounds, aim the camera for their height. */
  const takeControl = (who: Who, snap: boolean) => {
    const p = players.get(who)!;
    session.player.sfx = silent;
    session.control(p);
    p.sfx = sfx;
    follow.setSubject(p.avatar.height);
    if (snap) {
      follow.yaw = p.yaw + Math.PI;
      follow.snap(p.visualPos);
    }
  };

  const setMode = (mode: Mode) => {
    ui.mode = mode;
    if (mode === "faces" && ui.who === "momo") ui.who = "papa";
    input.enabled = mode === "walk";
    controls.enabled = mode === "lineup";
    joyRoot.style.display = jumpBtn.style.display = mode === "walk" ? "" : "none";
    if (mode === "lineup") {
      toLineup();
      const mid = (lineupSpot("papa").x + lineupSpot("momo").x) / 2;
      controls.target.set(mid, 0.95, LINEUP.z);
      camera.position.set(mid + 0.6, 1.45, LINEUP.z + 4.6);
      controls.update();
    } else if (mode === "walk") {
      takeControl(ui.who, true);
    } else {
      dirtyCells = 2;
    }
    saveUi();
    layout();
    renderPane();
  };

  const select = (who: Who) => {
    if (ui.mode === "faces" && who === "momo") return;
    const changed = ui.who !== who;
    ui.who = who;
    saveUi();
    if (ui.mode === "walk") takeControl(who, false);
    if (ui.mode === "faces" && changed) {
      reroll();
      dirtyCells = 2;
    }
    renderBar();
    renderPane();
  };

  // --- Top bar ---
  let fpsEl: HTMLElement;
  const renderBar = () => {
    bar.replaceChildren();
    const add = <T extends HTMLElement>(el: T) => (bar.append(el), el);
    const btn = (label: string, on: boolean, fn: () => void, title = "") => {
      const b = document.createElement("button");
      b.textContent = label;
      if (on) b.className = "on";
      if (title) b.title = title;
      b.onclick = fn;
      return add(b);
    };
    const sep = () => add(Object.assign(document.createElement("span"), { className: "sep" }));
    add(Object.assign(document.createElement("span"), { className: "title", textContent: "Family" }));
    btn("Faces", ui.mode === "faces", () => setMode("faces"));
    btn("Lineup", ui.mode === "lineup", () => setMode("lineup"));
    btn("Walk", ui.mode === "walk", () => setMode("walk"));
    sep();
    for (const who of ["papa", "mama", "omi", "momo"] as Who[]) {
      if (ui.mode === "faces" && who === "momo") continue;
      btn(NAMES[who], ui.who === who, () => select(who));
    }
    if (ui.mode === "faces") {
      sep();
      btn("🎲 New", false, () => (ui.seed++, saveUi(), reroll(), (dirtyCells = 2)), "New variations (R)");
      btn("↶ Undo", false, undo, "Back to the look before the last pick (Z)");
      sep();
      for (const [name, v] of STRENGTHS) btn(name, ui.strength === v, () => ((ui.strength = v), saveUi(), reroll(), (dirtyCells = 2), renderBar()), "How big the changes are");
      sep();
      for (const [g, name] of GROUP_NAMES) {
        btn(name, ui.groups.includes(g), () => {
          ui.groups = ui.groups.includes(g) ? ui.groups.filter((x) => x !== g) : [...ui.groups, g];
          if (!ui.groups.length) ui.groups = [g];
          saveUi();
          reroll();
          dirtyCells = 2;
          renderBar();
        }, "Which parts the variations may change");
      }
      sep();
      for (const n of [4, 6, 9]) btn(`${n}`, ui.grid === n, () => ((ui.grid = n), saveUi(), reroll(), (dirtyCells = 2), layout()));
      sep();
      for (const f of ["head", "bust", "full"] as Framing[]) btn(f[0].toUpperCase() + f.slice(1), ui.framing === f, () => ((ui.framing = f), saveUi(), renderBar()));
      for (const [name, a] of ANGLES) btn(name, ui.angle === a, () => ((ui.angle = a), saveUi(), renderBar()));
      btn("⟳", ui.spin, () => ((ui.spin = !ui.spin), saveUi(), renderBar()), "Turn slowly");
      btn("+もも", ui.momo, () => ((ui.momo = !ui.momo), saveUi(), renderBar()), "Momo beside them in Full framing");
    } else if (ui.mode === "walk") {
      sep();
      add(Object.assign(document.createElement("span"), { className: "hint", textContent: "WASD / joystick · Space jump · drag to look" }));
    } else {
      sep();
      add(Object.assign(document.createElement("span"), { className: "hint", textContent: "Drag to orbit · pick outfits in the panel" }));
    }
    sep();
    const sel = add(document.createElement("select"));
    sel.add(new Option("Konan style", ""));
    for (const s of PRESETS) sel.add(new Option(s.name, s.id, false, s.id === ui.style));
    sel.onchange = () => {
      ui.style = sel.value || null;
      saveUi();
      look.dispose();
      look = new Look(ui.style ? presetById(ui.style) : loadActiveStyle("classic", true));
    };
    fpsEl = add(Object.assign(document.createElement("span"), { className: "fps" }));
  };

  // --- Views ---
  let rects: { rect: Rect; el: HTMLElement; label: HTMLElement }[] = [];
  const layout = () => {
    const w = viewsEl.clientWidth;
    const h = viewsEl.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    const [cols, rows] = ui.mode === "faces" ? GRIDS[ui.grid] : [1, 1];
    const cw = Math.floor(w / cols);
    const ch = Math.floor(h / rows);
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
    overlays.replaceChildren();
    rects = [];
    for (let i = 0; i < cols * rows; i++) {
      const rect = { x: (i % cols) * cw, y: Math.floor(i / cols) * ch, w: cw, h: ch };
      const el = document.createElement("div");
      el.className = "cell" + (ui.mode === "faces" && i > 0 ? " pick" : "") + (ui.mode === "faces" && i === 0 ? " current" : "");
      Object.assign(el.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
      const label = document.createElement("div");
      label.className = "label";
      el.append(label);
      overlays.append(el);
      rects.push({ rect, el, label });
    }
    labelCells();
    renderBar();
  };
  const labelCells = () => {
    rects.forEach((r, i) => {
      if (ui.mode !== "faces") r.label.textContent = ui.mode === "lineup" ? "Papa 185 · Mama 170 · Omi 170 · Momo 110" : "";
      else if (i === 0) r.label.textContent = `★ ${NAMES[editing()]} now`;
      else r.label.textContent = variants[i - 1]?.changes.join(" · ") ?? "";
    });
  };
  new ResizeObserver(layout).observe(viewsEl);

  // Faces: click a variation to make it the current look.
  let down: { x: number; y: number } | null = null;
  canvas.addEventListener("pointerdown", (e) => (down = { x: e.clientX, y: e.clientY }));
  canvas.addEventListener("pointerup", (e) => {
    if (ui.mode !== "faces" || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const i = rects.findIndex((c) => x >= c.rect.x && x < c.rect.x + c.rect.w && y >= c.rect.y && y < c.rect.y + c.rect.h);
    if (i > 0) adopt(i);
  });
  window.addEventListener("keydown", (e) => {
    if (ui.mode !== "faces" || (e.target as HTMLElement).closest?.("input, select, textarea")) return;
    if (e.key === "r") (ui.seed++, saveUi(), reroll(), (dirtyCells = 2));
    if (e.key === "z") undo();
  });

  // --- Side panel ---
  let pane: Pane | null = null;
  const renderPane = () => {
    pane?.dispose();
    pane = null;
    side.replaceChildren();
    const who = ui.who;
    const head = document.createElement("div");
    head.className = "who";
    head.textContent = `${NAMES[who]}`;
    side.append(head);
    if (who === "momo") {
      side.append(Object.assign(document.createElement("div"), { className: "hint", textContent: "Momo is the game's own avatar (game/avatar.ts). She's here for scale." }));
      return;
    }
    const id = who;

    // Outfits: whole outfits for now.
    const row = document.createElement("div");
    row.className = "outfits";
    for (const o of outfits[id]) {
      const b = document.createElement("button");
      b.textContent = o.name;
      if (o.id === outfitOf(id).id) b.className = "on";
      b.onclick = () => {
        ui.outfit[id] = o.id;
        saveUi();
        dirtyPlayers.add(id);
        if (id === editing()) dirtyCells = 2;
        renderPane();
      };
      row.append(b);
    }
    side.append(row);
    side.append(refsBox(id));

    const holder = document.createElement("div");
    side.append(holder);
    pane = new Pane({ container: holder });
    const meta = pane.addFolder({ title: "Save" });
    meta.addButton({ title: "Copy JSON (look + outfits)" }).on("click", async () => {
      const json = JSON.stringify({ id, look: looks[id], outfits: outfits[id] }, null, 2);
      try {
        await navigator.clipboard.writeText(json);
        toast("Copied JSON");
      } catch {
        console.log(json);
        toast("Clipboard blocked: JSON printed to console");
      }
    });
    meta.addButton({ title: "Reset to code version" }).on("click", () => {
      if (!confirm(`Reset ${NAMES[id]} to the version in code?`)) return;
      const p = FAMILY.find((x) => x.id === id)!;
      history[id].push(structuredClone(looks[id]));
      assignLook(looks[id], structuredClone(p.look));
      outfits[id] = structuredClone(p.outfits);
      persist();
      reroll();
      dirtyCells = 2;
      dirtyPlayers.add(id);
      renderPane();
    });

    const folders = new Map<string, ReturnType<Pane["addFolder"]>>();
    const titles: Record<string, string> = { root: "Person", head: "Head", eyes: "Eyes", brows: "Brows", nose: "Nose", mouth: "Mouth", hair: "Hair", glasses: "Glasses", beard: "Beard", body: "Body" };
    for (const k of KNOBS) {
      let f = folders.get(k.section);
      if (!f) {
        f = pane.addFolder({ title: titles[k.section] ?? k.section, expanded: ["root", "eyes", "hair"].includes(k.section) });
        folders.set(k.section, f);
      }
      const host = knobHost(looks[id], k);
      const opts =
        k.kind === "num" ? { min: k.min, max: k.max, step: k.step, label: k.label } : k.kind === "pick" ? { options: Object.fromEntries(k.options.map((o) => [o, o])), label: k.label } : { label: k.label };
      f.addBinding(host, k.key, opts).on("change", (ev) => onLookChange(id, ev.last));
    }

    const o = outfitOf(id);
    const of = pane.addFolder({ title: `Outfit: ${o.name}`, expanded: false });
    const changed = (ev: { last: boolean }) => {
      persist();
      if (id === editing()) dirtyCells = Math.max(dirtyCells, ev.last ? 2 : 1);
      if (ev.last) dirtyPlayers.add(id);
    };
    const opt = (xs: string[]) => ({ options: Object.fromEntries(xs.map((x) => [x, x])) });
    of.addBinding(o.top, "kind", { ...opt(["tee", "sweater", "shirt", "dress"]), label: "top" }).on("change", changed);
    of.addBinding(o.top, "color", { label: "top color" }).on("change", changed);
    of.addBinding(o.top, "sleeves", opt(["none", "short", "long"])).on("change", changed);
    of.addBinding(o.top, "collar", opt(["crew", "turtle", "camp", "boat"])).on("change", changed);
    of.addBinding(o.top, "hem", { min: 0.15, max: 0.95, label: "dress hem" }).on("change", changed);
    of.addBinding(o.top, "flare", { min: 0, max: 1, label: "dress flare" }).on("change", changed);
    of.addBinding(o.layer, "kind", { ...opt(["none", "denim", "coat", "cardigan"]), label: "jacket" }).on("change", changed);
    of.addBinding(o.layer, "color", { label: "jacket color" }).on("change", changed);
    of.addBinding(o.layer, "inner", { label: "underneath" }).on("change", changed);
    of.addBinding(o.layer, "length", { min: 0, max: 0.9, label: "coat length" }).on("change", changed);
    of.addBinding(o.bottom, "kind", { ...opt(["none", "shorts", "trousers", "jeans", "wide"]), label: "bottom" }).on("change", changed);
    of.addBinding(o.bottom, "color", { label: "bottom color" }).on("change", changed);
    of.addBinding(o.bottom, "length", { min: 0.2, max: 0.7, label: "shorts length" }).on("change", changed);
    of.addBinding(o.shoes, "kind", { ...opt(["sneakers", "flats", "sandals", "boots", "loafers"]), label: "shoes" }).on("change", changed);
    of.addBinding(o.shoes, "color", { label: "shoe color" }).on("change", changed);
    of.addBinding(o.shoes, "sole", { label: "sole" }).on("change", changed);
    of.addBinding(o, "accent", { label: "hat/scarf/bag" }).on("change", changed);
    const ex = Object.fromEntries(EXTRAS.map((e) => [e, o.extras.includes(e)])) as Record<Extra, boolean>;
    for (const e of EXTRAS) {
      of.addBinding(ex, e).on("change", (ev) => {
        o.extras = EXTRAS.filter((x) => ex[x]);
        changed(ev);
      });
    }
  };

  // Reference photos: kept in this browser only, never in the repo.
  const refs = loadJson<Record<string, string[]>>(REFS_KEY, {});
  const refsBox = (id: Id) => {
    const box = document.createElement("div");
    box.className = "refs";
    const list = refs[id] ?? [];
    const thumbs = document.createElement("div");
    thumbs.className = "thumbs";
    list.forEach((src, i) => {
      const t = document.createElement("div");
      t.className = "thumb";
      const img = document.createElement("img");
      img.src = src;
      img.onclick = () => {
        refView.src = src;
        refView.style.display = "block";
      };
      const x = document.createElement("button");
      x.textContent = "×";
      x.onclick = () => {
        list.splice(i, 1);
        refs[id] = list;
        saveJson(REFS_KEY, refs);
        renderPane();
      };
      t.append(img, x);
      thumbs.append(t);
    });
    const file = document.createElement("input");
    file.type = "file";
    file.accept = "image/*";
    file.multiple = true;
    file.style.display = "none";
    const addFiles = async (files: FileList | File[]) => {
      for (const f of files) {
        if (!f.type.startsWith("image/")) continue;
        const bmp = await createImageBitmap(f);
        const k = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas");
        c.width = Math.round(bmp.width * k);
        c.height = Math.round(bmp.height * k);
        c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
        list.push(c.toDataURL("image/jpeg", 0.82));
      }
      refs[id] = list;
      saveJson(REFS_KEY, refs);
      renderPane();
    };
    file.onchange = () => file.files && addFiles(file.files);
    const add = document.createElement("button");
    add.textContent = list.length ? "+ photo" : "+ Add reference photos (drop here)";
    add.onclick = () => file.click();
    box.ondragover = (e) => (e.preventDefault(), box.classList.add("over"));
    box.ondragleave = () => box.classList.remove("over");
    box.ondrop = (e) => {
      e.preventDefault();
      box.classList.remove("over");
      if (e.dataTransfer?.files) void addFiles(e.dataTransfer.files);
    };
    thumbs.append(add);
    box.append(thumbs, file);
    return box;
  };

  // --- Followers: everyone not controlled walks to a spot behind whoever is ---
  // Beside and a little behind, so they don't stand between the leader and the camera.
  const SLOTS = [
    [-1.0, -0.5],
    [1.0, -0.5],
    [-1.9, -0.9],
  ];
  const stuck = new Map<Player, number>();
  let leaderAir = false;
  const jumpAt = new Map<Player, number>();
  const zero = new THREE.Vector2();
  const mv = new THREE.Vector2();
  const follower = (p: Player, slot: number, leader: Player, dt: number, t: number) => {
    const [sx, sz] = SLOTS[slot % SLOTS.length];
    const fx_ = Math.sin(leader.yaw);
    const fz = Math.cos(leader.yaw);
    const tx = leader.pos.x + fz * sx + fx_ * sz;
    const tz = leader.pos.z - fx_ * sx + fz * sz;
    const dx = tx - p.pos.x;
    const dz = tz - p.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 14 || Math.abs(leader.pos.y - p.pos.y) > 4) {
      p.teleport(tx, physics.groundY(tx, tz, leader.pos.y + 3), tz);
      return;
    }
    const mag = THREE.MathUtils.clamp((d - 0.3) / 1.2, 0, 1);
    p.speedScale = d > 3 ? 1.3 : 1;
    if (mag > 0) mv.set((dx / d) * mag, (-dz / d) * mag);
    else mv.set(0, 0);
    // Stuck behind something for a while: hop next to the leader.
    const s = d > 2.5 && Math.hypot(p.vel.x, p.vel.z) < 0.5 ? (stuck.get(p) ?? 0) + dt : 0;
    stuck.set(p, s);
    if (s > 2) {
      p.teleport(tx, physics.groundY(tx, tz, leader.pos.y + 3), tz);
      stuck.set(p, 0);
    }
    // Jump when the leader jumps, a moment later.
    const at = jumpAt.get(p);
    const jump = at !== undefined && t >= at;
    if (jump) jumpAt.delete(p);
    p.update(dt, mv, jump, jump || p.vel.y > 0, 0, session.world.bounds);
    // Standing around: turn to look at the leader.
    if (mag === 0) p.yaw += wrapAngle(Math.atan2(leader.pos.x - p.pos.x, leader.pos.z - p.pos.z) - p.yaw) * (1 - Math.exp(-2.5 * dt));
  };

  // --- Faces: idle animation and per-cell cameras ---
  const idle = (a: Avatar, eyeY: number[], t: number, ph: number) => {
    a.body.position.y = a.hipY + Math.sin(t * 2.2 + ph) * 0.006;
    a.head.rotation.y = Math.sin(t * 0.5 + ph) * 0.07;
    a.head.rotation.x = Math.sin(t * 1.3 + ph) * 0.02;
    a.armL.rotation.z = 0.1 + Math.sin(t * 2.2 + ph) * 0.01;
    a.armR.rotation.z = -0.1 - Math.sin(t * 2.2 + ph) * 0.01;
    const blink = (t + ph * 2.7) % 4.3 < 0.12 ? 0.1 : 1;
    a.eyes.forEach((e, i) => (e.scale.y = eyeY[i] * blink));
  };
  const tmp = new THREE.Vector3();
  const target = new THREE.Vector3();
  const aimCell = (c: Cell, yaw: number) => {
    const h = c.look.height;
    let dist: number;
    if (ui.framing === "head") {
      c.person.headCenter.getWorldPosition(target);
      target.y -= 0.02;
      dist = 1.0 * c.look.head.size;
    } else if (ui.framing === "bust") {
      c.person.headCenter.getWorldPosition(target);
      target.y -= 0.28;
      dist = 1.75;
    } else {
      c.root.getWorldPosition(target);
      tmp.set(ui.momo ? -0.42 : 0, 0, 0).applyQuaternion(c.root.quaternion);
      target.add(tmp);
      target.y += h * 0.5;
      dist = h * 1.25 + 0.6;
    }
    camera.position.set(target.x + Math.sin(yaw) * dist, target.y + dist * 0.1, target.z + Math.cos(yaw) * dist);
    camera.lookAt(target);
  };

  renderBar();
  setMode(ui.mode);
  reroll();

  // --- Loop ---
  const timer = new THREE.Timer();
  let fpsT = 0;
  let frames = 0;
  const tick = (now: number) => {
    timer.update(now);
    const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 1 / 30);
    const t = timer.getElapsed();
    const presses = input.consume();

    for (const id of dirtyPlayers) rebuildPlayer(id);
    dirtyPlayers.clear();
    if (ui.mode === "faces" && dirtyCells) rebuildCells();

    if (dt > 0) {
      const walk = ui.mode === "walk";
      const leader = session.player;
      if (walk) {
        leader.update(dt, input.move, presses.jump, input.jumpHeld, follow.yaw, session.world.bounds);
        if (!leader.grounded && !leaderAir && leader.vel.y > 3) for (const p of players.values()) if (p !== leader) jumpAt.set(p, t + 0.06 + Math.random() * 0.14);
        leaderAir = !leader.grounded;
        let slot = 0;
        for (const p of players.values()) if (p !== leader) follower(p, slot++, leader, dt, t);
      } else {
        for (const p of players.values()) p.update(dt, zero, false, false, 0, session.world.bounds);
      }
      physics.step(dt);
      for (const p of players.values()) p.animate(dt, t);
      session.update(dt, t);
      if (walk && presses.action) session.press(session.nearest());
      fx.dust.update(dt);
      fx.sparkle.update(dt);
      fx.hearts.update(dt);
    }

    renderer.setClearColor(0x000000);
    renderer.clear();
    renderer.info.reset();
    if (ui.mode === "faces") {
      const faceYaw = Math.atan2(env.sunDir.x, env.sunDir.z) * 0.5;
      const yaw = faceYaw + ui.angle + (ui.spin ? t * 0.5 : 0);
      cells.forEach((c, i) => {
        c.root.rotation.y = faceYaw;
        // Only this cell's pair, so neighbors don't wander into the background.
        cells.forEach((o, j) => (o.root.visible = i === j));
        c.momo.root.visible = ui.framing === "full" && ui.momo;
        idle(c.person, c.eyeY, t, i * 1.7);
        idle(c.momo, c.momoEyeY, t, i * 1.7 + 0.9);
        if (!rects[i]) return;
        aimCell(c, yaw);
        c.root.getWorldPosition(tmp);
        styler.render(look, camera, tmp, rects[i].rect, i);
      });
    } else {
      if (ui.mode === "walk") follow.update(dt, t, session.player.visualPos, session.player.vel, input.look, castCam);
      else controls.update();
      styler.render(look, camera, ui.mode === "walk" ? session.player.visualPos : controls.target, rects[0].rect, 0);
    }
    input.endFrame();

    frames++;
    fpsT += dt;
    if (fpsT > 0.5) {
      const info = renderer.info.render;
      fpsEl.textContent = `${Math.round(frames / fpsT)} fps · ${info.calls} calls · ${Math.round(info.triangles / 1000)}k tris`;
      frames = 0;
      fpsT = 0;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  Object.assign(window, {
    __family: { players, session, ui, looks, outfits, get cells() { return cells; }, get variants() { return variants; }, camera, controls, follow, setMode, select, adopt, undo,
      /** For scripted checks: wear an outfit and rebuild everything that shows it. */
      setOutfit: (id: Id, outfit: string) => {
        ui.outfit[id] = outfit;
        dirtyPlayers.add(id);
        dirtyCells = 2;
      },
      /** Rebuild every model (after editing `looks` or `outfits` from the console). */
      refresh: () => {
        for (const p of FAMILY) dirtyPlayers.add(p.id);
        dirtyCells = 2;
      },
    },
  });
}

void main();
