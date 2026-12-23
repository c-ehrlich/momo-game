import * as THREE from "three";
import { Pane } from "tweakpane";
import { FollowCamera, wrapAngle } from "../engine/camera";
import {
  CAMERA_KEY,
  CAMERA_STYLES,
  DEFAULT_CAMERA,
  cameraStyle,
  isCameraStyle,
  loadCameraChoice,
  type CameraStyle,
  type CameraStyleId,
} from "../engine/cameraStyles";
import type { Look } from "../style/look";
import type { Rect } from "../style/render";
import type { DevHost } from "./host";
import type { Tab } from "./panel";
import { button, copyText, el, heading, hint, loadJson, loadUi, row, saveJson } from "./ui";

const UI_KEY = "momo.dev.cameraTab.v1";
const WALKS_KEY = "momo.dev.walks.v1";
/** Render targets of the split views, away from the ones other tabs use. */
const VIEW_BASE = 40;

const ABOUT: Record<CameraStyleId, { name: string; text: string }> = {
  classic: {
    name: "Now",
    text: "The game's camera so far. Swings behind her, but not when she walks toward it. Holding the stick sideways walks her in circles.",
  },
  behind: {
    name: "Behind her",
    text: "Eases round behind her as she walks and swings all the way when she stops. The stick always follows the screen.",
  },
  rope: {
    name: "On a rope",
    text: "She pulls it along behind her. Turns only as much as she walks around it, and backs off when she walks toward it.",
  },
  still: {
    name: "Picture book",
    text: "Never turns: higher, further away, the stick always means the same. Flick the view to turn it an eighth.",
  },
  steps: {
    name: "Quarter turns",
    text: "Holds still, then pans a quarter once she has clearly walked off that way. Flick to turn it yourself.",
  },
  scout: {
    name: "Scout",
    text: "Keeps looking for the direction with the clearest view of her and of the way ahead.",
  },
};
const IDS = Object.keys(CAMERA_STYLES) as CameraStyleId[];

type Path = [number, number][];

/** `y`: where to look for the ground at the start, when it isn't the street. */
type Walk = { name: string; y?: number; path: () => Path | Promise<Path> };

/** A walk she recorded: `y` is the height it starts at (a landing, a roof). */
type Recorded = { y: number; path: Path };

/** The Skytrain station: ticket gate, stairs to the stub, over the skywalk, down to the platform. */
const STATION: Path = [
  [24, 18],
  [29.4, 19],
  [29.4, 20.75],
  [19.4, 20.9],
  [19.6, 17.7],
  [13, 17.7],
  [13, 7],
  [22, 7],
];

/** Ready-made walks: open streets, narrow lanes, corners, stairs, and stretches back the way she came. */
const WALKS: Record<string, Walk[]> = {
  japan: [
    {
      name: "Streets",
      path: () => [
        [-26, 0.3],
        [-6, 0.3],
        [4.5, 1],
        [4.5, 14],
        [4.5, 1],
        [16, 1.4],
        [4.5, 1],
        [4.5, -12],
        [4.5, 1],
        [-12, 0.3],
      ],
    },
  ],
  bangkok: [
    {
      name: "Streets",
      y: 6.5,
      path: () => import("../game/worlds/bangkok-block/plan").then((m) => m.ROUTE.slice(0, 16)),
    },
    { name: "Skytrain", y: 6.5, path: () => [...STATION, ...[...STATION].reverse(), [17, 19.5], [6, 19.5]] },
  ],
  vienna: [
    { name: "Streets", path: () => import("../game/worlds/vienna/plan").then((m) => m.ROUTE.slice(1, 12)) },
    { name: "Courtyard", path: () => import("../game/worlds/vienna/plan").then((m) => m.ROUTE_INNER) },
  ],
};

/** What one camera did during a walk. Only counts while she is walking. */
class Meter {
  time = 0;
  /** Skip the moment she is put at the start. */
  private settle = 0.4;
  private hidden = 0;
  private blind = 0;
  private turned = 0;
  private samples = 0;
  jolts = 0;
  private joltCd = 0;
  private yaw: number | null = null;
  private off = new THREE.Vector3();
  private was = new THREE.Vector3();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private next = 0;

