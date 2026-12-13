import * as THREE from "three";
import type { Fx } from "./context";

/**
 * The smell of food she carries: two faint ribbons of scent that twist around each other as they
 * rise from her hand, with the odd sparkle. Each bit of scent stays where it left the food, so when
 * she walks it trails behind her and when she stands still it curls straight up.
 *
 * Which foods smell, and of what colors, is `ITEMS[kind].aroma`. Keep it subtle: it should hint
 * that the bread smells good, not cover the screen.
 */

/** The colors of one food's smell: near the food, and where it thins out. */
export interface Aroma {
  near: THREE.ColorRepresentation;
  far: THREE.ColorRepresentation;
}

const STRANDS = 2;
/** Ribbon half-width in meters at its widest. */
const WIDTH = 0.04;
/** Seconds a bit of scent lasts. */
const LIFE = 1.2;
/** Upward drift (m/s). */
const RISE = 0.5;
/** Curl radius when it leaves the food, and how much it widens per second. */
const RADIUS0 = 0.025;
const RADIUS_GROW = 0.1;
/** Radians the curl turns per second of age (how squiggly), and how fast the whole curl spins. */
const CURL = 6;
const SPIN = 2;
/** How far it bobs up and down along its length (m), so a trail behind her waves. */
const WAVE = 0.06;
const OPACITY = 0.4;
/** White core along the middle of each ribbon (0..1). */
const CORE = 0.3;
/** Sparkles per second. */
const SPARKLES = 1.5;

const STEP = 1 / 30; // seconds between scent points
const POINTS = Math.ceil(LIFE / STEP) + 2; // per strand, including the food itself

type Pt = { pos: THREE.Vector3; t0: number };

const vert = /* glsl */ `
  attribute vec3 dir;
  attribute float side;
  attribute float width;
  attribute float age;
  varying float vAge;
  varying float vSide;
  void main() {
    // Widen the ribbon sideways, facing the camera.
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec3 toCam = normalize(cameraPosition - wp.xyz);
    vec3 s = cross(normalize(dir), toCam);
    float l = length(s);
    s = l > 1e-4 ? s / l : vec3(1.0, 0.0, 0.0);
    wp.xyz += s * side * width;
    vAge = age;
    vSide = side;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const frag = /* glsl */ `
  uniform vec3 near;
  uniform vec3 far;
  uniform float opacity;
  uniform float core;
  varying float vAge;
  varying float vSide;
  void main() {
    float across = abs(vSide);
    // Soft edges, fade in right at the food and out as it thins.
    float a = smoothstep(1.0, 0.45, across) * smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.45, 1.0, vAge));
    vec3 c = mix(near, far, smoothstep(0.0, 0.9, vAge));
    c = mix(c, vec3(1.0), core * (1.0 - smoothstep(0.0, 0.55, across)));
    gl_FragColor = vec4(c, a * opacity);
    if (gl_FragColor.a < 0.003) discard;
  }
