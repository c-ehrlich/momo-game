import * as THREE from "three";
import { seeded } from "../../engine/kit";
import {
  Mesher,
  add,
  along,
  ball,
  barkShader,
  branch,
  flake,
  grow,
  heading,
  insidePuff,
  leafShader,
  puffShape,
  tip,
  tube,
  waves,
  type Limb,
  type Palette,
  type Puff,
  type Rnd,
} from "./mesh";

/**
 * The trees, each grown from a recipe: a trunk, limbs that branch out of it, puffs of leaves on the
 * ends, and whatever else the kind has (fruit, twigs, petals on the ground). Every kind comes in a
 * few variants (a different seed, sometimes a different palette), so a row of them isn't a row of
 * clones. Sizes are meters at scale 1.
 */

export const TREE_KINDS = ["keyaki", "sakura", "kaki", "momiji", "matsu", "linden", "raintree"] as const;
export type TreeKind = (typeof TREE_KINDS)[number];

/** Variants per kind. */
export const VARIANTS = 3;

export interface TreeModel {
  /** Trunk and branches. */
  wood: THREE.BufferGeometry;
  /** Leaves, and fruit, flowers or fallen petals. */
  crown: THREE.BufferGeometry;
  /** The trunk, for its collider: radius, and how high it goes before it splits. */
  trunk: { r: number; h: number };
  height: number;
  /** How far the crown reaches out from the trunk. */
  spread: number;
  /** Middle of each fruit hanging in the crown (kaki). */
  fruit: THREE.Vector3[];
}

export interface GrowOpts {
  /** Hang the fruit in the crown (default). Off when the level adds its own fruit at `fruit`. */
  fruit?: boolean;
  /** The lighter build for trees seen only from afar: coarser puffs and limbs. */
  lite?: boolean;
  /** Keep the branches inside the leaves (for a crown that fades to see-through). */
  seeThrough?: boolean;
}

/** One limb with how to draw it. */
interface Wood {
  l: Limb;
  sides: number;
  cap?: boolean;
  flare?: boolean;
}

interface Recipe {
  wood: Wood[];
  puffs: Puff[];
  palettes: readonly Palette[];
  bark: [string, string, number?];
  trunk: Limb;
  /** Leaf shading contrast (1 = normal). */
  contrast?: number;
  /** Extra bits in the crown, colored by `leaf` where they're leafy. */
  /** Fruit, flowers and the like, added to the crown (`lite`: the build for trees far away). */
  extras?: (m: Mesher, lite: boolean) => void;
  fruit?: THREE.Vector3[];
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;
const between = (rnd: Rnd, a: number, b: number) => lerp(a, b, rnd());

/** A puff of radius `r` (`squash` = its height over its width). */
const puff = (c: THREE.Vector3, r: number, squash: number, o: Partial<Puff> = {}): Puff => ({
  c,
  r: V(r, r * squash, r),
  ...o,
});

/** The trunk: from just under the ground (so it never floats on a slope), leaning a little. */
const trunkLimb = (rnd: Rnd, len: number, r0: number, r1: number, lean: number, wobble: number, segs = 5) =>
  grow(rnd, V(0, -0.3, 0), heading(rnd() * Math.PI * 2, lean), len + 0.3, r0, r1, { segs, wobble });

// --- The kinds ---

/** Keyaki-like shade tree: a straight trunk, limbs up and out like a vase, a round, lobed crown. */
function keyaki(rnd: Rnd, v: number): Recipe {
  const trunk = trunkLimb(rnd, 1.7, 0.21, 0.15, 0.06, 0.08);
  const wood: Wood[] = [{ l: trunk, sides: 8, flare: true }];
  const puffs: Puff[] = [];
  const n = 4;
  const y0 = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const yaw = y0 + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.6;
    const tilt = between(rnd, 0.55, 0.8);
    const l = branch(rnd, trunk, between(rnd, 0.78, 0.95), heading(yaw, tilt), between(rnd, 1.35, 1.6), 0.05, {
      bend: V(0, 0.3, 0),
      wobble: 0.15,
    });
    wood.push({ l, sides: 6 });
    puffs.push(
      puff(
        tip(l)
          .clone()
          .add(V(0, 0.2, 0)),
        between(rnd, 0.92, 1.05),
        0.85,
        { bulges: 4, tone: i },
      ),
    );
    const side = i % 2 ? -1 : 1;
    const s = branch(
      rnd,
      l,
      between(rnd, 0.4, 0.6),
      heading(yaw + side * between(rnd, 0.6, 0.9), tilt + 0.3),
      between(rnd, 0.75, 0.95),
      0.03,
      {
        segs: 3,
        bend: V(0, 0.3, 0),
        wobble: 0.2,
      },
    );
    wood.push({ l: s, sides: 5 });
    puffs.push(
      puff(
        tip(s)
          .clone()
          .add(V(0, 0.12, 0)),
        between(rnd, 0.7, 0.82),
        0.85,
        { bulges: 3, tone: i + 1 },
      ),
    );
  }
  const top = tip(trunk);
  puffs.push(puff(top.clone().add(V(0, 1.55, 0)), 1.15, 0.85, { detail: 5, bulges: 7, tone: 0 }));
  const leaf: Palette = ["#3c7438", "#67a64c", "#a8d46a"];
  const fresh: Palette = ["#477d33", "#7cae47", "#c2de74"];
  const deep: Palette = ["#2f6638", "#548f4c", "#93c56a"];
  const palettes = [
    [leaf, leaf, fresh],
    [fresh, leaf],
    [deep, deep, leaf],
  ][v % 3];
  return { trunk, wood, puffs, palettes, bark: ["#5e4636", "#9a7a5c"] };
}

