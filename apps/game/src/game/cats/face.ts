import * as THREE from "three";
import { geo, group, mat, mergeChildren, part } from "../../engine/kit";
import type { Clay, V } from "./clay";

/** Matrix from a position, Euler angles and scale. */
export function at(p: V, r: V = [0, 0, 0], s: V = [1, 1, 1]) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
    new THREE.Vector3(...s),
  );
}

const Z = new THREE.Vector3(0, 0, 1);

/** A frame on the skin seen from the front at (x, y): +Z points out of it, `lift` meters off. */
export function onFace(c: Clay, x: number, y: number, lift = 0, flat = 0) {
  const h = c.hit([x, y, 0.6], [0, 0, -1]);
  // `flat` turns the frame back toward straight ahead (0 = lies on the skin, 1 = faces the front).
  const n = h.n.clone().lerp(Z, flat).normalize();
  return { p: h.p.clone().addScaledVector(h.n, lift), q: new THREE.Quaternion().setFromUnitVectors(Z, n) };
}

/** Matrix for a piece lying on the face at (x, y), rolled by `rz` and scaled. */
export function pinned(c: Clay, x: number, y: number, s: V, rz = 0, lift = 0, flat = 0) {
  const f = onFace(c, x, y, lift, flat);
  const q = f.q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, rz));
  return new THREE.Matrix4().compose(f.p, q, new THREE.Vector3(...s));
}

/**
 * An ear pointing up (+Y), opening to the front (+Z): `w` half its width, `h` tall, `d` how deep.
 * `round` 0 is a sharp triangle, 1 a dome. `inner` is the smaller, flatter lining to put in it.
 */
export function earGeo(w: number, h: number, d: number, round: number, inner = false) {
  const rows = 5;
  const seg = 10;
  const g = new THREE.CylinderGeometry(1, 1, 1, seg, rows, false);
  const p = g.attributes.position;
  const k = inner ? 0.66 : 1;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5;
    const r = (1 - t) ** THREE.MathUtils.lerp(0.92, 0.5, round) * k;
    const x = p.getX(i) * r * w;
    let z = p.getZ(i) * (1 - t * 0.75) * (inner ? 0.35 : 1) * d * (r > 0 ? 1 : 0);
    // Hollow at the front.
    if (!inner && z > 0) z *= 0.35;
    if (inner) z += d * 0.22 * (1 - t);
    p.setXYZ(i, x, (inner ? 0.05 + t * 0.76 : t) * h, z);
  }
  g.computeVertexNormals();
  return g;
}

export interface EyeSpec {
  /** Where on the face (body space), size and tilt. */
  x: number;
  y: number;
  rx: number;
  ry: number;
  tilt?: number;
  /** Turned toward the front this much (see `onFace`). */
  flat?: number;
  iris?: string;
  dark: string;
  /** Pupil width and height as a share of the eye (only with an iris). */
  pupil?: [number, number];
  /** Outline around the eye. */
  liner?: string;
  shine: number;
  /** Closed eyes: size and thickness of the arcs, and their color (light on dark fur). */
  arc: [number, number];
  lash: string;
}

/** Open and closed eyes, on their own joints so they can blink and smile. */
export function eyes(c: Clay, head: THREE.Object3D, joint: V, e: EyeSpec) {
  const open = group(head, 0, e.y - joint[1], 0);
  const shut = group(head, 0, e.y - joint[1], 0);
  const sleep = group(head, 0, e.y - joint[1], 0);
  shut.visible = sleep.visible = false;
  const o = new THREE.Vector3(0, e.y, joint[2]);
  const add = (
    to: THREE.Object3D,
    f: ReturnType<typeof onFace>,
    g: THREE.BufferGeometry,
    color: string,
    p: V,
    s: V,
    rz = 0,
  ) => {
    const m = part(to, g, mat(color, { rough: 0.5 }), 0, 0, 0, { shadow: false });
    const q = f.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, rz));
    m.position
      .set(...p)
      .applyQuaternion(q)
      .add(f.p)
      .sub(o);
    m.quaternion.copy(q);
    m.scale.set(...s);
  };
  const ball = geo.sphere(1, 14, 8);
  const arc = arcGeo();
  for (const s of [1, -1]) {
    const f = onFace(c, s * e.x, e.y, 0, e.flat ?? 0.35);
    const rz = -s * (e.tilt ?? 0);
    const depth = Math.min(e.rx, e.ry) * 0.42;
    if (e.liner) add(open, f, ball, e.liner, [0, 0, -depth * 0.35], [e.rx * 1.2, e.ry * 1.2, depth], rz);
    add(open, f, ball, e.iris ?? e.dark, [0, 0, 0], [e.rx, e.ry, depth], rz);
    if (e.iris) {
      const [pw, ph] = e.pupil ?? [0.5, 0.8];
      add(open, f, ball, e.dark, [0, 0, depth * 0.38], [e.rx * pw, e.ry * ph, depth * 0.75]);
    }
    // Both shines on the same side: one light.
    const lift = depth * 0.98;
    add(
      open,
      f,
      geo.sphere(1, 6, 4),
      "#ffffff",
      [e.rx * 0.3, e.ry * 0.38, lift],
      [e.shine, e.shine * 1.15, depth * 0.3],
    );
    add(
      open,
      f,
      geo.sphere(1, 6, 4),
      "#ffffff",
      [-e.rx * 0.3, -e.ry * 0.4, lift * 0.9],
      [e.shine * 0.45, e.shine * 0.45, depth * 0.25],
    );
    const line: V = [e.arc[0], e.arc[0] * 0.85, e.arc[1] * 4];
    add(shut, f, arc, e.lash, [0, -e.ry * 0.25, depth * 0.1], line);
    // Asleep: the lids hang down, on the skin a little lower.
    const g = onFace(c, s * e.x, e.y - e.ry * 0.45, 0, 0);
    add(sleep, g, arc, e.lash, [0, e.ry * 0.3, depth * 0.1], line, Math.PI);
  }
  mergeChildren(open, new Set(), true);
  mergeChildren(shut, new Set(), true);
  mergeChildren(sleep, new Set(), true);
  return { eyes: open, happyEyes: shut, sleepEyes: sleep };
}

/** Half a ring with few triangles (`geo.torus` is for bigger things). */
let ring: THREE.TorusGeometry | null = null;
const arcGeo = () => (ring ??= new THREE.TorusGeometry(1, 0.24, 5, 10, Math.PI));

/** A little "ω" mouth under the nose, at (0, y). */
export function mouth(c: Clay, y: number, r: number, tube: number, color: string) {
  const g = new THREE.TorusGeometry(r, tube, 5, 8, Math.PI);
  for (const s of [1, -1]) c.piece("head", g, color, pinned(c, s * r * 0.96, y, [1, 1, 1], Math.PI, 0, 0.5));
}

/** Whiskers: `n` thin hairs a side, fanning out from (x, y). */
export function whiskers(c: Clay, x: number, y: number, len: number, r: number, color: string, n = 2, spread = 0.22) {
  const g = geo.cone(r, 1, 4);
  for (const s of [1, -1])
    for (let i = 0; i < n; i++) {
      const f = onFace(c, s * x, y - (i - (n - 1) / 2) * 0.011);
      const up = -(i - (n - 1) / 2) * spread;
      const d = new THREE.Vector3(s, up, -0.12).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      f.p.addScaledVector(d, len / 2 - 0.004);
      c.piece("head", g, color, new THREE.Matrix4().compose(f.p, q, new THREE.Vector3(1, len, 1)));
    }
}
