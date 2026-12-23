import type { QuestId } from "../game/quests";
import type { DevHost, DevPlace } from "./host";

/** A moment of a special event: how far its quest is, and where she stands to see it. */
export interface EventScene {
  name: string;
  about: string;
  /** The step of the quest she's on (-1: about to be asked, `"done"`: afterwards). */
  step: number | "done";
  at: DevPlace;
  outfit?: string;
  /** Once she's there. */
  then?: () => void;
}
interface DevEvent {
  name: string;
  icon: string;
  quest: QuestId;
  scenes: readonly EventScene[];
}

const festivalNight = (on: boolean) => {
  const w = window as unknown as { __festival?: { turn(on: boolean): void } };
  w.__festival?.turn(on);
};

/** The big moments of the story, to start from any of their scenes. */
export const DEV_EVENTS: readonly DevEvent[] = [
  {
    name: "Summer Festival",
    icon: "🏮",
    quest: "festival",
    scenes: [
      {
        name: "Baba asks",
        about: "At home, from the very start: Baba says it's tonight, then the yukata",
        step: -1,
        at: { level: "home", x: -3, y: 0.36, z: -1.6, yaw: -2.3 },
      },
      {
        name: "Station",
        about: "Dusk: up the platform steps, the train brings Papa, Omi and Tobi",
        step: 1,
        at: { level: "japan", x: 7.6, z: -27.6, yaw: 1.9 },
        outfit: "yukata",
      },
      {
        name: "Stalls",
        about: "Night at the shrine: goldfish, rings and candy",
        step: 2,
        at: { level: "japan", x: 28.6, z: 0.6, yaw: 0 },
        outfit: "yukata",
      },
      {
        name: "Fireworks",
        about: "On the hill: the show starts by itself",
        step: 3,
        at: { level: "japan", x: 15.5, z: 10.6, yaw: 0 },
        outfit: "yukata",
      },
      {
        name: "Photo",
        about: "Everyone is in place for the picture",
        step: 4,
        at: { level: "japan", x: 15.5, z: 9.1, yaw: 0 },
        outfit: "yukata",
      },
      {
        name: "Any night",
        about: "Long after the story: the lantern has brought the festival back",
        step: "done",
        at: { level: "japan", x: 28.6, z: 0.6, yaw: 0 },
        outfit: "yukata",
        then: () => festivalNight(true),
      },
    ],
  },
];

/** Start `scene`: the quest gets that far in this save, and she's put there. */
export async function startScene(host: DevHost, quest: QuestId, scene: EventScene) {
  const steps = host.quests.list().find((q) => q.id === quest)!.steps;
  await host.quests.jump(quest, scene.step === "done" ? steps : scene.step, scene.at);
  if (scene.outfit) host.wear(scene.outfit);
  scene.then?.();
}
