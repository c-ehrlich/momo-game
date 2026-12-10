import "./style.css";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { createRenderer } from "./engine/renderer";
import { DynamicResolution, qualityLabel } from "./engine/dynres";
import { Input } from "./engine/input";
import { FollowCamera } from "./engine/camera";
import { CameraZones } from "./engine/cameraZones";
import { Sfx } from "./engine/audio";
import { Particles, heartGeometry } from "./engine/particles";
import { Hud } from "./ui/hud";
import type { DoorTarget, GiftInfo, Trip } from "./game/context";
import { DEFAULT_AVATAR } from "./game/avatar";
import { MOMO_OUTFITS, momoOutfit, outfitName } from "./game/outfits";
import { outfitCard, snapshot } from "./ui/snapshot";
import { wishPicture, WishAlbum } from "./ui/wishPictures";
import { Notebook, type NotePage } from "./ui/notebook";
import { loadSave, writeSave, maybeReset, activeSlot, useSlot, peekSlots, clearSave } from "./game/save";
import { setHeroName } from "./game/hero";
import { WorldSession, type SessionStart } from "./game/session";
import type { Direction } from "./game/player";
import {
  WORLDS,
  PLACES,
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
import { Viewfinder, type Caught } from "./ui/viewfinder";
import { photos } from "./game/photoStore";
import { SNAPS, snapKey, inPicture, type SnapDef } from "./game/snaps";
import { DrawingPaper, readDrawingSave, type DrawingDeskPort } from "./game/drawing";
import { DrawingDeskView } from "./ui/drawingDesk";
import type { AirportId, CityId, WorldId } from "./game/worlds/types";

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
  const stampTotal = WORLDS.length;
  const progress = {
    hasGift: (id: string) => save.gifts.includes(id),
    addGift: (g: GiftInfo) => {
      if (!save.gifts.includes(g.id)) save.gifts.push(g.id);
      writeSave(save);
      hud.bumpGoals();
      hud.toast(t("ui.giftGet"), t(g.name));
    },
    hasStamp: (id: string) => save.stamps.includes(id),
    stamp: (id: string) => {
      if (save.stamps.includes(id)) return false;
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
      const s = WORLDS.find((w) => w.stamp.id === id)?.stamp;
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
    input.enabled = started && !busy;
  };
  /** Dev: play the passport with the next stamp she doesn't have (or her last one again), without saving it. */
  const previewPassport = () => {
    const next = WORLDS.find((w) => !save.stamps.includes(w.stamp.id));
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
          input.enabled = started && !busy;
          interaction.closed(hung);
        },
      });
    },
  };

  // --- The camera mode: 📷 in the top-right corner, first person or selfie, and photos ---
  const photo = new PhotoMode(camera, cam, scene, sfx);
  const shoot = () => photo.shoot();
  const viewfinder = new Viewfinder(hudRoot, sfx, {
    toggle: () => {
      if (photo.active) photo.close();
      else if (photoAllowed()) photo.open(session.player);
    },
    shoot,
    flip: () => photo.flip(),
    sticker: (key) => {
      const dot = key.indexOf(".");
      const list: readonly SnapDef[] | undefined = SNAPS[key.slice(0, dot) as WorldId];
      const def = list?.find((s) => s.id === key.slice(dot + 1));
      return def && { icon: def.icon, picture: album.picture(key) };
    },
  });
  photo.onShot = () => viewfinder.shot();
  viewfinder.load(loadedSlot);

  // --- Photo wishes: a few things in each world she wants a picture of (`game/snaps.ts`) ---
  const wishWorld = () => worldOf(session.def).id;
  /** This world's wishes she has no photo of yet. */
  const wanted = () => {
    const w = wishWorld();
    return new Set(SNAPS[w].filter((s) => !save.snaps.includes(snapKey(w, s.id))).map((s) => s.id));
  };
  /** Pictures of the wishes, gifts of the levels she has been to, and what the notebook has shown. */
  const album = new WishAlbum();
  const notebook = new Notebook(hudRoot, sfx);
  /**
   * Make the pictures of this level's wishes the album doesn't have yet, from the models themselves
   * (right after a level loads), and remember its gifts for the notebook. `force` remakes them all.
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
    const gifts = session.world.gifts;
    if (gifts.length && !isKit(session.def))
      album.setGifts(
        session.def.id,
        gifts.map((g) => ({ id: g.id, box: g.box, ribbon: g.ribbon })),
      );
  };
  /** This world's wishes in the strip by the notebook and along the top of the viewfinder. */
  const showWishes = () => {
    const w = wishWorld();
    const list = SNAPS[w].map((s) => {
      const key = snapKey(w, s.id);
      return { id: s.id, icon: s.icon, name: t(s.name), picture: album.picture(key), got: save.snaps.includes(key) };
    });
    viewfinder.setWishes(list);
    const wd = worldById(w)!;
    hud.setGoals(wd.icon, wd.color, list);
  };
  /** A page for every world she has been to (and the one she's in). */
  const notebookPages = (): NotePage[] => {
    const here = wishWorld();
    return WORLDS.filter((w) => w.id === here || album.visited(w.id) || save.stamps.includes(w.stamp.id)).map((w) => {
      const levels = [w.id, ...PLACES.filter((p) => p.world === w.id).map((p) => p.id)];
      const known = levels.some((l) => album.gifts(l));
      const gifts = levels.flatMap((l) => album.gifts(l) ?? []);
      return {
        id: w.id,
        name: t(w.name),
        icon: w.icon,
        color: w.color,
        wishes: SNAPS[w.id].map((s) => {
          const key = snapKey(w.id, s.id);
          const got = save.snaps.includes(key);
          return {
            key,
            name: t(s.name),
            icon: s.icon,
            picture: album.picture(key),
            got,
            fresh: got && !album.seen(key),
          };
        }),
        gifts: known ? gifts.map((g) => ({ box: g.box, ribbon: g.ribbon, got: save.gifts.includes(g.id) })) : null,
        stamp: { title: t(w.stamp.title), got: save.stamps.includes(w.stamp.id) },
      };
    });
  };
  /** Her notebook, open on this world's page. Tapping the stamp in it opens the passport. */
  const openNotebook = async () => {
    if (!started || busy || notebook.active || photo.active || passport || drawingView.active) return;
    const pages = notebookPages();
    const here = Math.max(
      0,
      pages.findIndex((p) => p.id === wishWorld()),
    );
    hud.clearGoalsDot();
    input.enabled = false;
    const closed = notebook.open(pages, here);
    album.markSeen(pages.flatMap((p) => p.wishes.filter((x) => x.got).map((x) => x.key)));
    const r = await closed;
    input.enabled = started && !busy;
    if (r === "stamp") void showPassport(save.stamps.slice(), null);
  };
  /** What the camera sees right now (the frame as the photo would keep it). */
  const wishesInView = () =>
    inPicture(session.ctx.subjects, wanted(), camera, viewfinder.frameRect(canvas), session.physics);
  let wishCheckIn = 0;
  /** Not on the title screen, while traveling, during the passport or while the dev panel drives the camera. */
  const photoAllowed = () =>
    started &&
    !busy &&
    !passport &&
    !notebook.active &&
    !drawingView.active &&
    !session.player.directed &&
    !(host.dev?.ownsCamera ?? false);
  let look: Look;
  let session: WorldSession;
  let zones: CameraZones | null = null;
  let busy = false;
  /** The title screen has been dismissed. */
  let started = false;
  /** How the current level was entered (the title screen rebuilds it the same way for a new language). */
  let lastStart: SessionStart = {};

  /** Build a level, put her in it and point the camera. Disposes the previous level first. */
  const enter = async (def: LevelDef, start: SessionStart = {}) => {
    lastStart = start;
    drawingView.close();
    const mod = await def.load();
    photo.abort();
    zones?.dispose();
    zones = null;
    session?.dispose();
    look?.dispose();
    look = new Look(loadActiveStyle(def.id, def.style));
    // A boarding pass is good for one airport visit.
    hud.setPass(null);
    if (hour !== null) look.setHour(hour);
    session = new WorldSession(
      def,
      mod,
      {
        scene,
        fx,
        sfx,
        hud,
        drawingDesk,
        avatar: DEFAULT_AVATAR,
        outfit: momoOutfit(save.outfit),
        dressUp,
        progress,
        travel: openTravel,
        goTo,
        camera,
        stageCamera: (o) => cam.stage(o),
        snapshot: (s, c, w, h) => snapshot(renderer, s, c, w, h),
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
    showWishes();
    host.dev?.entered();
  };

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
    activeStyle: () => loadActiveStyle(session.def.id, session.def.style),
    travel: async (id: string) => {
      const def = levelById(id);
      if (!def) throw new Error(`no world ${id}`);
      if (busy) return;
      busy = true;
      await enter(def, { arriving: true });
      busy = false;
    },
    resetProgress: async () => {
      save.gifts = [];
      save.stamps = [];
      save.snaps = [];
      await photos.clearSlot(loadedSlot).catch(() => {});
      viewfinder.load(loadedSlot);
      album.resetSeen();
      drawingView.close();
      paper.reset();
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
      input.enabled = started;
      busy = false;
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
  const makeTrain = async (city: CityId, toAirport: boolean): Promise<Ride> => {
    const c = cityById(city);
    const code = `✈ ${c.airport.toUpperCase()}`;
    const home = `${c.icon} ${t(c.name)}`;
    const { TrainShow } = await import("./ui/train/show");
    return new TrainShow({
      renderer,
      sfx,
      hudRoot,
      outfit: session.outfit,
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
    const start: SessionStart = isAirport(def.id)
      ? { entry: trip.by === "plane" ? "gate" : "station" }
      : { arriving: true };
    const toAirport = isAirport(def.id);
    const defId = def.id;
    const city = isAirport(defId) ? airportById(defId).city : (defId as CityId);
    const fromId = from.id;
    const show =
      trip.by === "plane" && isAirport(fromId) ? await makeFlight(fromId, city) : await makeTrain(city, toAirport);
    await playRide(show, () => enter(def, start));
    sfx.chime();
    hud.toast(def.icon, t(def.name));
    input.enabled = started;
    busy = false;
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
    input.enabled = started;
    busy = false;
  };

  // A new language: rebuild the level around her, so its labels and signs are built in it.
  onLocaleChange(async () => {
    while (busy) await new Promise((r) => setTimeout(r, 100));
    busy = true;
    const p = session.player;
    const yaw = p.yaw;
    const camYaw = cam.yaw;
    if (!started) {
      // Behind the title screen: the same level the same way (still asleep at home), same camera turn.
      await enter(session.def, lastStart);
    } else {
      await enter(session.def, { at: { pos: p.pos.clone(), yaw: camYaw }, held: session.held });
      session.player.yaw = yaw;
    }
    cam.yaw = camYaw;
    cam.snap(session.player.visualPos);
    busy = false;
  });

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
    input.enabled = started;
    busy = false;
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
        gifts: d.gifts.length,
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
      if (!busy) input.enabled = true;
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
    input.enabled = true;
    await hud.curtain(false);
  });

  const timer = new THREE.Timer();
  const still = new THREE.Vector2();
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
      photo.steer(dt, input.look, input.move);
      if (presses.jump || presses.action) shoot();
    }
    const move = frozen ? still : shooting ? photo.move(input.move, still) : input.move;
    const jumping = !frozen && !shooting && !drawingView.active;

    // input.move is zeroed until the title screen is dismissed, so she just stands there.
    player.update(
      dt,
      move,
      presses.jump && jumping,
      input.jumpHeld && jumping,
      shooting ? photo.moveYaw : cam.yaw,
      session.world.bounds,
    );
    dev?.beforePhysics(dt, t);
    session.physics.step(dt);
    player.animate(dt, t);
    dev?.afterPhysics(dt, t);
    session.update(dt, t);

    photo.update(dt);
    const free = started && !busy && !frozen && !photo.active && !drawingView.active;
    const it = free ? session.nearest() : null;
    const action = free ? session.action(it) : null;
    hud.setAction(action);
    if (presses.action && action) session.press(it);

    zones?.update(dt, player.pos);
    if (!started) cam.yaw += dt * 0.08; // gentle idle orbit behind the title screen
    if (frozen) dev!.camera(dt, t);
    else cam.update(dt, t, player.visualPos, player.vel, shooting ? still : input.look, castCam);
    photo.place(photo.active ? viewfinder.frameCenter(canvas) : 0);
    viewfinder.setAvailable(photoAllowed());
    viewfinder.setActive(photo.active);
    viewfinder.setOpen(photo.ready, photo.view);
    // A few times a second, light up the wishes that would be in the picture.
    if (photo.ready && (wishCheckIn -= dt) <= 0) {
      wishCheckIn = 0.2;
      viewfinder.setInView(new Set(wishesInView().keys()));
    }
    input.endFrame();
    fx.dust.update(dt);
    fx.sparkle.update(dt);
    fx.hearts.update(dt);

    renderer.info.reset();
    if (!dev?.render(look)) {
      // Split views change the aspect; put it back for the whole canvas.
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      if (Math.abs(camera.aspect - aspect) > 1e-4) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      // Under a ride there's nothing to see.
      if (!ride?.covers) styler.render(look, camera, session.player.visualPos);
    }
    // A photo is copied from the canvas right after the frame is drawn; what's in it is checked
    // with the camera that drew it.
    let caught: Caught[] = [];
    if (viewfinder.capturing) {
      const w = wishWorld();
      const found = wishesInView();
      caught = SNAPS[w]
        .filter((s) => found.has(s.id))
        .map((s) => ({ id: s.id, key: snapKey(w, s.id), icon: s.icon, picture: album.picture(snapKey(w, s.id)) }));
      for (const s of caught) {
        save.snaps.push(s.key);
        hud.wishGot(s.id);
      }
      if (caught.length) {
        writeSave(save);
        hud.bumpGoals();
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
      get pickups() {
        return session.pickups;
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
      progress: () => ({ gifts: save.gifts.length, stamps: save.stamps.length, world: session.def.id }),
    };
  }
}

void main();
