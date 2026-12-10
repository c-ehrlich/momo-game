import { fieldKey } from "../../../save";

/** What the field grows and gives. */
export type Veg = "tomato" | "potato" | "carrot" | "persimmon" | "turnip";

/** A plot in the planting bed: bare soil, a hole Jiji dug, a seed she dropped in, then (watered) growing. */
export type PlotState = "empty" | "hole" | "seeded" | "growing";

export interface FieldSave {
  /** Per plot: its state, and when it was watered (ms since epoch) while growing. */
  plots: { state: PlotState; watered: number }[];
  /** Everything she has harvested, ever. */
  harvest: Record<Veg, number>;
}

export const PLOTS = 6;

const fresh = (): FieldSave => ({
  plots: Array.from({ length: PLOTS }, () => ({ state: "empty" as PlotState, watered: 0 })),
  harvest: { tomato: 0, potato: 0, carrot: 0, persimmon: 0, turnip: 0 },
});

/** The field's progress, saved in this browser under its own key per save slot (`clearSave` wipes it with the rest). */
export function loadField(): FieldSave {
  const d = fresh();
  try {
    const raw = localStorage.getItem(fieldKey());
    if (!raw) return d;
    const s = JSON.parse(raw) as Partial<FieldSave>;
    if (Array.isArray(s.plots))
      s.plots.slice(0, PLOTS).forEach((p, i) => {
        // A hole needs Jiji there to make sense: after a reload it's bare soil again.
        if (p && (p.state === "seeded" || p.state === "growing"))
          d.plots[i] = { state: p.state, watered: +p.watered || 0 };
      });
    if (s.harvest) for (const k of Object.keys(d.harvest) as Veg[]) d.harvest[k] = Math.max(0, +s.harvest[k] || 0);
  } catch {
    // Ignore: start fresh.
  }
  return d;
}

export function writeField(d: FieldSave) {
  try {
    localStorage.setItem(fieldKey(), JSON.stringify(d));
  } catch {
    // Ignore: it just won't persist.
  }
}
