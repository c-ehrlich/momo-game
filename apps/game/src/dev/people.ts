import * as THREE from "three";
import { Pane } from "tweakpane";
import { wrapAngle } from "../engine/camera";
import type { Sfx } from "../engine/audio";
import { Player } from "../game/player";
import { FAMILY } from "../game/family/specs";
import { MOMO_OUTFITS, outfitName } from "../game/outfits";
import { buildPerson } from "../game/family/person";
import { KNOBS, knobHost } from "../game/family/knobs";
import type { Extra, Outfit, Person, PersonLook } from "../game/family/types";
import type { DevHost } from "./host";
import type { Tab } from "./panel";
import { Faces } from "./faces";
import { button, copyText, el, heading, loadJson, loadUi, row, saveJson, toast } from "./ui";

type Id = Person["id"];
type Who = Id | "momo";
/** off: only whoever she plays. follow: everyone walks after her. stay: everyone is there and stays put. */
type FamilyMode = "off" | "follow" | "stay";

const NAMES: Record<Who, string> = {
  papa: "パパ",
  mama: "ママ",
  omi: "オミ",
  jiji: "じいじ",
  baba: "ばあば",
  tobi: "トビ",
  momo: "もも",
};
const ORDER: Who[] = ["papa", "mama", "omi", "jiji", "baba", "tobi", "momo"];
const EXTRAS: Extra[] = ["pearls", "goldChain", "scarf", "sunHat", "beanie", "cap", "tote"];
// The family workshop's keys, so its edits carry over.
const LOOKS_KEY = "momo.family.looks.v1";
const OUTFITS_KEY = "momo.family.outfits.v1";
const REFS_KEY = "momo.family.refs.v1";
const UI_KEY = "momo.dev.people.v1";
/** Beside and a little behind the leader, so followers don't stand between her and the camera. */
const SLOTS = [
  [-1.0, -0.5],
  [1.0, -0.5],
  [-1.9, -0.9],
  [1.9, -0.9],
  [0, -1.4],
];

