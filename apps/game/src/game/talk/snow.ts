import { lines } from "./types";

/** Let's get Papa! (`game/quests/snow.ts`): Tobi lets her in on a game between brothers. */
export const SNOW = {
  "snow.plan": lines(
    {
      who: "tobi",
      en: "Psst! {name}! I have a *secret plan*.",
      ja: "しーっ！ {name}、 *ひみつの さくせん*だよ。",
    },
    {
      who: "tobi",
      mood: "happy",
      icon: "👓",
      en: "Let's get *Papa*!",
      ja: "ふたりで *パパ*を ねらおう！",
    },
    {
      who: "hero",
      mood: "happy",
      en: "Hee hee! OK!",
      ja: "えへへ！ いいよ！",
    },
    {
      who: "tobi",
      mood: "ask",
      icon: "❄️",
      en: "First, make a *snowball* at the snow pile!",
      ja: "まず ゆきの やまで *ゆきだま*を つくろう！",
    },
  ),

  "snow.planAgain": lines({
    who: "tobi",
    icon: "❄️",
    en: "Psst! Make a *snowball* at the snow pile!",
    ja: "しーっ！ ゆきの やまで *ゆきだま*を つくって！",
  }),

  /** She has one in her hand. */
  "snow.throw": lines({
    who: "tobi",
    mood: "happy",
    icon: "❄️",
    en: "Now throw it at *Papa*! One, two, three!",
    ja: "*パパ*に なげろ！ いち、 にの、 さん！",
  }),

  "snow.throwAgain": lines({
    who: "tobi",
    icon: "❄️",
    en: "More *snowballs*! Throw them at Papa!",
    ja: "もっと *ゆきだま*を！ パパに なげて！",
  }),

  /** Papa is in the snow, laughing. */
  "snow.got": lines(
    {
      who: "papa",
      mood: "wow",
      en: "Ha ha ha! You *got me*!",
      ja: "あはは！ *やられた*〜！",
    },
    {
      who: "tobi",
      mood: "happy",
      act: "cheer",
      en: "Yes! We did it, {name}!",
      ja: "やった！ だいせいこう、 {name}！",
    },
  ),

  "snow.picture": lines({
    who: "papa",
    mood: "ask",
    icon: "🤳",
    en: "What a team! A *picture* of us three!",
    ja: "いい チームだ！ さんにんで *しゃしん*を とろう！",
  }),

  "snow.pictureAgain": lines({
    who: "tobi",
    icon: "🤳",
    en: "Let's take a *picture* of us three!",
    ja: "さんにんの *しゃしん*を とろう！",
  }),

  "snow.done": lines(
    {
      who: "papa",
      mood: "love",
      en: "I love it! You throw so well, {name}.",
      ja: "いい しゃしん！ なげるの じょうずだね、 {name}。",
    },
    {
      who: "tobi",
      mood: "happy",
      en: "Shh! We'll get him again tomorrow!",
      ja: "しーっ！ あしたも また やろうね！",
    },
    {
      who: "hero",
      mood: "happy",
      act: "cheer",
      en: "Hee hee hee!",
      ja: "えへへへ！",
    },
  ),

  "snow.thanks": lines({
    who: "tobi",
    mood: "happy",
    en: "Psst! One more *snowball* for Papa?",
    ja: "しーっ！ パパに もう ひとつ *ゆきだま*、 どう？",
  }),
};
