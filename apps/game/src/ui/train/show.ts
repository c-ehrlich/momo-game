import * as THREE from "three";
import { disposeTree, geo, part, group, mat } from "../../engine/kit";
import type { Sfx } from "../../engine/audio";
import { ESCORTS, type EscortId } from "../../game/escort";
import type { Avatar } from "../../game/avatar";
import { buildPerson } from "../../game/family/person";
import { personById } from "../../game/family/specs";
import type { Outfit } from "../../game/family/types";
import type { CityId } from "../../game/worlds/types";
import { t as tr } from "../../i18n";
import { Compositor, fit, type Shot } from "../cutscene/fx";
import { lights, momo, pose, Toon, type Momo } from "../cutscene/models";
import { E, seg, pulse } from "../cutscene/ease";
import { type, tape, heart, INK, FONT } from "../cutscene/draw";
import { buildLine, ROUTES, type Line, type Route } from "./routes";
import { airportTrain, localTrain } from "./trains";

export interface TrainShowOpts {
  renderer: THREE.WebGLRenderer;
  sfx: Sfx;
  /** The HUD root: the overlay (text, taps) goes here. */
  hudRoot: HTMLElement;
  outfit?: Outfit;
  /** Someone rides along (`game/escort.ts`): they sit on the bench next to her. */
  along?: EscortId;
  /** The city whose airport line she rides, and which way. */
  city: CityId;
  toAirport: boolean;
  /** The two ends of the route strip at the top ("🌾 Konan", "✈ KIX"). */
  from: string;
  to: string;
  /** Shown big at the end, over a tape repeating `banner`. */
  title: string;
  banner: string;
}

/** The ride lasts this long. */
const END = 10.4;
/** The last moment dissolves away to the level behind it. */
const FADE = 0.45;
/** A tap jumps to here: the camera pushes out through the window. */
const HURRY = 7.6;
/** Distance down the line at time t: one train, gently speeding up the whole way (400 m in all). */
const D = (t: number) => 26 * t + 1.2 * t * t;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;

function aim(cam: THREE.PerspectiveCamera, pos: THREE.Vector3, at: THREE.Vector3, roll: number) {
  cam.position.copy(pos);
  cam.lookAt(at);
  cam.rotateZ(roll);
}

/**
 * The train between a city and its airport, played over the game while the next level loads (like
 * the flight: drawn with the game's renderer after its frame, `update` + `render` every frame). She
 * kneels on the bench with her hands on the window as her city slides past; the camera watches her
 * over her shoulder and from beside the window, she waves, she points when the view opens up (the
 * sea, the fields...). Then the camera pushes out through the window, rises over her train and
 * looks ahead down the line at where it's going: the airport with a jet taking off, or her city.
 * It holds on its first frame until `start()`. A tap skips to the push out; another one ends it.
 */
