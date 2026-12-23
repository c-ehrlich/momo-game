import { lines } from "./types";

/**
 * Jiji's Travel Wall (`game/quests/travelWall.ts`): Jiji asks on the platform, reminds, and pins
 * her photos up in his shed. Every line that asks for something has its `icon`.
 */
export const TRAVEL_WALL = {
  /** On the platform, right before her first trip. */
  "travelWall.ask": lines(
    {
      who: "jiji",
      act: "wave",
      en: "Wait, {name}!",
      ja: "まって、 {name}！",
    },
    {
      who: "jiji",
      mood: "ask",
      icon: "📷",
      en: "Bring me *pictures* from your trip!",
      ja: "りょこうの *しゃしん*を もって きて！",
    },
    {
      who: "jiji",
      icon: "🎡🛺",
      en: "One from *Vienna*, and one from *Bangkok*!",
      ja: "*ウィーン*の と *バンコク*の！",
    },
    {
      who: "hero",
      mood: "happy",
      en: "OK, Jiji!",
      ja: "わかった、 じいじ！",
    },
  ),

  "travelWall.remind": lines({
    who: "jiji",
    en: "I want to see where you go!",
    ja: "どこに いったか みたいなあ。",
  }),

  "travelWall.needVienna": lines({
    who: "jiji",
    icon: "🎡",
    en: "A *picture* from *Vienna*!",
    ja: "*ウィーン*の *しゃしん*！",
  }),

  "travelWall.needBangkok": lines({
    who: "jiji",
    icon: "🛺",
    en: "A *picture* from *Bangkok*!",
    ja: "*バンコク*の *しゃしん*！",
  }),

  "travelWall.vienna": lines({
    who: "jiji",
    mood: "wow",
    en: "This is *Vienna*? So pretty!",
    ja: "これが *ウィーン*？ きれいだなあ！",
  }),

  "travelWall.bangkok": lines({
    who: "jiji",
    mood: "wow",
    en: "This is *Bangkok*? Wow!",
    ja: "これが *バンコク*？ すごいなあ！",
  }),

  /** Both are in: up on the wall in his shed. */
  "travelWall.done": lines(
    {
      who: "jiji",
      mood: "happy",
      en: "I'll put them up in my *shed*!",
      ja: "こやの かべに *はろう*！",
    },
    {
      who: "jiji",
      mood: "love",
      en: "Now I can see where you went, {name}.",
      ja: "これで {name}の りょこうが みられるね。",
    },
    {
      who: "hero",
      mood: "love",
      en: "Yay!",
      ja: "やったー！",
    },
    {
      who: "jiji",
      mood: "happy",
      icon: "🏮👵",
      en: "And tonight is the *festival*! Go see Baba!",
      ja: "こんやは *おまつり*だ！ ばあばの ところへ いってごらん！",
    },
  ),

  "travelWall.thanks": lines({
    who: "jiji",
    mood: "love",
    act: "wave",
    en: "I look at your pictures every day!",
    ja: "まいにち しゃしんを みてるよ！",
  }),
};
