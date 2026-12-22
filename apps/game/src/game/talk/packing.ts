import { lines } from "./types";

/**
 * Mama's Packing for a Trip (`game/quests/packing.ts`): Mama comes to offer the trip, reminds,
 * reacts as the suitcase fills, walks her to the station; Baba and Jiji wave her off. Every line
 * that asks for something has its `icon`.
 */
export const PACKING = {
  /** Mama comes over by herself once Baba's dinner and Jiji's scarecrow are done. */
  "packing.ask": lines(
    {
      who: "mama",
      mood: "love",
      act: "wave",
      en: "{name}! You helped Baba and Jiji so much!",
      ja: "{name}！ ばあばと じいじを たくさん てつだったね！",
    },
    {
      who: "mama",
      mood: "wow",
      icon: "✈️",
      en: "How about a *trip*? On a plane!",
      ja: "*りょこう*に いかない？ ひこうきで！",
    },
    {
      who: "hero",
      mood: "wow",
      en: "A trip? Yay!",
      ja: "りょこう？ やったー！",
    },
    {
      who: "mama",
      mood: "ask",
      icon: "🧳",
      en: "First, let's pack your *suitcase*. Come!",
      ja: "まずは *スーツケース*に にもつを つめよう。 きて！",
    },
  ),

  /** At the open suitcase in her bedroom. */
  "packing.room": lines(
    {
      who: "mama",
      mood: "happy",
      en: "Here it is! Let's fill it up.",
      ja: "ほら、 これ！ いっぱいに しよう。",
    },
    {
      who: "mama",
      icon: "🪥👚📕",
      en: "Your *toothbrush*, *clothes* and *passport*.",
      ja: "*はブラシ*と *ふく*と *パスポート*。",
    },
    {
      who: "mama",
      mood: "ask",
      icon: "🎁",
      en: "And one thing *you like*, {name}!",
      ja: "それと {name}の *すきな もの*を ひとつ！",
    },
  ),

  "packing.needToothbrush": lines({
    who: "mama",
    icon: "🪥",
    en: "Your *toothbrush* is in the bathroom.",
    ja: "*はブラシ*は おふろばに あるよ。",
  }),

  "packing.needClothes": lines({
    who: "mama",
    icon: "👚",
    en: "*Clothes* from your closet.",
    ja: "おしいれの *ふく*も ね。",
  }),

  "packing.needPassport": lines({
    who: "mama",
    icon: "📕",
    en: "Your *passport* is in the living room.",
    ja: "*パスポート*は いまに あるよ。",
  }),

  "packing.needFun": lines({
    who: "mama",
    icon: "🎁",
    en: "Pick one thing you *like*!",
    ja: "*すきな もの*を ひとつ えらんでね！",
  }),

  "packing.toothbrush": lines({
    who: "mama",
    mood: "happy",
    en: "Your *toothbrush*! In it goes.",
    ja: "*はブラシ*！ いれて おこうね。",
  }),

  "packing.clothes": lines({
    who: "mama",
    mood: "love",
    en: "Cute *clothes*! Good choice.",
    ja: "かわいい *ふく*！ いいね。",
  }),

  "packing.passport": lines({
    who: "mama",
    mood: "wow",
    en: "Your *passport*! We need that to fly.",
    ja: "*パスポート*！ ひこうきに のるのに いるね。",
  }),

  "packing.fun": lines({
    who: "mama",
    mood: "love",
    en: "Good idea! That's coming too.",
    ja: "いいね！ それも もっていこう。",
  }),

  /** The suitcase is full: to the station. */
  "packing.go": lines(
    {
      who: "mama",
      mood: "happy",
      act: "cheer",
      en: "All packed! Let's go to the *station*.",
      ja: "じゅんび できた！ *えき*に いこう。",
    },
    {
      who: "mama",
      mood: "ask",
      icon: "🎫",
      en: "{name}, you can buy your own *ticket*!",
      ja: "*きっぷ*は {name}が じぶんで かってね！",
    },
    {
      who: "hero",
      mood: "happy",
      en: "OK! Let's go!",
      ja: "うん！ いこう！",
    },
  ),

  "packing.goAgain": lines({
    who: "mama",
    icon: "🎫",
    en: "Let's buy a *ticket* at the station!",
    ja: "えきで *きっぷ*を かおう！",
  }),

  /** She bought her ticket at the machine. */
  "packing.ticket": lines(
    {
      who: "mama",
      mood: "wow",
      en: "You bought it all by yourself!",
      ja: "ひとりで かえたね！ すごい！",
    },
    {
      who: "hero",
      mood: "happy",
      act: "cheer",
      en: "I did it!",
      ja: "できた！",
    },
  ),

  /** Baba and Jiji came to the platform. */
  "packing.picture": lines(
    {
      who: "baba",
      mood: "happy",
      act: "wave",
      en: "We came to say *bye-bye*!",
      ja: "*いってらっしゃい*を いいに きたよ！",
    },
    {
      who: "jiji",
      mood: "happy",
      en: "Have a good trip, {name}!",
      ja: "きを つけてね、 {name}！",
    },
    {
      who: "mama",
      mood: "ask",
      icon: "📷",
      en: "Let's take a *picture* of us all!",
      ja: "みんなで *しゃしん*を とろう！",
    },
  ),

  "packing.pictureAgain": lines({
    who: "mama",
    icon: "📷",
    en: "A *picture* of all of us!",
    ja: "みんなの *しゃしん*を とってね！",
  }),

  "packing.done": lines(
    {
      who: "mama",
      mood: "love",
      en: "What a lovely picture!",
      ja: "すてきな しゃしん！",
    },
    {
      who: "baba",
      mood: "love",
      en: "Have fun, {name}!",
      ja: "たのしんで きてね、 {name}！",
    },
  ),

  /** Talking to Mama after it's all done. */
  "packing.thanks": lines({
    who: "mama",
    mood: "love",
    act: "wave",
    en: "Have a fun trip!",
    ja: "たのしい りょこうに してね！",
  }),
};