export class TrainShow {
  readonly done: Promise<void>;
  private resolveDone!: () => void;
  private time = 0;
  private running = false;
  private finished = false;
  private toon = new Toon();
  private comp: Compositor;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 900);
  private world: THREE.Group;
  private train: THREE.Group;
  private line: Line;
  private momo: Momo;
  private mate: Avatar | null = null;
  private mateEyes: number[] = [];
  private route: Route;
  private overlay: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;

  constructor(private o: TrainShowOpts) {
    this.done = new Promise((r) => (this.resolveDone = r));
    this.comp = new Compositor(o.renderer);
    const route = (this.route = ROUTES[o.city]);
    const s = this.scene;
    lights(s, "#fff4e0", "#8a9a7a", 2.2);
    this.buildRoom(route);
    this.momo = momo(s, o.outfit, this.toon);
    this.momo.root.position.set(-0.5, 0.2, 0.6);
    this.momo.root.rotation.y = Math.PI;
    if (o.along) this.mate = this.seat(o.along);
    if (route.shoesOff) {
      // Her shoes wait on the floor, like you do on a Japanese train bench.
      const shoes = group(s, -0.5, 0.04, 1.0);
      for (const x of [-0.06, 0.06]) part(shoes, geo.rbox(0.08, 0.06, 0.16, 0.03), mat("#ffffff"), x, 0, 0);
      this.toon.apply(shoes);
    }
    this.train = route.train === "local" ? localTrain(s) : airportTrain(s, route.airport);
    this.toon.apply(this.train);
    this.world = group(s);
    this.line = buildLine(this.world, route, o.toAirport);
    this.toon.apply(this.world);
    this.overlay = document.createElement("canvas");
    this.overlay.className = "flight-overlay";
    this.g = this.overlay.getContext("2d")!;
    o.hudRoot.append(this.overlay);
    o.hudRoot.classList.add("flying");
    this.overlay.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.running) return;
      this.time = this.time < HURRY - 0.1 ? HURRY : Math.max(this.time, END - FADE);
    });
  }

  /** Whoever rides along, sitting beside her with their back to the window. */
  private seat(id: EscortId) {
    const def = personById(id)!;
    const wear = ESCORTS[this.o.city].outfit;
    const a = buildPerson(def.look, def.outfits.find((x) => x.id === wear) ?? def.outfits[0]);
    this.toon.apply(a.root);
    a.root.position.set(-1.16, 0.56 - a.hipY, 0.62);
    a.body.position.y = a.hipY;
    for (const leg of [a.legL, a.legR]) leg.rotation.x = -1.4;
    a.skirt?.update();
    this.mateEyes = a.eyes.map((e) => e.scale.y);
    this.scene.add(a.root);
    return a;
  }

  /** They look round at her and out of the window, and wave along with her. */
  private poseMate(t: number) {
    const a = this.mate;
    if (!a) return;
    const wave = seg(t, 2.7, 2.9) * (1 - seg(t, 4.0, 4.2));
    const point = seg(t, 6.6, 6.9);
    a.eyes.forEach((e, i) => (e.scale.y = this.mateEyes[i] * (1 - 0.7 * Math.max(wave, point))));
    a.body.rotation.y = 0.35 + 0.15 * point;
    a.head.rotation.set(0.12, 0.75 + Math.sin(t * 1.1) * 0.12, 0.05);
    a.armL.rotation.set(lerp(-0.6, 0, wave), 0, lerp(0.12, 2.5 + Math.sin(t * 18) * 0.3, wave));
    a.armR.rotation.set(-0.6, 0, -0.12);
  }

  /** Inside the carriage: the wall with a wide window, the long bench, straps, two little ads. */
  private buildRoom(r: Route) {
    const s = this.scene;
    const room = group(s);
    const shape = new THREE.Shape();
    shape.moveTo(-3, 0);
    shape.lineTo(3, 0);
    shape.lineTo(3, 2.35);
    shape.lineTo(-3, 2.35);
    const hole = new THREE.Path();
    const hw = 0.85;
    const hy0 = 0.82;
    const hy1 = 1.5;
    const rr = 0.08;
    hole.moveTo(-hw + rr, hy0);
    hole.lineTo(hw - rr, hy0);
    hole.quadraticCurveTo(hw, hy0, hw, hy0 + rr);
    hole.lineTo(hw, hy1 - rr);
    hole.quadraticCurveTo(hw, hy1, hw - rr, hy1);
    hole.lineTo(-hw + rr, hy1);
    hole.quadraticCurveTo(-hw, hy1, -hw, hy1 - rr);
    hole.lineTo(-hw, hy0 + rr);
    hole.quadraticCurveTo(-hw, hy0, -hw + rr, hy0);
    shape.holes.push(hole);
    const wallG = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
    this.toon.owned.push(wallG);
    const wall = new THREE.Mesh(wallG, mat(r.wall));
    wall.position.z = 0.08;
    room.add(wall);
    const frame = mat("#b8bcc4", { rough: 0.5 });
    part(room, geo.box(hw * 2 + 0.1, 0.05, 0.1), frame, 0, hy0 - 0.02, 0.22);
    part(room, geo.box(0.04, hy1 - hy0, 0.04), frame, 0, (hy0 + hy1) / 2, 0.12);
    const seat = mat(r.seat, { rough: 0.95 });
    part(room, geo.rbox(4.5, 0.12, 0.55, 0.05), seat, 0, 0.44, 0.48);
    part(room, geo.box(4.5, 0.38, 0.5), mat("#9aa0a8"), 0, 0.19, 0.46);
    // The bench back stands clear of the wall and the sill, and stays under the window.
    part(room, geo.rbox(4.5, 0.36, 0.1, 0.04), seat, 0, 0.62, 0.32);
    part(room, geo.box(6, 0.04, 2.4), mat(r.floor), 0, 0, 1.2);
    // Ceiling, the far wall with the other bench, and the two end walls.
    const shell = mat(r.wall);
    part(room, geo.box(6, 0.05, 2.8), shell, 0, 2.35, 1.5);
    part(room, geo.box(6, 2.4, 0.05), shell, 0, 1.2, 2.85);
    for (const x of [-3, 3]) part(room, geo.box(0.05, 2.4, 2.8), shell, x, 1.2, 1.5);
    part(room, geo.rbox(4.5, 0.12, 0.55, 0.05), seat, 0, 0.44, 2.52);
    part(room, geo.rbox(4.5, 0.42, 0.1, 0.04), seat, 0, 0.72, 2.78);
    for (const x of [-1.4, 1.4]) part(room, geo.cyl(0.02, 0.02, 2.3, 6), frame, x, 1.17, 1.6);
    const strap = mat("#f2f2f2");
    part(room, geo.cyl(0.02, 0.02, 6, 6), frame, 0, 2.15, 0.7, { rz: Math.PI / 2 });
    for (let x = -2.4; x <= 2.4; x += 0.6) {
      part(room, geo.box(0.03, 0.22, 0.02), strap, x, 2.03, 0.7);
      part(room, geo.torus(0.06, 0.012), strap, x, 1.86, 0.7);
    }
    this.toon.apply(room);
    // Little ads above the window (painted once, unlit).
    r.ads.forEach(([color, text], i) => {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 96;
      const g = c.getContext("2d")!;
      g.fillStyle = color;
      g.fillRect(0, 0, 256, 96);
      g.fillStyle = "#ffffff";
      g.font = `900 52px ${FONT}`;
      g.textBaseline = "middle";
      g.fillText(text, 18, 52);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const geom = new THREE.PlaneGeometry(0.62, 0.23);
      const m = new THREE.MeshBasicMaterial({ map: tex });
      this.toon.owned.push(tex, geom, m);
      const ad = new THREE.Mesh(geom, m);
      ad.position.set(i ? 0.45 : -0.45, 1.78, 0.19);
      room.add(ad);
    });
  }

  /** True while it covers the whole screen (the game needn't draw underneath). */
  get covers() {
    return !this.finished && this.time < END - FADE;
  }

  /** Starts the clock (call once the next level is ready). */
  start() {
    if (this.running) return;
    this.running = true;
    this.o.sfx.whoosh();
  }

  update(dt: number) {
    if (!this.running || this.finished) return;
    const prev = this.time;
    this.time = Math.min(END, this.time + dt);
    const now = this.time;
    // The rail joints, every 13 m, while she's inside.
    if (now < 8 && Math.floor(D(now) / 13) > Math.floor(D(prev) / 13)) this.o.sfx.trainThump(0.5);
    if (prev < HURRY && now >= HURRY) this.o.sfx.whoosh();
    if (now >= END) {
      this.finished = true;
      this.resolveDone();
    }
  }

  render() {
    if (this.finished) return;
    const r = this.o.renderer;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const aspect = size.x / Math.max(1, size.y);
    const t = this.time;
    const out = seg(t, END - FADE, END);
    const shot = this.frame(t, aspect);
    shot.fade = Math.max(shot.fade ?? 0, out);
    this.comp.draw([shot], t);
    this.drawOverlay(t, out);
  }

  /** Everything at time `t`: the world's slide, her pose, the camera. */
  private frame(t: number, aspect: number): Shot {
    const d = D(t);
    this.world.position.x = d;
    this.line.update(t);
    // Only from outside: inside, its door and window slabs would cut through the room.
    this.train.visible = t > 8.0;
    const m = this.momo;
    const ph = t * 6;
    // She looks along at things going by, at an easy pace.
    const glance = Math.sin(t * 1.3 + 0.6) * 0.25;
    if (t < 2.6) pose(m, { reach: 0.55, lean: 0.25, look: glance });
    else if (t < 4.2) pose(m, { reach: 0.4, wave: 0.6, lean: 0.2, squint: 1, look: glance * 0.5, phase: ph });
    else if (t < 6.6) pose(m, { reach: 0.8, lean: 0.3, look: Math.sin(t * 1.3) * 0.3 });
    else {
      const k = E.out(seg(t, 6.6, 6.9));
      pose(m, { point: 0.9, lean: 0.2, squint: k });
      m.head.rotation.y = -0.9 * k * (1 - seg(t, 7.4, 7.7));
    }
    // Kneeling: shins back along the bench.
    m.legL.rotation.x = 1.45;
    m.legR.rotation.x = 1.45;
    this.poseMate(t);
    // With someone beside her, the camera stands further back so they're both in the picture.
    const wide = this.mate ? 1 : 0;

    const cam = this.camera;
    const shake = Math.sin(t * 40) * 0.004;
    const face = V(-0.5, 0.98, 0.5);
    let fov = 46;
    if (t < 2.6) {
      const k = seg(t, 0, 2.6);
      aim(
        cam,
        V(lerp(0.75, 0.6, k) + 0.1 * wide, 1.25 + shake, lerp(1.65, 1.5, k) + 0.8 * wide),
        V(-0.05 - 0.4 * wide, 1.1, -0.6),
        0.03,
      );
    } else if (t < 4.2) {
      aim(cam, V(0.12, 1.02 + shake, 0.24), face, 0.06);
    } else if (t < 6.6) {
      const k = seg(t, 4.2, 6.6);
      aim(
        cam,
        V(lerp(0.8, 0.6, k) + 0.1 * wide, 1.22 + shake, lerp(1.7, 1.5, k) + 0.8 * wide),
        V(-0.05 - 0.4 * wide, 1.08, -0.6),
        -0.03,
      );
      fov = 48;
    } else if (t < 7.6) {
      aim(cam, V(0.15, 1.02, 0.26), face, -0.08);
    } else if (t < 8.4) {
      // Out through the window.
      const k = E.inOut(seg(t, 7.6, 8.4));
      aim(
        cam,
        V(lerp(0.15, 0.25, k), lerp(1.02, 1.16, k), lerp(0.26, -0.9, k)),
        V(lerp(-0.5, 0, k), lerp(1.02, 1.1, k), lerp(0.4, -4, k)),
        0,
      );
      fov = lerp(40, 55, k);
    } else {
      // Up over the roof first, then back and across, looking ahead down the line.
      const k = E.inOut(seg(t, 8.4, END));
      const up = E.out(seg(t, 8.4, END));
      // The gaze runs ahead as fast as she rises, so it never stares down at the ground.
      aim(
        cam,
        V(lerp(0.25, 26, k), lerp(1.16, 10, up), lerp(-0.9, 7, k)),
        V(lerp(0, -110, up), lerp(1.1, 0, up), lerp(-4, -10, up)),
        0,
      );
      fov = lerp(55, 34, k);
    }
    fit(cam, fov, aspect);
    return {
      scene: this.scene,
      camera: cam,
      inkColor: "#1d2a4a",
      ink: 1.4,
      sky: this.route.sky,
      // A flash as the camera passes through the window.
      flash: pulse(t, 8.05, 0.3),
    };
  }

  private drawOverlay(t: number, out: number) {
    const c = this.overlay;
    const dpr = Math.min(window.devicePixelRatio, 2);
    const w = Math.round(c.clientWidth * dpr);
    const h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    if (out >= 1) return;
    // 720 units tall, as wide as the screen.
    const k = h / 720;
    const W = w / k;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalAlpha = 1 - out;
    // The route strip: from ●———● to, with her train moving along it.
    const half = Math.min(340, W / 2 - 140);
    const x0 = W / 2 - half;
    const x1 = W / 2 + half;
    g.save();
    g.lineCap = "round";
    for (const [lw, col] of [
      [18, INK],
      [10, "#2f74c9"],
    ] as const) {
      g.lineWidth = lw;
      g.strokeStyle = col;
      g.beginPath();
      g.moveTo(x0, 58);
      g.lineTo(x1, 58);
      g.stroke();
    }
    for (const x of [x0, x1]) {
      g.beginPath();
      g.arc(x, 58, 14, 0, Math.PI * 2);
      g.fillStyle = "#ffffff";
      g.fill();
      g.lineWidth = 6;
      g.strokeStyle = INK;
      g.stroke();
    }
    g.restore();
    type(g, this.o.from, x0, 104, 30, "#ffffff", { align: "center", skew: 0 });
    type(g, this.o.to, x1, 104, 30, "#ffd166", { align: "center", skew: 0 });
    g.font = "44px system-ui";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("🚃", lerp(x0, x1, Math.min(1, D(t) / D(END))), 50);
    const reveal = this.o.toAirport ? this.route.reveal.toAirport : this.route.reveal.toCity;
    if (t >= 6.7 && t < 7.6)
      type(g, tr(reveal), W - 90, 220, 110, "#ffffff", {
        align: "right",
        angle: -0.1,
        scale: E.back(seg(t, 6.7, 6.9)),
      });
    if (t > 8.6) {
      const k2 = seg(t, 8.6, 9.0);
      type(g, this.o.title, 60, 230, 140, "#ffd166", { angle: -0.05, scale: E.elastic(k2) });
      tape(g, W, `${this.o.banner}  ✈  `, 680, 0.03, t * 220, "#ff4fa0", "#ffffff", 30);
      for (let i = 0; i < 5; i++)
        heart(g, ((i + 0.5) * W) / 5, 640 - (((t - 8.6) * 150 + i * 60) % 500), 1.2, i % 2 ? "#ff4f8b" : "#ffffff");
    }
  }

  dispose() {
    this.overlay.remove();
    this.o.hudRoot.classList.remove("flying");
    disposeTree(this.scene);
    this.toon.dispose();
    this.comp.dispose();
  }
}