  update(
    dt: number,
    cam: FollowCamera,
    at: THREE.Vector3,
    vel: THREE.Vector3,
    ray: (o: THREE.Vector3, d: THREE.Vector3, max: number) => number | null,
  ) {
    const speed = Math.hypot(vel.x, vel.z);
    const c = cam.cam;
    this.off.copy(c.position).sub(at);
    if (speed > 0.6 && !cam.isStaged && this.yaw !== null && (this.settle -= dt) < 0) {
      this.time += dt;
      this.turned += Math.abs(wrapAngle(cam.yaw - this.yaw));
      // A jolt: suddenly much closer to her or further away (a pan at the same distance isn't one).
      this.joltCd -= dt;
      if (Math.abs(this.off.length() - this.was.length()) / dt > 8 && this.joltCd <= 0) {
        this.jolts++;
        this.joltCd = 0.4;
      }
      if ((this.next -= dt) <= 0) {
        this.next = 0.1;
        this.samples++;
        const seen = (x: number, y: number, z: number) => {
          this.a.set(x, y, z).sub(c.position);
          const far = this.a.length();
          return ray(c.position, this.a.divideScalar(far), far - 0.05) === null;
        };
        if (!seen(at.x, at.y + 0.95, at.z) && !seen(at.x, at.y + 0.5, at.z)) this.hidden++;
        const ax = at.x + (vel.x / speed) * 4;
        const az = at.z + (vel.z / speed) * 4;
        c.updateMatrixWorld();
        this.b.set(ax, at.y + 0.3, az).project(c);
        const inside = Math.abs(this.b.x) < 0.96 && Math.abs(this.b.y) < 0.96 && this.b.z < 1;
        if (!inside || !seen(ax, at.y + 0.6, az)) this.blind++;
      }
    }
    this.yaw = cam.yaw;
    this.was.copy(this.off);
  }

  /** Percent of the time she's hidden, percent the way ahead isn't in view, degrees turned per second, jolts per minute. */
  get result() {
    const n = Math.max(1, this.samples);
    const t = Math.max(0.1, this.time);
    return {
      hidden: (100 * this.hidden) / n,
      blind: (100 * this.blind) / n,
      turn: (this.turned * 180) / Math.PI / t,
      jolts: (60 * this.jolts) / t,
    };
  }
}

/** One camera in the comparison. The first is the game's own; the others only watch. */
type Rig = { id: CameraStyleId; cam: FollowCamera; meter: Meter; own: boolean };

/**
 * Camera: the ways the game camera can behave. Pick one and play, watch two, four or all of them on
 * the same walk side by side, send her on a test walk that is the same every time, and tune the
 * numbers. The pick and the edits stay in this browser and the game uses them, also with the panel
 * closed and after a reload.
 */
