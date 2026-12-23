import { Look } from "../style/look";
import { CLASSIC, mergeStyle } from "../style/presets";
import { styleLibrary } from "../style/library";
import { formatHour } from "../style/cycle";
import { defaultStyle } from "../style/active";
import { THEME_NAMES, setTheme, themeId, urlTheme, type ThemeId } from "../game/kits/vienna/theme";
import type { Style } from "../style/types";
import type { Rect } from "../style/render";
import { qualityLabel } from "../engine/dynres";
import type { DevHost } from "./host";
import { t } from "../i18n";
import type { Tab } from "./panel";
import { buildPane, paletteFromScene, type PaletteEntry } from "./stylePane";
import { button, copyText, el, heading, hint, loadUi, row, saveJson, toast } from "./ui";

const UI_KEY = "momo.dev.look.v1";
/** Game hours per real second while the clock plays (a day takes 48 s). */
const CLOCK_SPEED = 0.5;
const LAYOUTS: Record<number, [number, number]> = { 2: [2, 1], 4: [2, 2] };

/**
 * Look: which style preset this world uses, the time of day, a side-by-side comparison of presets
 * (the game view splits into 2 or 4), and the full style editor working on the live game.
 */
export function lookTab(host: DevHost): Tab {
  const ui = loadUi(UI_KEY, {
    /** Time of day for the game, or null to show each preset as authored. */
    hour: null as number | null,
    play: false,
    compare: 1,
    /** Presets in the other comparison views. */
    views: ["ink-toon", "storybook", "picture-book"],
  });
  if (host.urlHour !== null) ui.hour = host.urlHour;
  const save = () => saveJson(UI_KEY, ui);
  const urlStyle = new URLSearchParams(location.search).get("style");

  const root = el("div");
  const controls = el("div");
  const paneHost = el("div", "dev-pane");
  root.append(controls, paneHost);

  // --- Comparison views: one Look per preset, kept until the world changes ---
  const looks = new Map<string, Look>();
  const lookFor = (id: string) => {
    let l = looks.get(id);
    if (!l) {
      l = new Look(styleLibrary.get(id));
      looks.set(id, l);
    }
    return l;
  };
  const dropLooks = (id?: string) => {
    for (const [k, l] of looks) {
      if (id && k !== id) continue;
      l.dispose();
      looks.delete(k);
    }
  };
  const overlay = el("div", "dev-cells");
  let overlayKey = "";

  /** Re-pick the game's style after a choice or library change. */
  const restyle = () => {
    host.setStyle(host.activeStyle());
    renderControls();
    renderPane();
  };

  // --- Clock ---
  let clockBtn: HTMLButtonElement;
  let slider: HTMLInputElement;
  const showClock = () => {
    if (!clockBtn) return;
    clockBtn.textContent = ui.hour === null ? "🕐 as authored" : `🕐 ${formatHour(ui.hour)}`;
    clockBtn.classList.toggle("on", ui.hour !== null);
    slider.classList.toggle("off", ui.hour === null);
    if (document.activeElement !== slider) slider.value = String(ui.hour ?? 12);
  };

  const renderControls = () => {
    const { session, worlds } = host;
    const def = session.def;
    const cur = host.look.style;
    controls.replaceChildren();

    controls.append(heading(`Style · ${def.icon} ${t(def.name)}`));
    const sel = el("select");
    sel.add(new Option(`World default (${styleLibrary.get(defaultStyle(def.style)).name})`, ""));
    for (const s of styleLibrary.list()) sel.add(new Option(s.name, s.id, false, styleLibrary.choice[def.id] === s.id));
    sel.onchange = () => {
      styleLibrary.choose(def.id, sel.value || null);
      restyle();
    };
    controls.append(row(sel));
    const every = styleLibrary.choice["*"];
    controls.append(
      row(
        button(
          "Use for every world",
          false,
          () => {
            styleLibrary.choose("*", cur.id);
            for (const w of worlds) styleLibrary.choose(w.id, null);
            restyle();
          },
          "Every world uses this preset (until you pick another one for a world)",
        ),
        every
          ? button(
              `Every world: ${styleLibrary.get(every).name} ×`,
              true,
              () => {
                styleLibrary.choose("*", null);
                restyle();
              },
              "Stop using one preset everywhere",
            )
          : null,
      ),
    );
    if (urlStyle) controls.append(hint(`?style=${urlStyle} in the URL wins over these.`));

    // Vienna's houses: the level is built again around her with the picked look.
    controls.append(heading("Vienna's houses"));
    const inVienna = def.style === "vienna";
    controls.append(
      row(
        ...(Object.keys(THEME_NAMES) as ThemeId[]).map((id) =>
          button(
            THEME_NAMES[id].name,
            id === themeId(),
            () => {
              if (id === themeId()) return;
              setTheme(id);
              renderControls();
              if (inVienna) void host.rebuild();
            },
            THEME_NAMES[id].about,
          ),
        ),
      ),
      hint(THEME_NAMES[themeId()].about + (inVienna ? "." : ". Go to Vienna to see it.")),
    );
    if (urlTheme) controls.append(hint(`?vienna=${urlTheme} in the URL wins again after a reload.`));

    controls.append(heading("Time of day"));
    clockBtn = button(
      "",
      false,
      () => {
        ui.hour = ui.hour === null ? 12 : null;
        ui.play = false;
        save();
        renderControls();
      },
      "Switch between a time of day and the preset as authored",
    );
    clockBtn.classList.add("dev-clock");
    slider = el("input", "dev-hour");
    slider.type = "range";
    slider.min = "0";
    slider.max = "24";
    slider.step = "0.05";
    slider.oninput = () => {
      ui.hour = Number(slider.value) % 24;
      save();
      showClock();
    };
    controls.append(
      row(
        clockBtn,
        button(
          ui.play ? "⏸" : "▶",
          ui.play,
          () => {
            ui.play = !ui.play;
            if (ui.play && ui.hour === null) ui.hour = 12;
            save();
            renderControls();
          },
          "Play the day (a day takes 48 seconds)",
        ),
      ),
      row(slider),
    );
    showClock();

    controls.append(heading("Compare"));
    controls.append(
      row(
        ...[1, 2, 4].map((n) =>
          button(n === 1 ? "Off" : `${n} views`, ui.compare === n, () => {
            ui.compare = n;
            save();
            if (n === 1) dropLooks();
            renderControls();
          }),
        ),
      ),
    );
    if (ui.compare > 1)
      controls.append(
        hint(
          "The top-left view is this world's style (the one the editor below changes). Pick presets for the others on the views; ⬆ makes one this world's style.",
        ),
      );

    controls.append(heading("Resolution"));
    const dr = host.dynres;
    const res = el("select");
    res.add(new Option("Auto (follows the frame rate)", ""));
    dr.levels.forEach((q, i) => res.add(new Option(`Hold ${qualityLabel(q)}`, String(i), false, dr.pinned === i)));
    res.onchange = () => dr.pin(res.value === "" ? null : Number(res.value));
    const now = hint("");
    const show = () => (now.textContent = `Now: ${qualityLabel(dr.quality)}`);
    dr.onChange = show;
    show();
    controls.append(row(res), now);

    controls.append(heading(`Edit · ${cur.name}`));
  };

  // --- The style editor (Tweakpane), bound to the game's current look ---
  let palette: PaletteEntry[] | null = null;
  let disposePane: (() => void) | null = null;
  const renderPane = () => {
    disposePane?.();
    paneHost.replaceChildren();
    const look = host.look;
    const s = look.style;
    palette ??= paletteFromScene(host.session.root);
    const adopt = (n: Style) => {
      styleLibrary.save(n);
      styleLibrary.choose(host.session.def.id, n.id);
      restyle();
    };
    disposePane = buildPane(paneHost, look, palette, {
      isCode: styleLibrary.isCode(s.id),
      onChange: () => {
        look.refresh();
        styleLibrary.save(s);
        looks.get(s.id)?.refresh();
      },
      onCopy: () => void copyText(JSON.stringify(s, null, 2), "preset JSON"),
      onPaste: () => {
        const raw = prompt("Paste a preset JSON");
        if (!raw) return;
        try {
          const n = mergeStyle(CLASSIC, JSON.parse(raw) as Style);
          n.id ||= `custom-${Date.now().toString(36)}`;
          dropLooks(n.id);
          adopt(n);
        } catch {
          toast("That isn't valid JSON");
        }
      },
      onDuplicate: () => {
        const n = structuredClone(s);
        n.id = `${s.id}-${Date.now().toString(36).slice(-4)}`;
        n.name = `${s.name} copy`;
        adopt(n);
      },
      onReset: () => {
        const code = styleLibrary.isCode(s.id);
        if (!confirm(code ? `Reset "${s.name}" to the version in code?` : `Delete "${s.name}"?`)) return;
        styleLibrary.reset(s.id);
        dropLooks(s.id);
        restyle();
      },
      onRename: () => {
        renderControls();
        overlayKey = "";
      },
    });
  };

  // --- Split rendering ---
  const renderCells = (gameLook: Look) => {
    const { canvas, camera, styler, session } = host;
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    const [cols, rows] = LAYOUTS[ui.compare];
    const w = Math.floor(cw / cols);
    const h = Math.floor(ch / rows);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const rects: Rect[] = [];
    for (let i = 0; i < ui.compare; i++) {
      const rect = { x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h };
      rects.push(rect);
      const look = i === 0 ? gameLook : lookFor(ui.views[i - 1] ?? CLASSIC.id);
      if (i > 0) look.setHour(host.look.hour);
      styler.render(look, camera, session.player.visualPos, rect, i);
    }
    const key = `${ui.compare}|${ui.views.join()}|${cw}x${ch}|${gameLook.style.id}|${gameLook.style.name}`;
    if (key !== overlayKey) {
      overlayKey = key;
      overlay.replaceChildren(
        ...rects.map((r, i) => {
          const cell = el("div", i === 0 ? "dev-cell current" : "dev-cell");
          Object.assign(cell.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
          if (i === 0) cell.append(el("span", "dev-label", `★ ${gameLook.style.name}`));
          else {
            const sel = el("select");
            for (const s of styleLibrary.list()) sel.add(new Option(s.name, s.id, false, s.id === ui.views[i - 1]));
            sel.onchange = () => {
              ui.views[i - 1] = sel.value;
              save();
            };
            const use = button(
              "⬆",
              false,
              () => {
                styleLibrary.choose(session.def.id, ui.views[i - 1]);
                restyle();
              },
              "Make this the world's style",
            );
            const bar = el("div", "dev-label-row");
            bar.append(sel, use);
            cell.append(bar);
          }
          return cell;
        }),
      );
    }
    if (!overlay.isConnected) host.hudRoot.append(overlay);
  };

  let clockT = 0;
  return {
    id: "look",
    title: "Look",
    el: root,
    shown: () => {
      renderControls();
      renderPane();
    },
    beforePhysics: (dt) => {
      if (ui.play && ui.hour !== null) {
        ui.hour = (ui.hour + dt * CLOCK_SPEED) % 24;
        clockT += dt;
        if (clockT > 0.1) {
          clockT = 0;
          showClock();
        }
      }
      host.holdHour(ui.hour);
    },
    render: (look) => {
      if (ui.compare <= 1) {
        if (overlay.isConnected) overlay.remove();
        overlayKey = "";
        return false;
      }
      renderCells(look);
      return true;
    },
    skipped: () => {
      if (overlay.isConnected) overlay.remove();
      overlayKey = "";
    },
    entered: () => {
      dropLooks();
      palette = null;
      overlayKey = "";
      if (root.isConnected) {
        renderControls();
        renderPane();
      }
    },
  };
}
