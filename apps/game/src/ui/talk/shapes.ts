/** The outline of a speech bubble, as an SVG path in pixels. The box is `w` × `h`; the tail and puffs stick out of it. */

type Pt = [x: number, y: number];
const n1 = (x: number) => x.toFixed(1);

/** Points around a rounded rectangle, clockwise from the top left, about `step` apart. */
function around(w: number, h: number, r: number, step: number, inset: number): Pt[] {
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
      if (s <= len) return [a[0] + dir[0] * s, a[1] + dir[1] * s];
      s -= len;
      if (s <= arc) {
        const q = from + s / rr;
        return [c[0] + Math.cos(q) * rr, c[1] + Math.sin(q) * rr];
      }
      s -= arc;
    }
    return [x0 + rr, y0];
  });
}

/** Where the tail goes, in the bubble's own pixels (the speaker is on the left, so x is negative). */
export interface Aim {
  /** The speaker's mouth. */
  mouth: Pt;
  /** The furthest left the tail may get on its way there. */
  stop: number;
}

/** A tail from the left edge to the speaker's mouth: wide at the bubble, bending a little on its way to a point. */
function tail(h: number, x: number, { mouth, stop }: Aim) {
  // It starts a bit below the mouth, so it visibly reaches up to it.
  const y = Math.max(h * 0.36, Math.min(h * 0.66, mouth[1] + h * 0.13));
  // Short, the same for everyone: it only has to hint at the mouth, not reach it.
  const len = Math.min(x - stop, h * 0.225);
  const k = Math.min(1, len / Math.max(1, x - mouth[0]));
  const [dx, dy] = [(mouth[0] - x) * k, (mouth[1] - y) * k];
  const half = Math.min(23, h * 0.125);
  // Both sides sag the same way, and run into the tip along the line to the mouth.
  const side = (s: number, u: number) =>
    `${n1(x + dx * u)} ${n1(y + dy * u + s * half * (1 - u) * 1.05 + 5 * (1 - u))}`;
  const back = x + 26;
  // Clockwise like the puffs, so where they overlap stays filled; its root reaches well inside.
  return `M${n1(back)} ${n1(y + half)}L${n1(x)} ${n1(y + half)}C${side(1, 0.3)} ${side(1, 0.65)} ${n1(x + dx)} ${n1(y + dy)}C${side(-1, 0.65)} ${side(-1, 0.3)} ${n1(x)} ${n1(y - half)}L${n1(back)} ${n1(y - half)}Z`;
}

/** A puffy cloud with a tail. */
export function cloud(w: number, h: number, aim: Aim): string {
  const pts = around(w, h, h * 0.42, Math.min(62, h * 0.4), 9);
  let d = "";
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!i) d = `M${n1(p[0])} ${n1(p[1])}`;
    // Neighboring puffs differ a little, always the same way.
    const r = len * (0.56 + 0.07 * Math.sin(i * 2.4));
    d += `A${n1(r)} ${n1(r)} 0 0 1 ${n1(q[0])} ${n1(q[1])}`;
  });
  return `${d}Z${tail(h, 8, aim)}`;
}

/** One repeat of the pattern printed on a bubble: SVG for a 44 × 44 tile. */
export const MOTIFS = {
  dots: `<circle cx="11" cy="11" r="5"/><circle cx="33" cy="33" r="5"/>`,
  hearts: `<path d="M11 17C3 11 5 5 8.500 5 10 5 11 6.500 11 7.500 11 6.500 12 5 13.500 5 17 5 19 11 11 17Z"/><path transform="translate(22 22) rotate(14 11 11)" d="M11 17C3 11 5 5 8.500 5 10 5 11 6.500 11 7.500 11 6.500 12 5 13.500 5 17 5 19 11 11 17Z"/>`,
  stars: `<path d="M11 3.500l2.200 4.800 5.200.6-3.900 3.500 1.100 5.200L11 15l-4.600 2.600 1.100-5.200L3.600 8.900l5.200-.6Z"/><path transform="translate(22 22) rotate(20 11 11) scale(.8)" d="M11 3.500l2.200 4.800 5.200.6-3.900 3.500 1.100 5.200L11 15l-4.600 2.600 1.100-5.200L3.600 8.900l5.200-.6Z"/>`,
  leaves: `<path d="M4 16C4 7 10 4 18 4 18 12 13 17 4 16Z"/><path transform="translate(22 22) rotate(90 11 11)" d="M4 16C4 7 10 4 18 4 18 12 13 17 4 16Z"/>`,
  flowers: `<g><circle cx="11" cy="6.500" r="3.400"/><circle cx="15.300" cy="9.600" r="3.400"/><circle cx="13.700" cy="14.600" r="3.400"/><circle cx="8.300" cy="14.600" r="3.400"/><circle cx="6.700" cy="9.600" r="3.400"/></g><circle cx="33" cy="33" r="3.500"/>`,
} as const;
