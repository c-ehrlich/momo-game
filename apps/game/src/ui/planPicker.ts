import type { Sfx } from "../engine/audio";
import { el, picture } from "./checklist";

/** One thing she could do. */
export interface PlanCard {
  id: string;
  name: string;
  /** Its sticker. */
  picture: string;
}

/**
 * She makes a plan (a quest step with `choose`): a tray like her closet's, with `count` numbered
 * places on top and a card per option below. Tapping a card puts it in the next free place, tapping
 * it (or its place) again takes it out, and ✓ lights up once every place is full. Resolves with her
 * picks in order, or null if she closes it with ✕. Nothing needs reading: the numbers and pictures
 * say it all. Keys: 1–9 for the cards, Enter for ✓, Escape for ✕.
 */
export function pickPlan(
  root: HTMLElement,
  sfx: Sfx,
  cards: readonly PlanCard[],
  count: number,
): Promise<string[] | null> {
  sfx.pop();
  const wrap = el("div", "closet plan", root);
  const tray = el("div", "closet-tray plan-tray", wrap);
  const slots = el("div", "plan-slots", tray);
  const list = el("div", "plan-cards", tray);
  list.style.setProperty("--n", String(cards.length));
  const close = el("div", "picker-close", tray);
  close.textContent = "✕";
  root.classList.add("dressing");
  requestAnimationFrame(() => wrap.classList.add("show"));

  return new Promise((resolve) => {
    /** What's in each place. */
    const plan: (string | null)[] = Array.from({ length: count }, () => null);
    const places = plan.map((_, i) => {
      if (i) el("div", "plan-arrow", slots).textContent = "➜";
      const place = el("div", "plan-slot", slots);
      tap(place, () => plan[i] && toggle(plan[i]));
      return place;
    });
    const ok = el("div", "closet-ok", slots);
    ok.textContent = "✓";
    const full = () => plan.every((x) => x !== null);

    const cardEls = new Map(
      cards.map((c) => {
        const card = el("div", "plan-card", list);
        card.dataset.option = c.id;
        picture(card, c.picture);
        el("div", "plan-name", card).textContent = c.name;
        tap(card, () => toggle(c.id));
        return [c.id, card];
      }),
    );

    const refresh = () => {
      places.forEach((place, i) => {
        const id = plan[i];
        if (place.dataset.option === (id ?? "")) return;
        place.dataset.option = id ?? "";
        place.classList.toggle("full", id !== null);
        place.textContent = id ? "" : String(i + 1);
        if (!id) return;
        picture(place, cards.find((c) => c.id === id)!.picture);
        el("div", "plan-nr", place).textContent = String(i + 1);
      });
      for (const [id, card] of cardEls) {
        const at = plan.indexOf(id);
        card.classList.toggle("on", at >= 0);
        card.querySelector(".plan-nr")?.remove();
        if (at >= 0) el("div", "plan-nr", card).textContent = String(at + 1);
      }
      tray.classList.toggle("full", full());
      ok.classList.toggle("off", !full());
      ok.classList.toggle("ready", full());
    };
    const nudge = () => {
      slots.classList.remove("nudge");
      void slots.offsetWidth;
      slots.classList.add("nudge");
    };
    const toggle = (id: string) => {
      const at = plan.indexOf(id);
      const free = plan.indexOf(null);
      if (at >= 0) plan[at] = null;
      else if (free >= 0) plan[free] = id;
      else return nudge();
      sfx.pop();
      if (at < 0) sfx.tone(523 * 2 ** (free / 6), 0.16, { type: "triangle", vol: 0.07 });
      refresh();
    };
    const done = (picks: string[] | null) => {
      window.removeEventListener("keydown", onKey, true);
      wrap.classList.remove("show");
      wrap.style.pointerEvents = "none";
      root.classList.remove("dressing");
      setTimeout(() => wrap.remove(), 350);
      sfx.pop();
      resolve(picks);
    };
    const finish = () => (full() ? done(plan.filter((x) => x !== null)) : nudge());
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (e.code === "Escape") done(null);
      else if (e.repeat) return;
      else if (e.code === "Enter") finish();
      else if (n >= 1 && n <= cards.length) toggle(cards[n - 1].id);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKey, true);
    tap(ok, finish);
    tap(close, () => done(null));
    // A tap beside the tray does nothing (and doesn't reach the game).
    wrap.addEventListener("pointerdown", (e) => e.stopPropagation());
    refresh();
  });
}

function tap(e: HTMLElement, cb: () => void) {
  e.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    cb();
  });
}
