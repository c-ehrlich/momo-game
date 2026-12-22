import { lines } from "./types";

/**
 * Papa's Day Off (`game/quests/dayoff.ts`): Papa lets her plan the day, and says something at each
 * thing they do. `go…` is said when a thing's turn comes and when she talks to him on the way there.
 * Every line that asks for something has its `icon`.
 */
export const DAYOFF = {
  /** The first time she walks up to Papa, outside his building (and again until she has picked). */
  "dayoff.ask": lines(
    {
      who: "papa",
      mood: "happy",
      act: "wave",
      en: "Hello! No work today!",
      ja: "やあ！ パパ、 きょうは おやすみだよ！",
    },
    {
      who: "papa",
      en: "Today *you* are the boss, {name}!",
      ja: "きょうは {name}が *リーダー*！",
    },
    {
      who: "papa",
      mood: "ask",
      icon: "🃏",
      en: "What do we do? Pick *three*!",
      ja: "なにを しようか？ *３つ* えらんでね！",
    },
  ),

  /** She has made her plan. */
  "dayoff.picked": lines(
    {
      who: "papa",
      mood: "wow",
      en: "What a good plan!",
      ja: "いい かんがえ だね！",
    },
    {
      who: "hero",
      mood: "happy",
      act: "cheer",
      en: "Come with me, Papa!",
      ja: "パパ、 ついて きて！",
    },
  ),

  // --- On the way to each thing ---
  "dayoff.goBoat": lines({
    who: "papa",
    icon: "🛶",
    en: "Let's ride the *boat*!",
    ja: "*ボート*に のろう！",
  }),
  "dayoff.goPool": lines({
    who: "papa",
    icon: "🏊",
    en: "Let's go up to the *pool*!",
    ja: "うえの *プール*に いこう！",
  }),
  "dayoff.goMango": lines({
    who: "papa",
    icon: "🥭",
    en: "Let's eat *mango*! Can you buy it?",
    ja: "*マンゴー*を たべよう！ かって くれる？",
  }),
  "dayoff.goSquirt": lines({
    who: "papa",
    icon: "💦",
    en: "Water fight! Get a *water gun*!",
    ja: "みずあそび だ！ *みずでっぽう*を とってね！",
  }),
  "dayoff.goSkytrain": lines({
    who: "papa",
    icon: "🚝",
    en: "Let's wave at the *train* from the bridge!",
    ja: "はしから *でんしゃ*に てを ふろう！",
  }),
  "dayoff.goRooftop": lines({
    who: "papa",
    icon: "🌇",
    en: "Let's go up on the *roof*!",
    ja: "*やねの うえ*に いこう！",
  }),

  // --- After each thing ---
  "dayoff.boat": lines(
    {
      who: "hero",
      mood: "happy",
      en: "Again! Again!",
      ja: "もういっかい！",
    },
    {
      who: "papa",
      mood: "love",
      en: "Ha ha! That was fun!",
      ja: "ははは！ たのしかったね！",
    },
  ),
  "dayoff.pool": lines({
    who: "papa",
    mood: "wow",
    en: "What a big *splash*! I'm all wet!",
    ja: "*ばしゃーん*！ パパ びしょびしょだ！",
  }),
  "dayoff.mango": lines(
    {
      who: "papa",
      mood: "love",
      en: "Mmm! So sweet!",
      ja: "ん〜！ あまい！",
    },
    {
      who: "hero",
      mood: "happy",
      en: "Yummy!",
      ja: "おいしいね！",
    },
  ),
  "dayoff.squirt": lines({
    who: "papa",
    mood: "happy",
    en: "Ha ha ha! OK, *you win*!",
    ja: "はははは！ *まいった*！",
  }),
  "dayoff.skytrain": lines({
    who: "papa",
    mood: "wow",
    en: "Toot toot! It said hello to us!",
    ja: "プップー！ へんじ してくれたね！",
  }),
  "dayoff.rooftop": lines({
    who: "papa",
    mood: "love",
    en: "It's so nice up here with you, {name}.",
    ja: "{name}と いっしょで うれしいな。",
  }),

  /** Her whole plan is done: a picture of the two of them. */
  "dayoff.picture": lines(
    {
      who: "papa",
      mood: "love",
      en: "What a great day, {name}!",
      ja: "さいこうの いちにち だったね、 {name}！",
    },
    {
      who: "papa",
      mood: "ask",
      icon: "🤳",
      en: "Let's take a *selfie*! You and me!",
      ja: "ふたりで *じどり* しよう！",
    },
  ),
  "dayoff.pictureAgain": lines({
    who: "papa",
    icon: "🤳",
    en: "Let's take a *selfie* together!",
    ja: "いっしょに *じどり* しよう！",
  }),

  /** The selfie is on his wall: the end. */
  "dayoff.done": lines(
    {
      who: "papa",
      mood: "love",
      en: "I love it! It goes on my wall.",
      ja: "すてき！ パパの へやに かざるね。",
    },
    {
      who: "papa",
      mood: "happy",
      act: "cheer",
      en: "Thank you, boss!",
      ja: "ありがとう、 リーダー！",
    },
    {
      who: "hero",
      mood: "love",
      en: "I love you, Papa!",
      ja: "パパ、 だいすき！",
    },
  ),

  /** Talking to Papa after his day off. */
  "dayoff.thanks": lines({
    who: "papa",
    mood: "love",
    act: "wave",
    en: "That was the best day!",
    ja: "とっても たのしかったよ！",
  }),
};
