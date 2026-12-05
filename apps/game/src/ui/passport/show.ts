import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { geo, mat } from "../../engine/kit";
import { Particles } from "../../engine/particles";
import type { Sfx } from "../../engine/audio";
import type { Outfit } from "../../game/family/types";
import { Book, W, H } from "./book";
import { drawCover, drawIdPage, drawInsideCover, drawStampOn, drawStampPage, renderPortrait, SLOT } from "./pages";
import { stampArt, stampInk, stampPlacement, type StampDef } from "./stamps";

export type { StampDef } from "./stamps";
import { t } from "../../i18n";

export interface PassportShowOpts {
  renderer: THREE.WebGLRenderer;
  sfx: Sfx;
  /** The HUD root: the banner and the tap catcher go here. */
  hudRoot: HTMLElement;
  /** Her stamps in the order she got them, including the new one. */
  stamps: StampDef[];
  /** How many stamps there are to collect (each gets a page). */
  slots: number;
  /** Which of `stamps` is the new one; null = she opened it to look (from the counter) and pages through it herself. */
  newIndex: number | null;
  /** What she is wearing: her ID photo shows it. */
  outfit: Outfit;
  /** Where the passport flies at the end (the stamp counter). */
  target: () => HTMLElement | null;
}

/**
 * The passport moment, played over the game when she gets a stamp: the passport flies in, opens on
 * her ID page, turns past the stamps she already has (each one twinkles a note), and a big rubber
 * stamp winds up and slams the new one onto the next free page. Confetti, a banner, then it closes
 * and flies into the stamp counter. Tapping speeds it up; after the stamp, a tap closes it.
 *
 * Opened from the stamp counter (`newIndex` null), it flies out of the counter and opens, and she
 * turns the pages herself: tap the right or left half, swipe, the ◀ ▶ buttons or the arrow keys.
 * ✕ (or Escape) closes it back into the counter.
 *
 * It's drawn with the game's renderer after the game's frame (`update` + `render` every frame), in
 * its own scene, so the world keeps living behind it. Everything it makes is freed by `dispose`.
 */
export class PassportShow {
  /** Resolves when the passport has flown away. */
  readonly done: Promise<void>;
  private resolveDone!: () => void;

  private scene = new THREE.Scene();
  /** Drawn first, on its own: in the main scene it would be sorted after the (opaque) book. */
  private backdropScene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  private book: Book;
  private textures: THREE.Texture[] = [];
  private owned: (THREE.Material | THREE.BufferGeometry)[] = [];
  private pageCanvases: HTMLCanvasElement[] = [];
  private envRT: THREE.WebGLRenderTarget;
  private glint = new THREE.DirectionalLight("#fff6e0", 2.2);

  private backdrop: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private stars: Particles;
  private confetti: Particles;
  private tool = new THREE.Group();
  private toolBody = new THREE.Group();
  private decal: THREE.Mesh | null = null;
  private wave: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | null = null;

  private banner: HTMLElement | null = null;
  private veil: HTMLElement;
  /** Browsing: ◀ ▶ ✕ buttons, which sheets are turned, and sheets mid-turn. */
  private controls: HTMLElement | null = null;
  private prevBtn: HTMLElement | null = null;
  private nextBtn: HTMLElement | null = null;
  private spread = 0;
  private maxSpread = 0;
  private turning = new Map<number, { from: number; to: number; t: number; dur: number }>();
  private interactive = false;
  private closeRequested: (() => void) | null = null;
  private onKey: ((e: KeyboardEvent) => void) | null = null;

  /** The book's pose, before idle float, squash and shake are added. */
  private pose = { x: 0, y: -2.6, z: 0, rx: -0.9, ry: 0, rz: 0.9, s: 0.4 };
  private backdropAlpha = 0;
  private rays = 0;
  private flash = 0;
  private shake = 0;
  private squashT = 9;
  /** A little shake when she tries to turn past either end. */
  private nudge = 0;
  private decalT = 9;
  private waveT = 9;

  private jobs: { t: number; dur: number; fn: (k: number) => void; done: () => void; skippable: boolean }[] = [];
  private speed = 1;
  private celebrating = false;
  private time = 0;
  private alive = true;

  /** The new stamp and its page (-1 when browsing). */
  private newPage: number;
  private newStamp: StampDef | null;

