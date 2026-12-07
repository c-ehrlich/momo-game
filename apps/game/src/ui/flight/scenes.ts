import * as THREE from "three";
import { geo, mat, part, group } from "../../engine/kit";
import type { Outfit } from "../../game/family/types";
import { airliner, type Livery } from "../../game/worlds/airport/planes";
import { fit, type Shot } from "./fx";
import { blocks, cloud, lights, momo, pose, Toon, type Momo } from "./models";
import { E, seg, pulse } from "./ease";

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
 * Part one: a chase camera behind her plane, weaving between cloud pillars and through gold rings,
 * in chunky colour dither. A barrel roll through the big ring hits an impact frame.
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
      look: "dither",
      cell: 3.5,
      ink: 1.4,
      pal: ["#1b1530", "#000000", "#000000", "#ffffff"],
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

/** Where her window is, in the cabin scene (the hole in the wall at z = 0.05). */
export const WINDOW = { x: 0, y: 1.0, rx: 0.32, ry: 0.45, z: 0.05 };

/**
 * Part two: inside the cabin in soft halftone, she sits at the window in sunset light, hands on the
 * glass, then turns and points. The camera pushes out through the window into full colour, past
 * the wing and down to the city below.
 */
export class Cabin {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  private momo: Momo;
  private clouds: THREE.Group;
  private city: THREE.Group;

