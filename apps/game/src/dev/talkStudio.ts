import type { Vowel } from "../engine/voice";
import { SPEAKERS, speakerName } from "../game/talk/speakers";
import { MOODS, type Mood, type SpeakerId } from "../game/talk/types";
import { Puppet } from "../ui/talk/puppet";
import type { DevHost } from "./host";
import { button, el } from "./ui";

interface Cell {
  who: SpeakerId;
  mood: Mood;
  puppet: Puppet;
  /** Its portrait has been drawn. */
  on: boolean;
}

/** Moods that begin with a jolt start over this often, so you can see it. */
const AGAIN = 3.2;

/**
 * The dialogue studio: everyone in every mood at once, over the game, moving like in the talk box.
 * Tap one to hear it say a line there.
 */
export class TalkStudio {
  private root: HTMLElement | null = null;
  private cells: Cell[] = [];
  private talking = true;
  private vowel: Vowel | null = null;
  private syllable = 0;
  private again = 0;

  constructor(
    private host: DevHost,
    private say: (who: SpeakerId, mood: Mood) => void,
    private changed: () => void,
  ) {
    window.addEventListener("keydown", (e) => {
      if (this.root && e.code === "Escape" && !host.talkBox.active) this.toggle(false);
    });
  }

  get open() {
    return this.root !== null;
  }

  toggle(on = !this.open) {
    this.root?.remove();
    this.root = null;
    this.cells = [];
    if (on) this.build();
    this.changed();
  }

  /** Another level or language: other portraits, other names. */
  rebuild() {
    if (this.open) this.toggle(true);
  }

  private build() {
    const root = el("div", "dev-studio");
    const bar = el("div", "dev-studio-bar");
    const talk = button("Talking", this.talking, () => {
      this.talking = !this.talking;
      talk.classList.toggle("on", this.talking);
    });
    bar.append(
      button("✕", false, () => this.toggle(false)),
      el("b", "", "Studio"),
      talk,
      el("span", "", "Tap one to hear it"),
    );
    const grid = el("div", "dev-studio-grid");
    const people = Object.keys(SPEAKERS) as SpeakerId[];
    grid.style.setProperty("--cols", String(people.length));
    grid.append(el("span"), ...people.map((w) => el("b", "", speakerName(w))));
    for (const mood of MOODS) {
      grid.append(el("b", "", mood));
      for (const who of people) {
        const puppet = new Puppet();
        const box = el("div", "dev-studio-cell");
        for (const [k, v] of Object.entries(SPEAKERS[who].colors)) box.style.setProperty(`--${k}`, v);
        const face = el("div", "dev-studio-face");
        face.append(puppet.el);
        box.append(face);
        box.onclick = () => this.say(who, mood);
        grid.append(box);
        this.cells.push({ who, mood, puppet, on: false });
      }
    }
    root.append(bar, grid);
    this.host.hudRoot.append(root);
    this.root = root;
  }

  update(dt: number) {
    if (!this.root) return;
    // One portrait per frame, so opening it doesn't freeze the game.
    const next = this.cells.find((c) => !c.on);
    if (next) {
      const { who, mood } = next;
      next.puppet.show(this.host.talkBox.portraits.get(who, mood), mood, who === "hero" ? -1 : 1);
      next.on = true;
    }
    this.again += dt;
    const again = this.again > AGAIN;
    if (again) this.again = 0;

    // Everyone babbles the same syllables: open, shut, open…
    this.syllable -= dt;
    let bump = false;
    if (this.syllable < 0) {
      this.vowel =
        this.vowel || !this.talking ? null : (["a", "i", "o", "a", "e"] as const)[Math.floor(Math.random() * 5)];
      this.syllable = this.vowel ? 0.09 : 0.07;
      bump = this.vowel !== null;
    }
    for (const c of this.cells) {
      if (again && c.mood === "wow") c.puppet.restart();
      if (bump) c.puppet.bump();
      c.puppet.update(dt, this.vowel, this.talking);
    }
  }
}
