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
- `src/game/`: the game. `context.ts` holds the shared `GameCtx`. Shared builders: `scenery.ts` (ground, `buildTerrain`, water, mountains, grass, bounds), `props.ts`, `travel.ts` (travel points and destination boards), `people.ts` (stationary shopkeepers, picture speech bubbles), `bakery.ts`. Japan-only builders: `japan.ts` (houses, block walls, pines, gutters, paddies) and `railway.ts`. Also `player.ts`, `avatar.ts`, `critters.ts`, `pickups.ts`, `items.ts`, `save.ts`, `session.ts`.
- `src/game/family/`: Papa, Mama and Omi. `types.ts` (`PersonLook`, `Outfit`), `specs.ts` (the three people and their outfits), `person.ts` (`buildPerson(look, outfit)`), `knobs.ts` (every adjustable look parameter, plus variations).
- `src/game/worlds/`: one folder per world (`japan`, `bangkok`, `vienna`, `kix`), each exporting `build(ctx): BuiltWorld`. `worlds/index.ts` is the registry (name, icon, default style, stamp, lazy loader); `worlds/types.ts` is the shared interface.
- `src/ui/hud.ts`: DOM overlay (buttons, counters, toasts, stamp, title screen).
- `src/style/`: the look. `types.ts` (the `Style` preset shape), `presets.ts`, `look.ts` (turns a style into material variants), `post.ts` (ink outlines and grading), `render.ts` (`StyleRenderer`), `active.ts` (which style the game uses).
- `src/lab/` + `lab.html`: the style lab.
- `src/family/` + `family.html`: the family workshop.

## Styles and the style lab

Builders keep creating plain `MeshStandardMaterial`s (through `mat()`). A `Look` swaps each mesh's material for its own variant at render time: toon or PBR shading, palette changes (saturation, lightness, hue, per-color overrides), procedural grain and splotches in world space (no UVs or textures), and rim light. Variants copy animated properties (emissive, opacity, color) from the original every frame, so game code can keep animating its own materials. Materials with custom `onBeforeCompile` must set `customProgramCacheKey`. Mark thin plants with `userData.foliage = true` so outlines can skip them.

`StyleRenderer` sets lights, sky and fog from the style. When the style needs post-processing (outlines or grading), it renders to an MSAA half-float target and runs one full-screen pass: outlines from depth and depth-derived normals, with wobble and distance fade, then grading, tone mapping and vignette or grain.

`/lab.html` shows the sandbox town in 1–6 views with different presets and one shared camera: Walk mode uses the game controls and follow camera (touch joystick and jump button on iPad), Orbit mode is a free orbit camera. Clicking a view edits its preset in the side panel (Tweakpane). Double-clicking a view fills the stage with it; the Grid button, Esc or another double-click goes back. Edits persist in localStorage. "Copy JSON" exports a preset to paste into `presets.ts`. "Play with this style" makes the game on the same device use it. `?style=<id>` in the game URL picks a preset directly.

Day and night: `style/cycle.ts` turns a preset into the same look at any hour (`styleAt(style, hour)`, `Look.setHour`). Each preset has `cycle.algorithm` (sine, relight, keyframes, colorScript, pages, dayForNight) , `cycle.hour` (the hour it depicts as authored) and `cycle.stretch`, which warps clock time into sun time (`sunTime`) so sunrise, sunset and golden hour last longer and midday and midnight pass faster. Cycles change light, sky, glow and grade only. Night adds moonlight from a full moon that crosses the sky (`moonPosition`), stars and a moon in the sky shader, and boosts the glow of materials marked with `glows(mat, k)` in `kit.ts` (lamps, lanterns, windows). The lab's clock slider (and ▶) sets the hour for every view; `?hour=<h>` does it in the game.

## Family and the family workshop

`buildPerson(look, outfit)` returns the same `Avatar` joints as Momo's `buildAvatar`, so `Player` can walk anyone around. `Avatar` carries `height`, `hipY`, `handY` and `headCenter`; `Player` sizes its capsule and stride from them, and `FollowCamera.setSubject(height)` raises and pulls back the camera for taller people. Momo is 1.1 m (the world is real scale: doors ~1.8 m, vending machines 1.85 m); Papa 1.85 m, Mama and Omi 1.7 m. Heads are the same chibi size as Momo's, so adults are about 3.3 heads tall.

Faces are geometry like everything else: the head is an ellipsoid plus a jaw ellipsoid, and features are flattened shapes placed on its surface (`HeadFrame.at(u, v)`, in head radii). Hair caps and stubble are soft shells of the head that sink under the skin where their mask fades out, so edges stay smooth instead of stair-stepping along triangles; longer cuts add a curtain that thins to nothing at its open front edges. Each limb is one tapered lathe from joint to wrist or ankle, with sleeves and trouser legs lathed over it; jackets and coats are lathes left open at the front (`gap(y)`). Hats are half spheres bigger than the flattened hair under them. Sizes come from unit primitives scaled per part so variations don't fill the geometry cache. Lathe profiles must run bottom to top, or the surface renders inside out.

