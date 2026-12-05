import type { DevHost } from "./host";

/** Shared with the panel: whether it was open, so a reload (or a code change) brings it back. */
export const DEV_OPEN_KEY = "momo.dev.open";

/**
 * The tiny button in the game's top-right corner. The panel (and Tweakpane) load on the first tap,
 * so the game itself stays small. `?dev` (or `?dev=look`, `?dev=people`, `?dev=anim`) opens it at start.
 * TODO before the first real release: hide this.
 */
export function devButton(host: DevHost) {
  const btn = document.createElement("button");
  btn.className = "dev-btn";
  btn.textContent = "🛠";
  btn.title = "Dev tools";
  btn.setAttribute("aria-label", "Dev tools");
  host.hudRoot.append(btn);

  let panel: Promise<{ toggle(open?: boolean): boolean; showTab(id: string): void }> | null = null;
  const load = () => (panel ??= import("./panel").then((m) => m.createPanel(host)));
  const sync = (open: boolean) => {
    btn.classList.toggle("on", open);
    btn.textContent = open ? "✕" : "🛠";
    try {
      localStorage.setItem(DEV_OPEN_KEY, open ? "1" : "");
    } catch {
      // Ignore.
    }
  };

  btn.addEventListener("pointerdown", (e) => e.stopPropagation());
  btn.addEventListener("click", async () => {
    const p = await load();
    sync(p.toggle());
  });

  const tab = new URLSearchParams(location.search).get("dev");
  let wasOpen = false;
  try {
    wasOpen = localStorage.getItem(DEV_OPEN_KEY) === "1";
  } catch {
    // Ignore.
  }
  if (tab !== null || wasOpen) {
    void load().then((p) => {
      if (tab) p.showTab(tab);
      sync(p.toggle(true));
    });
  }
}
