import "./style.css";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { createRenderer } from "./engine/renderer";
import { useDepthPrepass } from "./engine/occlusion";
import { DynamicResolution, qualityLabel } from "./engine/dynres";
import { Input } from "./engine/input";
import { FollowCamera } from "./engine/camera";
import { CameraZones } from "./engine/cameraZones";
import { Sfx } from "./engine/audio";
import { Particles, heartGeometry } from "./engine/particles";
import { Hud } from "./ui/hud";
import type { DoorTarget, Trip } from "./game/context";
import { arrivalStart, fromBed, NEEDS } from "./game/arrivals";
import { DEFAULT_AVATAR } from "./game/avatar";
import { MOMO_OUTFITS, momoOutfit, outfitName } from "./game/outfits";
import { outfitCard, snapshot } from "./ui/snapshot";
import { wishPicture, WishAlbum } from "./ui/wishPictures";
import { TalkBox } from "./ui/talk/box";
import { Portraits } from "./ui/talk/portraits";
import { TALKS, type Talk } from "./game/talk";
import type { Line } from "./game/talk/types";
import { Notebook, type NotePage, type NoteQuest } from "./ui/notebook";
import { QuestPictures } from "./ui/questPictures";
import { pickPlan } from "./ui/planPicker";
import type { CheckLine } from "./ui/checklist";
import {
  QUEST_BEATS,
  QUESTS,
  askedBeat,
  pickBeat,
  questBeats,
  questById,
  questLog,
  questState,
  thingBeat,
  thingByBeat,
  type Carrying,
  type Quest,
  type QuestDef,
  type QuestPic,
  type ThingDef,
  type QuestLine,
  type Quests,
} from "./game/quests";
import { aim, goals, type Mark } from "./game/quests/route";
import { isEscortBeat, type EscortId } from "./game/escort";
import { INTRO_SELFIE } from "./game/quests/keepsake";
import { QuestMarker, questMarkerOn, setQuestMarkerOn } from "./ui/questMarker";
import { loadSave, writeSave, maybeReset, activeSlot, useSlot, peekSlots, clearSave, clearField } from "./game/save";
import { NAME_MAX, heroName, setHeroName } from "./game/hero";
import { WorldSession, type SessionStart } from "./game/session";
import type { Direction } from "./game/player";
import {
  CITIES,
  WORLDS,
  LEVELS,
  levelById,
  worldById,
  worldOf,
  isKit,
  isAirport,
  airportById,
  cityById,
  DEFAULT_LEVEL,
  type LevelDef,
} from "./game/worlds";
import { Look } from "./style/look";
import { StyleRenderer } from "./style/render";
import { loadActiveStyle } from "./style/active";
import type { Style } from "./style/types";
import type { DevHost } from "./dev/host";
import { devButton } from "./dev/button";
import type { PassportShow, StampDef } from "./ui/passport/show";
import { t, onLocaleChange } from "./i18n";
import { PhotoMode } from "./game/photo";
import { Viewfinder, type Caught, type Wish } from "./ui/viewfinder";
import { photos } from "./game/photoStore";
import { SNAPS, snapKey, inPicture, type SnapDef, type Subject } from "./game/snaps";
import { DrawingPaper, readDrawingSave, type DrawingDeskPort } from "./game/drawing";
import { DrawingDeskView } from "./ui/drawingDesk";
import type { AirportId, CityId, LevelId, WorldId } from "./game/worlds/types";
import {
  INTRO_DONE,
  CAMERA_DRAGGED,
  INTRO_LIVING,
  NOTEBOOK_OPENED,
  allWishes,
  finaleKey,
  type CameraLessonHandle,
  type CameraLessonOpts,
  type CameraLessonStep,
  type PhotoTaken,
  type Story,
} from "./game/story";

/** A flight or train ride (`ui/flight`, `ui/train`), drawn over the game after its frame. */
interface Ride {
  readonly done: Promise<void>;
  /** True while it hides the whole game, which then needn't draw. */
  readonly covers: boolean;
  start(): void;
  update(dt: number): void;
  render(): void;
  dispose(): void;
}