`/family.html` has three modes. Faces: a grid of variations of one person; the first cell is the current look, the others nudge a few knobs from the enabled groups (face, hair, glasses and beard, body, colors). Clicking one makes it current (R = new variations, Z = undo). Lineup: everyone in front of the Konan vending machines, orbit camera. Walk: play as anyone; the others follow. The side panel edits every knob and the current outfit; edits persist in localStorage, and "Copy JSON" exports a person to paste into `specs.ts`. Reference photos dropped into the panel stay in that browser (never commit family photos).

## Worlds and travel

- A `WorldSession` (`session.ts`) owns one loaded world: its own scene root (`ctx.scene` is a `Group`, not the `Scene`), physics world, player, critters, pickups and per-frame updaters. `dispose()` frees all of it (GPU buffers via `disposeTree`, the Rapier world, updaters), so traveling doesn't leak. Things that outlive worlds (renderer, lights, HUD, input, audio, particles, the camera) live in `main.ts`. A world must not add window listeners or timers that outlive it; put per-frame work in `ctx.updaters`.
- `build(ctx)` returns `BuiltWorld`: `spawn`/`spawnYaw`, `arrival` (next to the travel point), `bounds`, `surfaceAt`, `gifts`, shared critter spawns (`cats`, `birds`, `butterflies`) and an optional `conveyor` (moving walkways). World-specific critters and vehicles are built by the world itself.
- Every world has a travel point (`travelPoint` / `travelBoard` in `travel.ts`) that opens the picker (`hud.pickWorld`). `?world=<id>` opens a world directly; the save remembers the current world.
- Gifts: floating ones have a `pos`; the rest are handed out by places or characters with `ctx.progress.giveGift(gift)`. Japan's gift ids stay `gift-0` … `gift-5` for old saves; other worlds prefix theirs (`bkk-`, `vie-`, `kix-`). Each world has one passport stamp (see the registry).
- Style: each world has a default preset (registry `style`). `?style=` overrides it everywhere; a style sent from the lab applies to Japan only (the lab shows the Japan sandbox).

## Held items

`items.ts`: she carries one `HeldItem` at a time (bread, squirt gun, snowball, …) in her right hand (`ctx.held()`, `ctx.hold(item)`); travel empties her hand. `ITEMS` gives each kind a button, a model and its own use. Interactables say what they do with each item in `onUse` and targets in `onHit`; both are mapped types over every item kind, so adding a kind is a compile error until every place handles it (`null` = nothing special). Shared critters are targets (cats shake off water, pigeons fly, and pigeons follow her while she carries bread).

## Conventions

- Units are meters; +Y is up. Models face +Z. The character is about 1.1 m tall.
- Static world geometry is merged per material by `bakeStatic()` after `buildWorld()`. Anything that moves must set `userData.dynamic = true` or be added after baking.
- Repeated props (trees, rocks, grass, flowers) use `Instancer` or `InstancedMesh`.
- UI text is short hiragana/katakana only. No sentences.
- Keep iPad performance in mind: check draw calls and triangle counts with `?debug`. Use `geo.box` instead of `geo.rbox` for thin trim and anything repeated hundreds of times (a rounded box is ~300 triangles).

## Player controller

`player.ts` uses a floating capsule, not Rapier's autostep. The capsule hovers `STEP` (0.4 m) above her feet, and downward rays at 5 points find the ground, so curbs, stairs, slopes and paddy ridges are walked over without jumping. The KCC only slides the capsule along walls. Velocity is replaced by the actual movement only when something blocked her, so she never speeds up or slows down on seams. Her visual height is eased so steps don't jerk. `update()` ignores frames with `dt <= 0`; `main.ts` clamps dt to [0, 1/30] because `THREE.Timer` can report a negative first delta, and one NaN frame used to hide her whole upper body for good.

## Commands

Run from the repo root; they delegate to the game workspace.

- `npm run dev`: dev server on the LAN (open `http://<mac-ip>:5173` on the iPad, same Wi-Fi).
- `npm run typecheck` (every workspace), `npm run build` (output in `apps/game/dist`).
- `?debug` in the URL shows fps, draw calls and triangles. `?reset` clears saved progress (localStorage key `momo.save.v1`). `window.__game` exposes the player, camera and so on for console poking and automated checks.

## Verifying changes

Run the game in a headless browser (Playwright) and look at screenshots. Headless Chromium renders at only about 8–30 fps, which makes time-based input scripts unreliable. Chromium with `--use-angle=metal --enable-gpu --ignore-gpu-blocklist` uses the real GPU and runs at full frame rate. Teleport with `__game.player.teleport(x, y, z)` instead of walking long distances. WebKit with the iPad device preset is the closest match to the real target.
