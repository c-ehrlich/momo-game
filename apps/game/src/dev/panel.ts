import "./dev.css";
import type { Vector2 } from "three";
import type { Look } from "../style/look";
import type { DevHooks, DevHost } from "./host";
import { el, loadUi, saveJson } from "./ui";
import { worldTab } from "./world";
import { lookTab } from "./look";
import { peopleTab } from "./people";
import { animTab } from "./anim";
import { talkTab } from "./talk";
import { cameraTab } from "./camera";

/** One tab of the panel. Its hooks keep running while another tab shows, or the panel is closed. */
export interface Tab {
  id: string;
  title: string;
  el: HTMLElement;
  /** True while this tab drives the camera. */
  ownsCamera?(): boolean;
  camera?(dt: number, t: number): void;
  /** Walks her in this direction instead of the stick (see `DevHooks.walk`). */
  walk?(dt: number): Vector2 | null;
  beforePhysics?(dt: number, t: number): void;
  afterPhysics?(dt: number, t: number): void;
  render?(look: Look): boolean;
  /** Another tab drew this frame (so this one's overlays should go). */
  skipped?(): void;
  entered?(): void;
  /** The tab became visible. */
  shown?(): void;
}

const UI_KEY = "momo.dev.ui.v1";

/**
 * The dev panel: docked on the right, the game view shrinks next to it. Everything it does happens
 * in the running game. Closing it keeps its effects (time of day, who she plays as…) until reload;
 * if it was open at reload, it opens again with the same settings.
 */
export function createPanel(host: DevHost) {
  const ui = loadUi(UI_KEY, { tab: "world" });
  const side = el("aside", "dev-panel");
  const head = el("div", "dev-head");
  const tabBar = el("div", "dev-tabs");
  const stats = el("span", "dev-stats");
  head.append(tabBar, stats);
  const body = el("div", "dev-body");
  side.append(head, body);
  document.body.append(side);

  // People first: its face close-ups win over the orbit camera and the style comparison.
  const people = peopleTab(host);
  const look = lookTab(host);
  const anim = animTab(host);
  const world = worldTab(host);
  const talk = talkTab(host);
  const camera = cameraTab(host);
  const order: Tab[] = [world, camera, look, people, anim, talk];
  const priority: Tab[] = [people, anim, camera, look, world, talk];

  const show = (id: string) => {
    const tab = order.find((t) => t.id === id) ?? order[0];
    ui.tab = tab.id;
    saveJson(UI_KEY, ui);
    body.replaceChildren(tab.el);
    tabBar.replaceChildren(
      ...order.map((t) => {
        const b = el("button", t === tab ? "on" : "", t.title);
        b.onclick = () => show(t.id);
        return b;
      }),
    );
    tab.shown?.();
  };
  show(ui.tab);

  let frames = 0;
  let fpsT = 0;
  const hooks: DevHooks = {
    get ownsCamera() {
      return priority.some((t) => t.ownsCamera?.());
    },
    camera: (dt, t) => priority.find((x) => x.ownsCamera?.())?.camera?.(dt, t),
    walk: (dt) => {
      for (const x of priority) {
        const w = x.walk?.(dt);
        if (w) return w;
      }
      return null;
    },
    beforePhysics: (dt, t) => {
      for (const x of priority) x.beforePhysics?.(dt, t);
      frames++;
      fpsT += dt;
      if (fpsT > 0.5) {
        const info = host.renderer.info.render;
        stats.textContent = `${Math.round(frames / fpsT)} fps · ${info.calls} calls · ${Math.round(info.triangles / 1000)}k tris`;
        frames = 0;
        fpsT = 0;
      }
    },
    afterPhysics: (dt, t) => {
      for (const x of priority) x.afterPhysics?.(dt, t);
    },
    render: (l) => {
      let done = false;
      for (const x of priority) {
        if (done) x.skipped?.();
        else done = !!x.render?.(l);
      }
      return done;
    },
    entered: () => {
      for (const x of priority) x.entered?.();
    },
  };
  host.dev = hooks;

  const api = {
    toggle(open = !document.body.classList.contains("dev-open")) {
      document.body.classList.toggle("dev-open", open);
      if (open) host.hud.skipStart();
      return open;
    },
    showTab: show,
  };
  Object.assign(window, {
    __dev: { host, ui, tabs: { world, camera, look, people, anim, talk }, trees: world.trees, ...api },
  });
  return api;
}
