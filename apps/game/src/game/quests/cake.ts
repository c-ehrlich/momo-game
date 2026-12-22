import { defineQuest } from "./types";

/**
 * Kaffeehaus with Omi, in Vienna, after the postcard. In her flat Omi asks her out for cake, and she
 * leads: to the Kaffeehaus on the square, where she orders for both from a picture menu, pays with
 * euro coins, and carries the wobbly tray to their table. A photo of the two of them there hangs on
 * Omi's wall for good. Omi asks in her flat (`worlds/omi/`), the rest is
 * `worlds/vienna/quests/cake.ts`; the lines are `game/talk/cake.ts`.
 */
export const CAKE = defineQuest({
  id: "cake",
  world: "vienna",
  giver: { who: "omi", pic: "omi", at: { level: "omi", spot: "omi" }, icon: "👋" },
  title: "quest.cake",
  prize: "cake",
  after: ["postcard.door"],
  keepsake: true,
  steps: [
    {
      to: "omi",
      at: { level: "vienna", spot: "cafe" },
      bubble: ["☕", "🍰"],
      start: "cake.ask",
      remind: "cake.askAgain",
      things: [
        {
          id: "cafe",
          pic: "cup",
          name: "quest.cafe",
          icon: "☕",
          at: { level: "vienna", spot: "cafe" },
          got: "cake.here",
        },
      ],
    },
    {
      to: "omi",
      at: { level: "vienna", spot: "cafe" },
      bubble: ["☕", "🍰"],
      start: "cake.order",
      remind: "cake.orderAgain",
      things: [
        {
          id: "order",
          pic: "coins",
          name: "quest.order",
          icon: "🍰",
          at: { level: "vienna", spot: "cafe" },
          got: "cake.paid",
        },
      ],
    },
    {
      to: "omi",
      at: { level: "vienna", spot: "table" },
      bubble: ["☕", "👣"],
      start: "cake.tray",
      remind: "cake.trayAgain",
      things: [
        {
          id: "tray",
          pic: "tray",
          name: "quest.tray",
          icon: "☕",
          at: { level: "vienna", spot: "cafe" },
          got: "cake.table",
        },
      ],
    },
    {
      to: "omi",
      at: { level: "vienna", spot: "table" },
      bubble: ["🤳", "✨"],
      start: "cake.picture",
      remind: "cake.pictureAgain",
      things: [{ id: "photo", pic: "camera", name: "quest.photo", icon: "🤳", photoOf: ["omi"], selfie: true }],
    },
  ],
  done: "cake.done",
  thanks: "cake.thanks",
});