/** Cherry in full bloom: a short, dark, banded trunk, limbs spreading wide, a flat pink cloud. */
function sakura(rnd: Rnd, v: number): Recipe {
  const trunk = trunkLimb(rnd, 1.4, 0.24, 0.18, 0.14, 0.14);
  const wood: Wood[] = [{ l: trunk, sides: 8, flare: true }];
  const puffs: Puff[] = [];
  const twigs: Limb[] = [];
  const n = 4 + (rnd() < 0.5 ? 1 : 0);
  const y0 = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const yaw = y0 + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const tilt = between(rnd, 0.75, 0.98);
    const l = branch(rnd, trunk, between(rnd, 0.72, 0.95), heading(yaw, tilt), between(rnd, 1.8, 2.2), 0.045, {
      segs: 5,
      bend: V(0, -0.12, 0),
      wobble: 0.22,
    });
    wood.push({ l, sides: 6 });
    puffs.push(
      puff(
        tip(l)
          .clone()
          .add(V(0, 0.18, 0)),
        between(rnd, 0.9, 1.05),
        0.62,
        { flat: 0.6, bulges: 4, tone: i },
      ),
    );
    const mid = along(l, 0.55);
    puffs.push(
      puff(mid.p.clone().add(V(0, 0.42, 0)), between(rnd, 0.75, 0.88), 0.65, { flat: 0.6, bulges: 3, tone: i + 1 }),
    );
    if (rnd() < 0.8) {
      const side = rnd() < 0.5 ? -1 : 1;
      const s = branch(
        rnd,
        l,
        between(rnd, 0.45, 0.7),
        heading(yaw + side * between(rnd, 0.6, 0.95), tilt + 0.15),
        between(rnd, 0.85, 1.1),
        0.025,
        {
          segs: 3,
          bend: V(0, 0.15, 0),
          wobble: 0.25,
        },
      );
      wood.push({ l: s, sides: 5 });
      puffs.push(
        puff(
          tip(s)
            .clone()
            .add(V(0, 0.1, 0)),
          between(rnd, 0.66, 0.8),
          0.65,
          { flat: 0.6, bulges: 3, tone: i + 2 },
        ),
      );
    }
  }
  puffs.push(
    puff(
      tip(trunk)
        .clone()
        .add(V(0, 1.2, 0)),
      1.1,
      0.7,
      { flat: 0.6, detail: 5, bulges: 7 },
    ),
  );
  // Bare twig tips poking out of the blossom here and there.
  for (const p of puffs) {
    if (rnd() < 0.5) continue;
    const yaw = Math.atan2(p.c.z, p.c.x) + (rnd() - 0.5) * 1.2;
    const d = heading(yaw, between(rnd, 0.9, 1.3));
    const from = p.c.clone().add(V(d.x * p.r.x * 0.55, d.y * p.r.y * 0.4, d.z * p.r.z * 0.55));
    twigs.push(grow(rnd, from, d, p.r.x * 0.8, 0.022, 0.006, { segs: 3, wobble: 0.3, bend: V(0, 0.2, 0) }));
  }
  for (const l of twigs) wood.push({ l, sides: 4, cap: true });
  const pale: Palette = ["#df8fae", "#f6b6cd", "#ffe4ee"];
  const deep: Palette = ["#d0749a", "#ee9fbd", "#ffd3e3"];
  const white: Palette = ["#e2a5bd", "#f8cfdd", "#fff5f8"];
  const palettes = [
    [pale, pale, deep],
    [deep, pale],
    [white, pale, white],
  ][v % 3];
  const petal = palettes.flatMap((p) => [new THREE.Color(p[1]), new THREE.Color(p[2])]);
  return {
    trunk,
    wood,
    puffs,
    palettes,
    bark: ["#3f2b2c", "#76524c", 21],
    contrast: 1.15,
    extras: (m) => {
      // Petals on the ground, thicker toward the crown's edge.
      for (let i = 0; i < 90; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 0.4 + Math.sqrt(rnd()) * 2.6;
        flake(m, Math.cos(a) * r, 0.025, Math.sin(a) * r, 0.08, 0.05, rnd() * 6, petal[i % petal.length]);
      }
    },
  };
}

