# momo-game

Cozy 3D exploration game for iPad and web. Read `DESIGN.md` first: it covers the audience (a 7-year-old), the goals and the style rules.

## Stack

- Vite + TypeScript, Three.js for rendering, Rapier (`@dimforge/rapier3d-compat`) for physics.
- No engine or editor: everything, including models, is built in code from primitives (`apps/game/src/engine/kit.ts`). Keep it that way unless real assets (.glb) are clearly better for something.
- All sounds are synthesized in `apps/game/src/engine/audio.ts`. There are no audio files yet.

## Layout

This is an npm workspaces monorepo. Workspaces are `apps/*` (things that ship), `tools/*` (offline tools such as map data pipelines) and `packages/*` (shared code, when there is some). Shared compiler settings live in `tsconfig.base.json`, which each workspace's `tsconfig.json` extends. Install from the root (`npm install`); add a dependency to one workspace with `npm install <pkg> -w <workspace>`.

The game is `apps/game` (`@momo/game`). Paths below are relative to `apps/game/`.

- `src/engine/`: reusable pieces (renderer, input, follow camera, physics wrapper, particles, model kit, static batching).
- `src/game/`: the game. `context.ts` holds the shared `GameCtx`. Shared builders: `scenery.ts` (ground, `buildTerrain`, water, mountains, grass, bounds), `props.ts`, `travel.ts` (travel points and destination boards), `people.ts` (stationary shopkeepers, picture speech bubbles), `bakery.ts`, `doors.ts` (doorways into other levels), `cutaway.ts` (dollhouse walls for interiors). Japan-only builders: `japan.ts` (houses, block walls, pines, gutters, paddies) and `railway.ts`. Also `player.ts`, `avatar.ts`, `outfits.ts` and `clothes.ts` (what Momo wears, see Outfits), `critters.ts`, `pickups.ts`, `items.ts`, `scent.ts`, `save.ts`, `session.ts`.
- `src/game/family/`: Papa, Mama and Omi. `types.ts` (`PersonLook`, `Outfit`), `specs.ts` (the three people and their outfits), `person.ts` (`buildPerson(look, outfit)`), `knobs.ts` (every adjustable look parameter, plus variations).
- `src/game/worlds/`: one folder per level, each exporting `build(ctx): BuiltWorld`. Worlds (`japan`, `bangkok`, `vienna`, `kix`) are islands in the travel picker; places (`home`: Momo's house in Konan) are entered through doors. `worlds/index.ts` is the registry (`WORLDS`, `PLACES`, `LEVELS`: name, icon, default style, stamp or parent world, lazy loader); `worlds/types.ts` is the shared interface.
- `src/ui/hud.ts`: DOM overlay (buttons, counters, toasts, travel picker, title screen).
- `src/ui/passport/`: the stamp moment, a 3D passport drawn over the game by the game's renderer (`main.ts` calls `update`/`render` after its frame). `show.ts` (timeline: fly in, open on her ID page, turn past old stamps, rubber stamp slams the new one onto the next free page, confetti, fly into the counter), `book.ts` (cover on a hinge, sheets that bend as they turn), `pages.ts` (paper drawn on canvas, the ID photo rendered from her avatar), `stamps.ts` (each stamp's art, by stamp id; unknown ids get a plain round stamp). One page per stamp, in the order she got them. Dev panel: World → ▶ Stamp plays it without saving.
- `src/style/`: the look. `types.ts` (the `Style` preset shape), `presets.ts`, `library.ts` (code presets plus this browser's edits and custom presets, and which preset each world uses), `look.ts` (turns a style into material variants), `post.ts` (ink outlines and grading), `render.ts` (`StyleRenderer`), `active.ts` (which style the game uses).
- `src/dev/`: the dev panel, inside the game (see below).

## Dev panel

The tiny 🛠 button in the game's top-right corner opens the dev panel (`src/dev/`). It's visible in every build for now; hide it before the first real release. The panel docks on the right and the game view shrinks next to it (the renderer follows the canvas size, not the window). Everything happens in the running game: `main.ts` lends it a `DevHost` (`dev/host.ts`: current session, look, camera, travel…) and calls its `DevHooks` every frame (before and after physics, camera, render, world entered). `dev/button.ts` is the only part in the main bundle; `dev/panel.ts` and Tweakpane load on the first tap. `?dev` (or `?dev=look`, `?dev=people`) opens it at start, and it reopens after a reload if it was open. Closing it keeps its effects until reload.

- World (`dev/world.ts`): travel anywhere at once, spots (start, arrival, hand-picked views, and spots you save per world), follow or orbit camera, reset gifts and stamps.
- Look (`dev/look.ts`, editor in `dev/stylePane.ts`): the preset for this world (or every world), time of day with ▶, compare presets side by side (the game view splits into 2 or 4), and the style editor on the live game.
- People (`dev/people.ts`, `dev/faces.ts`): play as Papa, Mama or Omi; put Momo in any of her outfits; family off, following or staying; line everyone up; edit every knob and outfit live; reference photos; face variations as split close-ups or a line-up in front of her.

Panel settings, saved spots and edits are in localStorage (`momo.dev.*`, plus the older `momo.lab.styles.v1` and `momo.family.*` keys, so edits from the old pages carried over). `window.__dev` and `window.__people` expose the panel for scripts.

## Styles

Builders keep creating plain `MeshStandardMaterial`s (through `mat()`). A `Look` swaps each mesh's material for its own variant at render time: toon or PBR shading, palette changes (saturation, lightness, hue, per-color overrides), procedural grain and splotches in world space (no UVs or textures), and rim light. Variants copy animated properties (emissive, opacity, color) from the original every frame, so game code can keep animating its own materials. Materials with custom `onBeforeCompile` must set `customProgramCacheKey`. Mark thin plants with `userData.foliage = true` so outlines can skip them.

`StyleRenderer` sets lights, sky and fog from the style. When the style needs post-processing (outlines or grading), it renders to an MSAA half-float target and runs one full-screen pass: outlines from depth and depth-derived normals, with wobble and distance fade, then grading, tone mapping and vignette or grain.

The dev panel's Look tab edits the current world's style in place. Edits persist in this browser (`style/library.ts`) and the game uses the edited versions; "Copy JSON" exports a preset to paste into `presets.ts`. `?style=<id>` in the URL picks a preset everywhere.

Day and night: `style/cycle.ts` turns a preset into the same look at any hour (`styleAt(style, hour)`, `Look.setHour`). Each preset has `cycle.algorithm` (sine, relight, keyframes, colorScript, pages, dayForNight) , `cycle.hour` (the hour it depicts as authored) and `cycle.stretch`, which warps clock time into sun time (`sunTime`) so sunrise, sunset and golden hour last longer and midday and midnight pass faster. Cycles change light, sky, glow and grade only. Night adds moonlight from a full moon that crosses the sky (`moonPosition`), stars and a moon in the sky shader, and boosts the glow of materials marked with `glows(mat, k)` in `kit.ts` (lamps, lanterns, windows). The Look tab's clock (and ▶) sets the hour; `?hour=<h>` does it from the URL.

## Family

`buildPerson(look, outfit)` returns the same `Avatar` joints as Momo's `buildAvatar`, so `Player` can walk anyone around. `Avatar` carries `height`, `hipY`, `handY` and `headCenter`; `Player` sizes its capsule and stride from them, and `FollowCamera.setSubject(height)` raises and pulls back the camera for taller people. Momo is 1.1 m (the world is real scale: doors ~1.8 m, vending machines 1.85 m); Papa 1.85 m, Mama and Omi 1.7 m. Heads are the same chibi size as Momo's, so adults are about 3.3 heads tall.

Faces are geometry like everything else: the head is an ellipsoid plus a jaw ellipsoid, and features are flattened shapes placed on its surface (`HeadFrame.at(u, v)`, in head radii). Hair caps and stubble are soft shells of the head that sink under the skin where their mask fades out, so edges stay smooth instead of stair-stepping along triangles; longer cuts add a curtain that thins to nothing at its open front edges. Each limb is one tapered lathe from joint to wrist or ankle, with sleeves and trouser legs lathed over it; jackets and coats are lathes left open at the front (`gap(y)`). Hats are half spheres bigger than the flattened hair under them. Sizes come from unit primitives scaled per part so variations don't fill the geometry cache. Lathe profiles must run bottom to top, or the surface renders inside out.

The family isn't in the game yet; the dev panel's People tab brings them in. Faces: variations of one person, where the first is the current look and the others nudge a few knobs from the enabled groups (face, hair, glasses and beard, body, colors). Split view shows them as close-ups (all standing on one spot in front of her, rendered one per view); Line up stands them in an arc facing her. Tap one to make it current (R = new variations, Z = undo). Edits persist in localStorage, and "Copy JSON" exports a person to paste into `specs.ts`. Reference photos dropped into the panel stay in that browser (never commit family photos).

## Outfits

Momo changes clothes at the closet (oshiire) in her bedroom. What she wears is an `Outfit`, the same type her family's outfits use (`family/types.ts`); hers are `MOMO_OUTFITS` in `outfits.ts`, and the first one is what a new game starts in. `buildAvatar(config, outfit)` dresses her with `clothes.ts`, which draws each piece chunky for her small body: the torso is a cone from the neck (long and flared for dresses and the yukata, short over shorts or trousers), coats are a bigger cone over it, plus sleeves, trouser legs, shoes, hats, scarf and her randoseru. `buildPerson` draws the same pieces on grown-ups; each builder skips what it doesn't know (`randoseru` and `schoolHat` are hers only).

- The closet's press calls `ctx.dressUp(yaw)` (`main.ts`): the camera eases round to her front (`FollowCamera.stage`) and `hud.pickOutfit` slides up a tray with one card per outfit, a picture of her rendered by `ui/snapshot.ts`. Each tap is on her at once (`WorldSession.wear` → `Player.wear` swaps her model where she stands, keeping what she holds and whether her shoes are off, and she twirls); ✓ closes it. Outfit names follow the UI text rule: short kana.
- `ctx.outfit()` is the id she wears. The closet hangs every outfit on its rails (`hangingClothes`: one vertex-colored mesh each) and leaves the hanger of the one she wears bare; the genkan colors her shoes on the step stone to match and takes her school hat off its peg when it's on her head.
- The save keeps the id (`SaveData.outfit`), `main.ts` passes the outfit into every `WorldSession`, and the passport's ID photo is taken in what she wears. Outfit ids must stay; an unknown or missing id falls back to the first outfit.
- Adding an outfit: one entry in `MOMO_OUTFITS`. The picker, the closet rails (two rows of four: more needs another rail) and the dev panel pick it up.

## Worlds and travel

- A `WorldSession` (`session.ts`) owns one loaded world: its own scene root (`ctx.scene` is a `Group`, not the `Scene`), physics world, player, critters, pickups and per-frame updaters. `dispose()` frees all of it (GPU buffers via `disposeTree`, the Rapier world, updaters), so traveling doesn't leak. Things that outlive worlds (renderer, lights, HUD, input, audio, particles, the camera) live in `main.ts`. A world must not add window listeners or timers that outlive it; put per-frame work in `ctx.updaters`.
- `build(ctx)` returns `BuiltWorld`: `spawn`/`spawnYaw`, `arrival` (next to the travel point), `entries` (named spots where doors lead), `bounds`, `surfaceAt`, `gifts`, shared critter spawns (`cats`, `birds`, `butterflies`), an optional `conveyor` (moving walkways) and an optional `camera` framing (`FollowCamera.frame`: distance, pitch, whether walls push it in). World-specific critters and vehicles are built by the world itself.
- Every world has a travel point (`travelPoint` / `travelBoard` in `travel.ts`) that opens the picker (`hud.pickWorld`). `?world=<id>` opens a level directly (`?world=home` too); the save remembers the current level. A new game starts in `home` (`DEFAULT_LEVEL`): `BuiltWorld.wake` has her asleep on her futon behind the title screen, and a moment after the game starts she gets up (☀️ おはよう). The same happens whenever a session starts at home's spawn.
- Doors: `doorway(ctx, at, to, entry, { icon, label })` (`doors.ts`) adds an action button that calls `ctx.goTo`, which loads level `to` behind a quick curtain and puts her at its `entries[entry]` (or just moves her, when `to` is the current level). She keeps what she holds, and the label shows as a toast on the other side. Konan's door at her house (the one on the bakery's street) leads to `home`'s `front`; the house's front door and garden gate lead back to Konan's `home` entry.
- Interiors have no ceilings. The camera looks down from higher up and doesn't collide (`camera: { collide: false }`); instead each wall is a `Cutaway` piece that fades away while it hides her from the camera (`ctx.camPos`). Walls never move or change shape: a low base stays so rooms keep their outline, and an invisible proxy keeps casting the wall's shadow so the light in a room doesn't change. Things hung on a wall must fade with it: in the house, build them in world coordinates and `shell.mount(obj)` them onto the nearest wall. Places have no gifts or stamps; the gift counter hides when a level has none.
- Gifts: floating ones have a `pos`; the rest are handed out by places or characters with `ctx.progress.giveGift(gift)`. Japan's gift ids stay `gift-0` … `gift-5` for old saves; other worlds prefix theirs (`bkk-`, `vie-`, `kix-`). Each world has one passport stamp (see the registry).
- Style: each world has a default preset (registry `style`). The dev panel can pick another per world or for every world; `?style=` overrides both.

