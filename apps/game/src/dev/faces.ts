import * as THREE from "three";
import { disposeTree } from "../engine/kit";
import { buildPerson, type PersonModel } from "../game/family/person";
import { applyPatch, vary, type KnobGroup, type Variation } from "../game/family/knobs";
import type { Outfit, PersonLook } from "../game/family/types";
import type { Look } from "../style/look";
import type { Rect } from "../style/render";
import type { DevHost } from "./host";
import { button, el, heading, hint, loadUi, row, saveJson, typing } from "./ui";

export type FacesMode = "off" | "split" | "lineup";
type Framing = "head" | "bust" | "full";

const UI_KEY = "momo.dev.faces.v1";
const GRIDS: Record<number, [number, number]> = { 4: [2, 2], 6: [3, 2], 9: [3, 3] };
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
/** Split views render to their own targets, after the style comparison's (0–3). */
const VIEW_BASE = 10;

export interface FacesSource {
  /** Who is being edited, for labels and seeds. */
  name(): string;
  id(): string;
  look(): PersonLook;
  outfit(): Outfit;
  /** A variation was picked: make it the current look. */
  pick(look: PersonLook): void;
  undo(): void;
  /** Characters to hide while the split views render (they'd stand in front of the camera). */
  hide(): THREE.Object3D[];
}

type Cell = { root: THREE.Group; person: PersonModel; eyeY: number[]; look: PersonLook; label: string };

/**
 * Face variations of one family member, standing in the real world in front of whoever she plays.
 * The first one is the current look; the others each nudge a few knobs. Two ways to see them:
 * - split: the game view becomes a grid of close-ups, one camera per variation (all standing on the
 *   same spot, shown one at a time, so the background and light match);
 * - lineup: they stand in an arc facing her; walk up to them. Numbered badges float over them.
 * Tap one (a view, or the person) to make it the current look.
 */
export class Faces {
  readonly ui = loadUi(UI_KEY, {
    mode: "off" as FacesMode,
    grid: 6,
    framing: "head" as Framing,
    angle: 0,
    spin: false,
    strength: 1,
    groups: ["face", "hair", "extras"] as KnobGroup[],
    seed: 1,
  });
  readonly el = el("div");
  private cells: Cell[] = [];
  private variants: Variation[] = [];
  /** 0 = up to date, 1 = rebuild the current look only, 2 = rebuild everything. */
  private dirty = 2;
  /** Where she stood (and which way she faced) when the faces came out. */
  private anchor: { pos: THREE.Vector3; yaw: number } | null = null;
  private overlay = el("div", "dev-cells");
  private overlayKey = "";
  private badges: HTMLElement[] = [];
  private rects: Rect[] = [];
  private tmp = new THREE.Vector3();
  private target = new THREE.Vector3();
  private ray = new THREE.Raycaster();

