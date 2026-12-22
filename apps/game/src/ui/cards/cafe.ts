import "./cards.css";
import { el, picture } from "../checklist";
import type { Sfx } from "../../engine/audio";

/** Something on the menu. */
export interface MenuItem {
  id: string;
  name: string;
  picture: string;
}

/** Press handler that works like the rest of the HUD: on the way down, and only for this element. */
function tap(e: HTMLElement, f: () => void) {
  e.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    f();
  });
}

function open(root: HTMLElement, cls: string) {
  const layer = el("div", `card-layer ${cls}`, root);
  layer.addEventListener("pointerdown", (e) => e.preventDefault());
  requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add("show")));
  return {
    layer,
    close() {
      layer.classList.remove("show");
      window.setTimeout(() => layer.remove(), 320);
    },
  };
}

/**
 * The Kaffeehaus's menu, all pictures: a drink for Omi and a cake for her. What she taps flies onto
 * the order next to whose it is, and ✓ (once both are there) sends it to the kitchen. Nothing can go
 * wrong: tapping another cake swaps it. Resolves with the cake's id.
 */
export function pickFromMenu(
  root: HTMLElement,
  sfx: Sfx,
  o: { drink: MenuItem; cakes: readonly MenuItem[]; faces: { guest: string; hero: string } },
): Promise<string> {
  const { layer, close } = open(root, "menu-layer");
  const card = el("div", "menu-card", layer);
  const items = el("div", "menu-items", card);
  const order = el("div", "menu-order", card);
  const slot = (face: string) => {
    const s = el("div", "menu-slot", order);
    picture(s, face, "menu-face");
    return el("div", "menu-dish", s);
  };
  const guest = slot(o.faces.guest);
  const hero = slot(o.faces.hero);
  const ok = el("div", "closet-ok menu-ok off", order);
  ok.textContent = "✓";
  return new Promise((resolve) => {
    let drink = false;
    let cake: string | null = null;
    const cards = new Map<string, HTMLElement>();
    const choose = (it: MenuItem, dish: HTMLElement) => {
      sfx.pop();
      sfx.twinkle(it === o.drink ? 1 : 3);
      dish.replaceChildren();
      picture(dish, it.picture);
      if (it === o.drink) drink = true;
      else cake = it.id;
      for (const [id, c] of cards) c.classList.toggle("on", id === cake || (id === o.drink.id && drink));
      // The other one wiggles until it's chosen too.
      layer.classList.toggle("need-drink", !drink);
      layer.classList.toggle("need-cake", !cake);
      ok.classList.toggle("off", !(drink && cake));
    };
    layer.classList.add("need-drink", "need-cake");
    const add = (it: MenuItem, dish: HTMLElement, cls: string) => {
      const c = el("div", `menu-item ${cls}`, items);
      c.dataset.item = it.id;
      picture(c, it.picture);
      el("div", "menu-name", c).textContent = it.name;
      tap(c, () => choose(it, dish));
      cards.set(it.id, c);
    };
    add(o.drink, guest, "drink");
    for (const it of o.cakes) add(it, hero, "cake");
    const keys = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n === 1) choose(o.drink, guest);
      else if (n >= 2 && n <= o.cakes.length + 1) choose(o.cakes[n - 2], hero);
      else if (e.code === "Enter") send();
    };
    const send = () => {
      if (!drink || !cake) return;
      window.removeEventListener("keydown", keys);
      ok.classList.add("down");
      sfx.bell();
      close();
      resolve(cake);
    };
    window.addEventListener("keydown", keys);
    tap(ok, send);
  });
}