/** How much bigger than life the fruit is, so it reads from the game's camera. */
export const KAKI_SIZE = 1.6;

/** Kaki (persimmon): a gnarled trunk, zigzag limbs, a loose crown turning in autumn, orange fruit. */
function kaki(rnd: Rnd, v: number, o: GrowOpts): Recipe {
  const trunk = trunkLimb(rnd, 1.2, 0.2, 0.15, 0.18, 0.25);
  const wood: Wood[] = [{ l: trunk, sides: 8, flare: true }];
  const puffs: Puff[] = [];
  const y0 = rnd() * Math.PI * 2;
  for (let i = 0; i < 3; i++) {
    const yaw = y0 + (i / 3) * Math.PI * 2 + (rnd() - 0.5) * 0.6;
    const tilt = between(rnd, 0.6, 0.85);
    const l = branch(rnd, trunk, between(rnd, 0.72, 0.95), heading(yaw, tilt), between(rnd, 1.35, 1.6), 0.04, {
      segs: 5,
      bend: V(0, 0.15, 0),
      wobble: 0.4,
    });
    wood.push({ l, sides: 6 });
    puffs.push(
      puff(
        tip(l)
          .clone()
          .add(V(0, 0.15, 0)),
        between(rnd, 0.92, 1.05),
        0.82,
        { bulges: 4, tone: i },
      ),
    );
    for (const side of [-1, 1]) {
      const s = branch(
        rnd,
        l,
        between(rnd, 0.35, 0.7),
        heading(yaw + side * between(rnd, 0.6, 1.0), tilt + 0.3),
        between(rnd, 0.7, 0.95),
        0.025,
        {
          segs: 3,
          bend: V(0, 0.2, 0),
          wobble: 0.4,
        },
      );
      wood.push({ l: s, sides: 5 });
      puffs.push(
        puff(
          tip(s)
            .clone()
            .add(V(0, 0.1, 0)),
          between(rnd, 0.72, 0.85),
          0.82,
          { bulges: 3, tone: i + side + 3 },
        ),
      );
    }
  }
  puffs.push(
    puff(
      tip(trunk)
        .clone()
        .add(V(0, 1.35, 0)),
      1.15,
      0.82,
      { bulges: 6, detail: 5, tone: 1 },
    ),
  );
  const green: Palette = ["#3d6629", "#6a983b", "#a9c45a"];
  const turning: Palette = ["#a44a1f", "#d7742d", "#f2ab4c"];
  const yellow: Palette = ["#7b7426", "#b1a33a", "#e2cf66"];
  const palettes = [
    [green, green, green, green, yellow],
    [green, turning, green, yellow, green],
    [green, turning, yellow, green, green],
  ][v % 3];
  // Fruit: under the outer puffs, each on a stem up into the leaves.
  const fruit: THREE.Vector3[] = [];
  const stems: Limb[] = [];
  const outer = puffs.slice(0, -1);
  for (let i = 0; i < 22 && fruit.length < 14; i++) {
    const p = outer[i % outer.length];
    const yaw = Math.atan2(p.c.z, p.c.x) + (rnd() - 0.5) * 2.2;
    const d = heading(yaw, between(rnd, 1.7, 2.2));
    const surface = p.c.clone().add(V(d.x * p.r.x, d.y * p.r.y * 0.8, d.z * p.r.z).multiplyScalar(0.9));
    const at = surface.clone().add(V(d.x * 0.06, -0.13, d.z * 0.06));
    if (fruit.some((f) => f.distanceTo(at) < 0.32)) continue;
    fruit.push(at);
    stems.push(grow(rnd, at.clone().add(V(0, 0.06, 0)), V(-d.x * 0.3, 1, -d.z * 0.3), 0.2, 0.014, 0.012, { segs: 1 }));
  }
  return {
    trunk,
    wood: [...wood, ...stems.map((l) => ({ l, sides: 3 }))],
    puffs,
    palettes,
    bark: ["#4a3a30", "#8a7462"],
    fruit,
    extras:
      o.fruit === false
        ? undefined
        : (m, lite) => {
            for (const f of fruit) addKaki(m, f, KAKI_SIZE, lite);
          },
  };
}

