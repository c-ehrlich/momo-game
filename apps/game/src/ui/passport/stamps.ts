import { seeded } from "../../engine/kit";

/**
 * Passport stamp art, drawn on canvas in one ink color with a worn rubber-stamp texture. Each known
 * stamp has its own frame and picture; unknown ones get a plain round stamp with their name.
 */

export interface StampDef {
  id: string;
  title: string;
  sub: string;
}

const FONT = `"Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif`;
const S = 512;
const C = S / 2;

type G = CanvasRenderingContext2D;
type Art = { ink: string; draw: (g: G, d: StampDef) => void };

const ART: Record<string, Art> = {
  "konan-station": { ink: "#2f9558", draw: konan },
  "bangkok-skytrain": { ink: "#e0702a", draw: bangkok },
  "vienna-tram": { ink: "#d43a55", draw: vienna },
  "kix-airport": { ink: "#2f66cc", draw: kix },
  "bkk-airport": { ink: "#7a4fb5", draw: kix },
  "vie-airport": { ink: "#c8102e", draw: kix },
};

/** The ink color of a stamp. */
export function stampInk(id: string) {
  return ART[id]?.ink ?? "#7a4fc4";
}

const cache = new Map<string, HTMLCanvasElement>();

/** The stamp as a transparent 512×512 canvas (cached per stamp and wording, so a language change redraws it). */
export function stampArt(d: StampDef): HTMLCanvasElement {
  let c = cache.get(`${d.id}|${d.title}|${d.sub}`);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const art = ART[d.id] ?? { ink: stampInk(d.id), draw: plain };
  g.fillStyle = g.strokeStyle = art.ink;
  g.lineCap = g.lineJoin = "round";
  art.draw(g, d);
  inkify(g, hash(d.id));
  cache.set(`${d.id}|${d.title}|${d.sub}`, c);
  return c;
}

// --- Frames and lettering ---

function ring(g: G, r: number, w: number) {
  g.lineWidth = w;
  g.beginPath();
  g.arc(C, C, r, 0, Math.PI * 2);
  g.stroke();
}

/**
 * Text along a circle, upright: on the top arc (reading left to right) or the bottom arc. Each
 * letter takes its own width (kana are square, Latin letters narrower), and long words shrink to
 * fit about a third of the ring.
 */