async function main() {
  await RAPIER.init();
  // Signs are drawn to canvas, so wait (briefly) for the Japanese font.
  await Promise.race([document.fonts.load('900 64px "Zen Maru Gothic"'), new Promise((r) => setTimeout(r, 1500))]);

  const params = new URLSearchParams(location.search);
  const canvas = document.getElementById("game") as HTMLCanvasElement;
  const hudRoot = document.getElementById("hud")!;
  const { renderer, scene, camera, env } = createRenderer(canvas);
  const depthPrepass = params.has("prepass") ? params.get("prepass") === "1" : useDepthPrepass(renderer);
  const styler = new StyleRenderer(renderer, env);
  renderer.info.autoReset = false;
  // Render quality follows the frame rate (engine/dynres.ts). ?quality=2 holds rung 2 instead.
  const dynres = new DynamicResolution((q) => {
    renderer.setPixelRatio(q.pixelRatio);
    styler.samples = q.samples;
  });
  const qualityParam = params.get("quality");
  if (qualityParam !== null && qualityParam !== "auto") dynres.pin(Number(qualityParam) || 0);
  const sfx = new Sfx();
  const input = new Input(canvas, hudRoot);
  const hud = new Hud(hudRoot, input, sfx);
  // ?hour=19.5 shows every world's style at that time of day.
  const hourParam = params.get("hour");
  const hour = hourParam !== null && Number.isFinite(Number(hourParam)) ? Number(hourParam) : null;
  /** The hour someone holds the clock at (`?hour=`, the dev panel), or null: then it's the level's. */
  let heldHour = hour;
  /** What the level set with `ctx.clock` (null: as its style was authored). */
  let levelHour: number | null = null;

  const fx = {
    dust: new Particles(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 }),
      120,
    ),
    sparkle: new Particles(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 200),
    hearts: new Particles(heartGeometry(), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 40, camera),
  };
  for (const p of Object.values(fx)) scene.add(p.mesh);

  // --- Progress, saved in the browser ---
  maybeReset();
  // Three save slots, picked on the title screen. Behind it, the world of the slot she played last.
  let save = loadSave();
  /** The slot whose world and drawings are loaded (-1 once erased: picking it builds it fresh). */
  let loadedSlot = activeSlot();
  setHeroName(save.name ?? "");
  const paper = new DrawingPaper(save.drawing ?? readDrawingSave(null), (drawing) => {
    save.drawing = drawing;
    writeSave(save);
  });
  const stampTotal = CITIES.length;
  const progress = {
    hasStamp: (id: string) => save.stamps.includes(id),
    stamp: (id: string) => {
      if (!started || busy || cutscene || passport || save.stamps.includes(id)) return false;
      save.stamps.push(id);
      writeSave(save);
      void showPassport(save.stamps.slice(), save.stamps.length - 1);
      return true;
    },
  };

  // --- The passport moment: plays over the game, then the counter goes up ---
  let passport: PassportShow | null = null;
  /** The flight or train ride drawn over the game while the next level loads. */
  let ride: Ride | null = null;
  /** `newIndex` = which stamp is new (it gets stamped in), or null to just look through it. */
  const showPassport = async (ids: string[], newIndex: number | null) => {
    if (passport) return;
    const stamps = ids.map((id): StampDef => {
      const s = CITIES.find((c) => c.stamp.id === id)?.stamp;
      return s ? { id, title: t(s.title), sub: t(s.sub) } : { id, title: id, sub: "" };
    });
    const wasBusy = busy;
    busy = true;
    input.enabled = false;
    drawingView.close();
    photo.abort();
    const { PassportShow } = await import("./ui/passport/show");
    passport = new PassportShow({
      renderer,
      sfx,
      hudRoot,
      stamps,
      slots: stampTotal,
      newIndex,
      outfit: session.outfit,
      target: hud.stampTarget,
    });
    await passport.done;
    passport.dispose();
    passport = null;
    hud.bumpGoals(newIndex !== null);
    busy = wasBusy;
    controls();
  };
  /** Dev: play the passport with the next stamp she doesn't have (or her last one again), without saving it. */
  const previewPassport = () => {
    const next = CITIES.find((c) => !save.stamps.includes(c.stamp.id));
    const ids = next ? [...save.stamps, next.stamp.id] : save.stamps.slice();
    if (ids.length === 0) return;
    void showPassport(ids, ids.length - 1);
  };

  const cam = new FollowCamera(camera);
  const drawingView = new DrawingDeskView(paper, sfx);
  const drawingDesk: DrawingDeskPort = {
    draft: paper.canvas,
    frame: (i) => paper.frame(i),
    open: (interaction) => {
      if (!started || busy || drawingView.active || photo.active || host.dev?.ownsCamera) return;
      input.enabled = false;
      input.reset();
      hud.setAction(null);
      cam.stage(interaction.camera);
      drawingView.open({
        ...interaction,
        closed: (hung) => {
          cam.stage(null);
          input.reset();
          controls();
          interaction.closed(hung);
        },
      });
    },
  };

  // --- The camera mode: 📷 in the top-right corner, first person or selfie, and photos ---
  const photo = new PhotoMode(camera, cam, scene, sfx);
  interface ActiveLesson {
    opts: CameraLessonOpts;
    step: CameraLessonStep;
    chipPic?: string;
    inView: boolean;
    offViewT: number;
    pendingHit: boolean;
    pendingView: "eye" | "selfie";
  }
  let lesson: ActiveLesson | null = null;
  let eyeIdleT = 0;
  const LESSON_KEY = "lesson.mama";

  const endLesson = () => {
    if (!lesson) return;
    lesson = null;
    photo.lockMove = false;
    viewfinder.setLesson(null);
    showWishes();
    controls();
  };

  const lessonTargetInView = () => {
    if (!lesson) return false;
    const t = lesson.opts.target();
    if (!t) return false;
    const sub: Subject = { id: "mama", pos: () => t.center, r: t.r };
    return inPicture([sub], new Set(["mama"]), camera, viewfinder.frameRect(canvas), session.physics).size > 0;
  };

  const shoot = () => {
    if (lesson?.step === "flip") return false;
    return photo.shoot();
  };
  const viewfinder = new Viewfinder(hudRoot, sfx, {
    toggle: () => {
      if (photo.active) {
        photo.close();
        if (lesson) {
          photo.lockMove = false;
          controls();
          lesson.opts.onClose?.();
        }
      } else if (photoAllowed()) {
        showWishes();
        photo.open(session.player);
        eyeIdleT = 0;
        if (lesson) {
          photo.lockMove = true;
          controls();
          lesson.opts.onOpen?.();
        }
      }
    },
    shoot,
    flip: () => {
      photo.flip();
      eyeIdleT = 0;
      viewfinder.setDragHint(false);
      lesson?.opts.onFlip?.(photo.view);
    },
    sticker: (key) => {
      if (key === LESSON_KEY) return { icon: "👩", picture: album.picture(LESSON_KEY) };
      const shot = thingByBeat(key);
      if (shot) return { icon: shot.thing.icon, picture: questPics.get(shot.step.to) };
      const dot = key.indexOf(".");
      const list: readonly SnapDef[] | undefined = SNAPS[key.slice(0, dot) as WorldId];
      const def = list?.find((s) => s.id === key.slice(dot + 1));
      return def && { icon: def.icon, picture: album.picture(key) };
    },
    captured: (id, pic) => {
      if (lesson) {
        lesson.opts.onShot?.({ view: lesson.pendingView, id, canvas: pic, hit: lesson.pendingHit });
        return;
      }
      if (photoListeners.length) {
        const view = pendingShotView;
        const hits = pendingShotSubjects;
        for (const l of [...photoListeners]) {
          const matched = new Set<string>();
          for (const s of l.subjects) if (hits.has(s)) matched.add(s);
          l.cb({ id, canvas: pic, view, subjects: matched });
        }
      }
    },
  });
  photo.onShot = () => viewfinder.shot();
  viewfinder.load(loadedSlot);

  input.onSurfaceTap = () => {
    hud.nudgeAction();
    if (lesson?.step === "open") viewfinder.nudgeOpen();
  };

  // --- Photo wishes: a few things in each world she wants a picture of (`game/snaps.ts`) ---
  const wishWorld = () => worldOf(session.def).id;
  /** This world's wishes she has no photo of yet. */
  const wanted = () => {
    const w = wishWorld();
    return new Set(SNAPS[w].filter((s) => !save.snaps.includes(snapKey(w, s.id))).map((s) => s.id));
  };
  /** Pictures of the wishes and what the notebook has shown. */
  const album = new WishAlbum();
  const notebook = new Notebook(hudRoot, sfx, {
    thumb: (id) => viewfinder.thumb(id),
    view: (id) => viewfinder.showPhoto(id),
  });

  // --- Quests: what people asked her to do (`game/quests.ts`) ---
  const questPics = new QuestPictures(renderer, () => look);
  /** Cities she has photos of (`ThingDef.photoIn`): a place counts for its city. */
  let photoCitiesKey: ReadonlySet<string> | null = null;
  let photoCitySet: ReadonlySet<CityId> = new Set();
  const photoCities = () => {
    const levels = viewfinder.photoLevels();
    if (levels !== photoCitiesKey) {
      photoCitiesKey = levels;
      const cities = new Set<CityId>();
      for (const l of levels) {
        const def = levelById(l);
        const w = def && worldOf(def).id;
        if (w && CITIES.some((c) => c.id === w)) cities.add(w as CityId);
      }
      photoCitySet = cities;
    }
    return photoCitySet;
  };
  const carrying = (): Carrying => ({ held: session.held, photos: photoCities() });
  const myQuests = () => questLog(save.story, carrying(), QUESTS);
  /** Photos her quests are waiting for right now, in this world: by beat, with the sticker of who's in them. */
  const questShots = () =>
    myQuests()
      .filter((q) => q.def.world === wishWorld())
      .flatMap((q) =>
        q.now
          .filter((l) => l.def.photoOf && !l.done)
          .map((l) => ({ beat: l.beat, thing: l.def, to: q.def.steps[q.step].to })),
      );
  /**
   * Photos of a city her quests want (`ThingDef.photoIn`) while she's in it: any picture will do,
   * so their chip is always lit until she has one.
   */
  const cityShots = () => {
    const w = wishWorld();
    return myQuests().flatMap((q) =>
      q.now
        .filter((l) => l.def.photoIn === w && !l.done)
        .map((l) => ({
          beat: l.beat,
          thing: l.def,
          to: q.def.steps[q.step].to,
          got: photoCities().has(w as CityId),
        })),
    );
  };
  /** A photo she handed over for a quest (`ThingDef.photoIn`), if it's still in her roll. */
  const handedPhoto = (key: string) => {
    const id = save.keepsakes[key];
    return id && viewfinder.has(id) ? id : undefined;
  };
  const questLine = (l: QuestLine): CheckLine => ({
    key: l.beat,
    name: t(l.def.name),
    picture: questPics.get(l.def.pic),
    done: l.done,
    to: l.to && questPics.get(l.to),
    photo: l.done && l.def.photoIn ? handedPhoto(l.beat) : undefined,
    nr: l.nr,
  });
  /** A quest in the notebook. A finished one is a single line, with the photo it ended in. */
  const noteQuest = (q: Quest): NoteQuest => {
    const { id, title, giver, prize, keepsake } = q.def;
    const last = questBeats(q.def).at(-1)!;
    // Its keepsake, or else the first photo she handed over for it.
    const handed = q.def.steps.flatMap((st) => st.things).find((x) => x.photoIn && save.keepsakes[thingBeat(q.def, x)]);
    const photo = keepsake ? save.keepsakes[id] : handed && save.keepsakes[thingBeat(q.def, handed)];
    const lines = q.done
      ? [
          {
            key: last,
            name: t(title),
            picture: questPics.get(prize),
            done: true,
            photo: photo && viewfinder.has(photo) ? photo : undefined,
          },
        ]
      : q.lines.map(questLine);
    return {
      id,
      title: t(title),
      who: questPics.get(giver.pic),
      done: q.done,
      lines: lines.map((l) => ({ ...l, fresh: l.done && !album.seen(l.key) })),
    };
  };
  /**
   * Make the pictures of this level's wishes the album doesn't have yet, from the models themselves
   * (right after a level loads). `force` remakes them all.
   */
  const makeWishPictures = (force = false) => {
    const w = wishWorld();
    const spawn = session.world.spawn;
    for (const def of SNAPS[w]) {
      const key = snapKey(w, def.id);
      if (!force && album.picture(key)) continue;
      let pic: HTMLCanvasElement | null = null;
      const fixed = session.snapModels.get(def.id);
      if (fixed) {
        const c = new THREE.Box3().setFromObject(fixed.model).getCenter(new THREE.Vector3());
        const from =
          fixed.view === undefined
            ? spawn.clone().sub(c)
            : new THREE.Vector3(Math.sin(fixed.view), 0, Math.cos(fixed.view));
        pic = wishPicture(renderer, look, fixed.model, from);
      } else {
        const s = session.ctx.subjects.find((x) => x.id === def.id && x.obj);
        if (!s?.obj) continue;
        // Things that move face +Z: look from the front, a little to the side.
        const q = s.obj.getWorldQuaternion(new THREE.Quaternion());
        pic = wishPicture(renderer, look, s.obj, new THREE.Vector3(0.55, 0, 0.85).applyQuaternion(q));
      }
      album.setPicture(key, pic.toDataURL("image/png"));
    }
  };
  /** This world on the notebook's cover, and what to photograph along the top of the viewfinder. */
  const showWishes = () => {
    const w = wishWorld();
    const list = SNAPS[w].map((s) => {
      const key = snapKey(w, s.id);
      return { id: s.id, icon: s.icon, name: t(s.name), picture: album.picture(key), got: save.snaps.includes(key) };
    });
    const shotChip = (x: { beat: string; thing: ThingDef }, pic: QuestPic, got: boolean): Wish => ({
      id: x.beat,
      icon: x.thing.icon,
      name: t(x.thing.name),
      picture: questPics.get(pic),
      got,
    });
    const quest = [
      ...questShots().map((x) => shotChip(x, x.to, false)),
      ...cityShots().map((x) => shotChip(x, x.thing.pic, x.got)),
    ];
    if (!lesson) viewfinder.setWishes([...quest, ...list]);
    const wd = worldById(w)!;
    hud.setGoals(wd.icon, wd.color);
  };
  /** A page for every world she has been to (and the one she's in). */
  const notebookPages = (): NotePage[] => {
    const here = wishWorld();
    const quests = myQuests();
    const stampOf = (id: WorldId) => {
      const s = CITIES.find((c) => c.id === id)?.stamp;
      return s && { got: save.stamps.includes(s.id) };
    };
    const hers = (id: WorldId) =>
      id === here || album.visited(id) || stampOf(id)?.got || quests.some((q) => q.def.world === id);
    return WORLDS.filter((w) => hers(w.id)).map((w) => ({
      id: w.id,
      name: t(w.name),
      icon: w.icon,
      color: w.color,
      quests: quests.filter((q) => q.def.world === w.id).map(noteQuest),
      wishes: SNAPS[w.id].map((s) => {
        const key = snapKey(w.id, s.id);
        const got = save.snaps.includes(key);
        return {
          key,
          name: t(s.name),
          icon: s.icon,
          picture: album.picture(key),
          done: got,
          fresh: got && !album.seen(key),
          photo: got ? viewfinder.photoOf(key) : undefined,
        };
      }),
      stamp: stampOf(w.id),
    }));
  };
  /** Her notebook, open on this world's page. Tapping the stamp in it opens the passport. */
  const openNotebook = async () => {
    if (
      !started ||
      busy ||
      talkBox.active ||
      notebook.active ||
      photo.active ||
      passport ||
      drawingView.active ||
      !goalsVisible()
    )
      return;
    const pages = notebookPages();
    const here = Math.max(
      0,
      pages.findIndex((p) => p.id === wishWorld()),
    );
    hud.clearGoalsDot();
    if (!save.story.includes(NOTEBOOK_OPENED)) {
      save.story.push(NOTEBOOK_OPENED);
      writeSave(save);
    }
    input.enabled = false;
    const ticked = pages.flatMap((p) => [...p.quests.flatMap((q) => q.lines), ...p.wishes]).filter((x) => x.done);
    const closed = notebook.open(pages, here);
    album.markSeen(ticked.map((x) => x.key));
    const r = await closed;
    controls();
    if (r === "stamp") void showPassport(save.stamps.slice(), null);
  };
  /** What the camera sees right now (the frame as the photo would keep it). */
  const wishesInView = () =>
    inPicture(session.ctx.subjects, wanted(), camera, viewfinder.frameRect(canvas), session.physics);
  /** Quest photos the camera would take right now, by beat: any one of their subjects will do, a selfie needs them all. */
  const questShotsInView = () => {
    const shots = questShots().filter((x) => !x.thing.selfie || photo.view === "selfie");
    if (!shots.length) return [];
    const any = new Set(shots.flatMap((x) => x.thing.photoOf!));
    const seen = inPicture(session.ctx.subjects, any, camera, viewfinder.frameRect(canvas), session.physics);
    return shots.filter(({ thing }) =>
      thing.selfie ? thing.photoOf!.every((id) => seen.has(id)) : thing.photoOf!.some((id) => seen.has(id)),
    );
  };
  let wishCheckIn = 0;
  /** The notebook stays tucked away during the bedroom intro until she enters the living room. */
  const goalsVisible = () => !intro && !save.story.includes(INTRO_LIVING);
  /** Not on the title screen, while traveling, during the passport or while the dev panel drives the camera. */
  const photoAllowed = () =>
    started &&
    !busy &&
    (!cutscene || lesson !== null) &&
    (!intro || lesson !== null) &&
    !passport &&
    !notebook.active &&
    !drawingView.active &&
    (!session.player.directed || lesson !== null) &&
    !(host.dev?.ownsCamera ?? false);
  let look: Look;
  let session: WorldSession;
  let zones: CameraZones | null = null;
  let busy = false;
  /** The title screen has been dismissed. */
  let started = false;
  /** `Story.intro`. */
  let intro = false;
  /** A scripted moment is playing (`Story.cutscene`): no controls, no camera. */
  let cutscene = false;
  /** The controls work once the game has started, and not while something else has them. */
  const controls = () => {
    input.enabled = started && !busy && !talkBox.active && (!cutscene || (lesson !== null && photo.active));
  };

  // --- People talking (`game/talk/`), in a box along the bottom ---
  const talkBox = new TalkBox(
    hudRoot,
    sfx,
    new Portraits(
      renderer,
      () => look,
      () => session.outfit,
    ),
  );
  talkBox.onActive = (on) => {
    hudRoot.classList.toggle("talking", on);
    input.reset();
    if (on) hud.setAction(null);
    controls();
  };
  const talk: Talk = (id, ...[opts]) =>
    talkBox.play(
      (): readonly Line[] => (typeof id === "string" ? [id] : id).flatMap((k): readonly Line[] => TALKS[k]),
      {
        params: opts && "params" in opts ? opts.params : undefined,
        cast: { hero: session.momo, ...opts?.cast },
      },
    );

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /** Frames in this level that show a keepsake, by key (`quests/keepsake.ts`). */
  let keepsakeListeners = new Map<string, ((id: string, canvas?: HTMLCanvasElement) => void)[]>();
  let photoListeners: { subjects: readonly string[]; cb: (shot: PhotoTaken) => void }[] = [];
  let pendingShotSubjects = new Set<string>();
  let pendingShotView: "eye" | "selfie" = "eye";

  const flyCameraButton = async (at: THREE.Vector3) => {
    const p = at.clone().project(camera);
    const r = canvas.getBoundingClientRect();
    await viewfinder.reveal({ x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height });
    hud.toast("📷", t("ui.camera"));
  };

  // --- The story (`game/story.ts`): her name, Mama's camera, and each world's finale ---
  const story: Story = {
    get name() {
      return heroName();
    },
    get free() {
      return (
        started &&
        !busy &&
        !cutscene &&
        !talkBox.active &&
        !photo.active &&
        !notebook.active &&
        !passport &&
        !drawingView.active &&
        !lesson
      );
    },
    has: (beat) => save.story.includes(beat),
    get intro() {
      return intro;
    },
    add: async (beat, at) => {
      if (!save.story.includes(beat)) {
        save.story.push(beat);
        writeSave(save);
        if (QUEST_BEATS.has(beat)) questChanged();
      }
      if (beat === INTRO_DONE) {
        intro = false;
        if (at) await flyCameraButton(at);
      }
    },
    remove: (beat) => {
      if (!save.story.includes(beat)) return;
      save.story = save.story.filter((b) => b !== beat);
      writeSave(save);
    },
    cutscene: (on) => {
      cutscene = on;
      hud.setCutscene(on);
      if (on) {
        photo.abort();
        drawingView.close();
        input.reset();
        hud.setAction(null);
      }
      controls();
    },
    revealCamera: (at) => flyCameraButton(at),
    promptAction: (icon, label) => hud.promptAction(icon, label),
    cameraLesson: (opts): CameraLessonHandle => {
      endLesson();
      let chipPic = album.picture(LESSON_KEY);
      if (!chipPic) {
        try {
          const q = opts.chipObject.getWorldQuaternion(new THREE.Quaternion());
          const pic = wishPicture(renderer, look, opts.chipObject, new THREE.Vector3(0.35, 0, 0.94).applyQuaternion(q));
          chipPic = pic.toDataURL("image/png");
          album.setPicture(LESSON_KEY, chipPic);
        } catch {
          // Fallback to emoji chip if snapshot fails.
        }
      }
      const active: ActiveLesson = {
        opts,
        step: "open",
        chipPic,
        inView: false,
        offViewT: 0,
        pendingHit: false,
        pendingView: "eye",
      };
      lesson = active;
      viewfinder.setLesson("open");
      return {
        setStep: (step) => {
          if (lesson !== active) return;
          active.step = step;
          active.inView = false;
          active.offViewT = 0;
          viewfinder.setDragHint(false);
          viewfinder.setFocusLocked(false);
          if (step === "shoot" || step === "selfie") {
            viewfinder.setWishes([
              {
                id: "mama",
                icon: step === "selfie" ? "🤳" : opts.chipIcon,
                name: opts.chipName,
                picture: active.chipPic,
                got: false,
              },
            ]);
          } else {
            viewfinder.setWishes([]);
          }
          viewfinder.setLesson(step);
        },
        aimEye: (yaw, pitch) => photo.aimEye(yaw, pitch),
        aimSelfieYaw: (yaw) => photo.aimSelfieYaw(yaw),
        get lensPos() {
          return photo.lensPos;
        },
        get yaw() {
          return photo.currentYaw;
        },
        end: () => {
          if (lesson === active) endLesson();
        },
      };
    },
    keepsake: (key) => save.keepsakes[key],
    setKeepsake: (key, id, pic) => {
      save.keepsakes[key] = id;
      writeSave(save);
      for (const cb of keepsakeListeners.get(key) ?? []) cb(id, pic);
    },
    onKeepsake: (key, cb) => {
      keepsakeListeners.set(key, [...(keepsakeListeners.get(key) ?? []), cb]);
    },
    putCameraAway: async () => {
      if (!photo.active) return;
      // Let the print land in the roll first.
      await wait(1300);
      photo.close();
      while (photo.active) await wait(50);
    },
    onPhoto: (subjects, cb) => {
      const entry = { subjects, cb };
      photoListeners.push(entry);
      return () => {
        photoListeners = photoListeners.filter((x) => x !== entry);
      };
    },
    setMoveHint: (on) => input.setMoveHint(on),
    revealNotebook: () => {
      hud.setGoalsVisible(true, true);
      hud.setGoalsFresh(!save.story.includes(NOTEBOOK_OPENED));
    },
  };

  // --- Quests (`game/quests/`): progress is story beats; spots, exits and listeners belong to the level ---
  /** Places in this level quests point to, by name. */
  const questSpots = new Map<string, Mark>();
  /** Ways out of this level, for the marker. */
  let questExits: { to: LevelId; mark: Mark }[] = [];
  /** Beats of things she's bringing along without holding them (`Quests.bringing`). */
  const bringing = new Set<string>();
  let questListeners: (() => void)[] = [];
  /** Someone is taking her somewhere (`Quests.guide`): that's all the marker shows. */
  let guide: Parameters<Quests["guide"]>[0] = null;
  /** A quest got further: the notebook hops, the viewfinder's quest photos update, the level hears it. */
  const questChanged = () => {
    hud.bumpGoals();
    showWishes();
    for (const f of [...questListeners]) f();
  };
  const quests: Quests = {
    // Nobody asks before she has her notebook (the quests are in it).
    state: (id) => questState(questById(id)!, save.story, goalsVisible()),
    ask: (id) => void story.add(askedBeat(questById(id)!)),
    done: (id, thing) => {
      const beat = thingBeat(questById(id)!, thing);
      bringing.delete(beat);
      if (save.story.includes(beat)) return false;
      void story.add(beat);
      return true;
    },
    choose: async (id) => {
      const q = questById(id)!;
      const step = q.steps[quests.state(id).step];
      if (busy || !step?.choose) return false;
      busy = true;
      input.enabled = false;
      input.reset();
      hud.setAction(null);
      const cards = step.things.map((x) => ({ id: x.id, name: t(x.name), picture: questPics.get(x.pic) }));
      const picks = await pickPlan(hudRoot, sfx, cards, step.choose.count);
      busy = false;
      controls();
      if (!picks) return false;
      const options = new Set(step.things.map((x) => pickBeat(q, x)));
      save.story = [...save.story.filter((b) => !options.has(b)), ...picks.map((x) => pickBeat(q, x))];
      writeSave(save);
      questChanged();
      return true;
    },
    bringing: (id, thing, on) => {
      const beat = thingBeat(questById(id)!, thing);
      if (on) bringing.add(beat);
      else bringing.delete(beat);
    },
    spot: (name, pos, lift = 1.6) => void questSpots.set(name, { pos, lift }),
    exit: (to, pos) => void questExits.push({ to, mark: { pos, lift: 2.4 } }),
    guide: (to) => {
      guide = to;
      // Its sticker is made now, not in the middle of the walk.
      if (to) questPics.get(to.pic);
    },
    onChange: (cb) => void questListeners.push(cb),
    hasPhotoIn: (city) => photoCities().has(city),
    pickPhoto: async (city) => {
      const inCity = (level: string) => {
        const def = levelById(level);
        return !!def && worldOf(def).id === city;
      };
      input.enabled = false;
      const id = await viewfinder.pickPhoto((m) => inCity(m.level));
      controls();
      return id;
    },
    remembered: (id, key) => save.picks?.[`${id}.${key}`],
    remember: (id, key, value) => {
      save.picks = { ...save.picks, [`${id}.${key}`]: value };
      writeSave(save);
    },
    pickPicture: async (options) => {
      input.enabled = false;
      input.reset();
      const id = await hud.pickPicture(options.map((o) => ({ id: o.id, picture: questPics.get(o.pic) })));
      controls();
      return id;
    },
  };
  const marker = new QuestMarker(hudRoot);
  let markerOn = questMarkerOn();
  const markerFrom = new THREE.Vector3();
  /** Where the quest marker goes this frame (null: nowhere, or not now). */
  const markerTarget = () => {
    const show =
      markerOn &&
      started &&
      !busy &&
      !cutscene &&
      !ride &&
      !talkBox.active &&
      !photo.active &&
      !notebook.active &&
      !passport &&
      !drawingView.active &&
      !lesson &&
      goalsVisible() &&
      !(host.dev?.ownsCamera ?? false);
    if (!show) return null;
    if (guide) {
      const to = guide.pos();
      if (!to) return null;
      const me = session.player.pos;
      return {
        pos: markerFrom.copy(to).setY(to.y + (guide.lift ?? 2.4)),
        picture: questPics.get(guide.pic),
        dist: Math.hypot(to.x - me.x, to.z - me.z),
      };
    }
    const level = session.def.id;
    const offers = QUESTS.map((q) => quests.state(q.id));
    const list = goals(myQuests(), offers, carrying(), bringing, level);
    const p = session.player.pos;
    const hit = aim(list, level, p, questSpots, questExits, markerFrom);
    if (!hit) return null;
    return { pos: hit.pos, picture: questPics.get(hit.goal.pic), dist: Math.hypot(hit.pos.x - p.x, hit.pos.z - p.z) };
  };

  /** Waits until nothing else is going on (travel, the passport, the notebook, the title screen). */
  const whenFree = async () => {
    while (!started || busy || cutscene || talkBox.active || passport || notebook.active || drawingView.active)
      await wait(150);
  };

  /**
   * She has every photo wish on `world`'s list: once the last print is in the roll, the camera goes
   * down and a big "All done!" flies into the notebook. Then the world's finale, if she's there.
   */
  const celebrate = async (world: WorldId, prints: number) => {
    await wait(1300 + prints * 450);
    await whenFree();
    photo.close();
    while (photo.active) await wait(50);
    story.cutscene(true);
    await hud.allWishes(worldById(world)!.icon);
    story.cutscene(false);
    await finale();
  };

  /**
   * The finale of the world she's in, if it has one, she has all its wishes, and it hasn't played
   * yet (`BuiltWorld.finale`). Runs after every level change too, so a list she finished elsewhere
   * (Jiji's photo at home) plays its finale when she's back in the city.
   */
  const finale = async () => {
    await whenFree();
    const s = session;
    const w = worldOf(s.def).id;
    const play = s.world.finale;
    if (!play || !allWishes(w, save.snaps) || save.story.includes(finaleKey(w))) return;
    photo.abort();
    story.cutscene(true);
    await play.play();
    // A level change during it ends it (the world is gone): only a finale that played out counts.
    if (session !== s) return;
    void story.add(finaleKey(w));
    story.cutscene(false);
  };

  /** She has landed and has the controls: the level's scene for this way of arriving, if it has one. */
  const landed = (how: string) => session.world.arrive?.[how]?.();

  /** How the current level was entered (the title screen rebuilds it the same way for a new language). */
  let lastStart: SessionStart = {};

  /** Build a level, put her in it and point the camera. Disposes the previous level first. */
  const enter = async (def: LevelDef, start: SessionStart = {}) => {
    lastStart = start;
    drawingView.close();
    const mod = await def.load();
    talkBox.abort();
    endLesson();
    keepsakeListeners = new Map();
    photoListeners = [];
    questSpots.clear();
    questExits = [];
    questListeners = [];
    guide = null;
    bringing.clear();
    input.setMoveHint(false);
    hud.cancelActionPrompt();
    photo.abort();
    // She has her camera and notebook wherever she is: only waking up in a new game takes them away.
    const waking = fromBed(def.id, start);
    intro = waking && !save.story.includes(INTRO_DONE);
    if (!waking && save.story.includes(INTRO_LIVING)) {
      save.story = save.story.filter((b) => b !== INTRO_LIVING);
      if (started) writeSave(save);
    }
    // A teleport or a dev link can skip what must have happened by here.
    const missing = (NEEDS[def.id] ?? []).filter((b) => !save.story.includes(b));
    if (missing.length && !start.at) {
      save.story.push(...missing);
      if (started) writeSave(save);
    }
    // A cutscene in the old level ends with it (the new one may start its own while it's built).
    if (cutscene) story.cutscene(false);
    zones?.dispose();
    zones = null;
    session?.dispose();
    look?.dispose();
    look = new Look(loadActiveStyle(def.id, def.style));
    talkBox.clear();
    // A boarding pass is good for one airport visit.
    hud.setPass(null);
    levelHour = null;
    look.setHour(heldHour);
    session = new WorldSession(
      def,
      mod,
      {
        scene,
        depthPrepass,
        fx,
        sfx,
        hud,
        drawingDesk,
        avatar: DEFAULT_AVATAR,
        outfit: momoOutfit(save.outfit),
        dressUp,
        wear: (id) => wear(id),
        clock: {
          get hour() {
            return look.hour ?? look.style.cycle.hour;
          },
          set: (h) => {
            levelHour = h;
            look.setHour(heldHour ?? h);
          },
        },
        progress,
        travel: openTravel,
        goTo,
        camera,
        stageCamera: (o) => cam.stage(o),
        snapshot: (s, c, w, h) => snapshot(renderer, s, c, w, h),
        story,
        talk,
        quests,
      },
      start,
    );
    session.begun = started;
    cam.stage(null);
    cam.frame(session.world.camera);
    cam.setSubject(session.player.avatar.height);
    cam.yaw = session.startSpot(start).yaw;
    if (session.world.zones?.length) {
      zones = new CameraZones(cam, session.world.zones);
      zones.update(0, session.player.pos, true);
    }
    cam.snap(session.player.visualPos);
    if (!isKit(def)) {
      save.world = def.id;
      // Nothing is saved until she has picked a slot on the title screen.
      if (started) writeSave(save);
    }
    makeWishPictures();
    for (const q of QUESTS) if (q.world === wishWorld()) questPics.prepare(q);
    marker.hide();
    showWishes();
    hud.setGoalsVisible(goalsVisible(), false);
    hud.setGoalsFresh(goalsVisible() && !save.story.includes(NOTEBOOK_OPENED));
    host.dev?.entered();
    void finale();
  };

  /** Dev: forget her photos, wishes, keepsakes and drawings, with only these stamps and story beats left. */
  const startOver = async (stamps: string[], beats: string[]) => {
    save.stamps = stamps;
    save.snaps = [];
    save.keepsakes = {};
    save.picks = {};
    save.story = beats;
    await photos.clearSlot(loadedSlot).catch(() => {});
    viewfinder.load(loadedSlot);
    album.resetSeen();
    drawingView.close();
    paper.reset();
  };

  /** Dev: every beat a quest waits for (`after`), with the whole quests they belong to. */
  const questsBefore = (q: QuestDef): string[] =>
    (q.after ?? []).flatMap((beat) => {
      const first = thingByBeat(beat)?.quest;
      return first ? [...questsBefore(first), ...questBeats(first)] : [beat];
    });

  // --- What the dev panel (the tiny button in the corner) can reach ---
  const host: DevHost = {
    get session() {
      return session;
    },
    get look() {
      return look;
    },
    worlds: LEVELS,
    urlHour: hour,
    canvas,
    hudRoot,
    camera,
    cam,
    input,
    hud,
    talkBox,
    sfx,
    fx,
    renderer,
    styler,
    dynres,
    setStyle: (style: Style) => {
      const h = look.hour;
      look.dispose();
      look = new Look(style);
      look.setHour(h);
    },
    holdHour: (h) => {
      heldHour = h;
      look.setHour(h ?? levelHour);
    },
    activeStyle: () => loadActiveStyle(session.def.id, session.def.style),
    rebuild: () => rebuild(),
    travel: async (id: string) => {
      const def = levelById(id);
      if (!def) throw new Error(`no world ${id}`);
      if (busy) return;
      busy = true;
      await enter(def, { arriving: true });
      busy = false;
      controls();
    },
    arrive: async (level, how, first) => {
      if (busy) return;
      busy = true;
      input.enabled = false;
      if (first) {
        clearField();
        await startOver(first.stamps.slice(), first.story.slice());
      }
      await enter(levelById(level)!, arrivalStart(level, how));
      busy = false;
      controls();
      landed(how);
    },
    resetProgress: async () => {
      await startOver(
        [],
        save.story.filter(
          (b) => !b.startsWith("finale.") && b !== NOTEBOOK_OPENED && !QUEST_BEATS.has(b) && !isEscortBeat(b),
        ),
      );
      await enter(session.def);
    },
    wear: (id: string) => wear(id),
    previewPassport,
    previewTrip: async (trip) => {
      if (busy || ride) return;
      busy = true;
      input.enabled = false;
      const show =
        trip.by === "train" ? await makeTrain(trip.city, trip.toAirport) : await makeFlight(trip.from, trip.to);
      await playRide(show);
      busy = false;
      controls();
    },
    story: {
      get name() {
        return heroName();
      },
      get finale() {
        return {
          exists: !!session.world.finale,
          played: save.story.includes(finaleKey(worldOf(session.def).id)),
        };
      },
      rename: async (name: string) => {
        save.name = name.trim().slice(0, NAME_MAX) || undefined;
        setHeroName(save.name ?? "");
        writeSave(save);
        await rebuild();
      },
      replayIntro: async () => {
        if (busy) return;
        save.story = save.story.filter((b) => b !== INTRO_DONE && b !== INTRO_LIVING);
        delete save.keepsakes[INTRO_SELFIE];
        writeSave(save);
        busy = true;
        await enter(levelById(DEFAULT_LEVEL)!);
        busy = false;
        controls();
      },
      finishWishes: () => {
        const w = wishWorld();
        const missing = SNAPS[w].map((x) => snapKey(w, x.id)).filter((k) => !save.snaps.includes(k));
        if (!missing.length) return;
        save.snaps.push(...missing);
        writeSave(save);
        showWishes();
        void celebrate(w, 0);
      },
      replayFinale: () => {
        const key = finaleKey(worldOf(session.def).id);
        save.story = save.story.filter((b) => b !== key);
        writeSave(save);
        void finale();
      },
    },
    quests: {
      list: () =>
        QUESTS.map((q) => {
          const st = quests.state(q.id);
          return {
            id: q.id,
            title: t(q.title),
            icon: q.giver.icon,
            steps: q.steps.length,
            step: st.step,
            asked: st.asked,
            done: st.done,
            missing: st.choosing ? [`picks ${st.choosing.count}`] : st.missing.map((x) => x.id),
          };
        }),
      jump: async (id, step, place) => {
        const q = questById(id);
        if (!q) return;
        const beats = questBeats(q);
        save.story = save.story.filter((b) => !beats.includes(b));
        // Nobody asks before the quests it waits for are done.
        if (step >= 0 || place) save.story = [...new Set([...save.story, ...questsBefore(q)])];
        if (step >= 0) save.story.push(askedBeat(q));
        for (const s of q.steps.slice(0, Math.max(0, step))) {
          // A step she plans herself: as if she had picked the first few.
          const things = s.choose ? s.things.slice(0, s.choose.count) : s.things;
          if (s.choose) save.story.push(...things.map((x) => pickBeat(q, x)));
          save.story.push(...things.map((x) => thingBeat(q, x)));
        }
        if (step < q.steps.length) delete save.keepsakes[q.id];
        // Photos it was handed (`photoIn`) and what she chose, beyond the step she's on.
        q.steps.forEach((s, i) => {
          if (i >= step) for (const x of s.things) delete save.keepsakes[thingBeat(q, x)];
        });
        if (step <= 0 && save.picks)
          for (const k of Object.keys(save.picks)) if (k.startsWith(`${q.id}.`)) delete save.picks[k];
        writeSave(save);
        if (!place) return rebuild();
        while (busy) await wait(100);
        busy = true;
        const pos = new THREE.Vector3(place.x, place.y ?? 0, place.z);
        const yaw = place.yaw + Math.PI;
        await enter(levelById(place.level)!, { at: { pos, yaw } });
        if (place.y === undefined) {
          pos.y = session.physics.groundY(pos.x, pos.z);
          session.player.teleport(pos.x, pos.y, pos.z);
        }
        session.player.yaw = place.yaw;
        cam.yaw = yaw;
        cam.snap(session.player.visualPos);
        busy = false;
        controls();
      },
      reset: (id) => host.quests.jump(id, -1),
      get marker() {
        return markerOn;
      },
      set marker(on: boolean) {
        markerOn = on;
        setQuestMarkerOn(on);
      },
    },
    dev: null,
  };

  /**
   * A train or a plane to another world. Trains run between a city and its airport (she gets off at
   * the airport's station, or at the city's stop as if she just got off); a plane plays a little flight from
   * one icon to the other while the next airport loads, and she comes out at its arrival gate.
   */
  /** The flight from an airport to another city's airport. */
  const makeFlight = async (airport: AirportId, to: CityId): Promise<Ride> => {
    const dest = cityById(to);
    const origin = cityById(airportById(airport).city);
    const { FlightShow } = await import("./ui/flight/show");
    return new FlightShow({
      renderer,
      sfx,
      hudRoot,
      outfit: session.outfit,
      airport,
      city: dest.id,
      from: origin.icon,
      to: dest.icon,
      name: t(dest.name),
    });
  };
  /** The train between a city and its own airport, either way. */
  const makeTrain = async (city: CityId, toAirport: boolean, along?: EscortId): Promise<Ride> => {
    const c = cityById(city);
    const code = `✈ ${c.airport.toUpperCase()}`;
    const home = `${c.icon} ${t(c.name)}`;
    const { TrainShow } = await import("./ui/train/show");
    return new TrainShow({
      renderer,
      sfx,
      hudRoot,
      outfit: session.outfit,
      along,
      city,
      toAirport,
      from: toAirport ? home : code,
      to: toAirport ? code : home,
      title: toAirport ? `${c.airport.toUpperCase()} ✈` : t(c.name),
      banner: toAirport ? t("trip.airport") : t(c.name),
    });
  };
  /**
   * Plays a ride over the game. Its first frame holds while `load` builds the next level behind it
   * (with a couple of frames for shaders to compile), then it runs to the end.
   */
  const playRide = async (show: Ride, load?: () => Promise<void>) => {
    ride = show;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (load) {
      await load();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    show.start();
    await show.done;
    show.dispose();
    ride = null;
  };

  const openTravel = async (trip: Trip) => {
    if (busy) return;
    const def = worldById(trip.to);
    if (!def) throw new Error(`no world ${trip.to}`);
    busy = true;
    input.enabled = false;
    drawingView.close();
    const from = worldOf(session.def);
    const how = !isAirport(def.id) ? "train" : trip.by === "plane" ? "gate" : "station";
    const toAirport = isAirport(def.id);
    const defId = def.id;
    const city = isAirport(defId) ? airportById(defId).city : (defId as CityId);
    const fromId = from.id;
    const show =
      trip.by === "plane" && isAirport(fromId)
        ? await makeFlight(fromId, city)
        : await makeTrain(city, toAirport, trip.with);
    await playRide(show, () => enter(def, arrivalStart(def.id, how)));
    sfx.chime();
    hud.toast(def.icon, t(def.name));
    busy = false;
    controls();
    landed(how);
  };

  /**
   * Through a door: a quick curtain, the other level (or a spot in this one), and a toast with the
   * door's label ("ただいま", "いってきます"). She keeps what she holds.
   */
  const goTo = async (door: DoorTarget) => {
    if (busy) return;
    const def = levelById(door.to);
    if (!def) throw new Error(`no level ${door.to}`);
    busy = true;
    input.enabled = false;
    drawingView.close();
    // Sliding door: a wooden rumble and a little clack.
    sfx.noise(0.35, { vol: 0.08, freq: 500, q: 0.8, filter: "lowpass" });
    sfx.tone(180, 0.08, { vol: 0.08, type: "triangle", delay: 0.32 });
    const held = session.held;
    if (def.id === session.def.id) {
      await hud.curtain(true, door.icon, "");
      door.during?.();
      const spot = session.startSpot({ entry: door.entry });
      session.player.teleport(spot.pos.x, spot.pos.y, spot.pos.z);
      session.player.yaw = spot.yaw + Math.PI;
      cam.yaw = spot.yaw;
      zones?.update(0, session.player.pos, true);
      cam.snap(session.player.visualPos);
    } else {
      await hud.curtain(true, def.icon, t(def.name));
      await enter(def, { entry: door.entry, held });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    await hud.curtain(false);
    hud.toast(door.icon, door.label);
    busy = false;
    controls();
    landed(door.entry);
  };

  /** Build this level again around her (same spot, same held item): its labels and signs change with the language or her name. */
  const rebuild = async () => {
    while (busy) await wait(100);
    busy = true;
    const p = session.player;
    const yaw = p.yaw;
    const camYaw = cam.yaw;
    if (!started) {
      // Behind the title screen: the same level the same way (still asleep at home), same camera turn.
      await enter(session.def, lastStart);
    } else {
      await enter(session.def, {
        at: { pos: p.pos.clone(), yaw: camYaw },
        held: session.held,
        landed: session.ctx.landed,
      });
      session.player.yaw = yaw;
    }
    cam.yaw = camYaw;
    cam.snap(session.player.visualPos);
    busy = false;
    controls();
  };
  // A new language: rebuild the level around her, so its labels and signs are built in it.
  onLocaleChange(() => void rebuild());

  /** Momo changes into this outfit, and the save remembers it. */
  const wear = (id: string) => {
    const o = momoOutfit(id);
    session.wear(o);
    save.outfit = o.id;
    writeSave(save);
  };

  /**
   * Her closet: she steps onto `mark`, the camera comes round to her front, and a tray of outfits
   * slides up. Each one she taps is on her at once; ✓ closes it.
   */
  const dressUp = async (mark?: Direction) => {
    if (busy) return;
    busy = true;
    input.enabled = false;
    const p = session.momo;
    if (mark) p.direct(mark);
    // Low and close (3 m), looking a little below her middle so she stands clear above the tray.
    cam.stage({ yaw: mark?.yaw ?? p.yaw, pitch: 0.2, zoom: 3 / (session.world.camera?.distance ?? 5), height: 0.32 });
    const items = MOMO_OUTFITS.map((o) => ({
      id: o.id,
      name: outfitName(o),
      picture: outfitCard(renderer, DEFAULT_AVATAR, o),
    }));
    await hud.pickOutfit(items, session.outfit.id, wear);
    p.direct(null);
    cam.stage(null);
    busy = false;
    controls();
  };

  // ?world=vienna (or ?world=home) opens that level; otherwise she continues where she left off.
  // A new game starts at home, asleep in her bedroom.
  const first = levelById(params.get("world")) ?? levelById(save.world) ?? levelById(DEFAULT_LEVEL)!;
  await paper.load();
  await enter(first);
  Object.assign(window, { __game: debugHandles() });

  // --- The title screen and the save slots ---
  const slotCards = () =>
    peekSlots().map((d) => {
      if (!d) return null;
      const def = levelById(d.world) ?? levelById(DEFAULT_LEVEL)!;
      return {
        hero: d.name,
        icon: def.icon,
        place: t(def.name),
        stamps: d.stamps.length,
        stampTotal,
        snaps: d.snaps.length,
      };
    });
  const title = hud.title({
    slots: slotCards,
    last: activeSlot(),
    erase: (slot) => {
      void clearSave(slot);
      if (slot === loadedSlot) loadedSlot = -1;
    },
  });
  devButton(host);

  const castCam = (o: THREE.Vector3, d: THREE.Vector3, max: number) => session.physics.castStatic(o, d, max);
  const seeCam = (o: THREE.Vector3, d: THREE.Vector3, max: number) => session.castView(o, d, max);

  // Tapping the notebook (or N) opens it on this world's page.
  hud.onGoalsTap(() => void openNotebook());
  window.addEventListener("keydown", (e) => {
    const tg = e.target as HTMLElement | null;
    if (e.repeat || e.code !== "KeyN" || (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA"))) return;
    void openNotebook();
  });
  void title.chosen.then(async ({ slot, name }) => {
    useSlot(slot);
    const begin = () => {
      started = true;
      session.begun = true;
      writeSave(save);
    };
    if (slot === loadedSlot && !name) {
      title.close();
      begin();
      if (!busy) controls();
      return;
    }
    // Another slot, or a name just given: its world loads behind a curtain (a new game wakes up at
    // home), built with her name (the nameplate on her house) and her outfit.
    while (busy) await new Promise((r) => setTimeout(r, 100));
    busy = true;
    if (slot !== loadedSlot) save = loadSave();
    if (name) save.name = name;
    setHeroName(save.name ?? "");
    loadedSlot = slot;
    viewfinder.load(slot);
    const def = levelById(params.get("world")) ?? levelById(save.world) ?? levelById(DEFAULT_LEVEL)!;
    await hud.curtain(true, def.icon, t(def.name));
    title.remove();
    await paper.replace(save.drawing ?? readDrawingSave(null));
    await enter(def);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    begin();
    busy = false;
    controls();
    await hud.curtain(false);
  });

  const timer = new THREE.Timer();
  const still = new THREE.Vector2();
  const canvasSize = new THREE.Vector2();
  let fpsT = 0;
  let frames = 0;
  const tick = (now: number) => {
    timer.update(now);
    const rawDt = timer.getDelta();
    dynres.paused = busy;
    dynres.update(rawDt);
    // Clamp: the first delta can be negative (Timer starts after the rAF timestamp), and a long
    // pause (tab in background) shouldn't launch her across the map.
    const dt = THREE.MathUtils.clamp(rawDt, 0, 1 / 30);
    if (dt === 0) {
      requestAnimationFrame(tick);
      return;
    }
    const t = timer.getElapsed();
    const presses = input.consume();
    const player = session.player;
    const dev = host.dev;
    // While the dev panel drives the camera (orbit, face close-ups), she stands still.
    const frozen = dev?.ownsCamera ?? false;
    if (photo.active && !photoAllowed()) photo.abort();
    // With the camera up, dragging aims it, the stick walks (or swings a selfie) and jump or action take a photo.
    const shooting = photo.active;
    if (shooting) {
      if (!lesson && photo.ready && photo.view === "eye") {
        if (input.look.lengthSq() > 9) {
          eyeIdleT = 0;
          viewfinder.setDragHint(false);
          if (!save.story.includes(CAMERA_DRAGGED)) {
            save.story.push(CAMERA_DRAGGED);
            writeSave(save);
          }
        } else if (!save.story.includes(CAMERA_DRAGGED)) {
          eyeIdleT += dt;
          if (eyeIdleT > 4.5) viewfinder.setDragHint(true);
        }
      }
      photo.steer(dt, input.look, input.move);
      if (presses.jump || presses.action) shoot();
    }
    const move = frozen ? still : shooting ? photo.move(input.move, still) : input.move;
    cam.steer(dt, shooting ? still : move);
    const jumping = !frozen && !shooting && !drawingView.active;

    // input.move is zeroed until the title screen is dismissed, so she just stands there.
    player.update(
      dt,
      move,
      presses.jump && jumping,
      input.jumpHeld && jumping,
      shooting ? photo.moveYaw : cam.stickYaw,
      session.world.bounds,
    );
    dev?.beforePhysics(dt, t);
    session.physics.step(dt);
    player.animate(dt, t);
    dev?.afterPhysics(dt, t);
    session.ctx.firstPerson = photo.active;
    session.update(dt, t);

    photo.update(dt);
    talkBox.update(dt);
    const free = started && !busy && !cutscene && !talkBox.active && !frozen && !photo.active && !drawingView.active;
    const it = free ? session.nearest() : null;
    const action = free ? session.action(it) : null;
    hud.setAction(action);
    if (presses.action && action) session.press(it);

    zones?.update(dt, player.pos);
    if (!started) cam.yaw += dt * 0.08; // gentle idle orbit behind the title screen
    if (frozen) dev!.camera(dt, t);
    else cam.update(dt, t, player.visualPos, player.vel, shooting ? still : input.look, castCam, seeCam);
    if (photo.active) photo.place(viewfinder.frameRect(canvas));
    viewfinder.setAvailable(photoAllowed());
    viewfinder.setActive(photo.active);
    viewfinder.setOpen(photo.ready, photo.view);
    // A few times a second, light up the wishes that would be in the picture (or Mama during the lesson).
    if (photo.ready && (wishCheckIn -= dt) <= 0) {
      wishCheckIn = 0.18;
      if (lesson) {
        const checking = lesson.step === "shoot" || lesson.step === "selfie";
        const inView = checking && lessonTargetInView();
        if (inView && !lesson.inView) sfx.tone(1046, 0.08, { vol: 0.035, type: "sine" });
        lesson.inView = inView;
        lesson.offViewT = checking && !inView ? lesson.offViewT + 0.18 : 0;
        viewfinder.setInView(inView ? new Set(["mama"]) : new Set());
        viewfinder.setFocusLocked(inView);
        viewfinder.setDragHint(checking && lesson.offViewT > 2.4);
      } else {
        const ids = new Set([
          ...wishesInView().keys(),
          ...questShotsInView().map((x) => x.beat),
          ...cityShots()
            .filter((x) => !x.got)
            .map((x) => x.beat),
        ]);
        viewfinder.setInView(ids);
        viewfinder.setFocusLocked(ids.size > 0);
        // A picture she's meant to be in: the selfie button says so.
        viewfinder.hintFlip(photo.view === "eye" && questShots().some((x) => x.thing.selfie));
      }
    }
    input.endFrame();
    fx.dust.update(dt);
    fx.sparkle.update(dt);
    fx.hearts.update(dt);

    renderer.info.reset();
    if (!dev?.render(look)) {
      // ResizeObserver keeps the renderer size current. Restore it after a split view
      // without asking the browser to lay out the HUD we just updated.
      renderer.getSize(canvasSize);
      const aspect = canvasSize.x / Math.max(1, canvasSize.y);
      if (Math.abs(camera.aspect - aspect) > 1e-4) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      // Under a ride there's nothing to see.
      if (!ride?.covers) styler.render(look, camera, session.player.visualPos);
    }
    // The quest marker, with the camera that drew the frame.
    marker.update(markerTarget(), camera, canvas, dt);
    // A photo is copied from the canvas right after the frame is drawn; what's in it is checked
    // with the camera that drew it.
    let caught: Caught[] = [];
    if (viewfinder.capturing) {
      if (lesson) {
        const hit = lessonTargetInView();
        lesson.pendingHit = hit;
        lesson.pendingView = photo.view;
        if (hit) caught = [{ id: "mama", key: LESSON_KEY, icon: lesson.opts.chipIcon, picture: lesson.chipPic }];
      } else {
        const w = wishWorld();
        const found = wishesInView();
        caught = SNAPS[w]
          .filter((s) => found.has(s.id))
          .map((s) => ({ id: s.id, key: snapKey(w, s.id), icon: s.icon, picture: album.picture(snapKey(w, s.id)) }));
        for (const s of caught) save.snaps.push(s.key);
        if (caught.length) {
          writeSave(save);
          hud.bumpGoals();
          if (goalsVisible() && !save.story.includes(NOTEBOOK_OPENED)) hud.setGoalsFresh(true);
          if (allWishes(w, save.snaps)) void celebrate(w, caught.length);
        }
        // A quest's photo gets a sticker too; its place ticks it off (`Story.onPhoto`).
        for (const x of questShotsInView())
          caught.push({ id: x.beat, key: x.beat, icon: x.thing.icon, picture: questPics.get(x.to) });
        // Her first photo of a city a quest wants one of: a sticker of who it's for.
        for (const x of cityShots())
          if (!x.got) caught.push({ id: x.beat, key: x.beat, icon: x.thing.icon, picture: questPics.get(x.to) });
        pendingShotView = photo.view;
        if (photoListeners.length) {
          const watch = new Set<string>();
          for (const l of photoListeners) for (const s of l.subjects) watch.add(s);
          pendingShotSubjects = new Set(
            inPicture(session.ctx.subjects, watch, camera, viewfinder.frameRect(canvas), session.physics).keys(),
          );
        } else {
          pendingShotSubjects = new Set();
        }
      }
    }
    viewfinder.afterRender(canvas, session.def.id, caught);
    if (passport) {
      passport.update(dt);
      passport.render();
    }
    if (ride) {
      ride.update(dt);
      ride.render();
    }

    frames++;
    fpsT += Math.min(rawDt, 0.25);
    if (fpsT > 0.5) {
      hud.debug(
        `${Math.round(frames / fpsT)} fps · ${renderer.info.render.calls} calls · ${Math.round(renderer.info.render.triangles / 1000)}k tris · ${qualityLabel(dynres.quality)}${dynres.pinned === null ? "" : " (held)"}`,
      );
      frames = 0;
      fpsT = 0;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  // Handy for debugging from the console and for automated checks.
  function debugHandles() {
    return {
      get player() {
        return session.player;
      },
      get session() {
        return session;
      },
      get ctx() {
        return session.ctx;
      },
      get world() {
        return session.def.id;
      },
      get look() {
        return look;
      },
      get cats() {
        return session.cats;
      },
      cam,
      get zones() {
        return zones;
      },
      photo,
      viewfinder,
      /** Photo wishes the camera sees right now, with scores, and the ones she has. */
      wishes: () => ({ inView: [...wishesInView()], got: save.snaps.slice() }),
      /** Notebook pictures of this world's wishes, as data URLs by id (`remake` draws them again). */
      wishPictures: (remake = false) => {
        if (remake) {
          makeWishPictures(true);
          showWishes();
        }
        const w = wishWorld();
        return Object.fromEntries(SNAPS[w].map((s) => [s.id, album.picture(snapKey(w, s.id))]));
      },
      notebook: () => openNotebook(),
      closeNotebook: () => notebook.close(),
      host,
      input,
      hud,
      renderer,
      dynres,
      travel: (id: string, entry?: string) => {
        const def = levelById(id);
        return def ? enter(def, entry ? { entry } : { arriving: true }) : Promise.reject(new Error(`no world ${id}`));
      },
      openTravel,
      wear,
      dressUp,
      previewPassport,
      progress: () => ({
        stamps: save.stamps.length,
        world: session.def.id,
        name: heroName(),
        story: save.story.slice(),
      }),
      story: () => host.story,
      /** Her quests: list, jump to a step, reset, and the marker's switch (`host.quests`). */
      quests: () => host.quests,
      /** Where the quest marker points now (null: hidden). */
      marker: () => {
        const m = markerTarget();
        return m && { x: m.pos.x, y: m.pos.y, z: m.pos.z, dist: m.dist };
      },
    };
  }
}

void main();