  constructor(private o: PassportShowOpts) {
    this.done = new Promise((r) => (this.resolveDone = r));
    const r = o.renderer;
    this.newStamp = o.newIndex === null ? null : o.stamps[o.newIndex];
    this.newPage = o.newIndex === null ? -1 : o.newIndex + 1;

    // --- Light: a soft room for the foil to reflect, plus a light that sweeps across for a glint ---
    const pmrem = new THREE.PMREMGenerator(r);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.9;
    this.glint.position.set(-3, 2, 3);
    this.scene.add(this.glint, new THREE.AmbientLight("#ffffff", 0.4));

    // --- Paper ---
    const aniso = Math.min(8, r.capabilities.getMaxAnisotropy());
    const tex = (c: HTMLCanvasElement, srgb = true) => {
      const t = new THREE.CanvasTexture(c);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = aniso;
      this.textures.push(t);
      return t;
    };
    const cover = drawCover();
    // Pages she'll see: her ID, then one page per stamp slot up to the new one's spread (all of them when browsing).
    const lastPage = this.newStamp ? this.newPage : Math.max(o.slots, o.stamps.length);
    const lastSeen = lastPage + (lastPage % 2 === 1 ? 1 : 0);
    this.maxSpread = Book.turnsFor(lastPage);
    const pageCount = Math.max(lastSeen + 1, 1 + o.slots);
    const total = pageCount + (pageCount % 2) + 2; // whole sheets, plus a spare one underneath
    let blank: THREE.Texture | null = null;
    const pages: THREE.Texture[] = [];
    for (let p = 0; p < total; p++) {
      if (p > lastSeen) {
        blank ??= tex(drawStampPage(lastSeen + 1, null, false));
        pages.push(blank);
        continue;
      }
      const slot = p - 1;
      const c =
        p === 0
          ? drawIdPage(renderPortrait(r, o.outfit))
          : drawStampPage(
              p,
              slot < o.stamps.length && slot !== o.newIndex ? o.stamps[slot] : null,
              slot < Math.max(o.slots, o.stamps.length),
            );
      this.pageCanvases[p] = c;
      pages.push(tex(c));
    }
    this.book = new Book({
      cover: { art: tex(cover.art), metal: tex(cover.metal, false), rough: tex(cover.rough, false) },
      insideCover: tex(drawInsideCover()),
      pages,
    });
    this.book.inner.position.x = -W / 2;
    this.scene.add(this.book.root);

    if (this.newStamp) this.buildStamp(this.newStamp, tex);

    // --- Particles: flat stars and confetti ---
    const starGeo = starGeometry();
    const confGeo = new THREE.PlaneGeometry(1, 0.55);
    const pm = new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, toneMapped: false });
    this.owned.push(starGeo, confGeo, pm);
    this.stars = new Particles(starGeo, pm, 160);
    this.confetti = new Particles(confGeo, pm, 160);
    this.scene.add(this.stars.mesh, this.confetti.mesh);

    // --- A warm sunburst behind the passport ---
    const bdMat = new THREE.ShaderMaterial({
      uniforms: {
        uAlpha: { value: 0 },
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uFlash: { value: 0 },
        uRays: { value: 0 },
      },
      vertexShader: BACKDROP_VS,
      fragmentShader: BACKDROP_FS,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bdMat);
    this.backdrop.frustumCulled = false;
    this.owned.push(bdMat, this.backdrop.geometry);
    this.backdropScene.add(this.backdrop);

    // --- DOM: a layer that catches taps (and keeps the joystick from starting), plus the banner or the buttons ---
    this.veil = document.createElement("div");
    this.veil.className = "passport-veil";
    o.hudRoot.append(this.veil);
    if (this.newStamp) {
      const ink = stampInk(this.newStamp.id);
      this.banner = document.createElement("div");
      this.banner.className = "passport-banner";
      const main = [...t("ui.stampGet")]
        .map((ch, i) => `<span style="--i:${i}">${ch === " " ? "&nbsp;" : ch}</span>`)
        .join("");
      this.banner.innerHTML = `<div class="pb-main">${main}</div><div class="pb-sub" style="--ink:${ink}">${this.newStamp.title} ${this.newStamp.sub}</div>`;
      o.hudRoot.append(this.banner);
      this.veil.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.celebrating)
          for (const j of this.jobs)
            if (j.skippable) j.t = j.dur;
            else this.speed = 2.2;
      });
    } else {
      this.buildControls();
    }

    this.layoutCamera();
    this.book.update();
    void (this.newStamp ? this.run() : this.browse());
  }

  /** The rubber stamp (red knob, wooden handle, rubber in the stamp's ink), and the new stamp's decal and ripple. */
  private buildStamp(d: StampDef, tex: (c: HTMLCanvasElement) => THREE.Texture) {
    const ink = stampInk(d.id);
    const art = tex(stampArt(d));
    const R = (SLOT.size * W) / 2;
    this.toolBody.rotation.x = Math.PI / 2; // the handle's +y points away from the page (+z)
    this.tool.add(this.toolBody);
    const tb = this.toolBody;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y: number, sy = 1) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.y = y;
      mesh.scale.y = sy;
      tb.add(mesh);
      return mesh;
    };
    add(geo.cyl(R, R, 0.05, 40), mat(ink, { rough: 0.5 }), 0.025);
    add(geo.cyl(R + 0.025, R + 0.025, 0.08, 40), mat("#f1cf98", { rough: 0.6 }), 0.09);
    add(geo.cyl(R + 0.032, R + 0.032, 0.03, 40), mat("#e0526b", { rough: 0.5 }), 0.09); // a red band around the block
    add(geo.cyl(0.07, 0.11, 0.24, 20), mat("#c98a55", { rough: 0.55 }), 0.25);
    add(geo.sphere(0.15, 24, 16), mat("#e0526b", { rough: 0.35 }), 0.47, 0.85);
    add(geo.sphere(0.05, 12, 8), mat("#ffffff", { rough: 0.3 }), 0.55).position.x = -0.06;
    // The stamp's face on the bottom of the rubber, mirrored like a real one.
    const faceMat = new THREE.MeshBasicMaterial({ map: art, transparent: true, toneMapped: false, color: "#ffffff" });
    const faceGeo = new THREE.PlaneGeometry(R * 2, R * 2);
    this.owned.push(faceMat, faceGeo);
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.rotation.x = Math.PI / 2;
    face.scale.x = -1;
    face.position.y = -0.001;
    tb.add(face);
    this.tool.visible = false;
    this.book.inner.add(this.tool);

    // --- The new stamp on the page, and a ring of ink that ripples out from it ---
    const decalMat = new THREE.MeshBasicMaterial({
      map: art,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
      depthWrite: false,
    });
    const decalGeo = new THREE.PlaneGeometry(SLOT.size * W, SLOT.size * W);
    const decal = (this.decal = new THREE.Mesh(decalGeo, decalMat));
    decal.visible = false;
    const waveMat = new THREE.MeshBasicMaterial({
      color: ink,
      transparent: true,
      opacity: 0,
      toneMapped: false,
      depthWrite: false,
    });
    const waveGeo = new THREE.RingGeometry(R * 0.96, R * 1.04, 64);
    const wave = (this.wave = new THREE.Mesh(waveGeo, waveMat));
    wave.visible = false;
    this.owned.push(decalMat, decalGeo, waveMat, waveGeo);
    this.book.inner.add(decal, wave);
  }

  // --- Timeline ---

  private tween(dur: number, fn: (k: number) => void, skippable = false) {
    return new Promise<void>((done) => {
      fn(0);
      this.jobs.push({ t: 0, dur, fn, done, skippable });
    });
  }

  private wait(dur: number, skippable = false) {
    return this.tween(dur, () => {}, skippable);
  }

  private async run() {
    const { sfx } = this.o;
    const newStamp = this.newStamp!;
    const book = this.book;
    const P = this.pose;

    // 1. Fly in with a spin, the gold foil catching the light.
    sfx.whoosh();
    await this.tween(0.7, (k) => {
      const e = backOut(k, 1.4);
      P.y = lerp(-2.6, 0, e);
      P.rz = lerp(0.9, 0, cubicOut(k));
      P.rx = lerp(-0.9, -0.32, cubicOut(k));
      P.ry = lerp(-0.5, 0, cubicOut(k));
      P.s = lerp(0.4, 1, e);
      this.backdropAlpha = cubicOut(k);
      this.glint.position.x = lerp(-3, 3, k);
    });
    sfx.pop();
    this.sparkleAround(-1, 0.5, 0.42, 10, "#ffe680");
    // A happy wiggle before opening.
    await this.tween(0.45, (k) => {
      P.rz = Math.sin(k * Math.PI * 3) * 0.06 * (1 - k);
      P.s = 1 + Math.sin(k * Math.PI) * 0.05;
    });

    // 2. Open the cover onto her ID page.
    await this.openCover();
    await this.wait(0.95);

    // 3. Turn past the stamps she already has.
    const turns = Book.turnsFor(this.newPage);
    for (let i = 0; i < turns; i++) {
      sfx.pageFlip();
      const sheet = book.sheets[i];
      await this.tween(0.62, (k) => (sheet.theta = Math.PI * sineInOut(k)));
      await this.greetStamps(i + 1);
      await this.wait(i < turns - 1 ? 0.3 : 0.4);
    }

    // 4. The stamp!
    await this.stampIt();

    // 5. Celebrate.
    this.speed = 1;
    this.celebrating = true;
    sfx.fanfare();
    this.banner?.classList.add("show");
    this.confettiRain();
    await this.wait(2.6, true);

    // 6. Close (pages riffle back, then the cover) and fly into the stamp counter.
    this.celebrating = false;
    this.banner?.classList.remove("show");
    this.banner?.classList.add("hide");
    // Press the stamp into its page so it turns with it.
    const g = this.pageCanvases[this.newPage].getContext("2d")!;
    drawStampOn(g, newStamp);
    const sheet = book.sheets[Math.floor(this.newPage / 2)];
    for (const m of [sheet.front, sheet.back]) {
      const t = (m.material as THREE.MeshBasicMaterial).map;
      if (t) t.needsUpdate = true;
    }
    this.decal!.visible = false;
    await this.closeAndFly();
  }

  /** Swing the cover open onto her ID page (the book slides over so the spread is centered). */
  private async openCover() {
    this.o.sfx.bookOpen();
    await this.tween(0.8, (k) => {
      const e = inOut(k);
      this.book.coverTheta = Math.PI * e;
      this.book.inner.position.x = lerp(-W / 2, 0, e);
      this.glint.position.set(lerp(3, 1.5, k), 2, 3);
    });
    this.sparkleAround(0, 0.32, 0.35, 9, "#ffffff");
    this.o.sfx.twinkle(0);
    this.rays = 1;
  }

  /** The stamps on the spread after `turned` sheets sparkle in their ink, each with its own note. */
  private async greetStamps(turned: number) {
    for (const p of [2 * turned - 1, 2 * turned]) {
      const slot = p - 1;
      if (slot < 0 || slot >= this.o.stamps.length || slot === this.o.newIndex) continue;
      const s = this.o.stamps[slot];
      const pl = stampPlacement(s.id);
      this.sparkleAround(p, SLOT.u + pl.dx, SLOT.v + pl.dy, 12, stampInk(s.id), 0.42);
      this.o.sfx.twinkle(slot + 1);
      await this.wait(0.16);
    }
  }

  /** Pages riffle shut, the cover closes, and the passport flies into the stamp counter. */
  private async closeAndFly() {
    const { sfx } = this.o;
    const book = this.book;
    const P = this.pose;
    this.turning.clear();
    // Sheets turn back last-turned first, each starting from wherever it is.
    const from = book.sheets.map((s) => s.theta);
    const open = from.filter((t) => t > 0.001).length;
    const stagger = 0.07;
    const each = 0.5;
    const total = each + stagger * open;
    const cover0 = book.coverTheta;
    const x0 = book.inner.position.x;
    if (open > 0) sfx.pageFlip();
    await this.tween(total, (k) => {
      const t = k * total;
      for (let i = 0; i < open; i++) {
        const kk = clamp01((t - (open - 1 - i) * stagger) / each);
        book.sheets[i].theta = from[i] * (1 - inOut(kk));
      }
      const kc = clamp01((t - open * stagger) / each);
      book.coverTheta = cover0 * (1 - inOut(kc));
      book.inner.position.x = lerp(x0, -W / 2, inOut(kc));
    });
    sfx.clunk();
    this.rays = 0;
    const start = { x: P.x, y: P.y, rx: P.rx, rz: P.rz };
    const to = this.targetPoint();
    sfx.whoosh();
    await this.tween(0.6, (k) => {
      const e = cubicIn(k);
      P.x = lerp(start.x, to.x, e);
      P.y = lerp(start.y, to.y, e) + Math.sin(k * Math.PI) * 0.35;
      P.rz = lerp(start.rz, start.rz + Math.PI * 2, cubicOut(k));
      P.rx = lerp(start.rx, 0, k);
      P.s = lerp(1, 0.05, quadIn(k));
      this.backdropAlpha = 1 - k;
    });
    sfx.pop();
    this.alive = false;
    this.resolveDone();
  }

  // --- Browsing ---

  /** Opened from the counter: fly out of it, open, then let her page through until she closes it. */
  private async browse() {
    const { sfx } = this.o;
    const P = this.pose;
    const from = this.targetPoint();
    Object.assign(P, { x: from.x, y: from.y, rx: 0, ry: 0, rz: -Math.PI * 2, s: 0.05 });
    sfx.whoosh();
    await this.tween(0.6, (k) => {
      const e = cubicOut(k);
      P.x = lerp(from.x, 0, e);
      P.y = lerp(from.y, 0, e) + Math.sin(k * Math.PI) * 0.3;
      P.rz = lerp(-Math.PI * 2, 0, e);
      P.rx = lerp(0, -0.32, e);
      P.s = lerp(0.05, 1, backOut(k, 1.3));
      this.backdropAlpha = e;
      this.glint.position.x = lerp(-3, 3, k);
    });
    sfx.pop();
    await this.openCover();
    this.interactive = true;
    this.controls!.classList.add("show");
    this.updateButtons();
    await new Promise<void>((r) => (this.closeRequested = r));
    this.interactive = false;
    this.controls!.classList.remove("show");
    await this.closeAndFly();
  }

  /** Turn one page forward (+1) or back (-1). At either end the book just gives a little shake. */
  private turn(dir: 1 | -1) {
    if (!this.interactive) return;
    const next = this.spread + dir;
    if (next < 0 || next > this.maxSpread) {
      this.nudge = 1;
      this.o.sfx.boing();
      return;
    }
    const i = dir > 0 ? this.spread : next;
    const sheet = this.book.sheets[i];
    const to = dir > 0 ? Math.PI : 0;
    this.turning.set(i, { from: sheet.theta, to, t: 0, dur: 0.55 * (Math.abs(to - sheet.theta) / Math.PI) + 0.05 });
    this.spread = next;
    this.o.sfx.pageFlip();
    this.updateButtons();
    const shown = next;
    setTimeout(() => {
      if (this.alive && this.spread === shown) void this.greetStamps(shown);
    }, 450);
  }

  private updateButtons() {
    this.prevBtn?.classList.toggle("off", this.spread <= 0);
    this.nextBtn?.classList.toggle("off", this.spread >= this.maxSpread);
  }

  /** ◀ ▶ ✕, plus tapping a half of the screen, swiping, and the keyboard. */
  private buildControls() {
    const c = (this.controls = document.createElement("div"));
    c.className = "passport-controls";
    const btn = (cls: string, text: string, fn: () => void) => {
      const b = document.createElement("div");
      b.className = `passport-btn ${cls}`;
      b.textContent = text;
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        b.classList.remove("press");
        void b.offsetWidth;
        b.classList.add("press");
        fn();
      });
      c.append(b);
      return b;
    };
    this.prevBtn = btn("prev", "◀", () => this.turn(-1));
    this.nextBtn = btn("next", "▶", () => this.turn(1));
    btn("close", "✕", () => this.close());
    this.o.hudRoot.append(c);

    let down: { x: number; y: number } | null = null;
    this.veil.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      down = { x: e.clientX, y: e.clientY };
    });
    this.veil.addEventListener("pointerup", (e) => {
      e.stopPropagation();
      if (!down) return;
      const dx = e.clientX - down.x;
      down = null;
      if (Math.abs(dx) > 40) this.turn(dx < 0 ? 1 : -1);
      else {
        const r = this.veil.getBoundingClientRect();
        this.turn(e.clientX > r.left + r.width / 2 ? 1 : -1);
      }
    });
    this.onKey = (e: KeyboardEvent) => {
      if (e.code === "ArrowRight" || e.code === "KeyD") this.turn(1);
      else if (e.code === "ArrowLeft" || e.code === "KeyA") this.turn(-1);
      else if (e.code === "Escape") this.close();
    };
    window.addEventListener("keydown", this.onKey);
  }

  /** Close it (browsing). */
  close() {
    this.closeRequested?.();
    this.closeRequested = null;
  }

  /** The rubber stamp comes in, winds up, slams down, and lifts away to show the new stamp. */
  private async stampIt() {
    const { sfx } = this.o;
    const decal = this.decal!;
    const wave = this.wave!;
    const pl = stampPlacement(this.newStamp!.id);
    const target = this.book.pagePoint(this.newPage, SLOT.u + pl.dx, SLOT.v + pl.dy);
    const tool = this.tool;
    const body = this.toolBody;
    const hover = target.z + 0.6;
    // Pages curve up a little toward their edges; sit high enough to clear that.
    decal.position.copy(target).setZ(target.z + 0.006);
    decal.rotation.z = -pl.rot;
    wave.position.copy(target).setZ(target.z + 0.007);

    // In from the top right, tilted.
    tool.visible = true;
    sfx.pop();
    const start = new THREE.Vector3(target.x + 1.2, target.y + 1.4, target.z + 1.8);
    await this.tween(0.5, (k) => {
      const e = backOut(k, 1.2);
      tool.position.set(lerp(start.x, target.x, e), lerp(start.y, target.y, e), lerp(start.z, hover, e));
      tool.rotation.set(lerp(-0.7, 0, cubicOut(k)), lerp(0.5, 0, cubicOut(k)), lerp(0.6, -pl.rot, cubicOut(k)));
    });
    // Wind up: rise, squash, wiggle.
    sfx.windup();
    await this.tween(0.42, (k) => {
      tool.position.z = hover + 0.28 * cubicOut(k);
      body.scale.set(1 + 0.12 * k, 1 - 0.2 * k, 1 + 0.12 * k);
      tool.rotation.x = Math.sin(k * Math.PI * 7) * 0.07 * k;
      tool.rotation.y = Math.cos(k * Math.PI * 7) * 0.07 * k;
    });
    // SLAM.
    await this.tween(0.075, (k) => {
      tool.position.z = lerp(hover + 0.28, target.z, k * k);
      body.scale.set(0.92, 1.18, 0.92);
      tool.rotation.x = tool.rotation.y = 0;
    });
    tool.position.z = target.z;
    this.impact(target);
    // Hold it down (a little extra push), then lift.
    await this.tween(0.32, (k) => {
      const q = Math.exp(-k * 6) * Math.cos(k * 18);
      body.scale.set(1 + 0.18 * q, 1 - 0.3 * q, 1 + 0.18 * q);
    });
    sfx.boing();
    await this.tween(0.22, (k) => {
      tool.position.z = target.z + 0.5 * cubicOut(k);
      tool.rotation.x = -0.25 * k;
    });
    // Reveal: the stamp pops, an ink ring ripples out, stars burst.
    this.decalT = 0;
    this.waveT = 0;
    this.sparkleAround(this.newPage, SLOT.u + pl.dx, SLOT.v + pl.dy, 18, "#ffe066", 0.45, 1.6);
    await this.tween(0.5, (k) => {
      const e = cubicIn(k);
      tool.position.set(target.x + 1.6 * e, target.y + 1.3 * e, target.z + 0.5 + 1.6 * e);
      tool.rotation.set(-0.25 - 0.8 * e, 0.6 * e, -pl.rot + 1.5 * e);
    });
    tool.visible = false;
  }

  /** The moment the stamp hits: sound, ink, a flash, the book squashes, the screen shakes, stars fly. */
  private impact(at: THREE.Vector3) {
    this.o.sfx.stamp();
    this.decal!.visible = true;
    this.decalT = 0;
    this.squashT = 0;
    this.shake = 1;
    this.flash = 0.55;
    const ink = stampInk(this.newStamp!.id);
    const { origin, x, y, z } = this.frame(at);
    const cols = [ink, ink, "#ffe066", "#ffffff", "#ff9fb5", "#9fe0ff"];
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.2 + Math.random() * 1.8;
      const v = x
        .clone()
        .multiplyScalar(Math.cos(a) * sp)
        .addScaledVector(y, Math.sin(a) * sp)
        .addScaledVector(z, 0.8 + Math.random() * 1.5);
      const p = origin
        .clone()
        .addScaledVector(x, Math.cos(a) * 0.32)
        .addScaledVector(y, Math.sin(a) * 0.32);
      const confetti = i % 3 === 0;
      (confetti ? this.confetti : this.stars).spawn(p, v, {
        life: 0.8 + Math.random() * 0.6,
        size: confetti ? 0.07 : 0.045 + Math.random() * 0.05,
        grav: 3,
        drag: 2.2,
        color: cols[i % cols.length],
      });
    }
  }

  /** Twinkling stars around a spot (u, v) on page `page`, or on the closed cover (`page` = -1). */
  private sparkleAround(page: number, u: number, v: number, n: number, color: string, radius = 0.3, speed = 0.6) {
    const at = page >= 0 ? this.book.pagePoint(page, u, v) : new THREE.Vector3(u * W, (0.5 - v) * H, 0.08);
    const { origin, x, y, z } = this.frame(at);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const p = origin
        .clone()
        .addScaledVector(x, Math.cos(a) * radius)
        .addScaledVector(y, Math.sin(a) * radius * 1.1);
      const vel = x
        .clone()
        .multiplyScalar(Math.cos(a) * speed)
        .addScaledVector(y, Math.sin(a) * speed)
        .addScaledVector(z, 0.3 + Math.random() * 0.4);
      this.stars.spawn(p, vel, {
        life: 0.7 + Math.random() * 0.4,
        size: 0.035 + Math.random() * 0.035,
        drag: 2,
        color,
      });
    }
  }

  private confettiRain() {
    const cols = ["#ff8fa3", "#ffd166", "#8fd0ff", "#9fd88a", "#c8a8ff", "#ffffff"];
    const half = this.viewHalf();
    for (let i = 0; i < 110; i++) {
      const p = new THREE.Vector3(
        (Math.random() * 2 - 1) * half.x,
        half.y + Math.random() * 1.2,
        0.2 + Math.random() * 0.6,
      );
      const v = new THREE.Vector3((Math.random() - 0.5) * 0.6, -0.4 - Math.random() * 0.6, 0);
      this.confetti.spawn(p, v, {
        life: 2.6 + Math.random() * 1.4,
        size: 0.05 + Math.random() * 0.035,
        grav: 0.35,
        drag: 0.4,
        color: cols[i % cols.length],
      });
    }
  }

  /** World position and axes of a point in book space (x = along the page, z = off the page). */
  private frame(at: THREE.Vector3) {
    this.book.root.updateMatrixWorld(true);
    const m = this.book.inner.matrixWorld;
    const x = new THREE.Vector3();
    const y = new THREE.Vector3();
    const z = new THREE.Vector3();
    m.extractBasis(x, y, z);
    return { origin: at.clone().applyMatrix4(m), x: x.normalize(), y: y.normalize(), z: z.normalize() };
  }

  /** Half the visible width and height at z = 0. */
  private viewHalf() {
    const h = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.position.z;
    return new THREE.Vector2(h * this.camera.aspect, h);
  }

  /** The stamp counter's position, projected onto the z = 0 plane. */
  private targetPoint() {
    const el = this.o.target();
    const canvas = this.o.renderer.domElement.getBoundingClientRect();
    if (!el) return new THREE.Vector3(0, 2, 0);
    const b = el.getBoundingClientRect();
    const nx = ((b.left + b.width / 2 - canvas.left) / canvas.width) * 2 - 1;
    const ny = -(((b.top + b.height / 2 - canvas.top) / canvas.height) * 2 - 1);
    const d = new THREE.Vector3(nx, ny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    return this.camera.position.clone().addScaledVector(d, -this.camera.position.z / d.z);
  }

  // --- Per frame ---

  update(dt: number) {
    if (!this.alive) return;
    this.time += dt;
    const sdt = dt * this.speed;
    for (const j of [...this.jobs]) {
      j.t += sdt;
      const k = Math.min(1, j.t / j.dur);
      j.fn(k);
      if (k >= 1) {
        this.jobs.splice(this.jobs.indexOf(j), 1);
        j.done();
      }
    }

    // Pages she's turning by hand.
    for (const [i, f] of this.turning) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      this.book.sheets[i].theta = lerp(f.from, f.to, sineInOut(k));
      if (k >= 1) this.turning.delete(i);
    }

    const aspect = this.layoutCamera();
    this.shake = Math.max(0, this.shake - dt * 3.5);
    const sh = this.shake * this.shake * 0.05;
    this.camera.position.x = (Math.random() - 0.5) * sh;
    this.camera.position.y = (Math.random() - 0.5) * sh;

    // Book pose + a gentle float + the squash when the stamp lands + a shake at the last page.
    const P = this.pose;
    this.squashT += dt;
    const q = Math.exp(-this.squashT * 7) * Math.cos(this.squashT * 26);
    this.nudge = Math.max(0, this.nudge - dt * 2.5);
    const root = this.book.root;
    root.position.set(P.x, P.y - 0.1 + Math.sin(this.time * 1.7) * 0.012, P.z);
    root.rotation.set(
      P.rx + Math.sin(this.time * 1.1) * 0.012,
      P.ry + Math.sin(this.time * 0.8) * 0.02,
      P.rz + Math.sin(this.nudge * 22) * 0.05 * this.nudge,
    );
    root.scale.set(P.s * (1 + 0.03 * q), P.s * (1 + 0.03 * q), P.s * (1 - 0.3 * q));
    this.book.update();

    // The new stamp: boings when it lands and again when the stamp lifts off it.
    if (this.decal && this.wave) {
      this.decalT += dt;
      const b = 1 + 0.22 * Math.exp(-this.decalT * 6) * Math.cos(this.decalT * 20);
      this.decal.scale.setScalar(b);
      this.waveT += dt;
      const wk = this.waveT / 0.7;
      this.wave.visible = wk < 1;
      if (wk < 1) {
        this.wave.scale.setScalar(1 + cubicOut(wk) * 0.9);
        this.wave.material.opacity = 0.6 * (1 - wk);
      }
    }

    this.stars.update(dt);
    this.confetti.update(dt);

    this.flash = Math.max(0, this.flash - dt * 3);
    const u = this.backdrop.material.uniforms;
    u.uAlpha.value = this.backdropAlpha;
    u.uTime.value = this.time;
    u.uAspect.value = aspect;
    u.uFlash.value = this.flash;
    u.uRays.value = damp(u.uRays.value, this.rays, 3, dt);
  }

  /** Fit the open book in the view, whatever the shape of the screen. Returns the aspect. */
  private layoutCamera() {
    const size = this.o.renderer.getSize(new THREE.Vector2());
    const aspect = size.x / Math.max(1, size.y);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, 0, Math.max(2.25 / 2 / tan, 2.55 / 2 / (tan * aspect)));
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    return aspect;
  }

  /** Draw over whatever the game rendered this frame. */
  render() {
    if (!this.alive) return;
    const r = this.o.renderer;
    const size = r.getSize(new THREE.Vector2());
    const autoClear = r.autoClear;
    const tone = r.toneMapping;
    const exposure = r.toneMappingExposure;
    r.setRenderTarget(null);
    r.setViewport(0, 0, size.x, size.y);
    r.setScissorTest(false);
    r.autoClear = false;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1;
    r.render(this.backdropScene, this.camera);
    r.clearDepth();
    r.render(this.scene, this.camera);
    r.autoClear = autoClear;
    r.toneMapping = tone;
    r.toneMappingExposure = exposure;
  }

  dispose() {
    this.alive = false;
    this.book.dispose();
    for (const t of this.textures) t.dispose();
    for (const o of this.owned) o.dispose();
    this.stars.mesh.dispose();
    this.confetti.mesh.dispose();
    this.envRT.dispose();
    if (this.onKey) window.removeEventListener("keydown", this.onKey);
    this.veil.remove();
    this.banner?.remove();
    this.controls?.remove();
  }
}