export function cameraTab(host: DevHost): Tab & {
  use(id: CameraStyleId): void;
  compare(n: number): void;
  /** A path, or the name of a ready-made walk here (default: the recorded one, else the first). */
  startWalk(walk?: Recorded | string): Promise<void>;
  results(): Record<string, Meter["result"]>;
} {
  const ui = loadUi(UI_KEY, { compare: 1, views: Object.keys(CAMERA_STYLES) as CameraStyleId[] });
  ui.views = ui.views.filter(isCameraStyle);
  const choice = loadCameraChoice();
  const walks = loadJson<Record<string, Recorded>>(WALKS_KEY, {});
  const root = el("div");
  const table = el("div", "dev-cam-table");
  const save = () => {
    saveJson(CAMERA_KEY, choice);
    saveJson(UI_KEY, ui);
  };
  const ray = (o: THREE.Vector3, d: THREE.Vector3, max: number) => host.session.physics.castStatic(o, d, max);
  const see = (o: THREE.Vector3, d: THREE.Vector3, max: number) => host.session.castView(o, d, max);

  let rigs: Rig[] = [];
  let drags = 0;
  let dragging = 0;
  let overlayKey = "";
  const overlay = el("div", "dev-cells");
  let pane: Pane | null = null;

  /** The cameras to watch: the one in use, then the others in the order they were picked. */
  const setRigs = () => {
    const main = host.cam;
    main.setStyle(cameraStyle(choice));
    const others = [...ui.views, ...IDS].filter((id, i, all) => id !== choice.id && all.indexOf(id) === i);
    ui.views = others;
    rigs = [{ id: choice.id, cam: main, meter: new Meter(), own: true }];
    for (const id of others.slice(0, ui.compare - 1)) {
      const cam = new FollowCamera(host.camera.clone());
      cam.cam.clearViewOffset();
      cam.setStyle(cameraStyle(choice, id));
      rigs.push({ id, cam, meter: new Meter(), own: false });
    }
    line();
    drags = 0;
    overlayKey = "";
  };

  /** Put the watching cameras where the game's is. */
  const line = () => {
    const main = host.cam;
    for (const r of rigs) {
      if (r.own) continue;
      r.cam.copyScene(main);
      r.cam.yaw = main.yaw;
      r.cam.snap(host.session.player.visualPos);
    }
  };

  const use = (id: CameraStyleId) => {
    const seen = rigs.find((r) => r.id === id && !r.own);
    const was = choice.id;
    choice.id = id;
    if (seen) {
      // Taking the wheel in a side view: go on from where that camera is, and swap places.
      host.cam.yaw = seen.cam.yaw;
      ui.views = ui.views.map((v) => (v === id ? was : v));
    }
    save();
    setRigs();
    render();
  };

  const compare = (n: number) => {
    ui.compare = n;
    save();
    setRigs();
    render();
  };

  // --- Test walks ---
  let walking: { path: Path; i: number; stuck: number; best: number } | null = null;
  let recording: Recorded | null = null;
  const dir = new THREE.Vector2();
  const startWalk = async (which?: Recorded | string) => {
    const id = host.session.def.id;
    const mine = typeof which === "string" ? undefined : (which ?? walks[id]);
    const ready = WALKS[id]?.find((w) => w.name === which) ?? WALKS[id]?.[0];
    const p = mine?.path ?? (await ready?.path());
    if (!p?.length) return;
    recording = null;
    const { player, physics } = host.session;
    const [a, b] = [p[0], p[1] ?? p[0]];
    player.teleport(a[0], mine?.y ?? physics.groundY(a[0], a[1], ready?.y ?? 1.5), a[1]);
    host.cam.yaw = Math.atan2(a[0] - b[0], a[1] - b[1]);
    host.cam.snap(player.visualPos);
    setRigs();
    walking = { path: p, i: 1, stuck: 0, best: Infinity };
    render();
  };
  const stopWalk = () => {
    walking = null;
    render();
  };

  const walk = (dt: number) => {
    const w = walking;
    // Wait while someone talks to her or a scene plays.
    if (!w || !host.input.enabled) return null;
    // A push on the stick takes over.
    if (host.input.move.lengthSq() > 0.1) {
      stopWalk();
      return null;
    }
    const p = host.session.player.pos;
    const to = w.path[w.i];
    if (!to) {
      stopWalk();
      return null;
    }
    const d = Math.hypot(to[0] - p.x, to[1] - p.z);
    w.stuck = d < w.best - 0.05 ? 0 : w.stuck + dt;
    w.best = Math.min(w.best, d);
    if (d < 0.6 || w.stuck > 2) {
      // Something is in the way (a cart, a cat): go on to the next point.
      w.i++;
      w.best = Infinity;
      w.stuck = 0;
    }
    return dir.set(to[0] - p.x, p.z - to[1]).normalize();
  };

  // --- The panel ---
  const showTable = () => {
    const t = el("table");
    const head = el("tr");
    for (const [h, title] of [
      ["", ""],
      ["hidden", "Share of the time something is between the camera and her"],
      ["blind", "Share of the time the ground 4 m ahead of her isn't in view"],
      ["turns", "Degrees per second the view turns"],
      ["jolts", "Times per minute the camera suddenly jumps closer to her or away"],
    ]) {
      const c = el("th", "", h);
      c.title = title;
      head.append(c);
    }
    t.append(head);
    for (const r of rigs) {
      const m = r.meter.result;
      const tr = el("tr", r.own ? "on" : "");
      for (const v of [
        ABOUT[r.id].name,
        `${m.hidden.toFixed(0)}%`,
        `${m.blind.toFixed(0)}%`,
        `${m.turn.toFixed(0)}°/s`,
        m.jolts.toFixed(0),
      ])
        tr.append(el("td", "", v));
      t.append(tr);
    }
    table.replaceChildren(t, hint(`${rigs[0].meter.time.toFixed(0)} s walked · view dragged ${drags}×`));
  };

  const renderPane = (box: HTMLElement) => {
    pane?.dispose();
    const id = choice.id;
    const s = cameraStyle(choice);
    pane = new Pane({ container: box });
    const num = (k: keyof CameraStyle, label: string, min: number, max: number, step: number) =>
      pane!.addBinding(s, k, { label, min, max, step });
    pane.addBinding(s, "turn", {
      options: { swing: "swing", behind: "behind", rope: "rope", still: "still", steps: "steps", scout: "scout" },
    });
    num("speed", s.turn === "rope" ? "rope %" : "turn °/s", 0, 240, 5);
    num("side", "sideways ×", 0, 1, 0.05);
    num("catchUp", "on stop °/s", 0, 200, 5);
    num("wait", "wait s", 0, 2, 0.05);
    num("slack", "slack °", 0, 60, 1);
    num("step", "step °", 15, 90, 15);
    pane.addBinding(s, "keepHeading", { label: "keep heading" });
    num("lead", "look ahead m", 0, 4, 0.1);
    num("backOff", "back off m", 0, 4, 0.1);
    num("distance", "distance ×", 0.6, 3, 0.05);
    num("tilt", "tilt", 0, 1.1, 0.02);
    num("slope", "tilt with slope", 0, 1, 0.05);
    num("tall", "tall screen +", 0, 1, 0.05);
    pane.addBinding(s, "walls", { options: { pull: "pull", soft: "soft", climb: "climb" } });
    num("high", "highest tilt", 0.3, 1.25, 0.05);
    num("hold", "after drag s", 0, 8, 0.25);
    pane.addBinding(s, "settle", { label: "tilt back" });
    pane.addBinding(s, "flick", { label: "flick to turn" });
    pane.addBinding(s, "stillIndoors", { label: "still indoors" });
    pane.on("change", () => {
      const code: CameraStyle = CAMERA_STYLES[id];
      const changed = Object.entries(s).filter(([k, v]) => v !== code[k as keyof CameraStyle]);
      choice.edits[id] = Object.fromEntries(changed) as Partial<CameraStyle>;
      save();
      host.cam.setStyle(s);
    });
  };

  const render = () => {
    const level = host.session.def.id;
    root.replaceChildren();
    root.append(heading("Approach"));
    for (const id of IDS) {
      const b = button(ABOUT[id].name, id === choice.id, () => use(id));
      const edited = Object.keys(choice.edits[id] ?? {}).length > 0;
      if (edited) b.textContent += " *";
      const card = el("div", "dev-cam-card");
      card.append(b, hint(ABOUT[id].text + (id === DEFAULT_CAMERA ? " The game's default." : "")));
      root.append(card);
    }

    root.append(heading("Side by side"));
    root.append(
      row(...[1, 2, 4, 6].map((n) => button(n === 1 ? "Off" : String(n), ui.compare === n, () => compare(n)))),
    );
    if (ui.compare > 1)
      root.append(
        hint(
          "You steer in the yellow view; the others watch the same walk. ⬆ on a view takes the wheel there. Indoors, walls only cut away for the yellow one.",
        ),
      );

    root.append(heading("Test walk"));
    const ready = WALKS[level] ?? [];
    const why = "The same walk every time. Push the stick to take over.";
    root.append(
      row(
        walking
          ? button("■ Stop", true, stopWalk)
          : !!walks[level] && button("▶ My walk", false, () => void startWalk(walks[level]), why),
        ...(walking ? [] : ready.map((w) => button(`▶ ${w.name}`, false, () => void startWalk(w.name), why))),
        button(
          recording ? "■ Save walk" : "● Record",
          !!recording,
          () => {
            if (recording) {
              if (recording.path.length > 2) {
                walks[level] = recording;
                saveJson(WALKS_KEY, walks);
              }
              recording = null;
            } else {
              walking = null;
              const p = host.session.player.pos;
              recording = { y: p.y, path: [[p.x, p.z]] };
            }
            render();
          },
          "Walk around yourself; the test walk in this level then does the same",
        ),
        !!walks[level] &&
          button("× My walk", false, () => {
            delete walks[level];
            saveJson(WALKS_KEY, walks);
            render();
          }),
        button("Reset numbers", false, () => {
          for (const r of rigs) r.meter = new Meter();
          drags = 0;
          showTable();
        }),
      ),
    );
    if (!ready.length && !walks[level]) root.append(hint("No ready-made walk in this level: record one."));
    showTable();
    root.append(table);

    root.append(heading(`Numbers · ${ABOUT[choice.id].name}`));
    const box = el("div", "dev-pane");
    root.append(box);
    renderPane(box);
    root.append(
      row(
        button("Reset to code", false, () => {
          delete choice.edits[choice.id];
          save();
          setRigs();
          render();
        }),
        button("Copy JSON", false, () => void copyText(JSON.stringify(cameraStyle(choice), null, 2), "camera JSON")),
      ),
    );
  };

  // --- Side by side: every view has the game's proportions, so it frames her as it would alone ---
  const cells = (cw: number, ch: number): Rect[] => {
    const n = rigs.length;
    let best = { cols: 1, rows: n, k: 0 };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const k = Math.min(1 / cols, 1 / rows);
      if (k > best.k) best = { cols, rows, k };
    }
    const w = Math.floor(cw * best.k);
    const h = Math.floor(ch * best.k);
    const left = Math.floor((cw - w * best.cols) / 2);
    const top = Math.floor((ch - h * best.rows) / 2);
    return rigs.map((_, i) => ({ x: left + (i % best.cols) * w, y: top + Math.floor(i / best.cols) * h, w, h }));
  };

  const drawCells = (look: Look) => {
    const { canvas, styler, renderer, session } = host;
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    const rects = cells(cw, ch);
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.clear();
    rigs.forEach((r, i) => {
      const c = r.cam.cam;
      const { w, h } = rects[i];
      if (Math.abs(c.aspect - w / h) > 1e-4) {
        c.aspect = w / h;
        c.updateProjectionMatrix();
      }
      styler.render(look, c, session.player.visualPos, rects[i], VIEW_BASE + i);
    });
    const key = `${cw}x${ch}|${rigs.map((r) => r.id).join()}`;
    if (key !== overlayKey) {
      overlayKey = key;
      overlay.replaceChildren(
        ...rects.map((r, i) => {
          const id = rigs[i].id;
          const cell = el("div", i === 0 ? "dev-cell current" : "dev-cell");
          Object.assign(cell.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
          const bar = el("div", "dev-label-row");
          if (i === 0) bar.append(el("span", "dev-cam-name", `★ ${ABOUT[id].name}`));
          else bar.append(button(`⬆ ${ABOUT[id].name}`, false, () => use(id), "Steer with this one"));
          cell.append(bar);
          return cell;
        }),
      );
    }
    if (!overlay.isConnected) host.hudRoot.append(overlay);
  };

  const hideCells = () => {
    if (overlay.isConnected) overlay.remove();
    overlayKey = "";
  };

  setRigs();
  let tableT = 0;
  return {
    id: "camera",
    title: "Camera",
    el: root,
    use,
    compare,
    startWalk,
    results: () => Object.fromEntries(rigs.map((r) => [r.id, r.meter.result])),
    shown: render,
    walk,
    afterPhysics: (dt, t) => {
      const { player } = host.session;
      if (recording) {
        const last = recording.path[recording.path.length - 1];
        if (Math.hypot(player.pos.x - last[0], player.pos.z - last[1]) > 0.7)
          recording.path.push([+player.pos.x.toFixed(2), +player.pos.z.toFixed(2)]);
      }
      dragging -= dt;
      if (host.input.look.lengthSq() > 0) {
        if (dragging <= 0) drags++;
        dragging = 0.5;
      }
      const none = new THREE.Vector2();
      for (const r of rigs) {
        if (!r.own) {
          r.cam.copyScene(host.cam);
          r.cam.update(dt, t, player.visualPos, player.vel, none, ray, see);
        }
        r.meter.update(dt, r.cam, player.visualPos, player.vel, see);
      }
      if (root.isConnected && (tableT += dt) > 0.5) {
        tableT = 0;
        showTable();
      }
    },
    render: (look) => {
      if (rigs.length < 2 || host.session.ctx.firstPerson) {
        hideCells();
        return false;
      }
      drawCells(look);
      return true;
    },
    skipped: hideCells,
    entered: () => {
      walking = null;
      recording = null;
      setRigs();
      if (root.isConnected) render();
    },
  };
}
