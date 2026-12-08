import * as THREE from "three";
import { geo, mat, part, group } from "../../engine/kit";
import type { Outfit } from "../../game/family/types";
import { airliner, type Livery } from "../../game/worlds/airport/planes";
import { fit, type Shot } from "../cutscene/fx";
import { cloud, lights, momo, pose, Toon, type Momo } from "../cutscene/models";
import { cityBelow } from "../cutscene/below";
import { E, seg, pulse } from "../cutscene/ease";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const lerp = THREE.MathUtils.lerp;

function aim(cam: THREE.PerspectiveCamera, pos: THREE.Vector3, at: THREE.Vector3, roll = 0) {
  cam.userData.at = at;
  cam.position.copy(pos);
  cam.lookAt(at);
  cam.rotateZ(roll);
}

/** When the plane passes through each ring; the last one is the big ring of the barrel roll. */
export const RINGS = [0.9, 1.7, 2.5, 3.5];

/**
 * Part one: a chase camera behind her plane, weaving between cloud pillars and through gold rings.
 * A barrel roll through the big ring hits an impact frame.
 */
export class Slalom {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  private jet: THREE.Group;
  private rings: THREE.Mesh[] = [];

  constructor(toon: Toon, livery: Livery) {
    const s = this.scene;
    lights(s, "#ffffff", "#b8c8ff", 2.4);
    const white = toon.apply(new THREE.Mesh(geo.box(1, 1, 1), mat("#ffffff", { rough: 1 }))).material as THREE.Material;
    for (let i = 0; i < 40; i++) {
      const z = -i * 4.5 - 8;
      const t = -z / VZ;
      const side = i % 2 ? 1 : -1;
      const c = cloud(s, 1.6 + ((i * 37) % 10) / 8, i + 3, white);
      c.position.set(px(t) + side * (7 + ((i * 13) % 5)), py(t) - 1 + ((i * 7) % 6) - 3, z);
    }
    for (let i = 0; i < 18; i++) cloud(s, 4, i + 50, white).position.set(((i * 41) % 60) - 30, -14, -i * 12);
    const gold = new THREE.MeshToonMaterial({
      color: "#ffd23f",
      emissive: "#ff9a1e",
      emissiveIntensity: 0.5,
      gradientMap: toon.grad,
    });
    toon.owned.push(gold);
    RINGS.forEach((rt, i) => {
      const big = i === RINGS.length - 1;
      const g = new THREE.TorusGeometry(big ? 3.2 : 2.2, big ? 0.35 : 0.25, 10, 40);
      toon.owned.push(g);
      const r = new THREE.Mesh(g, gold);
      r.position.set(px(rt), py(rt) + 1, -rt * VZ);
      s.add(r);
      this.rings.push(r);
    });
    const holder = group(s);
    airliner(holder, livery, false);
    toon.apply(holder);
    holder.scale.setScalar(0.35);
    this.jet = holder;
  }

  frame(t: number, aspect: number): Shot {
    const z = -t * VZ;
    const x = px(t);
    const y = py(t) + 1;
    const dx = 5 * 1.4 * Math.cos(1.4 * t);
    const roll = E.inOut(seg(t, 3.2, 3.8)) * TAU;
    this.jet.position.set(x, y, z);
    this.jet.rotation.set(0, Math.PI, 0);
    this.jet.rotateY(-dx * 0.03);
    this.jet.rotateZ(dx * 0.08 + roll);
    const lag = 0.22;
    aim(this.camera, V(px(t - lag) * 0.8, py(t - lag) + 2.2, z + 6.5), V(x, y + 0.3, z - 6), -dx * 0.03 - roll * 0.15);
    fit(this.camera, 62 + pulse(t, 3.5, 0.5) * 20, aspect);
    this.rings.forEach((r, i) => (r.rotation.z = t * 2 + i));
    const passed = RINGS.some((rt) => pulse(t, rt, 0.12) > 0);
    return {
      scene: this.scene,
      camera: this.camera,
      ink: 1.4,
      sky: ["#2f5dff", "#8fd3ff", "#fff1d6"],
      speed: 0.35 + (passed ? 0.5 : 0),
      impact: t >= 3.5 && t < 3.58 ? 1 : 0,
      flash: pulse(t, 3.58, 0.2),
    };
  }
}
const VZ = 26;
const px = (t: number) => 5 * Math.sin(1.4 * t);
const py = (t: number) => 1.2 * Math.sin(0.9 * t + 1);

