import { TALKS, onTalksChanged, type TalkId } from "../game/talk";
import { SPEAKERS } from "../game/talk/speakers";
import type { Line, SpeakerId } from "../game/talk/types";
import { LOCALES, locale, onLocaleChange, setLocale, type Locale } from "../i18n";
import { TALK } from "../ui/talk/box";
import { BUBBLES, type BubbleId } from "../ui/talk/shapes";
import type { DevHost } from "./host";
import type { Tab } from "./panel";
import { button, copyText, el, heading, hint, loadUi, row, saveJson } from "./ui";

const UI_KEY = "momo.dev.talk.v1";

/** The dialogue lab: bubble looks, voices, and every line of every conversation in both languages. */
export function talkTab(host: DevHost): Tab & { play(id: TalkId, from?: number): void } {
  const root = el("div");
  const saved = loadUi(UI_KEY, {
    ...TALK,
    voices: {} as Partial<Record<SpeakerId, (typeof SPEAKERS)[SpeakerId]["voice"]>>,
  });
  if (saved.bubble in BUBBLES) TALK.bubble = saved.bubble;
  TALK.voice = saved.voice;
  TALK.speed = saved.speed;
  for (const [id, v] of Object.entries(saved.voices)) if (id in SPEAKERS) SPEAKERS[id as SpeakerId].voice = v;

  const save = () => saveJson(UI_KEY, { ...TALK, voices: saved.voices });
  const set = (o: Partial<typeof TALK>) => {
    Object.assign(TALK, o);
    save();
    host.talkBox.refresh();
    render();
  };

  const play = (id: TalkId, from = 0) => {
    host.sfx.unlock();
    void host.talkBox.play((): readonly Line[] => TALKS[id], { from, cast: { hero: host.session.momo } });
  };

  /** One line to hear a voice with. */
  const sample = (who: SpeakerId) => {
    host.sfx.unlock();
    const line: Line = {
      who,
      mood: "happy",
      en: "Hello, {name}! Shall we go for a *walk*?",
      ja: "{name}、 こんにちは！ *おさんぽ* に いく？",
    };
    void host.talkBox.play(() => [line], { cast: { hero: host.session.momo } });
  };

  const slider = (label: string, v: number, min: number, max: number, step: number, on: (v: number) => void) => {
    const wrap = el("label", "dev-talk-slider");
    const input = el("input");
    input.type = "range";
    Object.assign(input, { min: String(min), max: String(max), step: String(step), value: String(v) });
    const out = el("span", "", String(v));
    input.oninput = () => {
      out.textContent = input.value;
      on(Number(input.value));
    };
    wrap.append(el("span", "", label), input, out);
    return wrap;
  };

  let voiceOf: SpeakerId = "mama";
  const render = () => {
    root.replaceChildren();
    root.append(heading("Bubble"));
    root.append(
      row(
        ...(Object.keys(BUBBLES) as BubbleId[]).map((b) =>
          button(BUBBLES[b].name, b === TALK.bubble, () => {
            set({ bubble: b });
            if (!host.talkBox.active) sample(voiceOf);
          }),
        ),
      ),
    );
    root.append(heading("Language"));
    root.append(
      row(...(Object.keys(LOCALES) as Locale[]).map((l) => button(LOCALES[l], l === locale(), () => setLocale(l)))),
    );

    root.append(heading("Voice"));
    root.append(
      row(...(["babble", "beeps", "off"] as const).map((v) => button(v, v === TALK.voice, () => set({ voice: v })))),
    );
    root.append(
      slider("Speed", TALK.speed, 0.5, 2, 0.05, (v) => {
        TALK.speed = v;
        save();
      }),
    );
    root.append(
      row(
        ...(Object.keys(SPEAKERS) as SpeakerId[]).map((w) =>
          button(`▶ ${w}`, w === voiceOf, () => {
            voiceOf = w;
            render();
            sample(w);
          }),
        ),
      ),
    );
    const v = SPEAKERS[voiceOf].voice;
    const tune = (k: keyof typeof v) => (x: number) => {
      v[k] = x;
      saved.voices[voiceOf] = v;
      save();
    };
    root.append(
      slider("Pitch", v.pitch, 80, 600, 2, tune("pitch")),
      slider("Mouth", v.tract, 0.7, 1.5, 0.01, tune("tract")),
      slider("Lilt", v.lilt, 0, 8, 0.1, tune("lilt")),
      row(button("Copy voice", false, () => void copyText(JSON.stringify(v), `${voiceOf}'s voice`))),
    );

    root.append(heading("Conversations"));
    root.append(hint("Tap a line to play from there. The text is in src/game/talk/: saving it updates the game."));
    for (const id of Object.keys(TALKS) as TalkId[]) {
      const box = el("div", "dev-talk");
      box.append(row(button(`▶ ${id}`, false, () => play(id))));
      (TALKS[id] as readonly Line[]).forEach((l, i) => {
        const line = el("div", "dev-talk-line");
        line.append(el("b", "", `${l.who} ${l.icon ?? ""}`), el("div", "", l.en), el("div", "", l.ja));
        line.onclick = () => play(id, i);
        box.append(line);
      });
      root.append(box);
    }
  };
  onTalksChanged(render);
  onLocaleChange(render);

  return { id: "talk", title: "Talk", el: root, shown: render, play };
}