const KAKI_DARK = new THREE.Color("#c9581a");
const KAKI_LIGHT = new THREE.Color("#ffa23e");
const KAKI_CAP = new THREE.Color("#4d5a24");
/** One persimmon at `c`: a flattened orange ball with a dark green cap (`lite`: fewer sides). */
export function addKaki(m: Mesher, c: THREE.Vector3, s = 1, lite = false) {
  const out = new THREE.Color();
  add(m, ball(c, V(0.075 * s, 0.062 * s, 0.075 * s), lite ? 6 : 8, lite ? 4 : 5), (_p, n) =>
    out.copy(KAKI_DARK).lerp(KAKI_LIGHT, 0.5 + 0.5 * n.y),
  );
  const cap = V(0.048 * s, 0.014 * s, 0.048 * s);
  add(m, ball(c.clone().add(V(0, 0.058 * s, 0)), cap, lite ? 4 : 5, 2), () => KAKI_CAP);
}

/** Japanese maple: a slender trunk splitting low, thin limbs, layered tiers of red leaves. */
function momiji(rnd: Rnd, v: number): Recipe {
  const trunk = trunkLimb(rnd, 0.65, 0.13, 0.1, 0.12, 0.1, 3);
  const wood: Wood[] = [{ l: trunk, sides: 7, flare: true }];
  const puffs: Puff[] = [];
  const y0 = rnd() * Math.PI * 2;
  const tier = (c: THREE.Vector3, r: number, tone: number) =>
    puffs.push(
      puff(c, r, 0.58, { flat: 0.5, yaw: rnd() * 6, tone, bulges: 5, bulgeTilt: [0.4, 1.4], lump: 0.12, freq: 2.6 }),
    );
  for (let i = 0; i < 3; i++) {
    const yaw = y0 + (i / 3) * Math.PI * 2 + (rnd() - 0.5) * 0.7;
    const tilt = between(rnd, 0.45, 0.7);
    const l = branch(rnd, trunk, 0.9, heading(yaw, tilt), between(rnd, 1.6, 1.9), 0.025, {
      segs: 5,
      wobble: 0.28,
      r0: 0.08,
    });
    wood.push({ l, sides: 6 });
    tier(
      tip(l)
        .clone()
        .add(V(0, 0.08, 0)),
      between(rnd, 0.72, 0.85),
      i,
    );
    for (const [k, t] of [0.32, 0.55, 0.78].entries()) {
      const sy = yaw + (k - 1) * 1.5 + (rnd() - 0.5) * 0.5;
      const s = branch(
        rnd,
        l,
        t,
        heading(sy, between(rnd, 1.15, 1.35)),
        between(rnd, 0.75, 1.05) * (1.1 - t * 0.4),
        0.014,
        {
          segs: 3,
          bend: V(0, 0.25, 0),
          wobble: 0.2,
        },
      );
      wood.push({ l: s, sides: 4 });
      tier(
        tip(s)
          .clone()
          .add(V(0, 0.06, 0)),
        between(rnd, 0.6, 0.72) * (1.15 - t * 0.3),
        i + k,
      );
    }
  }
  const red: Palette = ["#94261f", "#d6432b", "#f6864a"];
  const gold: Palette = ["#a9501e", "#e58a2c", "#f8c35a"];
  const green: Palette = ["#4b7a32", "#78a844", "#b8d468"];
  const palettes = [[red], [red, gold], [red, green, gold]][v % 3];
  const fall = palettes.flatMap((p) => [new THREE.Color(p[1]), new THREE.Color(p[2])]);
  return {
    trunk,
    wood,
    puffs,
    palettes,
    bark: ["#4d3d35", "#857063"],
    contrast: 1.1,
    extras: (m) => {
      for (let i = 0; i < 40; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 0.3 + Math.sqrt(rnd()) * 1.6;
        flake(m, Math.cos(a) * r, 0.025, Math.sin(a) * r, 0.09, 0.07, rnd() * 6, fall[i % fall.length]);
      }
    },
  };
}

