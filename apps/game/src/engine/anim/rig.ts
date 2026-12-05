import type * as THREE from "three";

interface Channel {
  get(): number;
  set(v: number): void;
  /** A plain number on the rig (not a joint): starts every frame at 0. */
  value: boolean;
}

const PROPS: Record<string, (o: THREE.Object3D) => Pick<Channel, "get" | "set">> = {
  rx: (o) => ({ get: () => o.rotation.x, set: (v) => (o.rotation.x = v) }),
  ry: (o) => ({ get: () => o.rotation.y, set: (v) => (o.rotation.y = v) }),
  rz: (o) => ({ get: () => o.rotation.z, set: (v) => (o.rotation.z = v) }),
  x: (o) => ({ get: () => o.position.x, set: (v) => (o.position.x = v) }),
  y: (o) => ({ get: () => o.position.y, set: (v) => (o.position.y = v) }),
  z: (o) => ({ get: () => o.position.z, set: (v) => (o.position.z = v) }),
  sx: (o) => ({ get: () => o.scale.x, set: (v) => (o.scale.x = v) }),
  sy: (o) => ({ get: () => o.scale.y, set: (v) => (o.scale.y = v) }),
  sz: (o) => ({ get: () => o.scale.z, set: (v) => (o.scale.z = v) }),
};
/** Mirroring left and right flips these. */
const FLIPPED = new Set(["ry", "rz", "x"]);

/**
 * The animatable parts of one character, by name. A channel is `<joint>.<prop>` (`armR.rx`,
 * `body.y`, `head.sz`…) for joints added with `joint()`; any other name is a plain number that
 * lives on the rig (`crouch`, `reachR`, `hand.lift`…) for solvers and game code to read.
 *
 * Clips are layered over the character's own procedural animation, which knows nothing about them:
 * everything written here in a frame is undone by `restore()` at the start of the next, before the
 * procedural code runs. So that code's own eased values carry on as if nothing had happened.
 */
export class Rig {
  private joints = new Map<string, THREE.Object3D>();
  private chans = new Map<string, Channel>();
  private values = new Map<string, number>();
  private saved = new Map<Channel, number>();
  private mirrors = new Map<string, { name: string; sign: number }>();
  private pairs = new Map<string, string>();
  private flippedValues = new Set<string>();

  joint(name: string, o: THREE.Object3D) {
    this.joints.set(name, o);
    return this;
  }

  /** `a` and `b` swap when a clip plays mirrored (left arm, right arm). */
  pair(a: string, b: string) {
    this.pairs.set(a, b);
    this.pairs.set(b, a);
    return this;
  }

  /** Value channels that change sign when mirrored (anything measured sideways). */
  sideways(...names: string[]) {
    for (const n of names) this.flippedValues.add(n);
    return this;
  }

  private chan(name: string): Channel {
    let c = this.chans.get(name);
    if (c) return c;
    const dot = name.lastIndexOf(".");
    const joint = dot > 0 ? this.joints.get(name.slice(0, dot)) : undefined;
    const prop = dot > 0 ? PROPS[name.slice(dot + 1)] : undefined;
    if (joint && prop) c = { ...prop(joint), value: false };
    else c = { get: () => this.values.get(name) ?? 0, set: (v) => void this.values.set(name, v), value: true };
    this.chans.set(name, c);
    return c;
  }

  get(name: string) {
    return this.chan(name).get();
  }

  /** Set a channel for this frame only. */
  set(name: string, v: number) {
    const c = this.chan(name);
    if (!c.value && !this.saved.has(c)) this.saved.set(c, c.get());
    c.set(v);
  }

  /** Move a channel toward `v` by weight `w` (or add `v * w` to it). */
  blend(name: string, v: number, w: number, add = false, mirror = false) {
    if (mirror) {
      const m = this.mirrored(name);
      name = m.name;
      v *= m.sign;
    }
    const cur = this.get(name);
    this.set(name, add ? cur + v * w : cur + (v - cur) * w);
  }

  private mirrored(name: string) {
    let m = this.mirrors.get(name);
    if (!m) {
      const dot = name.lastIndexOf(".");
      const joint = dot > 0 ? name.slice(0, dot) : name;
      const prop = dot > 0 ? name.slice(dot + 1) : "";
      const other = this.pairs.get(joint);
      const isJoint = this.joints.has(joint);
      const sign = (isJoint ? FLIPPED.has(prop) : this.flippedValues.has(name)) ? -1 : 1;
      m = { name: other ? (prop ? `${other}.${prop}` : other) : name, sign };
      this.mirrors.set(name, m);
    }
    return m;
  }

  /** Undo last frame's writes. Call before the character's own animation code runs. */
  restore() {
    for (const [c, v] of this.saved) c.set(v);
    this.saved.clear();
    this.values.clear();
  }
}
