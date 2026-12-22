import { CAMERA } from "../story";
import { defineQuest } from "./types";

/**
 * Baba's Dinner, in Konan. Baba is cooking at the stove in the kitchen and needs bread from the
 * bakery in town and a red tomato from Jiji's field; then she sends her to bring Jiji in; dinner is
 * served, and a photo of them at the table hangs on the kitchen wall for good. The house runs it
 * (`worlds/home/dinner.ts`), the lines are `game/talk/dinner.ts`.
 *
 * Beats from before the quest library (`dinner.asked`, `dinner.bread`, …) are the same ones.
 */
export const DINNER = defineQuest({
  id: "dinner",
  world: "japan",
  giver: { who: "baba", pic: "baba", at: { level: "home", spot: "baba" }, icon: "👵" },
  title: "quest.dinner",
  prize: "stew",
  after: [CAMERA],
  keepsake: true,
  steps: [
    {
      to: "baba",
      at: { level: "home", spot: "baba" },
      start: "dinner.ask",
      things: [
        {
          id: "bread",
          pic: "bread",
          name: "quest.bread",
          icon: "🥐",
          item: "bread",
          at: { level: "japan", spot: "bakery" },
          got: "dinner.bread",
          remind: "dinner.needBread",
        },
        {
          id: "tomato",
          pic: "tomato",
          name: "quest.tomato",
          icon: "🍅",
          item: "tomato",
          at: { level: "home", spot: "tomatoes" },
          got: "dinner.tomato",
          remind: "dinner.needTomato",
        },
      ],
    },
    {
      to: "stew",
      at: { level: "home", spot: "baba" },
      bubble: ["👴", "🍲"],
      start: "dinner.jiji",
      remind: "dinner.jijiAgain",
      things: [
        {
          id: "seated",
          pic: "jiji",
          name: "who.jiji",
          icon: "👴",
          at: { level: "home", spot: "jiji" },
          got: "dinner.served",
        },
      ],
    },
    {
      to: "babaJiji",
      at: { level: "home", spot: "table" },
      bubble: ["📷", "✨"],
      start: "dinner.picture",
      remind: "dinner.pictureAgain",
      things: [{ id: "photo", pic: "camera", name: "quest.photo", icon: "📷", photoOf: ["baba", "jiji"] }],
    },
  ],
  done: "dinner.done",
  thanks: "dinner.thanks",
});