/** Her window: the hole in the cabin wall (inner face at z = 0.05, facing +z into the cabin). */
export const WINDOW = { x: 0, y: 1.0, rx: 0.32, ry: 0.45, z: 0.05 };
/** The plane around her is drawn bigger than the airport's, so her wall fits inside the round body. */
const PLANE_SCALE = 1.6;
/** Fuselage axis (runs along x) and radius. The skin outside her window is at z = SKIN. */
const AXIS = { y: 1.03, z: 1.5 };
const RADIUS = 1.25 * 0.85 * PLANE_SCALE;
const SKIN = AXIS.z - Math.sqrt(RADIUS ** 2 - (WINDOW.y - AXIS.y) ** 2);
/** Where she sits, and where her face is (the camera keeps finding it). */
const SEAT_X = -0.12;
const FACE = V(SEAT_X, 0.98, 0.5);

/** The camera's path into the cabin: outside, through her window, round to the aisle beside her. */
const IN_PATH = new THREE.CatmullRomCurve3([
  V(0, 1.0, SKIN - 0.25),
  V(0.06, 1.0, 0.1),
  V(0.6, 1.03, 0.3),
  V(0.88, 1.05, 0.66),
  V(0.62, 1.02, 0.98),
]);
/**
 * And back out: a straight line from the aisle through her window, so the window only ever moves
 * toward the middle of the picture (it passes her head and the hole's edge with room to spare).
 */
const OUT_FROM = V(0.62, 1.02, 0.98);
const OUT_TO = V(-0.15, 1.0, -0.6);
const outAt = (k: number) => OUT_FROM.clone().lerp(OUT_TO, k);
/** Far along that line: where the camera ends up looking. */
const OUT_FAR = OUT_FROM.clone().lerp(OUT_TO, 3);

/** The city below drifts slowly; the clouds between drift faster, and rise as the plane comes down. */
const cityAt = (t: number) => V(-2 * t, -36, -40);
const cloudsAt = (t: number) => V(-6 * t, t > 4 ? (t - 4) * 4 : 0, 0);

/** Cabin timeline (seconds from the cut). */
export const CAB = {
  /** Flying at her plane from outside until the window fills the picture. */
  approach: 1.5,
  /** Through the glass and round to the aisle. */
  inside: 2.3,
  /** She turns to the camera ("LOOK!") and points. */
  look: 2.4,
  lookEnd: 3.3,
  /** The camera follows her finger back out through the window. */
  exit: 4.3,
  /** The destination's name. */
  name: 4.7,
  end: 6.2,
};
/** Where the city's landmark is when the show ends. */
const CITY_END = cityAt(CAB.end);

/**
 * Part two, her window seat. A flash cut to her plane from outside at sunset, and the camera flies
 * at one window: she's in it, hands on the glass. Through the glass and round to the aisle beside
 * her; she turns to the camera and points outside, and the camera follows her finger back out
 * through the window, past the wingtip and down to the city below.
 *
 * From outside, the plane's skin hides the window, so while the camera is outside the frame is
 * drawn twice: the whole plane, then (clipped to her window's oval) the same view with the plane's
 * body hidden, which shows the cabin through the hole.
 */
export class Cabin {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  private momo: Momo;
  private hull: THREE.Group;
  /** Everything aboard her plane, which flies on ahead once the camera has left it. */
  private ship: THREE.Group;
  private clouds: THREE.Group;
  private city: THREE.Group;