## Held items

`items.ts`: she carries one `HeldItem` at a time (bread, squirt gun, snowball, …) in her right hand (`ctx.held()`, `ctx.hold(item)`); travel empties her hand. `ITEMS` gives each kind a button, a model and its own use. Interactables say what they do with each item in `onUse` and targets in `onHit`; both are mapped types over every item kind, so adding a kind is a compile error until every place handles it (`null` = nothing special). Shared critters are targets (cats shake off water, pigeons fly, and pigeons follow her while she carries bread). Food has an `aroma` (two colors): while she carries it, a faint scent trail of two twisting ribbons rises from her hand and trails behind her when she walks (`scent.ts`, owned by the `WorldSession`). Keep it subtle.

## Conventions

- Units are meters; +Y is up. Models face +Z. The character is about 1.1 m tall.
- Static world geometry is merged per material by `bakeStatic()` after `buildWorld()`. Anything that moves must set `userData.dynamic = true` or be added after baking.
- Repeated props (trees, rocks, grass, flowers) use `Instancer` or `InstancedMesh`.
- UI text is short hiragana/katakana only. No sentences.
- Keep iPad performance in mind: check draw calls and triangle counts with `?debug`. Use `geo.box` instead of `geo.rbox` for thin trim and anything repeated hundreds of times (a rounded box is ~300 triangles).

