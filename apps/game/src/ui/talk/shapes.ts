/** Outlines of speech bubbles, as SVG paths in pixels. The box is `w` × `h`; tails and puffs stick out of it. */

export interface Shape {
  /** The outline. */
  d: string;
  /** Sewn or drawn lines inside it. */
  inner?: string;
}

type Pt = [x: number, y: number];
const n1 = (x: number) => x.toFixed(1);

/** Points around a rounded rectangle, clockwise from the top left, about `step` apart. */
function around(w: number, h: number, r: number, step: number, inset = 0): { p: Pt; n: Pt }[] {
  const x0 = inset;
  const y0 = inset;
  const x1 = w - inset;
  const y1 = h - inset;
  const rr = Math.max(1, Math.min(r - inset, (x1 - x0) / 2, (y1 - y0) / 2));
  const sw = x1 - x0 - 2 * rr;
  const sh = y1 - y0 - 2 * rr;
  const arc = (Math.PI / 2) * rr;
  const total = 2 * (sw + sh) + 4 * arc;
  const count = Math.max(8, Math.round(total / step));
  // Each side, then the corner after it: length, start, direction, corner center, corner start angle.
  const sides: [number, Pt, Pt, Pt, number][] = [
    [sw, [x0 + rr, y0], [1, 0], [x1 - rr, y0 + rr], -Math.PI / 2],
    [sh, [x1, y0 + rr], [0, 1], [x1 - rr, y1 - rr], 0],
    [sw, [x1 - rr, y1], [-1, 0], [x0 + rr, y1 - rr], Math.PI / 2],
    [sh, [x0, y1 - rr], [0, -1], [x0 + rr, y0 + rr], Math.PI],
  ];
  return Array.from({ length: count }, (_, i) => {
    let s = (i / count) * total;
    for (const [len, a, dir, c, from] of sides) {
      if (s <= len) return { p: [a[0] + dir[0] * s, a[1] + dir[1] * s] as Pt, n: [dir[1], -dir[0]] as Pt };
      s -= len;
      if (s <= arc) {
        const q = from + s / rr;
        const n: Pt = [Math.cos(q), Math.sin(q)];
        return { p: [c[0] + n[0] * rr, c[1] + n[1] * rr] as Pt, n };
      }
      s -= arc;
    }
    return { p: [x0 + rr, y0] as Pt, n: [0, -1] as Pt };
  });
}

