import { CAMERA } from "../story";
import { defineQuest } from "./types";

/**
 * Omi's Postcard, in Vienna. Papa and his brother Tobi meet her at the tram stop with a postcard
 * from Omi: three pictures on the way to Omi's door (the drinking fountain at the bend, the carriage
 * arch, the green door with the lions). Each landmark is a step, so the marker leads her from one to
 * the next; she says herself what she found and what's next. At the door she rings, and Omi opens.
 * The block runs it (`worlds/vienna/quests/postcard.ts`), the lines are `game/talk/postcard.ts`.
 */
export const POSTCARD = defineQuest({
  id: "postcard",
  world: "vienna",
  giver: { who: "papa", pic: "papa", at: { level: "vienna", spot: "papa" }, icon: "👋" },
  title: "quest.postcard",
  prize: "omi",
  after: [CAMERA],
  steps: [
    {
      to: "arch",
      at: { level: "vienna", spot: "fountain" },
      bubble: ["💌"],
      start: "postcard.ask",
      remind: "postcard.look",
      things: [
        {
          id: "fountain",
          pic: "fountain",
          name: "quest.fountain",
          icon: "⛲",
          at: { level: "vienna", spot: "fountain" },
          got: "postcard.fountain",
        },
      ],
    },
    {
      to: "door",
      at: { level: "vienna", spot: "arch" },
      bubble: ["💌"],
      start: "postcard.toArch",
      remind: "postcard.look",
      things: [
        {
          id: "arch",
          pic: "arch",
          name: "quest.arch",
          icon: "🌉",
          at: { level: "vienna", spot: "arch" },
          got: "postcard.arch",
        },
      ],
    },
    {
      to: "omi",
      at: { level: "vienna", spot: "omiDoor" },
      bubble: ["💌"],
      start: "postcard.toDoor",
      remind: "postcard.look",
      things: [
        {
          id: "door",
          pic: "door",
          name: "quest.door",
          icon: "🦁",
          at: { level: "vienna", spot: "omiDoor" },
          got: "postcard.open",
        },
      ],
    },
  ],
  done: "postcard.done",
  thanks: "postcard.thanks",
});
