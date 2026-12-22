import type { Sfx } from "../engine/audio";

/**
 * The ticket machine at Konan station, up close: pictures and big buttons only. The button with
 * the plane on it lights up; she taps it, then the coins (they drop into the slot one by one, clink
 * clink), and her ticket pops out at the bottom for her to take. ✕ walks away without one.
 * Resolves true once she has taken the ticket.
 */
export function buyTicket(root: HTMLElement, sfx: Sfx, o: { to: string }): Promise<boolean> {
  const wrap = div("tkm", root);
  const box = div("tkm-box", wrap);
  const screen = div("tkm-screen", box);
  screen.textContent = `🚃 ➜ ${o.to}`;
  const row = div("tkm-row", box);
  const go = div("tkm-go hint", row);
  go.textContent = "✈️";
  const pay = div("tkm-pay", row);
  const coins = [0, 1, 2].map(() => {
    const c = div("tkm-coin", pay);
    c.textContent = "¥";
    return c;
  });
  const slotIn = div("tkm-coinslot", box);
  void slotIn;
  const out = div("tkm-out", box);
  const ticket = div("tkm-ticket", out);
  ticket.innerHTML = `<span>🚃</span><span>✈️</span>`;
  const close = div("picker-close", wrap);
  close.textContent = "✕";
  sfx.pop();
  requestAnimationFrame(() => wrap.classList.add("show"));

  return new Promise((resolve) => {
    let stage: "go" | "pay" | "take" | "done" = "go";
    const end = (bought: boolean) => {
      stage = "done";
      wrap.classList.remove("show");
      window.removeEventListener("keydown", onKey);
      setTimeout(() => wrap.remove(), 300);
      resolve(bought);
    };
    const press = () => {
      if (stage !== "go") return;
      stage = "pay";
      go.classList.remove("hint");
      go.classList.add("on");
      sfx.tone(880, 0.12, { type: "square", vol: 0.04 });
      sfx.tone(1175, 0.16, { type: "square", vol: 0.04, delay: 0.1 });
      pay.classList.add("hint");
    };
    const drop = () => {
      if (stage !== "pay") return;
      stage = "take";
      pay.classList.remove("hint");
      coins.forEach((c, i) =>
        setTimeout(() => {
          c.classList.add("drop");
          sfx.tone(2093, 0.08, { type: "triangle", vol: 0.06, delay: 0.25 });
          sfx.tone(2637, 0.12, { type: "triangle", vol: 0.05, delay: 0.32 });
        }, i * 320),
      );
      // Whirr, then the ticket slides out.
      setTimeout(() => {
        sfx.noise(0.45, { vol: 0.05, freq: 600, q: 1.5 });
        out.classList.add("show");
        ticket.classList.add("hint");
        sfx.pop();
      }, 1250);
    };
    const take = () => {
      if (stage !== "take" || !out.classList.contains("show")) return;
      ticket.classList.remove("hint");
      ticket.classList.add("taken");
      sfx.fanfare();
      setTimeout(() => end(true), 700);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") end(false);
      else if (e.code === "Space" || e.code === "Enter" || e.code === "KeyE") {
        if (stage === "go") press();
        else if (stage === "pay") drop();
        else take();
      }
    };
    window.addEventListener("keydown", onKey);
    tap(go, press);
    tap(pay, drop);
    tap(ticket, take);
    tap(close, () => end(false));
    wrap.addEventListener("pointerdown", (e) => e.stopPropagation());
  });
}

function div(cls: string, parent: HTMLElement) {
  const e = document.createElement("div");
  e.className = cls;
  parent.append(e);
  return e;
}

function tap(e: HTMLElement, cb: () => void) {
  e.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    cb();
  });
}