/** A euro coin: 1 € has a gold ring round silver, 2 € a silver ring round gold and is bigger. */
function coin(value: 1 | 2) {
  const gold = "#e6b840";
  const steel = "#d3d8de";
  const [ring, core] = value === 1 ? [gold, steel] : [steel, gold];
  const stars = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<text x="${50 + Math.cos(a) * 41}" y="${53.4 + Math.sin(a) * 41}" font-size="10">★</text>`;
  }).join("");
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="49" fill="${ring}" stroke="#7a6234" stroke-width="2"/>
    <g fill="#7a6234" opacity=".55" text-anchor="middle">${stars}</g>
    <circle cx="50" cy="50" r="33" fill="${core}" stroke="#7a6234" stroke-opacity=".45" stroke-width="1.5"/>
    <path d="M24 38 A 30 30 0 0 1 50 21" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="4" stroke-linecap="round"/>
    <text x="38" y="67" font-size="48" font-weight="900" text-anchor="middle" fill="#5a4722">${value}</text>
    <text x="64" y="60" font-size="28" font-weight="900" text-anchor="middle" fill="#5a4722">€</text>
  </svg>`;
}

/**
 * Paying: the bill says how many euros, as a number and as empty dots; tapping a coin in her purse
 * puts it on the waiter's plate and fills its dots (two for a 2 €). She can't get it wrong: one euro too
 * many comes straight back as change. Resolves once it's all paid.
 */
export function payWithCoins(
  root: HTMLElement,
  sfx: Sfx,
  o: { price: number; items: readonly string[] },
): Promise<void> {
  const { layer, close } = open(root, "coin-layer");
  const card = el("div", "coin-card", layer);
  const bill = el("div", "coin-bill", card);
  const what = el("div", "coin-what", bill);
  for (const src of o.items) picture(what, src);
  el("div", "coin-price", bill).textContent = `${o.price} €`;
  const dots = el("div", "coin-dots", bill);
  const pips = Array.from({ length: o.price }, () => el("div", "coin-dot", dots));
  const plate = el("div", "coin-plate", card);
  const purse = el("div", "coin-purse", card);
  let paid = 0;
  return new Promise((resolve) => {
    let busy = false;
    const drop = (value: 1 | 2, change: boolean) => {
      const c = el("div", `coin coin-${value} ${change ? "back" : "in"}`, plate);
      c.innerHTML = coin(value);
      const n = plate.childElementCount;
      c.style.setProperty("--x", `${((n * 37) % 60) - 30}%`);
      c.style.setProperty("--y", `${((n * 53) % 40) - 20}%`);
      c.style.setProperty("--r", `${((n * 71) % 50) - 25}deg`);
      return c;
    };
    const pay = (value: 1 | 2, from: HTMLElement) => {
      if (busy || from.classList.contains("gone")) return;
      from.classList.add("gone");
      drop(value, false);
      sfx.tone(1760, 0.12, { vol: 0.08, type: "triangle" });
      sfx.tone(2637, 0.3, { vol: 0.06, type: "sine", delay: 0.05 });
      const before = paid;
      paid = Math.min(o.price, paid + value);
      for (let i = before; i < paid; i++) {
        pips[i].classList.add("on");
        sfx.twinkle(i);
      }
      const left = o.price - paid;
      if (left > 0) return;
      busy = true;
      if (before + value > o.price) {
        // One too many: change.
        window.setTimeout(() => {
          drop(1, true);
          sfx.tone(1568, 0.25, { vol: 0.07, type: "triangle" });
        }, 550);
      }
      window.setTimeout(() => {
        card.classList.add("paid");
        sfx.chime();
      }, 350);
      window.setTimeout(() => {
        window.removeEventListener("keydown", key);
        close();
        resolve();
      }, 1700);
    };
    // Plenty of both, so any way of counting works.
    const coins: [1 | 2, HTMLElement][] = [];
    for (const v of [2, 1, 2, 1, 2, 1, 2, 1] as const) {
      const c = el("div", `coin coin-${v}`, purse);
      c.dataset.coin = String(v);
      c.innerHTML = coin(v);
      tap(c, () => pay(v, c));
      coins.push([v, c]);
    }
    const key = (e: KeyboardEvent) => {
      const v = Number(e.key);
      const c = coins.find(([x, k]) => x === v && !k.classList.contains("gone"));
      if (c) pay(c[0], c[1]);
    };
    window.addEventListener("keydown", key);
  });
}