/** Garden pine (niwaki): an S-bent trunk, near-flat limbs, each holding a cloud-pruned pad. */
function matsu(rnd: Rnd, v: number): Recipe {
  const yaw = rnd() * Math.PI * 2;
  const back = V(-Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(1.1);
  const trunk = grow(rnd, V(0, -0.3, 0), heading(yaw, 0.45), 2.55, 0.15, 0.06, { segs: 7, bend: back, wobble: 0.12 });
  const wood: Wood[] = [{ l: trunk, sides: 8, flare: true }];
  const puffs: Puff[] = [];
  const n = 4 + (rnd() < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const t = lerp(0.4, 0.85, i / (n - 1));
    const by = yaw + Math.PI * 0.5 + i * 2.4 + (rnd() - 0.5) * 0.6;
    const l = branch(
      rnd,
      trunk,
      t,
      heading(by, between(rnd, 1.3, 1.5)),
      between(rnd, 0.7, 1.05) * (1.15 - t * 0.4),
      0.025,
      {
        segs: 3,
        bend: V(0, 0.35, 0),
        wobble: 0.25,
        r0: 0.05,
      },
    );
    wood.push({ l, sides: 5 });
    const r = between(rnd, 0.55, 0.7) * (1.1 - t * 0.35);
    puffs.push({
      c: tip(l)
        .clone()
        .add(V(0, 0.08, 0)),
      r: V(r * 1.15, r * 0.42, r),
      flat: 0.5,
      lump: 0.1,
      freq: 3.2,
      yaw: by,
      tone: i,
      bulges: 5,
      bulgeA: 0.6,
      bulgeTilt: [0.5, 1.4],
    });
  }
  const top = tip(trunk);
  puffs.push({
    c: top.clone().add(V(0, 0.12, 0)),
    r: V(0.62, 0.34, 0.55),
    flat: 0.55,
    lump: 0.1,
    freq: 3,
    yaw,
    tone: 0,
    bulges: 5,
    bulgeA: 0.6,
  });
  const palettes: Palette[][] = [
    [["#24452c", "#3b6a43", "#76a463"]],
    [
      ["#24452c", "#3b6a43", "#76a463"],
      ["#2b5030", "#4a7a45", "#8bb66b"],
    ],
    [["#203f2e", "#356448", "#6e9f6c"]],
  ];
  return { trunk, wood, puffs, palettes: palettes[v % 3], bark: ["#4a3c35", "#8f7a69"], contrast: 1.15 };
}

/** Street tree for Vienna (chestnut, lime): a tall clear trunk, a big oval crown in late autumn. */
function linden(rnd: Rnd, v: number): Recipe {
  const trunk = trunkLimb(rnd, 2.5, 0.27, 0.2, 0.04, 0.05);
  const wood: Wood[] = [{ l: trunk, sides: 9, flare: true }];
  const puffs: Puff[] = [];
  const n = 5;
  const y0 = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const yaw = y0 + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const tilt = between(rnd, 0.35, 0.6);
    const l = branch(rnd, trunk, between(rnd, 0.78, 0.97), heading(yaw, tilt), between(rnd, 1.9, 2.3), 0.06, {
      segs: 5,
      bend: V(0, 0.2, 0),
      wobble: 0.14,
    });
    wood.push({ l, sides: 6 });
    puffs.push(
      puff(
        tip(l)
          .clone()
          .add(V(0, 0.15, 0)),
        between(rnd, 1.0, 1.12),
        0.95,
        { tone: i, bulges: 5 },
      ),
    );
    const side = i % 2 ? -1 : 1;
    const s = branch(
      rnd,
      l,
      between(rnd, 0.3, 0.5),
      heading(yaw + side * between(rnd, 0.6, 0.9), tilt + 0.5),
      between(rnd, 1.0, 1.25),
      0.03,
      {
        segs: 3,
        bend: V(0, 0.25, 0),
        wobble: 0.2,
      },
    );
    wood.push({ l: s, sides: 5 });
    puffs.push(
      puff(
        tip(s)
          .clone()
          .add(V(0, 0.08, 0)),
        between(rnd, 0.82, 0.95),
        0.95,
        { tone: i + 2, bulges: 4 },
      ),
    );
  }
  const top = tip(trunk);
  puffs.push(puff(top.clone().add(V(0, 2.55, 0)), 1.25, 0.95, { tone: 1, bulges: 7, detail: 5 }));
  const gold: Palette = ["#9b6a1f", "#d7a43a", "#f6dc7a"];
  const rust: Palette = ["#9a4320", "#d4702f", "#f2a85c"];
  const green: Palette = ["#4c6a32", "#789848", "#b2c870"];
  const palettes = [
    [gold, green, gold, rust],
    [rust, gold, rust, gold, green],
    [green, gold, green, green, gold],
  ][v % 3];
  const fall = [gold, rust].flatMap((p) => [new THREE.Color(p[1]), new THREE.Color(p[2])]);
  return {
    trunk,
    wood,
    puffs,
    palettes,
    bark: ["#3f3833", "#7d7064"],
    extras: (m) => {
      for (let i = 0; i < 45; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 0.5 + Math.sqrt(rnd()) * 2.6;
        flake(m, Math.cos(a) * r, 0.025, Math.sin(a) * r, 0.12, 0.08, rnd() * 6, fall[i % fall.length]);
      }
    },
  };
}