// --- Bits ---

function starGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 1 : 0.45;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

const lerp = THREE.MathUtils.lerp;
const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const cubicOut = (k: number) => 1 - Math.pow(1 - k, 3);
const cubicIn = (k: number) => k * k * k;
const quadIn = (k: number) => k * k;
const inOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const sineInOut = (k: number) => -(Math.cos(Math.PI * k) - 1) / 2;
const backOut = (k: number, s = 1.70158) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);
const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));

const BACKDROP_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Darkens the game toward the edges, glows warm in the middle, with slowly turning rays. */
const BACKDROP_FS = /* glsl */ `
uniform float uAlpha;
uniform float uTime;
uniform float uAspect;
uniform float uFlash;
uniform float uRays;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float r = length(p);
  float a = atan(p.y, p.x);
  float vign = smoothstep(0.1, 0.95, r);
  float ray = smoothstep(0.3, 0.7, 0.5 + 0.5 * sin(a * 12.0 + uTime * 0.35));
  ray *= (1.0 - smoothstep(0.05, 0.9, r)) * uRays;
  vec3 glow = vec3(1.0, 0.92, 0.68);
  vec3 dark = vec3(0.22, 0.12, 0.2);
  vec3 col = mix(glow, dark, vign);
  col = mix(col, vec3(1.0, 0.97, 0.85), ray * 0.7);
  float alpha = (mix(0.28, 0.62, vign) + ray * 0.25) * uAlpha;
  col = mix(col, vec3(1.0), uFlash);
  alpha = max(alpha, uFlash * 0.6);
  gl_FragColor = vec4(col, alpha);
}`;