`;

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

/** Scent coming off whatever food she holds. Lives under the world root, so travel disposes it. */
export class Scent {
  private strands: Pt[][] = [];
  private emitT = 0;
  private sparkT = 0;
  private mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;

  constructor(
    parent: THREE.Object3D,
    private fx: Fx,
  ) {
    for (let s = 0; s < STRANDS; s++) this.strands.push([]);

    // Two vertices per point (left and right), widened toward the camera in the shader.
    const n = STRANDS * POINTS * 2;
    const g = new THREE.BufferGeometry();
    const dyn = (size: number) =>
      new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", dyn(3));
    g.setAttribute("dir", dyn(3));
    g.setAttribute("width", dyn(1));
    g.setAttribute("age", dyn(1));
    const side = new Float32Array(n);
    for (let i = 0; i < n; i++) side[i] = i % 2 ? 1 : -1;
    g.setAttribute("side", new THREE.BufferAttribute(side, 1));
    const idx: number[] = [];
    for (let s = 0; s < STRANDS; s++) {
      for (let i = 0; i < POINTS - 1; i++) {
        const a = (s * POINTS + i) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        near: { value: new THREE.Color() },
        far: { value: new THREE.Color() },
        opacity: { value: OPACITY },
        core: { value: CORE },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.name = "scent";
    this.mesh.userData.dynamic = true;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** `hand` = where the food is, `aroma` = its smell (null = not food: the scent just fades out). */
  update(dt: number, t: number, hand: THREE.Vector3, aroma: Aroma | null) {
    // Both strands emit and expire together. Keep the fading tail after she drops the food.
    if (!aroma && !this.strands[0].length && !this.mesh.visible) return;
    if (aroma) {
      (this.mat.uniforms.near.value as THREE.Color).set(aroma.near);
      (this.mat.uniforms.far.value as THREE.Color).set(aroma.far);
    }
    const smelly = aroma !== null;

    // Leave a scent point every STEP seconds on each strand, and forget the ones that faded.
    if (smelly) {
      this.emitT -= dt;
      while (this.emitT <= 0) {
        this.emitT += STEP;
        for (const pts of this.strands) {
          pts.unshift({ pos: hand.clone(), t0: t + this.emitT - STEP });
          if (pts.length > POINTS - 1) pts.length = POINTS - 1;
        }
      }
    } else this.emitT = 0;
    for (const pts of this.strands) while (pts.length && t - pts[pts.length - 1].t0 > LIFE) pts.pop();

    this.updateRibbons(t, hand, smelly);
    if (smelly) this.sparkle(dt, t);
  }

  /** Where a bit of scent that left the food at `p0` is after `age` seconds, on strand `s`. */
  private at(out: THREE.Vector3, p0: THREE.Vector3, age: number, s: number, t: number) {
    const r = RADIUS0 + RADIUS_GROW * age;
    const th = (s / STRANDS) * Math.PI * 2 + CURL * age - SPIN * t;
    // Rises a little faster at first, then lingers; a breath of breeze pushes it sideways.
    const bob = Math.sin(CURL * 0.45 * age - t * 3 + s * 2.1) * WAVE * Math.min(1, age * 1.5);
    const up = RISE * age * (1.25 - 0.25 * Math.min(1, age / LIFE)) + 0.04 + bob;
    return out.set(p0.x + Math.cos(th) * r + 0.06 * age, p0.y + up, p0.z + Math.sin(th) * r + 0.03 * age);
  }

  private updateRibbons(t: number, hand: THREE.Vector3, smelly: boolean) {
    const g = this.mesh.geometry;
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const dir = g.getAttribute("dir") as THREE.BufferAttribute;
    const width = g.getAttribute("width") as THREE.BufferAttribute;
    const age = g.getAttribute("age") as THREE.BufferAttribute;
    let any = false;
    for (let s = 0; s < STRANDS; s++) {
      const pts = this.strands[s];
      // Point 0 is the food itself (while she holds it), then the scent from newest to oldest.
      const ptAt = (i: number): Pt | null => (smelly ? (i === 0 ? null : pts[i - 1]) : pts[i]);
      const count = Math.min(POINTS, pts.length + (smelly ? 1 : 0));
      let last = 0;
      for (let i = 0; i < POINTS; i++) {
        const v = (s * POINTS + i) * 2;
        if (i >= count || count < 2) {
          // Unused: collapse onto the last point with no width.
          for (const k of [v, v + 1]) {
            pos.setXYZ(k, pos.getX(last), pos.getY(last), pos.getZ(last));
            width.setX(k, 0);
            age.setX(k, 1);
          }
          continue;
        }
        const p = ptAt(i);
        const a = p ? t - p.t0 : 0;
        this.at(tmpA, p ? p.pos : hand, a, s, t);
        // Direction along the ribbon, toward the next (older) point.
        const q = i + 1 < count ? ptAt(i + 1) : null;
        if (q) this.at(tmpB, q.pos, t - q.t0, s, t).sub(tmpA);
        else tmpB.set(0, 1, 0);
        const u = Math.min(1, a / LIFE);
        // Thin at the food, widest a third of the way up, thinner again as it fades.
        const w = WIDTH * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, u * 1.5)) ** 0.7) * (0.6 + 0.4 * u);
        for (const k of [v, v + 1]) {
          pos.setXYZ(k, tmpA.x, tmpA.y, tmpA.z);
          dir.setXYZ(k, tmpB.x, tmpB.y, tmpB.z);
          width.setX(k, w);
          age.setX(k, u);
        }
        last = v;
        any = true;
      }
    }
    for (const at of [pos, dir, width, age]) at.needsUpdate = true;
    this.mesh.visible = any;
  }

  /** Now and then a tiny sparkle floats out of the scent. */
  private sparkle(dt: number, t: number) {
    this.sparkT -= dt * SPARKLES;
    while (this.sparkT <= 0) {
      this.sparkT += 0.5 + Math.random();
      const s = Math.floor(Math.random() * STRANDS);
      const pts = this.strands[s];
      const p = pts[Math.floor(Math.random() * pts.length * 0.7)];
      if (!p) break;
      const at = this.at(new THREE.Vector3(), p.pos, t - p.t0, s, t).add(
        tmpB.set((Math.random() - 0.5) * 0.15, 0, (Math.random() - 0.5) * 0.15),
      );
      this.fx.sparkle.spawn(
        at,
        new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.25 + Math.random() * 0.3, (Math.random() - 0.5) * 0.2),
        {
          life: 0.9,
          size: 0.015 + Math.random() * 0.012,
          color: Math.random() < 0.5 ? "#fff3b0" : "#ffd25a",
        },
      );
    }
  }
}