/** Tropical rain tree: a stout trunk, long limbs reaching out almost level, a wide umbrella crown. */
function raintree(rnd: Rnd, v: number): Recipe {
  const trunk = trunkLimb(rnd, 1.45, 0.28, 0.21, 0.1, 0.1, 4);
  const wood: Wood[] = [{ l: trunk, sides: 9, flare: true }];
  const puffs: Puff[] = [];
  const n = 5 + (rnd() < 0.5 ? 1 : 0);
  const y0 = rnd() * Math.PI * 2;
  const flatPuff = (c: THREE.Vector3, r: number, tone: number, o: Partial<Puff> = {}) =>
    puffs.push(puff(c, r, 0.55, { flat: 0.55, tone, bulges: 4, bulgeA: 0.8, bulgeTilt: [0.2, 1.3], ...o }));
  for (let i = 0; i < n; i++) {
    const yaw = y0 + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const tilt = between(rnd, 0.95, 1.15);
    const l = branch(rnd, trunk, between(rnd, 0.8, 0.97), heading(yaw, tilt), between(rnd, 2.2, 2.7), 0.05, {
      segs: 5,
      bend: V(0, 0.4, 0),
      wobble: 0.18,
    });
    wood.push({ l, sides: 6 });
    flatPuff(
      tip(l)
        .clone()
        .add(V(0, 0.25, 0)),
      between(rnd, 1.0, 1.15),
      i,
    );
    const s = branch(
      rnd,
      l,
      between(rnd, 0.45, 0.65),
      heading(yaw + (i % 2 ? -1 : 1) * 0.8, 1.2),
      between(rnd, 1.0, 1.3),
      0.03,
      {
        segs: 3,
        bend: V(0, 0.35, 0),
        wobble: 0.2,
      },
    );
    wood.push({ l: s, sides: 5 });
    flatPuff(
      tip(s)
        .clone()
        .add(V(0, 0.15, 0)),
      between(rnd, 0.85, 0.95),
      i + 1,
      { bulges: 3 },
    );
  }
  const top = tip(trunk);
  flatPuff(top.clone().add(V(0, 1.75, 0)), 1.5, 0, { flat: 0.6, bulges: 7, detail: 5 });
  const deep: Palette = ["#1f5429", "#3a8436", "#84bf57"];
  const fresh: Palette = ["#26602f", "#4c9a40", "#a3d16a"];
  const palettes = [[deep], [deep, fresh], [fresh]][v % 3];
  // The third variant is in flower: pink powder puffs on the top.
  const flowers = v % 3 === 2;
  const pink = new THREE.Color("#ff8fb8");
  const blush = new THREE.Color("#ffd2e2");
  return {
    trunk,
    wood,
    puffs,
    palettes,
    bark: ["#4a4038", "#8e8070"],
    extras: flowers
      ? (m, lite) => {
          const out = new THREE.Color();
          for (const p of puffs)
            for (let k = 0; k < 9; k++) {
              const d = heading(rnd() * Math.PI * 2, rnd() * 1.2);
              const c = p.c.clone().add(V(d.x * p.r.x, d.y * p.r.y, d.z * p.r.z).multiplyScalar(1.15));
              add(m, ball(c, V(0.16, 0.11, 0.16), lite ? 5 : 7, lite ? 3 : 4), (_p, n) =>
                out.copy(pink).lerp(blush, 0.5 + 0.5 * n.y),
              );
            }
        }
      : undefined,
  };
}