  constructor(toon: Toon, outfit: Outfit | undefined, livery: Livery, city: string) {
    lights(this.scene, "#ffd9b0", "#5a4a8a", 2.0);
    this.ship = group(this.scene);
    const s = this.ship;
    // The cabin wall with her window, just inside the skin.
    const shape = new THREE.Shape();
    shape.moveTo(-3.5, 0.15);
    shape.lineTo(3.5, 0.15);
    shape.lineTo(3.5, 1.85);
    shape.lineTo(-3.5, 1.85);
    const hole = new THREE.Path();
    hole.absellipse(WINDOW.x, WINDOW.y, WINDOW.rx, WINDOW.ry, 0, TAU, true, 0);
    shape.holes.push(hole);
    const wallG = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false, curveSegments: 32 });
    toon.owned.push(wallG);
    const wall = new THREE.Mesh(wallG, mat("#f3ead8"));
    wall.position.z = WINDOW.z;
    s.add(wall);
    const rimG = new THREE.TorusGeometry(1, 0.06, 10, 40);
    toon.owned.push(rimG);
    const rimM = mat("#cfc4b0");
    const rim = new THREE.Mesh(rimG, rimM);
    rim.scale.set(WINDOW.rx + 0.02, WINDOW.ry + 0.02, 1);
    rim.position.set(WINDOW.x, WINDOW.y, WINDOW.z + 0.13);
    s.add(rim);
    part(s, geo.box(7, 0.04, 2.6), mat("#6b5a8e"), 0, 0.14, 1.35);
    const seat = mat("#2c3a7a");
    part(s, geo.rbox(0.7, 0.12, 0.6, 0.05), seat, SEAT_X, 0.4, 0.55);
    part(s, geo.rbox(0.7, 0.8, 0.14, 0.06), seat, SEAT_X, 0.8, 0.95);
    part(s, geo.rbox(0.12, 0.08, 0.5, 0.03), seat, SEAT_X + 0.38, 0.62, 0.6);
    toon.apply(s);
    // Her own plane around her, nose toward +x, the wing just ahead of her window. Everything on
    // the outside of the skin is in `hull`, which the look-through shot hides.
    const hull = group(s);
    const plane = group(hull);
    airliner(plane, livery, false);
    // Its painted window strip would sit above her real window and its livery stripe across it (seen
    // from inside, through the glass): hide both and paint a row of windows at her height.
    plane.traverse((o) => {
      const p = ((o as THREE.Mesh).geometry as THREE.BoxGeometry | undefined)?.parameters;
      if (p && ((p.height === 0.2 && p.depth === 9.5) || (p.height === 0.16 && p.depth === 11))) o.visible = false;
    });
    plane.scale.setScalar(PLANE_SCALE);
    plane.rotation.y = Math.PI / 2;
    plane.position.set(5.5, AXIS.y - 2.4 * 0.85 * PLANE_SCALE, AXIS.z);
    const glass = mat("#3b4a6b");
    for (let x = -7; x <= 4; x++) {
      if (x === 0) continue;
      const wx = x * 1.05;
      // On the round body, a little in from where the skin is at her window's height.
      part(hull, geo.sphere(1, 12, 8), glass, wx, WINDOW.y, SKIN, {
        sx: WINDOW.rx * 0.85,
        sy: WINDOW.ry * 0.85,
        sz: 0.03,
        shadow: false,
      });
    }
    // The real window's frame, on the outside of the skin.
    const outer = new THREE.Mesh(rimG, rimM);
    outer.scale.set(WINDOW.rx + 0.04, WINDOW.ry + 0.04, 1);
    outer.position.set(WINDOW.x, WINDOW.y, SKIN - 0.02);
    hull.add(outer);
    toon.apply(hull);
    // The window's depth: a short tube from the wall's hole out to the skin, so there's no gap to
    // see the sky through between the two frames.
    const tubeG = new THREE.CylinderGeometry(1, 1, WINDOW.z - SKIN + 0.04, 40, 1, true);
    const tubeM = new THREE.MeshStandardMaterial({ color: "#e6dcc8", roughness: 0.85, side: THREE.DoubleSide });
    toon.owned.push(tubeG, tubeM);
    const tube = new THREE.Mesh(tubeG, tubeM);
    tube.rotation.x = Math.PI / 2;
    tube.scale.set(WINDOW.rx, 1, WINDOW.ry);
    tube.position.set(WINDOW.x, WINDOW.y, (WINDOW.z + SKIN - 0.02) / 2);
    s.add(toon.apply(tube));
    // The rest of the cabin, so the view in through her window shows a cabin behind her, not the sky
    // out the other side: the curved lining from under the floor, round the far side and over the
    // ceiling to the top of her wall, overhead bins, and the seats along the window beside hers
    // (none on the aisle side next to her, where the camera comes round).
    const lineG = new THREE.CylinderGeometry(1, 1, 7, 32, 1, true, -1.3, 4.0);
    const lineM = new THREE.MeshStandardMaterial({ color: "#efe6d4", roughness: 0.9, side: THREE.DoubleSide });
    toon.owned.push(lineG, lineM);
    const lining = new THREE.Mesh(lineG, lineM);
    lining.rotation.z = Math.PI / 2;
    lining.scale.set(1.62, 1, 1.62);
    lining.position.set(0, AXIS.y, AXIS.z);
    s.add(toon.apply(lining));
    const bin = mat("#e2d8c4");
    part(s, geo.rbox(7, 0.36, 0.6, 0.06), bin, 0, 1.98, 0.4);
    part(s, geo.box(7, 0.03, 0.03), mat("#bdb2a0"), 0, 1.8, 0.71);
    for (const dx of [-1.8, -0.9, 1.9, 2.8]) {
      part(s, geo.rbox(0.7, 0.12, 0.6, 0.05), seat, SEAT_X + dx, 0.4, 0.55);
      part(s, geo.rbox(0.7, 0.8, 0.14, 0.06), seat, SEAT_X + dx, 0.8, 0.95);
    }
    // Across the aisle, the seats along the other side.
    for (let x = -3; x <= 3; x += 0.9) part(s, geo.rbox(0.7, 0.8, 0.14, 0.06), seat, x, 0.8, 2.3);
    toon.apply(s);
    this.hull = hull;
    this.momo = momo(s, outfit, toon);
    this.momo.root.position.set(SEAT_X, 0.16, 0.5);
    this.momo.root.rotation.y = Math.PI;
    // Outside: the low sun, clouds below, the city further down.
    const sunG = new THREE.SphereGeometry(4, 20, 14);
    const sunM = new THREE.MeshBasicMaterial({ color: "#fff2c0" });
    toon.owned.push(sunG, sunM);
    const sun = new THREE.Mesh(sunG, sunM);
    sun.position.set(8, 6, -60);
    this.scene.add(sun);
    const white = toon.apply(new THREE.Mesh(geo.box(1, 1, 1), mat("#ffffff", { rough: 1 }))).material as THREE.Material;
    // A layer of clouds with a hole in it, right where the city is below at the end.
    this.clouds = group(this.scene);
    const gap = CITY_END.clone().sub(cloudsAt(CAB.end));
    for (let x = -90; x <= 110; x += 14)
      for (let z = -110; z <= 70; z += 14) {
        const i = (x * 7 + z * 13) & 0xffff;
        const cx = x + ((i * 37) % 9) - 4;
        const cz = z + ((i * 53) % 9) - 4;
        if (Math.hypot(cx - gap.x, cz - gap.z) < 32) continue;
        cloud(this.clouds, 3 + (i % 3), i, white).position.set(cx, -10 - (i % 3) * 2, cz);
      }
    this.city = cityBelow(this.scene, city);
    toon.apply(this.city);
  }

  /** The shots for cabin time `t`: one, or two while the camera is outside looking in. */
  frame(t: number, aspect: number): Shot[] {
    const m = this.momo;
    const cam = this.camera;
    this.clouds.position.copy(cloudsAt(t));
    this.city.position.copy(cityAt(t));
    this.ship.position.x = t > CAB.exit ? (t - CAB.exit) ** 2 * 28 : 0;
    // Once it has flown on, it's gone (its tail would cross the top of the picture).
    this.ship.visible = t < CAB.exit + 0.25;
    let fov = 45;
    if (t < CAB.approach) {
      // From outside her plane, flying at her window. She has her hands on the glass.
      const k = E.inOut(seg(t, 0, CAB.approach));
      pose(m, { sit: 1, reach: 0.8, lean: 0.15, squint: seg(t, 0.9, 1.3) });
      const from = V(3.2, 2.2, -6.5);
      const to = IN_PATH.getPoint(0);
      aim(
        cam,
        from.lerp(to, k),
        V(lerp(0.8, FACE.x, k), lerp(0.6, FACE.y, k), lerp(0.05, FACE.z, k)),
        lerp(0.12, 0, k),
      );
      fov = lerp(50, 45, k);
    } else if (t < CAB.inside) {
      // Through the glass and round beside her.
      const k = E.inOut(seg(t, CAB.approach, CAB.inside));
      pose(m, { sit: 1, reach: 0.8 * (1 - k), lean: 0.15, squint: 1 - k });
      aim(cam, IN_PATH.getPoint(k), FACE.clone(), 0);
    } else if (t < CAB.lookEnd) {
      // She turns to us and points outside.
      const k = E.out(seg(t, CAB.look - 0.1, CAB.look + 0.15));
      pose(m, { sit: 1, point: 0.9 * k, squint: k, lean: 0.1 });
      m.head.rotation.y = -1.45 * k;
      const drift = seg(t, CAB.inside, CAB.lookEnd);
      aim(cam, IN_PATH.getPoint(1).add(V(0, 0, -0.08 * drift)), FACE.clone().add(V(0, -0.03, 0)), 0);
      fov = 42;
    } else {
      pose(m, { sit: 1, point: 0.9, squint: 1, lean: 0.1 });
      m.head.rotation.y = -1.45 * (1 - E.inOut(seg(t, CAB.lookEnd, CAB.lookEnd + 0.35)));
      if (t < CAB.exit) {
        // Follow her finger: the gaze slides steadily from her face to far outside the window.
        const k = E.inOut(seg(t, CAB.lookEnd, CAB.exit));
        aim(cam, outAt(k), FACE.clone().lerp(OUT_FAR, E.out(Math.min(1, k * 1.6))), 0);
        fov = lerp(42, 55, k);
      } else {
        // Her plane flies on; the camera rises and looks down through the hole in the clouds at
        // the city's landmark.
        const out = E.inOut(seg(t, CAB.exit, CAB.end));
        const look = cityAt(t).add(V(0, 4, 0));
        aim(
          cam,
          outAt(1).lerp(CITY_END.clone().add(V(-4, 41, 22)), out),
          OUT_FAR.clone().lerp(look, E.inOut(Math.min(1, out * 1.3))),
          0,
        );
        fov = 55;
      }
    }
    fit(cam, fov, aspect);
    const shot: Shot = {
      scene: this.scene,
      camera: cam,
      inkColor: "#1d1a4a",
      ink: 1.4,
      sky: ["#6d6bd8", "#ff9fb0", "#ffd9a0"],
      flash: pulse(t, 0, 0.3),
      before: () => (this.hull.visible = true),
    };
    if (cam.position.z > SKIN - 0.02) return [shot];
    // Outside: her window shows the cabin through the skin.
    return [shot, { ...shot, oval: this.windowOval(), before: () => (this.hull.visible = false) }];
  }

  /** Her window (the frame on the skin) as an ellipse on screen, in fractions of width and height. */
  private windowOval(): [number, number, number, number] {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const p = (x: number, y: number) => V(x, y, SKIN).project(cam);
    const l = p(WINDOW.x - WINDOW.rx, WINDOW.y);
    const r = p(WINDOW.x + WINDOW.rx, WINDOW.y);
    const b = p(WINDOW.x, WINDOW.y - WINDOW.ry);
    const tp = p(WINDOW.x, WINDOW.y + WINDOW.ry);
    return [(l.x + r.x) / 4 + 0.5, (b.y + tp.y) / 4 + 0.5, Math.abs(r.x - l.x) / 4, Math.abs(tp.y - b.y) / 4];
  }
}