  constructor(toon: Toon, outfit: Outfit | undefined, livery: Livery) {
    const s = this.scene;
    lights(s, "#ffd9b0", "#5a4a8a", 2.0);
    // The cabin wall with an oval window, facing +z (inside).
    const shape = new THREE.Shape();
    shape.moveTo(-3, -1);
    shape.lineTo(3, -1);
    shape.lineTo(3, 3);
    shape.lineTo(-3, 3);
    const hole = new THREE.Path();
    hole.absellipse(WINDOW.x, WINDOW.y, WINDOW.rx, WINDOW.ry, 0, TAU, true, 0);
    shape.holes.push(hole);
    const wallG = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false, curveSegments: 32 });
    const wall = new THREE.Mesh(wallG, mat("#f3ead8"));
    wall.position.z = WINDOW.z;
    s.add(wall);
    const rimG = new THREE.TorusGeometry(1, 0.06, 10, 40);
    const rim = new THREE.Mesh(rimG, mat("#cfc4b0"));
    rim.scale.set(0.34, 0.47, 1);
    rim.position.set(WINDOW.x, WINDOW.y, 0.18);
    s.add(rim);
    const seat = mat("#2c3a7a");
    part(s, geo.rbox(0.7, 0.12, 0.6, 0.05), seat, -0.28, 0.4, 0.55);
    part(s, geo.rbox(0.7, 0.8, 0.14, 0.06), seat, -0.28, 0.8, 0.95);
    part(s, geo.rbox(0.12, 0.08, 0.5, 0.03), seat, 0.1, 0.62, 0.6);
    toon.apply(s);
    // Her own plane around her: from inside its skin is culled, outside it shows.
    const plane = group(s);
    airliner(plane, livery, false);
    toon.apply(plane);
    plane.rotation.y = Math.PI / 2;
    // The wing sits just ahead of her window: a tip shows as the camera leaves, not a wall of wing.
    plane.position.set(3, -1.01, 1.06);
    this.momo = momo(s, outfit, toon);
    this.momo.root.position.set(-0.28, 0.16, 0.5);
    this.momo.root.rotation.y = Math.PI;
    // Outside: the low sun, clouds below, the city further down.
    const sunG = new THREE.SphereGeometry(4, 20, 14);
    const sunM = new THREE.MeshBasicMaterial({ color: "#fff2c0" });
    toon.owned.push(sunG, sunM);
    const sun = new THREE.Mesh(sunG, sunM);
    sun.position.set(8, 6, -60);
    s.add(sun);
    const white = toon.apply(new THREE.Mesh(geo.box(1, 1, 1), mat("#ffffff", { rough: 1 }))).material as THREE.Material;
    this.clouds = group(s);
    for (let i = 0; i < 24; i++)
      cloud(this.clouds, 3 + (i % 3), i + 9, white).position.set(
        ((i * 53) % 120) - 60,
        -10 - (i % 3) * 2,
        -((i * 29) % 70) - 6,
      );
    this.city = blocks(s, 120, 120, ["#ff8a9a", "#ffd166", "#8fa8ff", "#7bd389"], 11);
    toon.apply(this.city);
    this.city.position.set(0, -40, -40);
  }

  frame(t: number, aspect: number): Shot {
    const m = this.momo;
    const cam = this.camera;
    this.clouds.position.x = -t * 6;
    this.clouds.position.y = t > 4 ? (t - 4) * 4 : 0;
    this.city.position.x = -t * 2;
    let fov = 45;
    if (t < 2.2) {
      const k = seg(t, 0, 2.2);
      pose(m, { sit: 1, reach: E.inOut(seg(t, 0.5, 1.4)) * 0.75, lean: 0.15 * E.inOut(seg(t, 0.5, 1.4)) });
      aim(cam, V(lerp(1.0, 0.8, k), lerp(1.2, 1.12, k), lerp(1.25, 1.0, k)), V(-0.12, 0.98, 0.15), 0.04);
      fov = 42;
    } else if (t < 3.0) {
      const k = E.out(seg(t, 2.2, 2.45));
      pose(m, { sit: 1, point: 0.9, squint: k, lean: 0.1 });
      m.head.rotation.y = -1.45 * k;
      aim(cam, V(0.55, 1.0, 0.95), V(-0.2, 0.95, 0.35), -0.1);
      fov = 40;
    } else {
      pose(m, { sit: 1, point: 0.9, squint: 1, lean: 0.1 });
      m.head.rotation.y = -1.45 * (1 - seg(t, 3.0, 3.3));
      const k = E.inOut(seg(t, 3.0, 4.2));
      const out = E.inOut(seg(t, 4.2, 6));
      if (t < 4.2) {
        aim(
          cam,
          V(lerp(0.55, 0, Math.min(1, k * 1.8)), 1.0, lerp(0.95, -0.9, k)),
          V(lerp(-0.2, 0, k), lerp(0.95, 0.7, k), -3),
          0,
        );
        fov = lerp(40, 60, k);
      } else {
        aim(
          cam,
          V(lerp(0, -12, out), lerp(1.0, 11, out), lerp(-0.9, -20, out)),
          V(lerp(0, 3, out), lerp(0.7, -12, out), lerp(-3, -8, out)),
          out * 0.25,
        );
        fov = 60;
      }
    }
    fit(cam, fov, aspect);
    const outside = t > 3.55;
    return {
      scene: this.scene,
      camera: cam,
      look: outside ? "ink" : "halftone",
      pal: ["#1d1a4a", "#ff5a7a", "#ffb36b", "#fff4e0"],
      cell: 4.5,
      ink: 1.4,
      sky: outside ? ["#6d6bd8", "#ff9fb0", "#ffd9a0"] : ["#4b4aa8", "#ff8fa3", "#ffcf8a"],
      flash: pulse(t, 3.62, 0.3),
    };
  }

  /**
   * Starts nose-up against the window and eases back to where `frame` put the camera, so the
   * picture before seems to shrink into her window.
   */
  pullBack(k: number) {
    if (k >= 1) return;
    const cam = this.camera;
    const end = cam.quaternion.clone();
    const fov = cam.fov;
    // Back away from the glass while the gaze slides from the window to her, so the window stays
    // in the picture the whole way (it's where part one is still playing).
    const at = (cam.userData.at as THREE.Vector3).clone();
    cam.position.lerpVectors(V(WINDOW.x, WINDOW.y, 0.75), cam.position, k);
    cam.lookAt(at.lerpVectors(V(WINDOW.x, WINDOW.y, WINDOW.z), at, k));
    cam.quaternion.slerp(end, k * k * k);
    cam.fov = lerp(Math.min(fov, 40), fov, k);
    cam.updateProjectionMatrix();
  }

  /** The window as an ellipse on screen (fractions of width and height), for clipping part one into it. */
  windowOval(): [number, number, number, number] {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const p = (x: number, y: number) => V(x, y, WINDOW.z).project(cam);
    const l = p(WINDOW.x - WINDOW.rx, WINDOW.y);
    const r = p(WINDOW.x + WINDOW.rx, WINDOW.y);
    const b = p(WINDOW.x, WINDOW.y - WINDOW.ry);
    const tp = p(WINDOW.x, WINDOW.y + WINDOW.ry);
    return [(l.x + r.x) / 4 + 0.5, (b.y + tp.y) / 4 + 0.5, Math.abs(r.x - l.x) / 4, Math.abs(tp.y - b.y) / 4];
  }
}
