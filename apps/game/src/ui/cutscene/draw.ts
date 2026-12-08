/** 2D overlay helpers. The overlay is 720 units tall and as wide as the screen's aspect makes it. */

export const FONT = `"Zen Maru Gothic", "Arial Black", system-ui`;
export const INK = "#14101f";

export interface TypeOpts {
  angle?: number;
  skew?: number;
  align?: CanvasTextAlign;
  scale?: number;
  alpha?: number;
  shadow?: boolean;
}

/** Heavy slanted display type with an ink outline and a hard offset shadow. */
export function type(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  o: TypeOpts = {},
) {
  const sc = o.scale ?? 1;
  if (sc <= 0.001) return;
  g.save();
  g.globalAlpha = o.alpha ?? 1;
  g.translate(x, y);
  g.rotate(o.angle ?? 0);
  g.scale(sc, sc);
  g.transform(1, 0, o.skew ?? -0.2, 1, 0, 0);
  g.font = `900 ${size}px ${FONT}`;
  g.textAlign = o.align ?? "left";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = size * 0.14;
  g.strokeStyle = INK;
  if (o.shadow !== false) {
    g.fillStyle = INK;
    g.strokeText(s, size * 0.07, size * 0.08);
    g.fillText(s, size * 0.07, size * 0.08);
  }
  g.strokeText(s, 0, 0);
  g.fillStyle = fill;
  g.fillText(s, 0, 0);
  g.restore();
}

/** A band across the screen with text scrolling along it. */
export function tape(
  g: CanvasRenderingContext2D,
  w: number,
  s: string,
  y: number,
  angle: number,
  scroll: number,
  bg: string,
  fg: string,
  size = 30,
) {
  g.save();
  g.translate(w / 2, y);
  g.rotate(angle);
  const h = size * 1.6;
  g.fillStyle = INK;
  g.fillRect(-w, -h / 2 + 6, w * 2, h);
  g.fillStyle = bg;
  g.fillRect(-w, -h / 2, w * 2, h);
  g.font = `900 ${size}px ${FONT}`;
  g.textBaseline = "middle";
  g.fillStyle = fg;
  const unit = g.measureText(s + "   ").width;
  for (let x = -w - (((scroll % unit) + unit) % unit); x < w; x += unit) g.fillText(s, x, 2);
  g.restore();
}

export function sparkle(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, rot = 0) {
  if (r <= 0.5) return;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 ? r * 0.28 : r;
    const a = (i / 8) * Math.PI * 2;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.fillStyle = col;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = INK;
  g.stroke();
  g.restore();
}

export function heart(g: CanvasRenderingContext2D, x: number, y: number, s: number, col: string) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.beginPath();
  g.moveTo(0, 14);
  g.bezierCurveTo(-26, -4, -14, -26, 0, -10);
  g.bezierCurveTo(14, -26, 26, -4, 0, 14);
  g.fillStyle = col;
  g.fill();
  g.lineWidth = 3 / s;
  g.strokeStyle = INK;
  g.stroke();
  g.restore();
}