/** A smooth closed curve through points. */
function smooth(pts: Pt[]) {
  const at = (i: number) => pts[(i + pts.length) % pts.length];
  let d = `M${n1(pts[0][0])} ${n1(pts[0][1])}`;
  for (let i = 0; i < pts.length; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${n1(b[0] + (c[0] - a[0]) / 6)} ${n1(b[1] + (c[1] - a[1]) / 6)} ${n1(c[0] - (e[0] - b[0]) / 6)} ${n1(c[1] - (e[1] - b[1]) / 6)} ${n1(c[0])} ${n1(c[1])}`;
  }
  return `${d}Z`;
}

/** A curl from the left edge at height `y`, pointing out at whoever talks. */
const curl = (y: number, x: number, len: number) => {
  // Clockwise like the outlines, so where they overlap stays filled; its root reaches well inside.
  const root = x + 26;
  return `M${root} ${n1(y + 19)}L${x + 4} ${n1(y + 19)}C${n1(x - len * 0.2)} ${n1(y + 14)} ${n1(x - len * 0.6)} ${n1(y + 12)} ${n1(x - len)} ${n1(y + 12)}C${n1(x - len * 0.8)} ${n1(y - 4)} ${n1(x - len * 0.5)} ${n1(y - 12)} ${x} ${n1(y - 17)}L${root} ${n1(y - 17)}Z`;
};

/** A puffy cloud. */
export function cloud(w: number, h: number): Shape {
  const pts = around(w, h, h * 0.42, Math.min(62, h * 0.4), 9);
  let d = "";
  pts.forEach(({ p }, i) => {
    const q = pts[(i + 1) % pts.length].p;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!i) d = `M${n1(p[0])} ${n1(p[1])}`;
    // Neighboring puffs differ a little, always the same way.
    const r = len * (0.56 + 0.07 * Math.sin(i * 2.4));
    d += `A${n1(r)} ${n1(r)} 0 0 1 ${n1(q[0])} ${n1(q[1])}`;
  });
  return { d: `${d}Z${curl(h * 0.56, 8, 38)}` };
}

/** A blob of jelly that never holds still (`t` in seconds); its tail is pulled out of it. */
export function jelly(w: number, h: number, t: number): Shape {
  const ty = h * 0.58;
  const pts = around(w, h, h * 0.5, 26, 5).map(({ p, n }, i, all): Pt => {
    const a = (i / all.length) * Math.PI * 2;
    const wave = 3.4 * Math.sin(a * 3 + t * 1.7) + 2.6 * Math.sin(a * 5 - t * 1.25);
    const pull = p[0] < w * 0.2 && n[0] < -0.3 ? 40 * Math.exp(-(((p[1] - ty) / 13) ** 2)) : 0;
    return [p[0] + n[0] * wave - pull, p[1] + n[1] * wave + pull * 0.35];
  });
  return { d: smooth(pts) };
}

/** A felt patch, sewn on. */
export function felt(w: number, h: number): Shape {
  const wonky = (inset: number) =>
    smooth(
      around(w, h, h * 0.34, 38, inset).map(({ p, n }, i): Pt => {
        const k = 1.6 * Math.sin(i * 1.9) + 1.2 * Math.sin(i * 0.7);
        return [p[0] + n[0] * k, p[1] + n[1] * k];
      }),
    );
  return { d: `${wonky(3)}${curl(h * 0.56, 6, 32)}`, inner: wonky(14) };
}

/** A page from her notebook: ruled, a bit crooked, torn along the bottom. */
export function note(w: number, h: number): Shape {
  let d = `M4 9Q3 3 9 3L${n1(w - 12)} 0Q${n1(w - 3)} 0 ${n1(w - 3)} 8L${n1(w)} ${n1(h - 9)}`;
  const teeth = Math.max(10, Math.round(w / 17));
  for (let i = 1; i <= teeth; i++) {
    const x = w - (i / teeth) * w;
    d += `L${n1(x)} ${n1(h - (i % 2 ? 1 : 8) - 2.5 * Math.sin(i * 1.7))}`;
  }
  let inner = "";
  for (let y = 34; y < h - 12; y += 30) inner += `M16 ${n1(y)}L${n1(w - 16)} ${n1(y - 2)}`;
  return { d: `${d}Z`, inner };
}

/** The ways a bubble can look. Each also has its own frame for the portrait (`talk.css`). */
export const BUBBLES = {
  cloud: { name: "Cloud", shape: cloud, cutout: true, alive: false },
  jelly: { name: "Jelly", shape: jelly, cutout: false, alive: true },
  felt: { name: "Felt", shape: felt, cutout: false, alive: false },
  note: { name: "Notebook", shape: note, cutout: false, alive: false },
} satisfies Record<
  string,
  {
    name: string;
    shape: (w: number, h: number, t: number) => Shape;
    /** The portrait is cut out like a sticker, instead of sitting in a frame. */
    cutout: boolean;
    /** Redraw it every frame. */
    alive: boolean;
  }
>;
export type BubbleId = keyof typeof BUBBLES;

/** One repeat of the pattern printed on a bubble: SVG for a 44 × 44 tile. */
export const MOTIFS = {
  dots: `<circle cx="11" cy="11" r="5"/><circle cx="33" cy="33" r="5"/>`,
  hearts: `<path d="M11 17C3 11 5 5 8.500 5 10 5 11 6.500 11 7.500 11 6.500 12 5 13.500 5 17 5 19 11 11 17Z"/><path transform="translate(22 22) rotate(14 11 11)" d="M11 17C3 11 5 5 8.500 5 10 5 11 6.500 11 7.500 11 6.500 12 5 13.500 5 17 5 19 11 11 17Z"/>`,
  stars: `<path d="M11 3.500l2.200 4.800 5.200.6-3.900 3.500 1.100 5.200L11 15l-4.600 2.600 1.100-5.200L3.600 8.900l5.200-.6Z"/><path transform="translate(22 22) rotate(20 11 11) scale(.8)" d="M11 3.500l2.200 4.800 5.200.6-3.900 3.500 1.100 5.200L11 15l-4.600 2.600 1.100-5.200L3.600 8.900l5.200-.6Z"/>`,
  leaves: `<path d="M4 16C4 7 10 4 18 4 18 12 13 17 4 16Z"/><path transform="translate(22 22) rotate(90 11 11)" d="M4 16C4 7 10 4 18 4 18 12 13 17 4 16Z"/>`,
  flowers: `<g><circle cx="11" cy="6.500" r="3.400"/><circle cx="15.300" cy="9.600" r="3.400"/><circle cx="13.700" cy="14.600" r="3.400"/><circle cx="8.300" cy="14.600" r="3.400"/><circle cx="6.700" cy="9.600" r="3.400"/></g><circle cx="33" cy="33" r="3.500"/>`,
} as const;
