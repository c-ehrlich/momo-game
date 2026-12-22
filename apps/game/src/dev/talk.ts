import { TALKS, onTalksChanged, type TalkId } from "../game/talk";
import { SPEAKERS } from "../game/talk/speakers";
import type { Line, Mood, SpeakerId } from "../game/talk/types";
import { LOCALES, locale, onLocaleChange, setLocale, type Locale } from "../i18n";
import { TALK } from "../ui/talk/box";
import type { DevHost } from "./host";
import type { Tab } from "./panel";
import { TalkStudio } from "./talkStudio";
import { button, copyText, el, heading, hint, loadUi, row, saveJson } from "./ui";

const UI_KEY = "momo.dev.talk.v1";

/** The dialogue lab: voices, moods and every line of every conversation in both languages. */
export function talkTab(host: DevHost): Tab & { play(id: TalkId, from?: number): void; studio: TalkStudio } {
  const root = el("div");
  const saved = loadUi(UI_KEY, {
    ...TALK,
    voices: {} as Partial<Record<SpeakerId, (typeof SPEAKERS)[SpeakerId]["voice"]>>,
  });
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

  /** One line to hear a voice (and see a mood) with. */
  const SAMPLES: Record<Mood, Pick<Line, "en" | "ja">> = {
    calm: { en: "The *tea* is still warm.", ja: "*おちゃ*が まだ あったかいよ。" },
    happy: { en: "Hello, {name}! Shall we go for a *walk*?", ja: "{name}、 こんにちは！ *おさんぽ*に いく？" },
    wow: { en: "Wow! Look how *big* it is!", ja: "わあ！ すごく *おおきい*！" },
    love: { en: "Thank you, {name}. I *love* it!", ja: "{name}、 ありがとう。 *だいすき*！" },
    ask: { en: "Hmm… Where did the *cat* go?", ja: "あれ？ *ねこちゃん*は どこかな？" },
  };
  const sample = (who: SpeakerId, mood: Mood = "happy") => {
    host.sfx.unlock();
    void host.talkBox.play(() => [{ who, mood, ...SAMPLES[mood] }], { cast: { hero: host.session.momo } });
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
  const studio = new TalkStudio(host, sample, () => render());
  const render = () => {
    root.replaceChildren();
    root.append(heading("Studio"), row(button("Everyone, every mood", studio.open, () => studio.toggle())));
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
        line.append(el("b", "", `${l.who} · ${l.mood ?? "calm"}`), el("div", "", l.en), el("div", "", l.ja));
        line.onclick = () => play(id, i);
        box.append(line);
      });
      root.append(box);
    }
  };
  onTalksChanged(render);
  onLocaleChange(() => {
    render();
    studio.rebuild();
  });

  return {
    id: "talk",
    title: "Talk",
    el: root,
    shown: render,
    play,
    studio,
    afterPhysics: (dt) => studio.update(dt),
    entered: () => studio.rebuild(),
  };
}