function arcText(g: G, text: string, r: number, size: number, top: boolean) {
  g.save();
  const chars = [...text.toLocaleUpperCase()];
  g.font = `900 ${size}px ${FONT}`;
  const widths = () => chars.map((ch) => g.measureText(ch).width + size * 0.08);
  let w = widths();
  const total = w.reduce((a, b) => a + b, 0) / r;
  if (total > 2.2) {
    size *= 2.2 / total;
    g.font = `900 ${size}px ${FONT}`;
    w = widths();
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  const span = w.reduce((a, b) => a + b, 0) / r;
  let along = -span / 2;
  chars.forEach((ch, i) => {
    const off = along + w[i] / r / 2;
    along += w[i] / r;
    const a = top ? -Math.PI / 2 + off : Math.PI / 2 - off;
    g.save();
    g.translate(C + Math.cos(a) * r, C + Math.sin(a) * r);
    g.rotate(top ? a + Math.PI / 2 : a - Math.PI / 2);
    g.fillText(ch, 0, 0);
    g.restore();
  });
  g.restore();
}

function star(g: G, x: number, y: number, r: number, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

function rrect(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Cut holes (windows, wheel hubs) out of what's already drawn. */
function cut(g: G, draw: () => void) {
  g.save();
  g.globalCompositeOperation = "destination-out";
  g.fillStyle = "#000";
  g.strokeStyle = "#000";
  draw();
  g.restore();
}

function roundFrame(g: G, d: StampDef) {
  ring(g, 238, 14);
  ring(g, 166, 6);
  arcText(g, d.title, 203, 50, true);
  arcText(g, d.sub, 203, 44, false);
  star(g, C - 203, C, 15);
  star(g, C + 203, C, 15);
}

// --- The stamps ---

/** Konan station: a two-car train under the mountains. */
function konan(g: G, d: StampDef) {
  roundFrame(g, d);
  // Mountains and sun.
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(C - 128, C - 30);
  g.lineTo(C - 66, C - 96);
  g.lineTo(C - 22, C - 54);
  g.lineTo(C + 36, C - 116);
  g.lineTo(C + 122, C - 30);
  g.stroke();
  g.beginPath();
  g.arc(C + 86, C - 100, 16, 0, Math.PI * 2);
  g.fill();
  // Two cars.
  for (const [x0, x1] of [
    [C - 136, C - 6],
    [C + 6, C + 136],
  ]) {
    rrect(g, x0, C - 18, x1 - x0, 66, 18);
    g.fill();
  }
  // Pantograph.
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(C - 96, C - 18);
  g.lineTo(C - 72, C - 40);
  g.lineTo(C - 48, C - 18);
  g.moveTo(C - 90, C - 40);
  g.lineTo(C - 54, C - 40);
  g.stroke();
  cut(g, () => {
    for (const x0 of [C - 124, C + 18]) {
      for (let i = 0; i < 3; i++) {
        rrect(g, x0 + i * 38, C - 6, 28, 22, 6);
        g.fill();
      }
    }
    // A stripe along both cars.
    g.fillRect(C - 136, C + 26, 272, 5);
  });
  // Wheels and rails.
  for (const x of [C - 112, C - 30, C + 30, C + 112]) {
    g.beginPath();
    g.arc(x, C + 52, 12, 0, Math.PI * 2);
    g.fill();
  }
  cut(g, () => {
    for (const x of [C - 112, C - 30, C + 30, C + 112]) {
      g.beginPath();
      g.arc(x, C + 52, 4, 0, Math.PI * 2);
      g.fill();
    }
  });
  g.fillRect(C - 140, C + 66, 280, 6);
  for (let x = C - 130; x <= C + 130; x += 26) g.fillRect(x - 6, C + 76, 12, 6);
  // Rice stalks under the rails.
  g.lineWidth = 4;
  for (const x of [C - 70, C - 24, C + 24, C + 70]) {
    g.beginPath();
    g.moveTo(x, C + 132);
    g.quadraticCurveTo(x + 4, C + 108, x + 16, C + 96);
    g.stroke();
    g.beginPath();
    g.ellipse(x + 18, C + 100, 5, 10, 0.7, 0, Math.PI * 2);
    g.fill();
  }
}

/** Bangkok: the skytrain on its viaduct, temple spires behind. Scalloped like a flower. */
function bangkok(g: G, d: StampDef) {
  g.lineWidth = 12;
  g.beginPath();
  for (let i = 0; i <= 360; i++) {
    const a = (i / 360) * Math.PI * 2;
    const r = 232 + 10 * Math.cos(a * 22);
    g.lineTo(C + Math.cos(a) * r, C + Math.sin(a) * r);
  }
  g.closePath();
  g.stroke();
  ring(g, 166, 6);
  arcText(g, d.title, 199, 48, true);
  arcText(g, d.sub, 199, 42, false);
  for (const a of [Math.PI, 0]) {
    g.save();
    g.translate(C + Math.cos(a) * 199, C);
    g.rotate(Math.PI / 4);
    g.fillRect(-11, -11, 22, 22);
    g.restore();
  }
  // Spires (chedi): a bell with rings and a long point.
  const chedi = (x: number, base: number, s: number) => {
    g.beginPath();
    g.moveTo(x - 30 * s, base);
    g.quadraticCurveTo(x - 30 * s, base - 40 * s, x - 8 * s, base - 50 * s);
    g.lineTo(x, base - 110 * s);
    g.lineTo(x + 8 * s, base - 50 * s);
    g.quadraticCurveTo(x + 30 * s, base - 40 * s, x + 30 * s, base);
    g.closePath();
    g.fill();
  };
  chedi(C, C - 30, 1);
  chedi(C - 72, C - 30, 0.7);
  chedi(C + 72, C - 30, 0.7);
  cut(g, () => {
    for (const [x, s] of [
      [C, 1],
      [C - 72, 0.7],
      [C + 72, 0.7],
    ]) {
      g.fillRect(x - 30 * s, C - 30 - 22 * s, 60 * s, 4);
    }
  });
  // The train.
  rrect(g, C - 112, C - 26, 214, 56, 14);
  g.fill();
  g.beginPath();
  g.moveTo(C + 96, C - 26);
  g.quadraticCurveTo(C + 132, C - 22, C + 136, C + 30);
  g.lineTo(C + 96, C + 30);
  g.fill();
  cut(g, () => {
    for (let i = 0; i < 5; i++) {
      rrect(g, C - 100 + i * 38, C - 14, 26, 20, 5);
      g.fill();
    }
    g.beginPath();
    g.moveTo(C + 100, C - 14);
    g.quadraticCurveTo(C + 120, C - 12, C + 126, C + 6);
    g.lineTo(C + 100, C + 6);
    g.fill();
  });
  // Viaduct and pillars.
  g.fillRect(C - 146, C + 38, 292, 14);
  for (const x of [C - 84, C + 84]) {
    g.fillRect(x - 10, C + 52, 20, 74);
    g.fillRect(x - 22, C + 52, 44, 8);
  }
}

/** Vienna: a tram, inside a frame of Ferris wheel gondolas. */
function vienna(g: G, d: StampDef) {
  ring(g, 224, 7);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.beginPath();
    g.arc(C + Math.cos(a) * 236, C + Math.sin(a) * 236, 14, 0, Math.PI * 2);
    g.fill();
  }
  ring(g, 160, 6);
  arcText(g, d.title, 193, 42, true);
  arcText(g, d.sub, 193, 40, false);
  // Hearts left and right.
  for (const x of [C - 193, C + 193]) heart(g, x, C, 13);
  // Overhead wire and pantograph.
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(C - 120, C - 118);
  g.lineTo(C + 120, C - 118);
  g.moveTo(C - 30, C - 78);
  g.lineTo(C, C - 118);
  g.lineTo(C + 30, C - 78);
  g.stroke();
  // Body, front view.
  rrect(g, C - 82, C - 78, 164, 160, 34);
  g.fill();
  cut(g, () => {
    rrect(g, C - 62, C - 52, 124, 62, 14);
    g.fill();
    rrect(g, C - 40, C - 70, 80, 12, 5);
    g.fill();
    g.fillRect(C - 82, C + 22, 164, 6);
    for (const x of [C - 50, C + 50]) {
      g.beginPath();
      g.arc(x, C + 52, 13, 0, Math.PI * 2);
      g.fill();
    }
  });
  // Bumper and wheels.
  rrect(g, C - 70, C + 88, 140, 12, 6);
  g.fill();
  g.fillRect(C - 120, C + 112, 240, 6);
}

function heart(g: G, x: number, y: number, r: number) {
  g.beginPath();
  g.moveTo(x, y + r);
  g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.4, x, y - r * 0.5);
  g.bezierCurveTo(x + r * 0.7, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r);
  g.fill();
}

/** An airport (Kansai, Bangkok, Vienna; each in its own ink): a rectangular stamp with a plane taking off. */
function kix(g: G, d: StampDef) {
  g.lineWidth = 13;
  rrect(g, C - 238, C - 184, 476, 368, 44);
  g.stroke();
  g.lineWidth = 5;
  rrect(g, C - 214, C - 160, 428, 320, 28);
  g.stroke();
  g.font = `900 60px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(d.title.toLocaleUpperCase(), C, C - 112, 400);
  g.font = `900 46px ${FONT}`;
  g.fillText(d.sub.toLocaleUpperCase(), C, C + 122, 380);
  for (const x of [C - 170, C + 170]) star(g, x, C - 112, 14);
  // The plane, seen from above, climbing to the right.
  g.save();
  g.translate(C + 22, C + 2);
  g.rotate(-0.28);
  g.scale(0.82, 0.82);
  rrect(g, -110, -16, 230, 32, 16);
  g.fill();
  g.beginPath();
  g.moveTo(108, -16);
  g.quadraticCurveTo(146, 0, 108, 16);
  g.fill();
  const wing = (dir: number) => {
    g.beginPath();
    g.moveTo(30, 0);
    g.lineTo(-24, dir * 92);
    g.lineTo(-48, dir * 92);
    g.lineTo(-16, 0);
    g.fill();
    g.beginPath();
    g.moveTo(-82, 0);
    g.lineTo(-108, dir * 40);
    g.lineTo(-122, dir * 40);
    g.lineTo(-108, 0);
    g.fill();
  };
  wing(1);
  wing(-1);
  cut(g, () => {
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(-70 + i * 26, 0, 5.5, 0, Math.PI * 2);
      g.fill();
    }
  });
  g.restore();
  // Speed lines.
  g.lineWidth = 7;
  for (const [x, y, l] of [
    [C - 190, C + 30, 56],
    [C - 178, C + 62, 40],
    [C - 196, C + 92, 30],
  ]) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + l, y - l * 0.33);
    g.stroke();
  }
}

/** A plain round stamp for places without their own art yet. */
function plain(g: G, d: StampDef) {
  ring(g, 238, 14);
  ring(g, 206, 5);
  g.font = `900 72px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(d.title.toLocaleUpperCase(), C, C - 22, 360);
  g.font = `900 48px ${FONT}`;
  g.fillText(d.sub.toLocaleUpperCase(), C, C + 54, 300);
  for (const x of [C - 60, C, C + 60]) star(g, x, C + 120, 14);
  star(g, C, C - 120, 18);
}

// --- Worn rubber look ---

/** Speckles and thin patches, so it looks pressed by hand. Seeded, so a stamp looks the same every time. */
function inkify(g: G, seed: number) {
  const rnd = seeded(seed);
  g.save();
  g.globalCompositeOperation = "destination-out";
  // Thin patches where the rubber didn't press as hard.
  for (let i = 0; i < 9; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 40 + rnd() * 90;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(0,0,0,${0.25 + rnd() * 0.3})`);
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine speckles.
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = `rgba(0,0,0,${0.4 + rnd() * 0.6})`;
    g.beginPath();
    g.arc(rnd() * S, rnd() * S, 0.6 + rnd() * rnd() * 3.2, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A stamp's tilt and nudge on its page, the same every time. */
export function stampPlacement(id: string) {
  const rnd = seeded(hash(id) ^ 0x9e3779b9);
  return { rot: (rnd() - 0.5) * 0.5, dx: (rnd() - 0.5) * 0.06, dy: (rnd() - 0.5) * 0.05 };
}
