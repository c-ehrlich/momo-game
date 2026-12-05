import { CLASSIC, PRESETS, mergeStyle } from "./presets";
import type { Style } from "./types";

/** Edited and custom presets. The key predates the dev panel (the old style lab wrote it), so old edits carry over. */
const EDITS_KEY = "momo.lab.styles.v1";
/** Which preset each world uses, picked in the dev panel. */
const CHOICE_KEY = "momo.style.choice.v1";
/** What the old style lab's "Play with this style" wrote (Japan only). Migrated once. */
const OLD_ACTIVE_KEY = "momo.style.active";

/** World id → preset id. `"*"` applies to every world without its own choice. */
export type StyleChoice = Partial<Record<string, string>>;

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function store(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // Ignore: edits just won't persist.
  }
}

/**
 * Every style preset: the ones in code (`presets.ts`) with this browser's edits on top, plus custom
 * presets made in the dev panel. `get()` hands out the shared object, so the dev panel can edit the
 * game's current style in place and `save()` it.
 */
class StyleLibrary {
  private edits = load<Record<string, Style>>(EDITS_KEY, {});
  private styles = new Map<string, Style>();
  private codeIds = new Set(PRESETS.map((p) => p.id));
  private saveTimer = 0;
  choice = load<StyleChoice>(CHOICE_KEY, {});

  constructor() {
    for (const p of PRESETS)
      this.styles.set(p.id, this.edits[p.id] ? mergeStyle(CLASSIC, this.edits[p.id]) : structuredClone(p));
    for (const [id, s] of Object.entries(this.edits))
      if (!this.codeIds.has(id)) this.styles.set(id, mergeStyle(CLASSIC, s));
    this.migrate();
  }

  /** The old lab sent one full style to the game for Japan: keep it as a custom preset Japan uses. */
  private migrate() {
    const sent = load<Style | null>(OLD_ACTIVE_KEY, null);
    if (!sent) return;
    const s = mergeStyle(CLASSIC, sent);
    s.id = "sent-from-lab";
    s.name = `${sent.name ?? "Lab"} (from lab)`;
    this.save(s);
    if (!this.choice.japan) this.choose("japan", s.id);
    try {
      localStorage.removeItem(OLD_ACTIVE_KEY);
    } catch {
      // Ignore.
    }
  }

  list() {
    return [...this.styles.values()];
  }
  has(id: string) {
    return this.styles.has(id);
  }
  isCode(id: string) {
    return this.codeIds.has(id);
  }
  get(id: string | null | undefined): Style {
    return (id && this.styles.get(id)) || this.styles.get(CLASSIC.id)!;
  }

  /** Add or update a preset (debounced write). */
  save(s: Style) {
    this.styles.set(s.id, s);
    this.edits[s.id] = s;
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => store(EDITS_KEY, this.edits), 300);
  }

  /** Code presets go back to the code version; custom ones are deleted. */
  reset(id: string) {
    delete this.edits[id];
    store(EDITS_KEY, this.edits);
    if (this.codeIds.has(id)) this.styles.set(id, structuredClone(PRESETS.find((p) => p.id === id)!));
    else {
      this.styles.delete(id);
      for (const [w, c] of Object.entries(this.choice)) if (c === id) delete this.choice[w];
      store(CHOICE_KEY, this.choice);
    }
  }

  /** Pick a preset for one world (or `"*"` for all); null goes back to the default. */
  choose(world: string, id: string | null) {
    if (id) this.choice[world] = id;
    else delete this.choice[world];
    store(CHOICE_KEY, this.choice);
  }

  /** The preset chosen for a world, if any. */
  chosen(world: string): string | null {
    const id = this.choice[world] ?? this.choice["*"];
    return id && this.styles.has(id) ? id : null;
  }
}

export const styleLibrary = new StyleLibrary();
