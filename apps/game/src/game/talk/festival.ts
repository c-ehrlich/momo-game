import { lines } from "./types";

/**
 * The Summer Festival (`game/quests/festival.ts`): Baba asks at home, everyone meets at Konan's
 * station, and they talk at the shrine and on the hill. Every line that asks for something has its
 * `icon`.
 */
export const FESTIVAL = {
  "festival.ask": lines(
    {
      who: "baba",
      mood: "happy",
      act: "wave",
      icon: "🏮",
      en: "{name}! It's the *festival* tonight!",
      ja: "{name}！ こんやは *おまつり*だよ！",
    },
    {
      who: "baba",
      icon: "🚃",
      en: "Papa, Omi and Tobi are coming on the *train*!",
      ja: "パパと オミと トビが *でんしゃ*で くるよ！",
    },
    {
      who: "hero",
      mood: "wow",
      en: "Everyone?!",
      ja: "みんな？！",
    },
    {
      who: "baba",
      icon: "👘",
      en: "Yes! First, put on your *yukata*!",
      ja: "そう！ まず *ゆかた*を きようね！",
    },
  ),

  "festival.needYukata": lines({
    who: "baba",
    icon: "👘",
    en: "Your *yukata* is ready!",
    ja: "*ゆかた*、 できてるよ！",
  }),

  "festival.dressed": lines(
    {
      who: "baba",
      mood: "love",
      en: "Oh, {name}! So *pretty*!",
      ja: "まあ、 {name}！ *かわいい*！",
    },
    {
      who: "hero",
      mood: "happy",
      en: "Look, it's getting dark!",
      ja: "みて、 くらく なってきた！",
    },
  ),

  "festival.goMeet": lines({
    who: "baba",
    icon: "🚃",
    en: "Go to the *station*! We'll meet you there!",
    ja: "*えき*に いってね！ みんなで むかえよう！",
  }),

  "festival.waitTrain": lines({
    who: "baba",
    icon: "🚃",
    en: "The *train* is coming soon!",
    ja: "もうすぐ *でんしゃ*が くるよ！",
  }),

  /** On the platform: the three get off the train. */
  "festival.meet": lines(
    {
      who: "papa",
      mood: "love",
      act: "cheer",
      en: "{name}!!",
      ja: "{name}！！",
    },
    {
      who: "omi",
      mood: "love",
      en: "I came all the way from *Vienna* to see you!",
      ja: "*ウィーン*から あいに きたのよ！",
    },
    {
      who: "tobi",
      mood: "wow",
      en: "We're all wearing *yukata*!",
      ja: "みんな *ゆかた*だ！",
    },
    {
      who: "hero",
      mood: "love",
      act: "cheer",
      icon: "🏮",
      en: "Let's go to the *festival*!",
      ja: "*おまつり*に いこう！",
    },
  ),

  "festival.play": lines(
    {
      who: "hero",
      mood: "wow",
      en: "Wow! So many *lanterns*!",
      ja: "わあ！ *ちょうちん*が いっぱい！",
    },
    {
      who: "baba",
      mood: "ask",
      icon: "🐟⭕🍎",
      en: "What do you want to do *first*?",
      ja: "*さいしょ*は なにする？",
    },
  ),

  "festival.needFish": lines({
    who: "baba",
    icon: "🐟",
    en: "Omi is at the *goldfish*!",
    ja: "オミは *きんぎょ*の ところだよ！",
  }),

  "festival.needRings": lines({
    who: "baba",
    icon: "⭕",
    en: "Papa and Tobi are at the *rings*!",
    ja: "パパと トビは *わなげ*だよ！",
  }),

  "festival.needCandy": lines({
    who: "baba",
    icon: "🍎",
    en: "Mama is at the *candy*!",
    ja: "ママは *りんごあめ*の ところだよ！",
  }),

  "festival.fish": lines({
    who: "omi",
    mood: "wow",
    en: "Three *goldfish*! You're so good!",
    ja: "*きんぎょ*が 3びき！ じょうずね！",
  }),

  "festival.rings": lines({
    who: "tobi",
    mood: "wow",
    en: "You won the *fox mask*!",
    ja: "*きつねの おめん*だ！ すごい！",
  }),

  "festival.candy": lines({
    who: "mama",
    mood: "happy",
    en: "Mmm! Is it sweet?",
    ja: "うーん！ あまい？",
  }),

  "festival.goHill": lines(
    {
      who: "jiji",
      mood: "happy",
      icon: "🎆",
      en: "Time for the *fireworks*!",
      ja: "*はなび*の じかんだ！",
    },
    {
      who: "jiji",
      icon: "🎆",
      en: "Come up on the *hill*!",
      ja: "*おか*の うえに おいで！",
    },
  ),

  "festival.needHill": lines({
    who: "jiji",
    icon: "🎆",
    en: "Come up on the *hill*!",
    ja: "*おか*の うえに おいで！",
  }),

  /** In the middle of the show: the last one is hers. */
  "festival.yourTurn": lines({
    who: "jiji",
    mood: "ask",
    icon: "🎆",
    en: "{name}, you do the *big one*!",
    ja: "{name}、 *おおきいの*を おねがい！",
  }),

  "festival.photoAsk": lines(
    {
      who: "mama",
      mood: "love",
      en: "We're all *together*!",
      ja: "みんな *いっしょ*だね！",
    },
    {
      who: "papa",
      icon: "📷",
      en: "Let's take a *picture*!",
      ja: "*しゃしん*を とろう！",
    },
  ),

  "festival.needPhoto": lines({
    who: "papa",
    icon: "📷",
    en: "Take a *picture* of us!",
    ja: "みんなの *しゃしん*を とって！",
  }),

  "festival.done": lines(
    {
      who: "omi",
      mood: "love",
      en: "What a beautiful night!",
      ja: "なんて きれいな よるでしょう！",
    },
    {
      who: "hero",
      mood: "love",
      act: "cheer",
      en: "Best day *ever*!",
      ja: "*さいこう*の いちにち！",
    },
    {
      who: "baba",
      mood: "happy",
      icon: "🏮",
      en: "Tap the big *lantern* to come back any time!",
      ja: "おおきな *ちょうちん*で いつでも こられるよ！",
    },
  ),

  "festival.thanks": lines({
    who: "baba",
    mood: "love",
    act: "wave",
    en: "Have fun, {name}!",
    ja: "たのしんでね、 {name}！",
  }),
};