## Player controller

`player.ts` uses a floating capsule, not Rapier's autostep. The capsule hovers `STEP` (0.4 m) above her feet, and downward rays at 5 points find the ground, so curbs, stairs, slopes and paddy ridges are walked over without jumping. The KCC only slides the capsule along walls. Velocity is replaced by the actual movement only when something blocked her, so she never speeds up or slows down on seams. Her visual height is eased so steps don't jerk. `update()` ignores frames with `dt <= 0`; `main.ts` clamps dt to [0, 1/30] because `THREE.Timer` can report a negative first delta, and one NaN frame used to hide her whole upper body for good. `sit(seat, yaw, pose)` sits her (or lays her down with `"lie"`) visually at `seat` while her body stays put; any stick push stands her up. `setFeet("shoes" | "socks" | "sandals")` swaps her shoe material: the house takes her shoes off on the raised floor (soles, straps and boot legs, `Avatar.shoes.extras`, come off with them). `wear(avatar)` swaps her model for the same person in other clothes.

## Commands

Run from the repo root; they delegate to the game workspace.

- `npm run dev`: dev server on the LAN (open `http://<mac-ip>:5173` on the iPad, same Wi-Fi).
- `npm run typecheck` (every workspace), `npm run build` (output in `apps/game/dist`).
- `?debug` in the URL shows fps, draw calls and triangles (so does the dev panel's header). `?reset` clears saved progress (localStorage key `momo.save.v1`). `window.__game` exposes the player, camera and so on for console poking and automated checks.

## Verifying changes

Run the game in a headless browser (Playwright) and look at screenshots. Headless Chromium renders at only about 8–30 fps, which makes time-based input scripts unreliable. Chromium with `--use-angle=metal --enable-gpu --ignore-gpu-blocklist` uses the real GPU and runs at full frame rate. Teleport with `__game.player.teleport(x, y, z)` instead of walking long distances. WebKit with the iPad device preset is the closest match to the real target.
