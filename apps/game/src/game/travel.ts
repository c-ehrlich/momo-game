import * as THREE from "three";
import { geo, glows, mat, part, group } from "../engine/kit";
import type { GameCtx, Trip } from "./context";
import { airportById, flightsFrom, type AirportId } from "./worlds";
import { t, translate, locale, type Locale, type MsgKey } from "../i18n";

/**
 * Travel points: walking up to one shows the action button, and pressing it takes her there. Each
 * city has one, the train to its airport (the timetable at Konan station, the route map at the
 * Skytrain stairs, the tram stop timetable); the airport's train goes back to the city.
 */
export function travelPoint(
  ctx: GameCtx,
  at: THREE.Vector3,
  trip: Trip,
  o: { icon?: string; label?: string; radius?: number } = {},
) {
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: o.radius ?? 1.3,
    icon: o.icon ?? "🚆",
    label: o.label ?? t("travel.airport"),
    enabled: () => true,
    act: () => ctx.travel(trip),
  });
}

/** A row on a destinations board: a colored disc with an icon, and a name. `sub` rows are smaller and indented. */
export type BoardRow = { icon: string; name: MsgKey; color: string; sub?: boolean };

/** The rows of a city's board: its airport, and under it the cities the planes go to from there. */
export function airportRows(id: AirportId): BoardRow[] {
  const a = airportById(id);
  return [
    { icon: a.icon, name: a.name, color: a.color },
    ...flightsFrom(id).map((c) => ({ icon: c.icon, name: c.name, color: c.color, sub: true })),
  ];
}

/**
 * A board listing destinations, one row each with its icon and name. Drawn on a canvas, so it can
 * be any color scheme (station timetable, tram stop, route map). Names are in `locale` (default:
 * the player's language; boards in Japan pass "ja").
 */
export function destinationsTexture(
  rows: BoardRow[],
  o: { title: string; bg: string; fg: string; row: string; accent: string; w?: number; h?: number; locale?: Locale },
) {
  const lang = o.locale ?? locale();
  const W = o.w ?? 512;
  const H = o.h ?? 640;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const font = (px: number) => `900 ${px}px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif`;
  const emoji = (px: number) => `${px}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  g.fillStyle = o.bg;
  g.fillRect(0, 0, W, H);
  const head = H * 0.17;
  g.fillStyle = o.accent;
  g.fillRect(0, 0, W, head);
  g.fillStyle = o.bg;
  g.font = font(head * 0.55);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(o.title, W / 2, head / 2 + 4);
  const rowH = Math.min((H - head - 16) / rows.length, H * 0.2);
  rows.forEach((w, i) => {
    const y = head + 8 + i * rowH;
    const x0 = w.sub ? 14 + rowH * 0.7 : 14;
    if (w.sub) {
      // A little plane leading to each city the airport's planes fly to.
      g.fillStyle = o.fg;
      g.font = emoji(rowH * 0.34);
      g.textAlign = "center";
      g.fillText("✈", 14 + rowH * 0.36, y + rowH / 2 + 3);
    }
    g.fillStyle = o.row;
    g.beginPath();
    g.roundRect(x0, y + 6, W - 14 - x0, rowH - 12, 18);
    g.fill();
    g.fillStyle = w.color;
    g.beginPath();
    g.arc(x0 + rowH * 0.55, y + rowH / 2, rowH * 0.4, 0, Math.PI * 2);
    g.fill();
    g.font = emoji(rowH * 0.56);
    g.textAlign = "center";
    g.fillText(w.icon, x0 + rowH * 0.55, y + rowH / 2 + 3);
    g.fillStyle = o.fg;
    g.font = font(rowH * (w.sub ? 0.32 : 0.36));
    g.textAlign = "left";
    g.fillText(translate(lang, w.name), x0 + rowH * 1.1, y + rowH / 2 + 3, W - 14 - x0 - rowH * 1.2);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * A freestanding board on two posts, facing +z before rotation, showing the train to the city's
 * airport (and where planes go from there), with the travel point in front of it. `y` is the floor
 * height. `locale` fixes the board's language (a sign in Japan stays Japanese); by default it's the
 * player's.
 */
export function travelBoard(
  ctx: GameCtx,
  x: number,
  y: number,
  z: number,
  rot: number,
  airport: AirportId,
  o: {
    title?: string;
    frame?: string;
    bg?: string;
    fg?: string;
    row?: string;
    accent?: string;
    w?: number;
    h?: number;
    locale?: Locale;
  } = {},
) {
  const w = o.w ?? 1.1;
  const h = o.h ?? 1.35;
  const g = group(ctx.scene, x, y, z, rot);
  const frame = mat(o.frame ?? "#5d6470");
  for (const s of [-1, 1]) part(g, geo.cyl(0.04, 0.04, 1.0 + h, 8), frame, (s * w) / 2, (1.0 + h) / 2, 0);
  part(g, geo.rbox(w + 0.1, h + 0.1, 0.06, 0.02), frame, 0, 0.95 + h / 2, 0);
  const tex = destinationsTexture(airportRows(airport), {
    title: o.title ?? translate(o.locale ?? locale(), "board.timetable"),
    locale: o.locale,
    bg: o.bg ?? "#ffffff",
    fg: o.fg ?? "#2f3a45",
    row: o.row ?? "#eef2f5",
    accent: o.accent ?? "#3f8f8a",
  });
  const face = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.6,
    emissive: "#ffffff",
    emissiveMap: tex,
    emissiveIntensity: 0.12,
  });
  glows(face, 0.5);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), face);
  panel.position.set(0, 0.95 + h / 2, 0.035);
  g.add(panel);
  ctx.physics.box(
    x,
    y + (1.0 + h) / 2,
    z,
    (w / 2) * Math.abs(Math.cos(rot)) + 0.05,
    (1.0 + h) / 2,
    (w / 2) * Math.abs(Math.sin(rot)) + 0.05,
  );
  const at = new THREE.Vector3(x + Math.sin(rot) * 0.8, y, z + Math.cos(rot) * 0.8);
  travelPoint(ctx, at, { to: airport, by: "train" });
  return g;
}
