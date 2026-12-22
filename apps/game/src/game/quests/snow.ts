import { defineQuest } from "./types";

/**
 * Let's get Papa!, in Vienna's courtyard, after the postcard. Tobi whispers a secret plan: she makes
 * snowballs from the pile, and the two of them team up on his brother, who ducks, laughs and gently
 * throws one back until he flops into the snow. It ends with a selfie of all three.
 * `worlds/vienna/quests/snow.ts` runs it, the lines are `game/talk/snow.ts`.
 */
export const SNOW = defineQuest({
  id: "snow",
  world: "vienna",
  giver: { who: "tobi", pic: "tobi", at: { level: "vienna", spot: "tobi" }, icon: "🤫" },
  title: "quest.snow",
  prize: "papaTobi",
  after: ["postcard.door"],
  keepsake: true,
  steps: [
    {
      to: "papa",
      at: { level: "vienna", spot: "snow" },
      bubble: ["🤫", "❄️"],
      start: "snow.plan",
      remind: "snow.planAgain",
      things: [
        {
          id: "ball",
          pic: "snowball",
          name: "quest.snowball",
          icon: "❄️",
          at: { level: "vienna", spot: "snow" },
        },
      ],
    },
    {
      to: "papa",
      at: { level: "vienna", spot: "target" },
      bubble: ["❄️", "👓"],
      start: "snow.throw",
      remind: "snow.throwAgain",
      things: [
        {
          id: "hit",
          pic: "papa",
          name: "who.papa",
          icon: "👓",
          item: "snowball",
          at: { level: "vienna", spot: "snow" },
          got: "snow.got",
        },
      ],
    },
    {
      to: "papaTobi",
      at: { level: "vienna", spot: "target" },
      bubble: ["🤳", "✨"],
      start: "snow.picture",
      remind: "snow.pictureAgain",
      things: [
        { id: "photo", pic: "camera", name: "quest.photo", icon: "🤳", photoOf: ["papa", "tobi"], selfie: true },
      ],
    },
  ],
  done: "snow.done",
  thanks: "snow.thanks",
});
