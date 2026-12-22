import { CAMERA } from "../story";
import { defineQuest } from "./types";

/**
 * Papa's Day Off, in Bangkok. Papa waits outside his building with the day off, and she's the boss:
 * she picks three of six things to do and their order, and he follows her through her plan, with a
 * small shared moment at each. A selfie of the two of them at the end hangs in his flat. The block
 * runs it (`worlds/bangkok-block/dayoff.ts`), the lines are `game/talk/dayoff.ts`.
 */
export const DAYOFF = defineQuest({
  id: "dayoff",
  world: "bangkok",
  giver: { who: "papa", pic: "papa", at: { level: "bangkok", spot: "papa" }, icon: "👨" },
  title: "quest.dayoff",
  prize: "papaMomo",
  after: [CAMERA],
  keepsake: true,
  steps: [
    {
      to: "papa",
      at: { level: "bangkok", spot: "papa" },
      start: "dayoff.ask",
      choose: { count: 3, pic: "plan", name: "quest.plan", bubble: ["☀️", "❓"], picked: "dayoff.picked" },
      things: [
        {
          id: "boat",
          pic: "boat",
          name: "quest.boat",
          icon: "🛶",
          at: { level: "bangkok", spot: "boat" },
          got: "dayoff.boat",
          remind: "dayoff.goBoat",
        },
        {
          id: "pool",
          pic: "pool",
          name: "quest.pool",
          icon: "🏊",
          at: { level: "bangkok", spot: "pool" },
          got: "dayoff.pool",
          remind: "dayoff.goPool",
        },
        {
          id: "mango",
          pic: "mango",
          name: "quest.mango",
          icon: "🥭",
          at: { level: "bangkok", spot: "mango" },
          got: "dayoff.mango",
          remind: "dayoff.goMango",
        },
        {
          id: "squirt",
          pic: "squirt",
          name: "quest.squirt",
          icon: "💦",
          at: { level: "bangkok", spot: "squirt" },
          got: "dayoff.squirt",
          remind: "dayoff.goSquirt",
        },
        {
          id: "skytrain",
          pic: "skytrain",
          name: "quest.skytrain",
          icon: "🚝",
          at: { level: "bangkok", spot: "skytrain" },
          got: "dayoff.skytrain",
          remind: "dayoff.goSkytrain",
        },
        {
          id: "rooftop",
          pic: "rooftop",
          name: "quest.rooftop",
          icon: "🌇",
          at: { level: "bangkok", spot: "rooftop" },
          got: "dayoff.rooftop",
          remind: "dayoff.goRooftop",
        },
      ],
    },
    {
      to: "papaMomo",
      at: { level: "bangkok", spot: "papa" },
      bubble: ["🤳", "✨"],
      start: "dayoff.picture",
      remind: "dayoff.pictureAgain",
      things: [{ id: "photo", pic: "camera", name: "quest.selfie", icon: "🤳", photoOf: ["papa"], selfie: true }],
    },
  ],
  done: "dayoff.done",
  thanks: "dayoff.thanks",
});