/** Saved values over code defaults, so fields added later get their defaults. */
function fill<T>(def: T, saved: unknown): T {
  if (saved === undefined || saved === null) return structuredClone(def);
  if (typeof def !== "object" || def === null || Array.isArray(def))
    return (typeof saved === typeof def ? saved : def) as T;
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

/**
 * People: play as Papa, Mama, Omi, Jiji or Baba in the real world, dress Momo, bring the family along, and edit them live
 * (every knob, outfits, reference photos, face variations). Edits save in this browser; "Copy JSON"
 * exports a person to paste into `game/family/specs.ts`.
 */
export function peopleTab(host: DevHost): Tab {
  const ui = loadUi(UI_KEY, {
    playAs: "momo" as Who,
    edit: "papa" as Id,
    family: "off" as FamilyMode,
    outfit: { papa: "everyday", mama: "knit", omi: "navy", jiji: "field", baba: "burgundy", tobi: "winter" } as Record<
      Id,
      string
    >,
  });
  ui.outfit = {
    ...{ papa: "everyday", mama: "knit", omi: "navy", jiji: "field", baba: "burgundy", tobi: "winter" },
    ...ui.outfit,
  };
  const saveUi = () => saveJson(UI_KEY, ui);

  // --- Data: looks and outfits from code, with this browser's edits on top ---
  const savedLooks = loadJson<Record<string, unknown>>(LOOKS_KEY, {});
  const savedOutfits = loadJson<Record<string, unknown[]>>(OUTFITS_KEY, {});
  const looks = {} as Record<Id, PersonLook>;
  const outfits = {} as Record<Id, Outfit[]>;
  for (const p of FAMILY) {
    looks[p.id] = fill(p.look, savedLooks[p.id]);
    outfits[p.id] = p.outfits.map((o) =>
      fill(
        o,
        savedOutfits[p.id]?.find((s) => (s as Outfit).id === o.id),
      ),
    );
  }
  const history: Record<Id, PersonLook[]> = { papa: [], mama: [], omi: [], jiji: [], baba: [], tobi: [] };
  let saveTimer = 0;
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveJson(LOOKS_KEY, looks);
      saveJson(OUTFITS_KEY, outfits);
    }, 300);
  };
  const outfitOf = (id: Id) => outfits[id].find((o) => o.id === ui.outfit[id]) ?? outfits[id][0];

  // --- Characters in the world. Momo is the session's own player; the others are added next to her. ---
  const silent = new Proxy({}, { get: () => () => {} }) as unknown as Sfx;
  let momo = host.session.player;
  const players = new Map<Id, Player>();
  const dirtyPlayers = new Set<Id>();
  const all = () => [momo, ...players.values()];
  const playerOf = (who: Who) => (who === "momo" ? momo : players.get(who));

  const makePlayer = (id: Id, at: THREE.Vector3, yaw: number) => {
    const s = host.session;
    const p = new Player(
      s.physics,
      s.root,
      buildPerson(looks[id], outfitOf(id)),
      at,
      host.fx,
      silent,
      s.world.surfaceAt,
      s.world.conveyor,
    );
    p.yaw = yaw;
    return p;
  };
  /** Put the controls on someone: swap sounds, frame the camera for their height. */
  const takeControl = (p: Player) => {
    const s = host.session;
    if (s.player === p) return;
    s.player.sfx = silent;
    s.control(p);
    p.sfx = host.sfx;
    host.cam.setSubject(p.avatar.height);
  };
  /** Spawn or remove family members to match the settings, and hand the controls to `playAs`. */
  const sync = () => {
    const s = host.session;
    const lead = s.player;
    FAMILY.forEach((f, i) => {
      const want = ui.family !== "off" || ui.playAs === f.id;
      const have = players.get(f.id);
      if (want && !have) {
        const [sx, sz] = SLOTS[i % SLOTS.length];
        const fx = Math.sin(lead.yaw);
        const fz = Math.cos(lead.yaw);
        const x = lead.pos.x + fz * sx + fx * sz;
        const z = lead.pos.z - fx * sx + fz * sz;
        players.set(f.id, makePlayer(f.id, new THREE.Vector3(x, s.physics.groundY(x, z, lead.pos.y + 2), z), lead.yaw));
      } else if (!want && have) {
        if (s.player === have) takeControl(momo);
        have.dispose();
        players.delete(f.id);
      }
    });
    const target = playerOf(ui.playAs) ?? momo;
    if (target !== s.player) {
      // Switching to someone standing far away: bring them over, so the camera doesn't jump.
      if (target.pos.distanceTo(s.player.pos) > 6)
        target.teleport(s.player.pos.x + 0.8, s.player.pos.y, s.player.pos.z);
      takeControl(target);
      host.cam.yaw = target.yaw + Math.PI;
    }
  };
  const rebuildPlayer = (id: Id) => {
    const old = players.get(id);
    if (!old) return;
    const p = makePlayer(id, old.pos.clone(), old.yaw);
    const s = host.session;
    if (s.player === old) {
      s.control(p);
      p.sfx = host.sfx;
      host.cam.setSubject(p.avatar.height);
    }
    old.dispose();
    players.set(id, p);
  };
  /** Everyone in a row, facing the camera, to compare heights. They stay put afterwards. */
  const lineUp = () => {
    ui.family = "stay";
    saveUi();
    sync();
    const s = host.session;
    const lead = s.player;
    const yaw = host.cam.yaw;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const row = ORDER.map(playerOf).filter((p): p is Player => !!p);
    row.forEach((p, i) => {
      const off = (i - (row.length - 1) / 2) * 0.95;
      const x = lead.pos.x - rx * off;
      const z = lead.pos.z - rz * off;
      p.teleport(x, s.physics.groundY(x, z, lead.pos.y + 2), z);
      p.yaw = yaw;
    });
    render();
  };

  // --- Followers: walk to a slot beside whoever she plays ---
  const stuck = new Map<Player, number>();
  const jumpAt = new Map<Player, number>();
  let leaderAir = false;
  const zero = new THREE.Vector2();
  const mv = new THREE.Vector2();
  const follow = (p: Player, slot: number, leader: Player, dt: number, t: number) => {
    const physics = host.session.physics;
    const bounds = host.session.world.bounds;
    const [sx, sz] = SLOTS[slot % SLOTS.length];
    const fx = Math.sin(leader.yaw);
    const fz = Math.cos(leader.yaw);
    const tx = leader.pos.x + fz * sx + fx * sz;
    const tz = leader.pos.z - fx * sx + fz * sz;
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
    p.update(dt, mv, jump, jump || p.vel.y > 0, 0, bounds);
    // Standing around: turn to look at the leader.
    if (mag === 0)
      p.yaw +=
        wrapAngle(Math.atan2(leader.pos.x - p.pos.x, leader.pos.z - p.pos.z) - p.yaw) * (1 - Math.exp(-2.5 * dt));
  };

  // --- Faces ---
  const faces = new Faces(host, {
    name: () => NAMES[ui.edit],
    id: () => ui.edit,
    look: () => looks[ui.edit],
    outfit: () => outfitOf(ui.edit),
    pick: (l) => {
      const id = ui.edit;
      history[id].push(structuredClone(looks[id]));
      if (history[id].length > 60) history[id].shift();
      assignLook(looks[id], l);
      persist();
      dirtyPlayers.add(id);
      faces.newSeed();
      pane?.refresh();
    },
    undo: () => undo(),
    hide: () => all().map((p) => p.avatar.root),
  });
  const undo = () => {
    const id = ui.edit;
    const prev = history[id].pop();
    if (!prev) return toast("Nothing to undo");
    assignLook(looks[id], prev);
    persist();
    dirtyPlayers.add(id);
    faces.reroll();
    pane?.refresh();
  };

  // --- Panel ---
  const root = el("div");
  const controls = el("div");
  const refsHolder = el("div");
  const paneHolder = el("div", "dev-pane");
  root.append(controls, faces.el, refsHolder, paneHolder);
  const refView = el("img", "dev-refview");
  refView.title = "Tap to hide";
  refView.onclick = () => refView.remove();

  const render = () => {
    controls.replaceChildren(
      heading("Play as"),
      row(
        ...(["momo", "papa", "mama", "omi", "jiji", "baba", "tobi"] as Who[]).map((w) =>
          button(NAMES[w], ui.playAs === w, () => setPlayAs(w)),
        ),
      ),
      heading("Momo wears"),
      row(
        ...MOMO_OUTFITS.map((o) =>
          button(outfitName(o), host.session.outfit.id === o.id, () => {
            host.wear(o.id);
            render();
          }),
        ),
      ),
      heading("Family"),
      row(
        button("Off", ui.family === "off", () => setFamily("off"), "Only whoever she plays"),
        button("Follow", ui.family === "follow", () => setFamily("follow"), "Everyone walks after her"),
        button("Stay", ui.family === "stay", () => setFamily("stay"), "Everyone is here and stays put"),
        button("Line up here", false, lineUp, "Everyone in a row facing the camera, to compare heights"),
      ),
      heading("Edit"),
      row(...FAMILY.map((f) => button(NAMES[f.id], ui.edit === f.id, () => setEdit(f.id)))),
      row(
        ...outfits[ui.edit].map((o) =>
          button(o.name, o.id === outfitOf(ui.edit).id, () => {
            ui.outfit[ui.edit] = o.id;
            saveUi();
            dirtyPlayers.add(ui.edit);
            faces.invalidate(true);
            render();
            renderPane();
          }),
        ),
      ),
    );
    faces.renderControls();
  };

  const setPlayAs = (w: Who) => {
    ui.playAs = w;
    if (w !== "momo") ui.edit = w;
    saveUi();
    sync();
    faces.reroll();
    render();
    renderPane();
  };
  const setFamily = (m: FamilyMode) => {
    ui.family = m;
    saveUi();
    sync();
    render();
  };
  const setEdit = (id: Id) => {
    if (ui.edit === id) return;
    ui.edit = id;
    saveUi();
    faces.reroll();
    render();
    renderPane();
  };

  // Reference photos: kept in this browser only, never in the repo.
  const refs = loadJson<Record<string, string[]>>(REFS_KEY, {});
  const renderRefs = () => {
    const id = ui.edit;
    const box = el("div", "dev-refs");
    const list = refs[id] ?? [];
    const thumbs = el("div", "thumbs");
    list.forEach((src, i) => {
      const t = el("div", "thumb");
      const img = el("img");
      img.src = src;
      img.onclick = () => {
        refView.src = src;
        host.hudRoot.append(refView);
      };
      const x = button("×", false, () => {
        list.splice(i, 1);
        refs[id] = list;
        saveJson(REFS_KEY, refs);
        renderRefs();
      });
      t.append(img, x);
      thumbs.append(t);
    });
    const file = el("input");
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
      renderRefs();
    };
    file.onchange = () => file.files && void addFiles(file.files);
    thumbs.append(button(list.length ? "+ photo" : "+ Reference photos (or drop here)", false, () => file.click()));
    box.ondragover = (e) => (e.preventDefault(), box.classList.add("over"));
    box.ondragleave = () => box.classList.remove("over");
    box.ondrop = (e) => {
      e.preventDefault();
      box.classList.remove("over");
      if (e.dataTransfer?.files) void addFiles(e.dataTransfer.files);
    };
    box.append(thumbs, file);
    refsHolder.replaceChildren(heading("Reference photos"), box);
  };

  // The knob editor (Tweakpane).
  let pane: Pane | null = null;
  const onLook = (id: Id) => (ev: { last: boolean }) => {
    persist();
    if (id === ui.edit) faces.invalidate(ev.last);
    if (ev.last) dirtyPlayers.add(id);
  };
  const renderPane = () => {
    pane?.dispose();
    paneHolder.replaceChildren();
    renderRefs();
    const id = ui.edit;
    pane = new Pane({ container: paneHolder, title: NAMES[id] });
    const meta = pane.addFolder({ title: "Save" });
    meta
      .addButton({ title: "Copy JSON (look + outfits)" })
      .on("click", () => void copyText(JSON.stringify({ id, look: looks[id], outfits: outfits[id] }, null, 2), "JSON"));
    meta.addButton({ title: "Reset to code version" }).on("click", () => {
      if (!confirm(`Reset ${NAMES[id]} to the version in code?`)) return;
      const p = FAMILY.find((x) => x.id === id)!;
      history[id].push(structuredClone(looks[id]));
      assignLook(looks[id], structuredClone(p.look));
      outfits[id] = structuredClone(p.outfits);
      persist();
      dirtyPlayers.add(id);
      faces.reroll();
      render();
      renderPane();
    });

    const folders = new Map<string, ReturnType<Pane["addFolder"]>>();
    const titles: Record<string, string> = {
      root: "Person",
      head: "Head",
      eyes: "Eyes",
      brows: "Brows",
      nose: "Nose",
      mouth: "Mouth",
      hair: "Hair",
      glasses: "Glasses",
      beard: "Beard",
      body: "Body",
    };
    for (const k of KNOBS) {
      let f = folders.get(k.section);
      if (!f) {
        f = pane.addFolder({
          title: titles[k.section] ?? k.section,
          expanded: ["root", "eyes", "hair"].includes(k.section),
        });
        folders.set(k.section, f);
      }
      const opts =
        k.kind === "num"
          ? { min: k.min, max: k.max, step: k.step, label: k.label }
          : k.kind === "pick"
            ? { options: Object.fromEntries(k.options.map((o) => [o, o])), label: k.label }
            : { label: k.label };
      f.addBinding(knobHost(looks[id], k), k.key, opts).on("change", onLook(id));
    }

    const o = outfitOf(id);
    const of = pane.addFolder({ title: `Outfit: ${o.name}`, expanded: false });
    const changed = onLook(id);
    const opt = (xs: string[]) => ({ options: Object.fromEntries(xs.map((x) => [x, x])) });
    of.addBinding(o.top, "kind", { ...opt(["tee", "sweater", "shirt", "dress", "yukata"]), label: "top" }).on(
      "change",
      changed,
    );
    of.addBinding(o.top, "color", { label: "top color" }).on("change", changed);
    of.addBinding(o.top, "sleeves", opt(["none", "short", "long"])).on("change", changed);
    of.addBinding(o.top, "collar", opt(["crew", "turtle", "camp", "boat"])).on("change", changed);
    of.addBinding(o.top, "hem", { min: 0.15, max: 0.95, label: "dress hem" }).on("change", changed);
    of.addBinding(o.top, "flare", { min: 0, max: 1, label: "dress flare" }).on("change", changed);
    of.addBinding(o.layer, "kind", { ...opt(["none", "denim", "coat", "cardigan"]), label: "jacket" }).on(
      "change",
      changed,
    );
    of.addBinding(o.layer, "color", { label: "jacket color" }).on("change", changed);
    of.addBinding(o.layer, "inner", { label: "underneath" }).on("change", changed);
    of.addBinding(o.layer, "length", { min: 0, max: 0.9, label: "coat length" }).on("change", changed);
    of.addBinding(o.bottom, "kind", { ...opt(["none", "shorts", "trousers", "jeans", "wide"]), label: "bottom" }).on(
      "change",
      changed,
    );
    of.addBinding(o.bottom, "color", { label: "bottom color" }).on("change", changed);
    of.addBinding(o.bottom, "length", { min: 0.2, max: 0.7, label: "shorts length" }).on("change", changed);
    of.addBinding(o.shoes, "kind", { ...opt(["sneakers", "flats", "sandals", "boots", "loafers"]), label: "shoes" }).on(
      "change",
      changed,
    );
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

  // Restore who she plays and the family once the panel loads.
  sync();
  let builtPane = false;

  Object.assign(window, {
    __people: {
      ui,
      looks,
      outfits,
      players,
      faces,
      setPlayAs,
      setFamily,
      setEdit,
      lineUp,
      get momo() {
        return momo;
      },
    },
  });

  return {
    id: "people",
    title: "People",
    el: root,
    shown: () => {
      render();
      if (!builtPane) {
        builtPane = true;
        renderPane();
      }
    },
    ownsCamera: () => faces.ownsCamera,
    camera: () => {}, // the split views aim their own cameras while rendering
    beforePhysics: (dt, t) => {
      for (const id of dirtyPlayers) rebuildPlayer(id);
      dirtyPlayers.clear();
      faces.beforePhysics();
      const leader = host.session.player;
      if (ui.family === "follow") {
        if (!leader.grounded && !leaderAir && leader.vel.y > 3)
          for (const p of all()) if (p !== leader) jumpAt.set(p, t + 0.06 + Math.random() * 0.14);
        leaderAir = !leader.grounded;
      }
      let slot = 0;
      for (const p of all()) {
        if (p === leader) continue;
        if (ui.family === "follow") follow(p, slot++, leader, dt, t);
        else p.update(dt, zero, false, false, 0, host.session.world.bounds);
      }
    },
    afterPhysics: (dt, t) => {
      const leader = host.session.player;
      for (const p of all()) if (p !== leader) p.animate(dt, t);
      faces.afterPhysics(t);
    },
    render: (look) => faces.render(look, performance.now() / 1000),
    entered: () => {
      // The old world took everyone with it.
      momo = host.session.player;
      players.clear();
      stuck.clear();
      jumpAt.clear();
      faces.entered();
      sync();
    },
  };
}