  constructor(
    private host: DevHost,
    private src: FacesSource,
  ) {
    if (!this.ui.grid || !GRIDS[this.ui.grid]) this.ui.grid = 6;
    this.reroll();
    // Tap a view or a person to pick it. A drag (to look around) isn't a tap.
    let down: { x: number; y: number } | null = null;
    host.canvas.addEventListener("pointerdown", (e) => (down = { x: e.clientX, y: e.clientY }));
    host.canvas.addEventListener("pointerup", (e) => {
      if (this.ui.mode === "off" || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      const i = this.cellAt(e.clientX, e.clientY);
      if (i > 0) this.src.pick(this.cells[i].look);
    });
    window.addEventListener("keydown", (e) => {
      if (this.ui.mode === "off" || typing(e)) return;
      if (e.key === "r") this.newSeed();
      if (e.key === "z") this.src.undo();
    });
  }

  get mode() {
    return this.ui.mode;
  }

  /** True while the split views drive the camera. */
  get ownsCamera() {
    return this.ui.mode === "split";
  }

  private save() {
    saveJson(UI_KEY, this.ui);
  }

  setMode(mode: FacesMode) {
    if (mode !== "off" && (this.ui.mode === "off" || !this.anchor)) this.placeHere();
    this.ui.mode = mode;
    this.save();
    this.dirty = 2;
    if (mode === "off") this.clear();
    this.renderControls();
  }

  /** New variations of the current look (after a pick, an undo or another person). */
  reroll() {
    const groups = new Set(this.ui.groups);
    const id = this.src.id();
    this.variants = [];
    for (let i = 1; i < this.ui.grid; i++)
      this.variants.push(vary(this.src.look(), groups, this.ui.strength, this.ui.seed * 977 + i * 31 + id.length));
    this.dirty = 2;
    this.renderControls();
  }

  newSeed() {
    this.ui.seed++;
    this.save();
    this.reroll();
  }

  /** The current look changed: `all` rebuilds the variations too. */
  invalidate(all: boolean) {
    this.dirty = Math.max(this.dirty, all ? 2 : 1);
  }

  /** Bring the faces to where she stands now. */
  placeHere() {
    const p = this.host.session.player;
    this.anchor = { pos: p.pos.clone(), yaw: p.yaw };
    this.dirty = 2;
  }

  /** A new world: the old models went with it. */
  entered() {
    this.cells = [];
    this.anchor = null;
    if (this.ui.mode !== "off") this.placeHere();
  }

  private clear() {
    for (const c of this.cells) {
      c.root.removeFromParent();
      disposeTree(c.root);
    }
    this.cells = [];
    this.overlay.remove();
    this.overlayKey = "";
  }

  private ground(x: number, z: number) {
    return this.host.session.physics.groundY(x, z, (this.anchor?.pos.y ?? 0) + 2);
  }

  /** Where variation `i` of `n` stands, and which way it faces. */
  private spot(i: number, n: number): [number, number, number] {
    const a = this.anchor!;
    if (this.ui.mode === "split") {
      // Everyone on one spot in front of her; only one is visible per view.
      const x = a.pos.x + Math.sin(a.yaw) * 1.8;
      const z = a.pos.z + Math.cos(a.yaw) * 1.8;
      return [x, z, a.yaw + Math.PI];
    }
    // Left to right as she sees them: the current look (★) first.
    const r = 3.2 + Math.max(0, n - 6) * 0.35;
    const ang = a.yaw - (i - (n - 1) / 2) * (0.95 / r);
    const x = a.pos.x + Math.sin(ang) * r;
    const z = a.pos.z + Math.cos(ang) * r;
    return [x, z, Math.atan2(a.pos.x - x, a.pos.z - z)];
  }

  private build(i: number): Cell {
    const look = i === 0 ? this.src.look() : applyPatch(this.src.look(), this.variants[i - 1]?.patch ?? []);
    const label = i === 0 ? `★ ${this.src.name()} now` : (this.variants[i - 1]?.changes.join(" · ") ?? "");
    const root = new THREE.Group();
    const [x, z, yaw] = this.spot(i, this.ui.grid);
    root.position.set(x, this.ground(x, z), z);
    root.rotation.y = yaw;
    const person = buildPerson(look, this.src.outfit());
    root.add(person.root);
    this.host.session.root.add(root);
    return { root, person, eyeY: person.eyes.map((e) => e.scale.y), look, label };
  }

  private rebuild() {
    if (!this.anchor) this.placeHere();
    if (this.dirty === 2 || this.cells.length !== this.ui.grid) {
      this.clear();
      for (let i = 0; i < this.ui.grid; i++) this.cells.push(this.build(i));
    } else if (this.cells[0]) {
      const old = this.cells[0];
      old.root.removeFromParent();
      disposeTree(old.root);
      this.cells[0] = this.build(0);
      this.overlayKey = "";
    }
    this.dirty = 0;
  }

  beforePhysics() {
    if (this.ui.mode !== "off" && this.dirty) this.rebuild();
  }

  /** A little breathing and blinking, so they read as people. */
  afterPhysics(t: number) {
    this.cells.forEach((c, i) => {
      const a = c.person;
      const ph = i * 1.7;
      a.body.position.y = a.hipY + Math.sin(t * 2.2 + ph) * 0.006;
      a.head.rotation.y = Math.sin(t * 0.5 + ph) * 0.07;
      a.head.rotation.x = Math.sin(t * 1.3 + ph) * 0.02;
      a.armL.rotation.z = 0.1 + Math.sin(t * 2.2 + ph) * 0.01;
      a.armR.rotation.z = -0.1 - Math.sin(t * 2.2 + ph) * 0.01;
      const blink = (t + ph * 2.7) % 4.3 < 0.12 ? 0.1 : 1;
      a.eyes.forEach((e, k) => (e.scale.y = c.eyeY[k] * blink));
    });
  }

  private aim(c: Cell, yaw: number) {
    const { camera } = this.host;
    let dist: number;
    if (this.ui.framing === "head") {
      c.person.headCenter.getWorldPosition(this.target);
      this.target.y -= 0.02;
      dist = 1.0 * c.look.head.size;
    } else if (this.ui.framing === "bust") {
      c.person.headCenter.getWorldPosition(this.target);
      this.target.y -= 0.28;
      dist = 1.75;
    } else {
      c.root.getWorldPosition(this.target);
      this.target.y += c.look.height * 0.5;
      dist = c.look.height * 1.25 + 0.6;
    }
    camera.position.set(
      this.target.x + Math.sin(yaw) * dist,
      this.target.y + dist * 0.1,
      this.target.z + Math.cos(yaw) * dist,
    );
    camera.lookAt(this.target);
  }

  /** Split: one view per variation. Line-up: just move the badges. Returns true if it drew the frame. */
  render(look: Look, t: number): boolean {
    if (this.ui.mode === "off" || !this.cells.length) return false;
    const { canvas, camera, styler } = this.host;
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;

    if (this.ui.mode === "lineup") {
      this.syncOverlay(cw, ch);
      camera.updateMatrixWorld();
      this.cells.forEach((c, i) => {
        const b = this.badges[i];
        c.person.headCenter.getWorldPosition(this.tmp);
        this.tmp.y += 0.36;
        this.tmp.project(camera);
        const x = (this.tmp.x * 0.5 + 0.5) * cw;
        const y = (-this.tmp.y * 0.5 + 0.5) * ch;
        const visible = this.tmp.z < 1 && x > 0 && x < cw && y > 0 && y < ch;
        b.style.display = visible ? "" : "none";
        b.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      });
      return false;
    }

    const [cols, rows] = GRIDS[this.ui.grid];
    const w = Math.floor(cw / cols);
    const h = Math.floor(ch / rows);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const hidden = this.src.hide().filter((o) => o.visible);
    for (const o of hidden) o.visible = false;
    this.rects = [];
    this.cells.forEach((c, i) => {
      const rect = { x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h };
      this.rects.push(rect);
      this.cells.forEach((o, j) => (o.root.visible = i === j));
      this.aim(c, c.root.rotation.y + this.ui.angle + (this.ui.spin ? t * 0.5 : 0));
      c.root.getWorldPosition(this.tmp);
      styler.render(look, camera, this.tmp, rect, VIEW_BASE + i);
    });
    for (const c of this.cells) c.root.visible = true;
    for (const o of hidden) o.visible = true;
    this.syncOverlay(cw, ch);
    return true;
  }

  /** Labels on the split views, or the number badges of the line-up. */
  private syncOverlay(cw: number, ch: number) {
    const key = `${this.ui.mode}|${cw}x${ch}|${this.cells.map((c) => c.label).join("|")}`;
    if (key !== this.overlayKey) {
      this.overlayKey = key;
      if (this.ui.mode === "split") {
        this.badges = [];
        this.overlay.replaceChildren(
          ...this.rects.map((r, i) => {
            const cell = el("div", i === 0 ? "dev-cell current" : "dev-cell pick");
            Object.assign(cell.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
            cell.append(el("span", "dev-label", this.cells[i]?.label ?? ""));
            return cell;
          }),
        );
      } else {
        this.badges = this.cells.map((_, i) =>
          el("div", i === 0 ? "dev-badge current" : "dev-badge", i === 0 ? "★" : String(i)),
        );
        this.overlay.replaceChildren(...this.badges);
      }
    }
    if (!this.overlay.isConnected) this.host.hudRoot.append(this.overlay);
  }

  /** Which variation is under this point (client coordinates), or -1. */
  private cellAt(clientX: number, clientY: number) {
    const r = this.host.canvas.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    if (this.ui.mode === "split")
      return this.rects.findIndex((c) => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h);
    this.ray.setFromCamera(new THREE.Vector2((x / r.width) * 2 - 1, -(y / r.height) * 2 + 1), this.host.camera);
    const hit = this.ray.intersectObjects(
      this.cells.map((c) => c.root),
      true,
    )[0];
    if (!hit) return -1;
    return this.cells.findIndex((c) => {
      let o: THREE.Object3D | null = hit.object;
      while (o && o !== c.root) o = o.parent;
      return o === c.root;
    });
  }

  /** The panel controls for faces. */
  renderControls() {
    const ui = this.ui;
    const set =
      (fn: () => void, reroll = true) =>
      () => {
        fn();
        this.save();
        if (reroll) this.reroll();
        else this.renderControls();
      };
    this.el.replaceChildren(
      heading(`Faces · ${this.src.name()}`),
      row(
        button("Off", ui.mode === "off", () => this.setMode("off")),
        button(
          "Split view",
          ui.mode === "split",
          () => this.setMode("split"),
          "The game view becomes a grid of close-ups",
        ),
        button(
          "Line up",
          ui.mode === "lineup",
          () => this.setMode("lineup"),
          "They stand in front of her in the world",
        ),
      ),
    );
    if (ui.mode === "off") return;
    this.el.append(
      row(
        button("🎲 New", false, () => this.newSeed(), "New variations (R)"),
        button("↶ Undo", false, () => this.src.undo(), "Back to the look before the last pick (Z)"),
        button("⤓ Bring here", false, () => this.placeHere(), "Move them in front of her again"),
      ),
      row(
        ...STRENGTHS.map(([name, v]) =>
          button(
            name,
            ui.strength === v,
            set(() => (ui.strength = v)),
            "How big the changes are",
          ),
        ),
      ),
      row(
        ...GROUP_NAMES.map(([g, name]) =>
          button(
            name,
            ui.groups.includes(g),
            set(() => {
              ui.groups = ui.groups.includes(g) ? ui.groups.filter((x) => x !== g) : [...ui.groups, g];
              if (!ui.groups.length) ui.groups = [g];
            }),
            "Which parts the variations may change",
          ),
        ),
      ),
      row(
        ...[4, 6, 9].map((n) =>
          button(
            `${n}`,
            ui.grid === n,
            set(() => (ui.grid = n)),
            "How many",
          ),
        ),
      ),
    );
    if (ui.mode === "split") {
      this.el.append(
        row(
          ...(["head", "bust", "full"] as Framing[]).map((f) =>
            button(
              f[0].toUpperCase() + f.slice(1),
              ui.framing === f,
              set(() => (ui.framing = f), false),
            ),
          ),
          ...ANGLES.map(([name, a]) =>
            button(
              name,
              ui.angle === a,
              set(() => (ui.angle = a), false),
            ),
          ),
          button(
            "↻ Spin",
            ui.spin,
            set(() => (ui.spin = !ui.spin), false),
            "Turn slowly",
          ),
        ),
        hint("Tap a view to make it the current look."),
      );
    } else {
      this.el.append(hint("Tap a person to make it the current look. Walk up close to compare faces."));
      const list = el("div", "dev-list");
      this.variants.forEach((v, i) => {
        const line = el("div", "dev-list-row");
        line.append(el("b", "", String(i + 1)), el("span", "", v.changes.join(" · ")));
        list.append(line);
      });
      this.el.append(list);
    }
  }
}