const RECIPES: Record<TreeKind, (rnd: Rnd, v: number, o: GrowOpts) => Recipe> = {
  keyaki,
  sakura,
  kaki,
  momiji,
  matsu,
  linden,
  raintree,
};

/** Grow variant `v` of a kind. Always the same tree for the same kind and variant. */
export function growTree(kind: TreeKind, v: number, o: GrowOpts = {}): TreeModel {
  const seed = TREE_KINDS.indexOf(kind) * 1000 + v * 17 + 5;
  const rnd = seeded(seed);
  const r = RECIPES[kind](rnd, v, o);
  const noise = waves(seeded(seed + 1), 7, 1);
  const lumps = waves(seeded(seed + 2), 7, 1);

  // Crown bounds, for shading the leaves.
  let bottom = Infinity;
  let top = -Infinity;
  let spread = 0;
  const center = new THREE.Vector3();
  for (const p of r.puffs) {
    bottom = Math.min(bottom, p.c.y - p.r.y * (p.flat ?? 0.7));
    top = Math.max(top, p.c.y + p.r.y);
    spread = Math.max(spread, Math.hypot(p.c.x, p.c.z) + Math.max(p.r.x, p.r.z));
    center.add(p.c);
  }
  center.divideScalar(r.puffs.length);

  const wood = new Mesher();
  const bark = barkShader(r.bark[0], r.bark[1], noise, r.bark[2] ?? 0);
  for (const w of r.wood)
    tube(wood, w.l, o.lite ? Math.max(3, w.sides - 2) : w.sides, bark, {
      cap: w.cap,
      flare: w.flare ? { lobes: 5, amp: 0.55, base: 0, height: 0.55, phase: rnd() * 6 } : undefined,
    });

  // Lobes, mostly on the top and the outside of the crown.
  for (const p of r.puffs) {
    if (!p.bulges || p.lobes) continue;
    const out = Math.atan2(p.c.z, p.c.x);
    const away = Math.hypot(p.c.x, p.c.z) > 0.4;
    p.lobes = [];
    for (let i = 0; i < p.bulges; i++) {
      const yaw = away && i % 2 === 0 ? out + (rnd() - 0.5) * 2.2 : rnd() * Math.PI * 2;
      const [t0, t1] = p.bulgeTilt ?? [0.25, 1.45];
      const d = heading(yaw, between(rnd, t0, t1));
      const half = between(rnd, 0.6, 0.85);
      p.lobes.push({ d, a: between(rnd, 0.2, 0.34) * (p.bulgeA ?? 1), cos: Math.cos(half) });
    }
  }

  const crown = new Mesher();
  const leaf = leafShader({ center, bottom, top }, r.palettes, noise, { contrast: r.contrast });
  if (o.lite) for (const p of r.puffs) p.detail = Math.min(p.detail ?? 3, 2);
  for (const p of r.puffs)
    add(
      crown,
      puffShape(p, lumps),
      leaf(
        p.tone ?? 0,
        r.puffs.filter((q) => q !== p),
      ),
    );
  r.extras?.(crown, !!o.lite);

  // Nobody sees what's buried in the leaves: puff surfaces inside other puffs, limb ends, fruit tops.
  const hidden = (x: number, y: number, z: number) => r.puffs.some((p) => insidePuff(p, lumps, x, y, z));
  crown.cull(hidden);
  if (!o.seeThrough) wood.cull(hidden);

  const trunkTop = tip(r.trunk).y;
  const from = trunkTop * 0.35;
  return {
    wood: wood.build(from, top),
    crown: crown.build(from, top),
    trunk: { r: r.trunk.r[0], h: trunkTop },
    height: top,
    spread,
    fruit: r.fruit ?? [],
  };
}
