# Momo performance

## Changes in the game

These results compare a production build of `ddf3fba` with the optimized game on the same Ryzen 7 8745H and Radeon 780M. The baseline has the same file tree as [63c7cb4](https://github.com/c-ehrlich/momo-game/commit/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb) on `main`. The game keeps the existing resolution ladder, samples, lighting, shadows, ink and animation. The CPU tests simulate a slower main thread with 4× Chrome throttling. They cannot predict an iPad frame rate.

**Home is the most urgent remaining CPU problem.** It accounted for 40 of the 71 late intervals in the optimized run. Its average tick took 19.36 ms against a budget of 16.67 ms at 60 Hz. Of that, 7.79 ms went to the renderer outside of shadows, scene matrices and material updates, and another 3.87 ms to shadow submission. Saving 2.69 ms would bring the mean to budget. That requires about 23% less time across those two areas, and more to cover slow frames. Start with a capture of Home on the slowest device. Separate driver waits from issuing draws, then test grouping only the most expensive repeated parts. Physics took 0.72 ms in Home. Even removing it entirely would leave that scene over budget.

**On a pixel-limited device, the largest opportunity is still shading the world.** [The noise tables](../apps/game/src/style/noise.ts) reuse the original corner hashes. The sky shades uncovered pixels after opaque scenery. A [single early depth draw](../apps/game/src/engine/occlusion.ts) uses the largest triangles from immovable scenery on recognized desktop GPU families. These changes save work while keeping the full color pass, moving foliage, sky, shadows and outlines.

### Production build comparisons

| Workload                              |         Original |        Optimized | What changed                                 |
| ------------------------------------- | ---------------: | ---------------: | -------------------------------------------- |
| CPU tick at 4× slowdown, median / p95 | 17.52 / 24.25 ms | 15.19 / 22.59 ms | Includes time waiting on the graphics driver |
| Late intervals at 4× slowdown         |        155 / 900 |         71 / 900 | 51.2 → 55.6 callbacks/s                      |
| GPU at 2048×1536, median / p95        | 10.10 / 11.27 ms |   6.81 / 8.15 ms | Both runs held 60 callbacks/s                |
| GPU at 3840×2160, median / p95        | 15.76 / 19.53 ms | 12.88 / 15.46 ms | Japan, Vienna and Bangkok                    |
| Late intervals at 3840×2160           |         87 / 480 |         14 / 480 | 50.3 → 58.2 callbacks/s                      |

| Level   | Late intervals out of 180, 4× CPU slowdown | Median GPU ms at 2048×1536 | Median GPU ms at 3840×2160 |
| ------- | -----------------------------------------: | -------------------------: | -------------------------: |
| Home    |                                    58 → 40 |               10.66 → 7.44 |                          — |
| Vienna  |                                    34 → 15 |               10.42 → 7.80 |              17.59 → 14.28 |
| Japan   |                                    34 → 13 |               10.03 → 6.92 |              16.00 → 13.01 |
| Bangkok |                                     12 → 2 |                9.87 → 6.20 |              15.05 → 10.79 |
| Kansai  |                                     17 → 1 |                8.13 → 5.63 |                          — |

Each arm used two full camera turns per level, with fresh pages in alternating order, 30 startup ticks and 12 warm-ups. Each turn used 90 measured ticks for CPU, 85 for GPU or 80 for 4K. Quality was pinned to Q0 with 4× MSAA, and late means an animation callback interval over 24 ms. GPU queries, CPU instrumentation and pixel comparisons ran separately. The unthrottled timing runs used the real GPU. The [methodology](#how-the-numbers-were-obtained) below covers simulation, seeds, browser and timer queries.

### Applying Amdahl’s law

For a stage that accounts for fraction `f` of total time, making that stage `k` times faster gives a total speedup of `1 / (1 - f + f / k)` if the rest stays unchanged. Use **shares of summed time** within a run. Stage medians can occur on different frames, so adding them can give the wrong answer. CPU and GPU work overlap, so calculate their limits separately. The final column halves one stage at a time in the **optimized** build.

| CPU work at 4× slowdown                                                            | Original mean ms | Optimized mean ms | Share before → after | Potential CPU speedup |
| ---------------------------------------------------------------------------------- | ---------------: | ----------------: | -------------------: | --------------------: |
| Remaining rendering, including scene traversal, sorting, draw submission and waits |             6.94 |              6.48 |        38.4% → 40.6% |                 1.25× |
| Shadow submission                                                                  |             3.39 |              2.97 |        18.8% → 18.6% |                 1.10× |
| Game updates and UI outside physics                                                |             3.41 |              2.69 |        18.9% → 16.9% |                 1.09× |
| Scene matrices                                                                     |             1.75 |              1.72 |         9.7% → 10.8% |                 1.06× |
| Material binding and updates                                                       |             1.65 |              1.06 |          9.1% → 6.6% |                 1.03× |
| Physics                                                                            |             0.93 |              1.04 |          5.1% → 6.5% |                 1.03× |

The total mean tick fell from 18.06 to 15.96 ms. The [viewfinder guard](../apps/game/src/ui/viewfinder.ts) and cached canvas size cut browser layouts from 1,030 to 2 across ten windows per build, including warm-ups. The [material cache](../apps/game/src/style/look.ts) validates the live scene and copies changes once per shared base. Split views and snapshot scenes rebind explicitly. [Particle pools](../apps/game/src/engine/particles.ts) upload only live slots in their original order. Individual stages can fluctuate between runs. For example, physics code was unchanged.

| GPU work at 2048×1536                               | Original mean ms | Optimized mean ms | Share before → after | Potential GPU speedup |
| --------------------------------------------------- | ---------------: | ----------------: | -------------------: | --------------------: |
| World including sky, depth draw and shadow sampling |             6.49 |              3.74 |        66.1% → 54.9% |                 1.38× |
| Outlines and grading                                |             1.74 |              1.47 |        17.7% → 21.6% |                 1.12× |
| Resolving multisampling                             |             1.15 |              1.14 |        11.7% → 16.8% |                 1.09× |
| Generating the shadow map                           |             0.45 |              0.45 |          4.5% → 6.7% |                 1.03× |

A separate split run of 350 frames per build measured 9.83 → 6.81 ms on average. Drawing the world saved 2.76 ms of that 3.03 ms difference. A 1.74× speedup for the original 66.1% world share alone predicts about 1.39× overall. Including the other changes, we measured 1.44×. With the depth pass disabled in a separate 850-frame-per-build run, the other changes reduced median GPU time from 10.03 to 8.44 ms. This exercised the mobile code path on the same Radeon.

A 10× speedup requires eliminating at least 90% of the bottleneck's time. Even free world rendering would now yield at most 2.22× on the GPU. Likewise, cutting the CPU's remaining rendering and shadow submission times in half would speed up the CPU tick about 1.42×. These are ceilings for particular interventions. Refresh limits and the other processor can further limit visible gains.

### Level rebuilds

[The merger](../apps/game/src/engine/kit.ts) writes transformed positions, normals, UVs and colors directly into each final buffer. The same path helps rigid parts of animated models. Unusual layouts keep the original Three.js fallback. [Photo capture](../apps/game/src/game/snaps.ts) also skips building a level's bounding boxes when no static wish needs a model.

| Level   | Median static merge, ms | Step speedup | Median level rebuild, ms | Rebuild speedup |
| ------- | ----------------------: | -----------: | -----------------------: | --------------: |
| Japan   |            675.0 → 74.6 |         9.1× |            838.5 → 218.2 |           3.84× |
| Home    |            364.6 → 35.8 |        10.2× |            657.0 → 216.0 |           3.04× |
| Vienna  |            346.5 → 45.2 |         7.7× |            558.1 → 232.3 |           2.40× |
| Kansai  |            201.4 → 25.5 |         7.9× |            352.3 → 131.1 |           2.69× |
| Bangkok |             91.1 → 15.2 |         6.0× |            262.2 → 106.0 |           2.47× |

These are five timed rebuilds per level per version after a warm-up, at 4× CPU slowdown and Q4. Each is a same-level `__game.travel` with modules loaded, including disposal and excluding the next draw, loading from the network and ride animation. The final static merge includes building the optional depth mesh. In Japan, the merge used 80.4% of baseline mean rebuild time. Its 7.59× mean speedup alone predicts a 3.31× rebuild. Actual mean speedup was 3.05×, including one 529 ms run. Other levels benefit from work outside the final merge too. These are load-time savings and do not raise steady FPS.

The two GPU tables add work on first use. A separate unthrottled check used four fresh pages per world and build, ending with a synchronous one-pixel readback. Median time to the first completed draw was 1,000 → 827 ms in Japan and 758 → 668 ms in Home. The first draw itself took 150 → 149 ms and 90 → 84 ms respectively. The spread was large. These local checks share a browser and driver cache and do not establish cold launch performance on a phone.

### Fidelity and tradeoffs

- All 54,266,784 geometry attribute bytes matched across 1,081 groups built from the same inputs in seven levels. Another 24 fixtures checked grouping, unsupported layouts, disposal and shared inputs. A 343-case material comparison exercised direct replacements, outfits, snapshots and changing lights. A particle stress trace matched 180,304 live transforms and colors. The viewfinder replay made seven button text writes in 990 calls, down from 990.
- Across 168 matched views in all seven levels, 98.83% of 501,645,312 pixels were identical. One pixel differed by more than one code value in any channel, with a maximum of 2/255. The worst image had RMS error below 0.110 on a 0–255 scale. Views included camera turns, movement, jumps, night, first-person, selfies, an outfit switch, fractional scale, changes of shading model and disabling post-processing.
- The comparison froze post grain time and separated Three.js UUID generation from gameplay randomness. Fewer geometry allocations otherwise change the sequence of random numbers used for incidental movement. The camera lens follows a CSS transition on the viewfinder. Two copies of the original build showed different offsets mid-transition, so the test disabled that transition on both pages. These comparisons cover the rendered canvas. They do not measure saved image encoding, every moving transition or other GPU drivers.
- The [quality controller](../apps/game/src/engine/dynres.ts) ignores a lone hitch in an otherwise on-time window. Across 2,290 controller checks, sustained overload still triggered downshifts. One 120 ms stall every 120 callbacks used to leave the game at the lowest quality for 51.2 seconds per minute. The new controller stayed at Q0 at the same callback rate. A constant 30 Hz cap remains ambiguous.
- The surface table costs 3.375 MiB, plus about 183 KiB for ink at 2048×1536. It takes 48 layer draws on first use plus one for ink. The ink table can grow on resize. The shader calculates the original noise outside the bounds or when float targets are unavailable. Forced fallback and a context restore each stayed within 1/255. The split-view round trip was exact. Fourteen ordinary level changes reused the tables without GL errors.
- **Existing recovery issue.** On both builds, forcing WebGL context loss, restoring, then leaving the level generated INVALID_OPERATION warnings while Three.js deleted old vertex arrays and buffers. The restored frame and the five frames following travel rendered successfully. The warning remains reproducible in that sequence.
- The optional depth mesh adds 492–9,084 triangles and about 18–327 kB of position data per level. It excludes transparent surfaces, foliage, cutouts, custom shaders and moving branches. Keep anything that can move or disappear out of the static merge. The selection test checked 224 source meshes through 601 ticks per world. [Apple describes why an extra depth pass can waste work on tile-based GPUs](https://developer.apple.com/videos/play/wwdc2020/10632/?time=1187). We enable it for recognized Radeon, GeForce, Quadro and Intel renderers, with mobile and software exclusions. Only the Radeon 780M was timed here. The [renderer query](https://developer.mozilla.org/en-US/docs/Web/API/WEBGL_debug_renderer_info) stays local. If unavailable or unrecognized, the pass stays off. Use `?prepass=0` or `?prepass=1` to compare.
- Broad dynamic batching remains experimental. The fast version changed some visible pixels. The strict prototype needed about 23 MB of extra arrays in Japan and required extra sorting and uploads. Grouping only small, safe static shadow casters was estimated to save 11–30 submissions per starting view. That estimate alone did not justify changing culling and shadow lifetimes. We kept existing shadow quality, existing refresh-rate detection and the current render targets.

---

## Original investigation and prototypes

The following sections record earlier measurements against `ddf3fba` on 13 December 2026. References to the current or original game below describe that starting point. The candidate builds included experimental combinations such as dynamic batching. Use the production comparison above for the changes now in the game.

### Initial priorities

**Keep full resolution while removing repeated work.** Two different limits showed up on a Radeon 780M and a throttled laptop CPU. The iPad recommendations still need hardware measurements. On a slower CPU, Home spends a lot of time asking the browser and Three.js to repeat work. On the integrated GPU, even a simple view shades millions of pixels, sometimes several times. Reducing the polygon count alone barely moves that second limit.

| Priority | Change                                                                   | Measured reason                                                                                          | First release condition                                                                                            |
| -------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1        | Guard the camera UI, pack live particles and sync each material once     | In a second CPU test, 120 late intervals fell to 55 out of 910. No extra rendering pass.                 | Camera, outfits, animated lights and effect order still work.                                                      |
| 2        | Cache outline and surface noise at the original sample locations         | Saved 1.2–1.9 ms per moving frame at 2048×1536.                                                          | Measure sustained gain and memory on the oldest iPad. Start with the small outline table and coarse surface table. |
| 3        | Stream the static mesh merge                                             | 9.4–12.1× faster for that step. Up to 3.9× faster for an entire repeat rebuild.                          | Keep a fallback and byte-compare every level. This can ship independently of rendering changes.                    |
| 4        | Correct false quality drops                                              | A recurring isolated stall left the controller at minimum resolution for 51.2 of 60 simulated seconds.   | Keep recovering from sustained GPU overload.                                                                       |
| 5        | Batch compatible rigid parts where CPU time is high                      | With batching, the same second CPU test reached 24 late intervals out of 910.                            | Limit extra memory, preserve draw order and validate changing scenes.                                              |
| 6        | Draw depth for selected occluders and move the sky late on suitable GPUs | Together with both noise caches, moving GPU time fell 31–41% in the final full-quality test on the 780M. | Enable only after a win on that GPU family. Test Apple hardware separately.                                        |

The late counts are intervals between animation callbacks longer than 24 ms on a 60 Hz display. They measure uneven delivery. A single long interval may span several refreshes. Each comparison holds resolution, style and scene samples constant. The headline CPU and GPU tests ran separately. A combined test below measures their interaction. Their gains cannot be added.

**Where 10× holds up**

Static geometry construction, repeated style synchronization in a microbenchmark, and the amount of particle geometry submitted at spawn each reached that scale. A 10× reduction of the whole Japan GPU frame would require going from 10.71 to 1.07 ms. The existing post pass alone took 1.74 ms and resolving multisampling took another 1.31 ms. Even a free main color pass would leave about 3.37 ms in the split run. A whole-game 10× claim would require evidence of a different bottleneck on the target device.

## Why simpler-looking scenes can cost more

A useful comparison is [Slow Roads](https://web.dev/case-studies/slow-roads). Its route predicts where expensive scenery will be needed. [Bruno Simon’s portfolio case study](https://medium.com/@bruno_simon/bruno-simon-portfolio-case-study-960402cc259b) describes using material capture textures and baked shadows. These choices make detailed objects cheap under specific camera and lighting conditions. Momo lets the player walk up to objects, turn, use a first-person lens, take a selfie and change the time of day. [Three.js matcaps](https://threejs.org/docs/pages/MeshMatcapMaterial.html) cannot receive dynamic shadows.

The transferable idea is to precompute what stays the same. Momo's noise values at integer coordinates, local geometry and material bindings are good candidates. A baked picture of the final lighting would constrain the camera or sun.

## What actually costs time

The [frame loop](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/main.ts#L837) updates the player, physics, animation, camera and UI before [applying the look and rendering](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/style/render.ts#L71). The toon path draws the sun shadow map, the world into a multisampled half-float color and float depth target, resolves those samples into textures, then draws outlines and grading across the canvas.

At 1024×768 CSS pixels, Q0 draws 2048×1536 with 4× multisampling. Q1 keeps those pixels with 2× samples here. Q4 draws 1024×768 with 2× samples. Q4 is a diagnostic control because ink gets visibly steppy. Each row is the starting view. Calls and triangles include shadows. Times in this table are milliseconds of GPU work.

| World                 | Q0 calls | Q0 triangles | Q0 median / p95 | Q1 median | Q4 median | Shadow | World | Resolve | Post |
| --------------------- | -------: | -----------: | --------------: | --------: | --------: | -----: | ----: | ------: | ---: |
| Japan                 |      718 |         643k |   10.71 / 11.02 |      9.77 |      3.40 |   0.32 |  7.47 |    1.31 | 1.74 |
| Vienna                |      517 |         325k |   10.69 / 11.85 |     10.63 |      3.73 |   0.82 |  7.17 |    1.28 | 1.42 |
| Bangkok               |      295 |         138k |     9.10 / 9.37 |      9.06 |      2.74 |   0.42 |  6.51 |    1.13 | 1.84 |
| Home                  |      475 |         322k |   10.55 / 11.65 |     10.47 |      3.17 |   0.35 |  7.74 |    1.13 | 1.73 |
| Kansai (KIX)          |      475 |         342k |     8.34 / 8.70 |      7.44 |      2.34 |   0.37 |  5.24 |    1.05 | 1.86 |
| Vienna airport (VIE)  |      532 |         429k |     8.60 / 8.87 |      8.10 |      2.55 |   0.44 |  5.79 |    1.23 | 1.85 |
| Bangkok airport (BKK) |      489 |         372k |     8.51 / 8.85 |      7.67 |      2.45 |   0.43 |  5.35 |    1.06 | 1.85 |

Pass timings are from separate Q0 runs. Their medians need not sum to the independently measured frame. The shadow column measures map creation. Looking up the shadow while shading lives in the world column.

Japan draws **4.7×** as many triangles as Bangkok for only **18%** more GPU time. Vienna roughly halves Japan's triangles and costs almost exactly as much. Lowering samples alone produced little gain in several scenes on this driver, while reducing pixels cut the GPU cost by about 3×. The earlier measurements in [dynres.ts](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/engine/dynres.ts#L1) show a larger MSAA benefit on another run. Keep both controls available and check the actual sample count on each device.

## A faster frame on the CPU

### How much smoother the camera got

Each row pools two baseline and two candidate turns, 92 callbacks per turn, full resolution, 4× Chrome CPU throttling. The candidate guards the camera UI, packs particles, caches material bindings and batches opaque rigid meshes in draw order. The tick includes JavaScript and time spent submitting work or waiting on the driver. The p95 is the slow end of the tick distribution. A 60 Hz refresh gives 16.67 ms.

| World   | Median tick, ms |  p95 tick, ms | Median calls | Late intervals / 184 | Callbacks per second |
| ------- | --------------: | ------------: | -----------: | -------------------: | -------------------: |
| Home    |   22.82 → 18.94 | 29.43 → 22.77 |    515 → 152 |              92 → 39 |          39.9 → 49.5 |
| Vienna  |   17.91 → 16.46 | 23.78 → 21.36 |    262 → 182 |              34 → 16 |          50.6 → 55.2 |
| Bangkok |   18.50 → 16.67 | 22.39 → 20.06 |    272 → 174 |              41 → 13 |          49.1 → 56.0 |
| Japan   |   16.99 → 16.32 | 23.49 → 23.06 |    387 → 125 |              26 → 19 |          52.3 → 54.4 |
| KIX     |   15.92 → 12.19 | 21.80 → 15.78 |    411 → 153 |               14 → 0 |          55.8 → 60.0 |

The candidate reduced late intervals from **207 to 87 out of 920**. Home still exceeded the budget. Japan's draw count fell by two thirds while its median tick improved just 0.67 ms. Draw calls are an input to the decision, never the success metric.

A second run separated the cheaper changes. It used 91 callbacks per turn, with the variants in forward then reverse order. Host load and ambient animation varied, so compare within each run. These are late intervals out of 182 per row.

| World           | Original | UI + particles + material cache | All three + batching |
| --------------- | -------: | ------------------------------: | -------------------: |
| Home            |       48 |                              29 |                    8 |
| Japan           |       18 |                               8 |                    4 |
| KIX             |        1 |                               1 |                    0 |
| Vienna          |       40 |                              15 |                   12 |
| Bangkok         |       13 |                               2 |                    0 |
| **Total / 910** |  **120** |                          **55** |               **24** |

In Home, p95 tick time for the middle variant regressed from 23.71 to 28.54 ms in this run even though fewer intervals were late. Repeat on device and track both metrics. The milder controls in this run also show why a single FPS number would overstate certainty.

### 1. Stop changing the hidden camera button every frame

[Viewfinder.setOpen](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/ui/viewfinder.ts#L221) replaces the flip button's text before checking whether anything changed. [The frame loop](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/main.ts#L896) soon reads the canvas layout size. With an idle viewfinder, Chrome recorded 81 layouts and 81 style recalculations in each of four control windows in Japan and KIX. The guard took both counts to zero in each matching window. Layout alone used 40–64 ms per control window of 80 timed frames plus the initial tick.

Track the last view separately from the open flag. Update the icon and selfie class only when the view changes. Keep the existing open/inert logic independent so flipping an already open camera still works. Read the main canvas aspect on resize or reuse the renderer size after restoring a split view. See [browser layout guidance](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing).

### 2. Submit active particles only

[Particles.update](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/engine/particles.ts#L69) currently hides dead slots with a matrix but keeps the full draw count. The three pools hold 360 slots and submit 34,080 triangles when all pools are visible. In 600-tick tests per level with the real world builders and stubbed UI, the active particles needed an average of 137–992 triangles per tick. That is **34–249× less particle geometry** at spawn. The scene still has hundreds of thousands of other triangles.

Keep the ring buffer and write a dense GPU prefix in the original slot order. Set `mesh.count`, hide the mesh at zero and upload just the used matrix and color ranges. Preserve spawn colors as slots move. A burst test checked 181,597 live transforms and colors over 13,274 spawns, including reuse and gaps. All matched exactly. Under that deliberate storm, geometry fell only 1.87×. See [InstancedMesh.count](https://threejs.org/docs/pages/InstancedMesh.html) and [BufferAttribute.addUpdateRange](https://threejs.org/docs/pages/BufferAttribute.html).

### 3. Cache which meshes use each material

[Look.apply](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/style/look.ts#L212) traverses every object, looks up the variant and synchronizes animated material properties for every mesh on every view. Japan had 596 syncs for 198 distinct bases in the model. A paired Node test using the actual builders brought Japan's median from about 50 to 4.5 microseconds for this function. The browser run reduced its median from 1.62 to 0.33 ms with the CPU changes enabled.

Keep one list of base/variant pairs for the normal scene and sync each once per frame. Keep a compact list of expected mesh materials. Rebind on material substitution, child addition or removal, style/model change and travel. Child events must be observed on the parents that can change. Remove listeners on disposal. Keep the full path for studio and split views. Always copy changing lamp, cloud, fade and color values. Freezing all matrices on dynamic branches risks stale transforms and the separate matrix benchmark showed much smaller rewards.

### 4. Batch selectively and preserve the drawing order

The [static merger](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/engine/kit.ts#L400) already groups much of the world. The remaining small rigid meshes can share a draw using a part ID and a texture of per-part transforms, normals and color. Maintain separate visible ranges for the camera and sun. Preserve material order, group order, projected depth and object ID ties. The world position used by `styleAlbedo` must include the part transform.

- An aggressive merge cut Japan from 718 calls to 99. Eleven pixels changed by as much as 123/255. That disqualifies this version.
- Keeping material order alone still produced errors on ties. The strict version reached 209 calls in Japan, 160 from 475 at KIX and 142 from 477 at Home. All six Q4 starting views matched exactly.
- The strict prototype added about 23.3 MB of arrays for Japan before driver allocation, plus sorting and uploads. Start with repeated small, plain opaque parts. Keep alpha-tested foliage, changing opacity, lamps, maps, animated vertices, custom depth and negative transforms on the existing path. Rebuild after avatar and outfit changes.
- A shadow-only variant cut Q0 calls from 718 to 471 in Japan, 475 to 234 at KIX and 477 to 207 at Home. The tested images matched. Try this narrower change where shadow submission dominates. A [Three.js BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html) implementation also needs to be measured with and without multi-draw support.

## A faster frame on the GPU

### What worked at unchanged quality

The caches preserve the original noise functions at their integer grid points. The depth pass draws a selection of large opaque surfaces cheaply so objects behind them can fail the depth test before the expensive shader runs. The sky is drawn after solid objects. All variants retain the original pixel count, 4× MSAA, shadows, geometry detail, outline sampling, time of day and tone mapping.

Median GPU milliseconds during a camera turn at 2048×1536, with one 100-frame turn per candidate and two bracketing controls.

| World   | Original | Noise caches | Caches + depth + late sky | GPU speedup |
| ------- | -------: | -----------: | ------------------------: | ----------: |
| Japan   |    10.42 |         9.21 |                      7.43 |       1.40× |
| Vienna  |    10.55 |         9.19 |                      7.74 |       1.36× |
| Bangkok |    10.19 |         8.30 |                      6.19 |       1.65× |
| Home    |    10.90 |         9.42 |                      7.60 |       1.43× |
| KIX     |     8.51 |         6.88 |                      6.06 |       1.40× |

The display already delivered 60 callbacks per second here. At 2732×2048, four worlds still recorded zero intervals above 24 ms in both versions. The GPU margin varied with resolution, clock speeds and scene. At 3840×2160, the same GPU crossed the refresh deadline often enough to see the difference.

| 3840×2160, no CPU throttling | GPU median, ms |   GPU p95, ms | Late intervals / 150 | Callbacks per second |
| ---------------------------- | -------------: | ------------: | -------------------: | -------------------: |
| Japan                        |  17.69 → 14.48 | 21.18 → 16.47 |              45 → 16 |          45.9 → 53.6 |
| Bangkok                      |  16.65 → 12.72 | 18.50 → 14.01 |               29 → 5 |          49.2 → 57.7 |
| Vienna                       |  17.13 → 14.40 | 20.36 → 16.40 |              38 → 16 |          47.6 → 54.2 |

That is **112 → 37 late intervals out of 450** under heavy pixel load. This is a stress test on the same machine. A large canvas does not simulate a mobile GPU.

A separate frozen-camera test isolates the costs. Baseline is the mean of two bracketing medians. The extra calls are the cost of selective depth. The last two rows cover airports outside the timed turns.

| World   | Original, ms | Depth + late sky | Caches | Both | Extra calls |
| ------- | -----------: | ---------------: | -----: | ---: | ----------: |
| Japan   |        10.90 |             8.97 |  10.14 | 7.77 |          55 |
| Vienna  |        10.78 |             8.98 |   9.68 | 7.56 |         109 |
| Bangkok |         9.22 |             7.04 |   7.62 | 6.03 |          38 |
| Home    |        10.91 |             9.25 |   9.09 | 7.60 |          22 |
| KIX     |         8.48 |             6.87 |   7.04 | 5.74 |          75 |
| VIE     |         8.76 |             7.35 |   7.15 | 6.19 |          81 |
| BKK     |         8.61 |             7.13 |   7.00 | 5.91 |          80 |

### 5. Reuse surface grain and splotch values

[The surface shader](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/style/look.ts#L10) computes three 3D value-noise samples. Each interpolates eight hashes. That is 24 source-level hash evaluations per affected fragment, about 75.5 million for one full screen of such surfaces, before drawing over any pixels. Actual execution depends on coverage and compiler optimizations.

Bake the original hash on the GPU at integer lattice points. Use one R16F 3D texture for both splotch frequencies and another centered near the player for fine grain. Keep world coordinates, use the same cubic interpolation weight `f*f*(3-2*f)`, then sample the texel centers with trilinear filtering at level zero. Keep the derivative-based grain fade. Outside the valid volume, compute the original function. A repeating volume would change the pattern. [GPU Gems 2](https://developer.nvidia.com/gpugems/gpugems2/part-iii-high-quality-rendering/chapter-26-implementing-improved-perlin-noise) discusses the cost tradeoff between lookup tables and procedural noise.

Each 192×192×64 R16F volume uses 4.5 MiB. The two together require 128 layer draws once in the prototype. Their setup and shader compilation are outside the steady-state timings. A single coarse table already reduced Japan's isolated world pass from 7.57 to 6.58 ms. Adding the fine table reached 6.28 ms. Start with coarse only if memory is tight. A bandwidth-limited device may prefer arithmetic.

In production, check support, use proper 3D render targets, keep origins in uniforms and keep the shader program key stable. Warm off the critical path. Retain the analytic fallback during travel or recentering. Test negative coordinates, tall buildings, long walks past the cache edge, context restoration, changing an outfit and switching looks. Limit the number of live volumes and dispose them on replacement.

### 6. Cache the outline jitter without resampling the line

[The post shader](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/style/post.ts#L92) makes three 2D noise calls for each outlined pixel's jitter and width. Store the original four corner hashes together in an RGBA32F texel, fetch once per noise call and do the original interpolation. The table is 122×96 at 2048×1536, about 183 KiB. Keep the exact texel rounding, crease math, foliage alpha, fade, grading and animated grain. Recreate or grow the table when the largest required view changes. Require float renderability or retain the original shader.

The isolated post pass fell from 1.65 to 1.42 ms in Japan, 1.39 to 1.20 ms in Vienna and 1.56 to 1.33 ms in Home. All three starting images matched exactly. A larger 6 MiB RG8 cache of final offsets was faster but produced a 46/255 outlier. Simplified depth reconstruction produced errors up to 6/255. Approximating the crease angle barely changed cost. The small table is the best first version.

### 7. Reject hidden fragments before shading them

The [world draw](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/style/render.ts#L99) can shade the sky and distant buildings before nearer objects cover them. A front-to-back sort was fast in Japan but changed 2,519 pixels in Vienna by up to 160/255 because overlapping surfaces depend on their ordering. Flipping cutaway walls between opaque and transparent also changed pixels.

The successful prototype used a depth-only draw of selected occluders **inside the same render target**, before opaque color. Keep ordinary color order and a single multisample resolve. Use identical vertex projection and side handling. Draw the [sky sphere](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/engine/renderer.ts#L159) last among opaque draws with depth writes off and `gl_Position.z = gl_Position.w`. This last step matters because the sphere radius is 500 m and the far clip is 700 m.

- The starting heuristic selected visible opaque meshes at least 3 m in scaled bounding radius and at most 6,000 triangles including instances. It added 22–109 calls and about 14k–93k triangles per starting view.
- Exclude alpha tests, cutaways, nonstandard depth, clipping, displacement, foliage, sway, skinning, morphs and geometry whose projected positions might differ. Maintain a small set of verified occluders. The prototype hooks Three internals to reuse the visible list. A release should own the submission order and avoid a second scene render, shadow update or resolve.
- On the test GPU, the world pass dropped from 7.57 to 5.55 ms in Japan and 5.90 to 3.70 ms in Bangkok. Doing depth for everything generally added avoidable work.

**Keep this pass off initially on Apple GPUs.** Their tile-based hidden-surface removal can already avoid much of this work. Extra geometry and calls can lose time, especially on a slow CPU. Apple's [Metal performance session](https://developer.apple.com/videos/play/wwdc2020/10632/?time=1187) explains the tradeoff. Test caches alone, then the far-depth sky, then the occluders individually.

### Rerun with the corrected sky

The first timing tables used the original sky radius with late drawing. Image tests identified small distant-depth differences at BKK. With the far-depth correction, a second full-quality test ran two control turns and two candidate turns per scene, 100 intervals each. Use this repeat to judge the final GPU candidate. Compare each candidate to its own control because the machine ran at different speeds across tests.

| World   | Median GPU, ms |  p95 GPU, ms | Median time saved |
| ------- | -------------: | -----------: | ----------------: |
| Japan   |   10.30 → 6.91 | 11.26 → 7.94 |               33% |
| Vienna  |   10.46 → 7.05 | 11.78 → 7.82 |               33% |
| Bangkok |    9.75 → 5.74 | 10.83 → 6.22 |               41% |
| Home    |   10.82 → 7.15 | 11.29 → 7.65 |               34% |
| KIX     |    8.00 → 5.53 |  8.76 → 5.83 |               31% |

**Combining the changes on a slower CPU.** A separate 4× CPU run exercised the UI guard, material cache, particle compaction and both noise caches together, then added depth and the corrected sky. We left out rigid batching to isolate the cost of the extra draws. Each scene contributed two 90-frame turns per variant in forward and reverse order. Out of 900 intervals per variant, 157 were late originally, 103 with the CPU changes and caches, and 71 after adding the depth and sky changes. Home still missed 35 of 180 intervals and Vienna missed 23. At KIX the extra pass raised median tick time from 14.16 to 14.49 ms with both variants close to 60 callbacks per second. This is why the pass needs a device-specific test.

## The 10× loading improvement

[bakeStatic](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/engine/kit.ts#L400) clones each eligible mesh, strips attributes, transforms it, expands indexed geometry, then merges it into another allocation. It does this even for groups that ultimately have a single mesh.

The prototype gathers references first, skips singletons and counts output vertices. It allocates one final array per required attribute and writes positions, inverse-transpose normalized normals, UVs and colors directly in the original triangle order. It follows source indices without creating the intermediate geometry. It preserves grouping by material and shadow casting, and falls back to the old path for unsupported layouts.

**All 42,039,408 output attribute bytes matched** across 627 merged groups in all seven levels. No group took the fallback. This verification used a separate run from the timing test.

| World   | Original merge, ms | Direct merge, ms | Step speedup | Repeat rebuild, ms | Rebuild speedup |
| ------- | -----------------: | ---------------: | -----------: | -----------------: | --------------: |
| Japan   |            1,094.9 |             90.5 |        12.1× |    1,338.1 → 345.2 |            3.9× |
| Vienna  |              583.8 |             56.4 |        10.4× |      913.5 → 373.5 |            2.4× |
| Home    |              485.0 |             45.9 |        10.6× |      905.2 → 516.6 |            1.8× |
| KIX     |              349.3 |             32.3 |        10.8× |      613.8 → 231.5 |            2.7× |
| Bangkok |              120.6 |             12.8 |         9.4× |      339.1 → 167.9 |            2.0× |

These are medians with 4× CPU throttling, Q4, the same compiled bundle and two warm-ups followed by four runs per arm in alternating ABBA order. Rebuild measures the awaited `__game.travel(currentWorld)` call. It includes disposal and building the same world with warm modules. It excludes the next draw, network, a different destination and the ride animation. Other build work varied too. Separate cold runs were noisy and did not establish a reliable total cold-start win.

A second run from the packaged scripts reproduced all 42,039,408 bytes again. The machine ran faster overall. The merge speedups ranged from 9.6× in Bangkok to 14.2× in Japan, and whole rebuilds improved 2.1–4.6×. The table above keeps the original measurements so the faster repeat does not replace them.

### Further ways to shorten the wait

- In separate throttled cold runs, startup through `main` ranged from about 1.51 to 2.52 s. Japan spent about 389 ms growing trees. Reuse deterministic tree variants across visits where memory permits. The [Grove](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/game/trees/grove.ts#L9) already uses detail near the camera, a 3 m transition margin and cheaper shadow geometry.
- [Ride loading](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/main.ts#L634) allows two animation frames for shader work, but [the draw loop](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/main.ts#L916) skips world rendering while the ride covers it. Waiting alone cannot guarantee a warm destination. Apply the actual look and lights, call [compileAsync](https://threejs.org/docs/pages/WebGLRenderer.html#compileAsync) where useful, then do one covered destination render to initialize uploads, shadows and post. Measure from uncover to first smooth input. Avoid showing that extra draw or disturbing the ride's render target.
- First-time wish pictures cost about 112–252 ms. The synchronous pixel reads were only 4–15 ms of that. Use the existing album cache. In [captureStatic](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/game/snaps.ts#L178), skip the visible-tree walk and box construction when no static subject needs a picture. Preserve forced regeneration and capture before geometry merges. Defer optional sticker encoding only while the album can still show complete pictures.
- The built entry contained a 4,109,472-character embedded Rapier payload in 5,186,774 bytes of JavaScript. A gzip level 6 model separating the decoded WASM from the rest reduced the estimated combined transfer from 1,888,501 to 1,445,029 bytes, about 23.5%. This is a packaging estimate. Verify actual production encodings, caching, streaming, initialization order and cold network timing before changing packages. See [Rapier's packaging options](https://rapier.rs/docs/user_guides/javascript/getting_started_js/) and [Vite WASM imports](https://vite.dev/guide/features.html#webassembly).

## Preserve quality when lower resolution cannot help

The [dynamic resolution controller](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/engine/dynres.ts#L116) uses frame intervals to decide when to lower quality. It cannot tell a busy GPU from a long UI task, shader compilation or a system callback cap. Synthetic 60-second traces through the actual controller at DPR 2 exposed three cases.

| Input trace                                           | Current response                                                                           | Implication                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Exactly 30 Hz at every quality                        | Eight quality changes. Reached Q4 after 5.2 s, back to Q0 at 29.57 s.                      | Reallocations and a visibly softer image without a speed gain. |
| One 120 ms pause every 120 callbacks, otherwise 60 Hz | At Q4 for 51.2 s of the minute.                                                            | A single outlier dominates a short window.                     |
| 30 Hz at Q0 and Q1, 60 Hz below                       | Recovered to about 56.75 callbacks/s including probes. Assuming a 30 Hz cap kept it at 30. | Treating every stable 30 Hz trace as a cap also fails.         |

An experimental controller ignored isolated misses in otherwise healthy windows. It avoided all four downshifts in the recurring-stall trace at the same 57 callbacks/s. WebKit has documented [low-power throttling](https://bugs.webkit.org/show_bug.cgi?id=215745#c2). On real hardware, require evidence across multiple windows. Compare the late share and typical cadence before and after a meaningful quality change, excluding the known allocation hitch. Prefer the sharper setting if the change consistently fails to help. Periodically probe again as load changes. Avoid learning a persistent setting during travel, capture, tab resume or one-time initialization. Keep the existing emergency response to sustained overload.

## Other experiments and limits

| Area                   | Evidence and decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lighting model         | A specialized single-light toon shader stayed within about 1% of baseline in Japan and Vienna. Even flat, visibly wrong shading only brought Japan from 11.00 to 7.58 ms and Vienna from 10.74 to 8.47 ms with the rest of the pipeline intact. Keep dynamic toon shading.                                                                                                                                                                                                                                                                                                                                       |
| Shadows                | Generating the 2048² map took 0.32–0.82 ms at Q0. The CPU can still spend several milliseconds submitting it under throttling. The [44 m sun camera](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/engine/renderer.ts#L40) moves by a texel at about 2.15 cm. Animated leaves, characters, movement and changing sun angles quickly invalidate stale maps. Guarded shadow sampling showed little benefit. A depth-only color-write experiment reduced Vienna map time by about 0.30 ms, with inconsistent full-pass benefit. Prioritize submission savings. |
| Culling                | In BKK, filtering instances reduced triangles from 372,434 to 263,614 but Q4 GPU time only went from about 2.49 to 2.39 ms. At VIE, culling shadow trees removed 67,157 triangles with negligible timing change. Use separate camera and light frusta and bounds padded for wind if pursuing this. Earlier [project experiments](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/CLAUDE.md#L125) also found that splitting the world into smaller areas doubled calls with little benefit.                                                                                  |
| Geometry memory        | Exact attribute reindexing reduced eligible Japan buffers from 17.64 to 4.74 MB, with a roughly 0.22 ms Q4 GPU gain and about 59 ms one-time processing. A rounded box can use 216 face-grid vertices in place of 900 expanded entries. Generate indices directly where possible. Compare every attribute bit and keep triangle order, seams and hard normals. See [meshoptimizer indexing](https://meshoptimizer.org/#indexing).                                                                                                                                                                                |
| Physics and allocation | In throttled Q4 turns, median physics was 0.50–1.02 ms. In the Node model, all 39,005 downward queries matched with [Rapier fixed-body filters](https://rapier.rs/javascript3d/enums/QueryFilterFlags.html). A five-ray Japan probe fell from 7.30 to 6.38 µs. Whole simulated ticks barely moved. Recheck parentless and kinematic colliders before changing filters. Keep camera and collision fidelity. Reuse temporary mover matrices and suspend scent updates after trails expire if profiling still points there.                                                                                         |
| Canvas MSAA            | Disabling canvas antialiasing left the three tested post-processed images identical but gave no consistent speed gain. The offscreen scene still has its own MSAA. Direct-rendered modes also use the canvas. Keep the current default.                                                                                                                                                                                                                                                                                                                                                                          |
| Smaller color formats  | Replacing half-float color with a 32-bit target would reduce nominal attachment storage at Q0 from 180 to 120 MiB. Pre-exposed sRGB and RGB10_A2 experiments changed highlights or foliage, with outliers up to 136/255. Night lamps reached 4.2 before other lighting. Retain HDR and the foliage mask. [Three color management](https://threejs.org/manual/pages/color-management.html) explains why intermediate range matters.                                                                                                                                                                               |
| Upscaling              | Lower-resolution world rendering with full-size post was already tried here. It still pays for the full post pass and roughens depth-defined ink. Avoid this route unless edge quality is independently demonstrated on motion and photographs.                                                                                                                                                                                                                                                                                                                                                                  |

### Framebuffer memory and a possible renderer change

At 2048×1536, [RGBA16F plus float depth](https://github.com/c-ehrlich/momo-game/blob/63c7cb4a2debbbd429a72ee9758b698f3e27d0bb/apps/game/src/style/render.ts#L130) is 12 bytes per pixel per sample. Four samples plus one resolved copy total **180 MiB**. Two samples plus a resolved copy total **108 MiB**. These estimates exclude the canvas, driver compression and tiling, shadow textures, geometry and separate [ride buffers](../apps/game/src/ui/cutscene/fx.ts). They describe logical attachments. They cannot establish actual memory traffic or peak resident memory.

- **WebGL2** remains the practical default. Profile the resolve path on Safari. [ANGLE's Metal backend](https://github.com/WebKit/WebKit/blob/main/Source/ThirdParty/ANGLE/src/libANGLE/renderer/metal/FrameBufferMtl.mm#L508-L535) can use separate draws for explicit blits. Discarding spent multisample attachments after resolving showed no compelling gain here. Never discard the resolved depth required by ink. See [WebGL performance guidance](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices).
- **WebGPU** merits a small static-scene [render bundle test](https://threejs.org/docs/pages/BundleGroup.html) if draw submission still dominates on compatible devices. [The WebGPU specification](https://www.w3.org/TR/webgpu/#texture-creation) supports 1× and 4× sample counts. Recreating the 2× rung, depth sampling and [custom Three shader hooks](https://threejs.org/manual/pages/webgpurenderer) requires design work. No measured return justifies a full port yet.
- **Native Metal** can keep multisample attachments in tile memory and store only the resolved textures under favorable conditions. The ideal stored color and depth footprint would be 36 MiB, a 5× storage reduction. The outline still needs neighbors across tiles and a matching depth resolve. This is an architectural estimate, with no native timing. See [Apple's MSAA guide](https://developer.apple.com/documentation/metal/improving-edge-rendering-quality-with-multisample-antialiasing-msaa).

## Visual checks and reproducibility

### Pixel comparisons

For each of 130 viewpoints, capture the original, the CPU candidate, the two noise caches, the caches plus depth and late sky, then the original again. Hold simulation state still between captures, freeze animated post grain at a common time and compare final 8-bit RGB values. The CPU image includes strict batches, material caching and compact particles. DOM changes have a separate layout test. Each variant covers 374,439,936 pixels.

- 56 full-size views span all seven levels, different directions, the authored lighting and midnight. Three routes start away from spawn in Japan, Vienna and Bangkok.
- 18 more angles use 1280×960 and 2× MSAA, testing a fractional pixel ratio.
- 56 full-size play snapshots include forward movement, a jump, first-person camera, selfie, midnight, closing the camera and moving sideways.

| Variant                   | Largest absolute channel error in first pass | Pixels over 1/255 in first pass | Largest error in repeat with corrected sky | Pixels over 1/255 in repeat |
| ------------------------- | -------------------------------------------: | ------------------------------: | -----------------------------------------: | --------------------------: |
| Control                   |                                            0 |                               0 |                                          0 |                           0 |
| CPU candidate             |                                            1 |                               0 |                                          0 |                           0 |
| Noise caches              |                                            2 |                               1 |                                          2 |                           1 |
| Caches + depth + late sky |                                            2 |                             578 |                                          2 |                           1 |

In the first pass, 577 additional outliers came from BKK. Pinning the late sky to far depth eliminated that cluster. In the corrected GPU run, about 1.22% of pixels changed at all. The worst image had a root-mean-square channel error under 0.094 on a 0–255 scale. The first and repeat runs have slightly different animation states. Each within-frame comparison against the original is paired.

These differences are consistent with an imperceptible change on this GPU. Individual frames cannot establish freedom from shimmer, popping, camera UI bugs or precision differences on other hardware. The tests did not compare saved photo files, every outfit, every cutscene, the studio or every combination of prototypes.

### How the numbers were obtained

- Linux, Ryzen 7 8745H, Radeon 780M integrated graphics, hardware ANGLE GL, headless Chromium 159 via Playwright 1.65.2. Three.js r187, WebGL2. No physical iPad was available. [Chrome CPU throttling](https://developer.chrome.com/docs/devtools/settings/throttling/) at 4× stresses the main thread. It leaves the real GPU, memory hierarchy and browser engine in place.
- Local Vite production assets were supplied to isolated browser contexts by request interception. External fonts were stubbed, the random seed was 13 and a test save skipped the intro. Tests use no live player data. Fixed simulation increments of 1/60 s ran on real browser animation callbacks. Scripted turns fed a full revolution's worth of horizontal input per block. Ambient animation continued across blocks.
- The baseline survey used 18 warm-up ticks and 48 measured ticks per quality and mode. The fixed GPU candidates used 10 warm-ups and 42 draws. Motion tests used 12–18 warm-ups per block. The CPU and 4K comparisons used original, candidate, candidate, original order. The separate cold tests and microbenchmarks are labeled where used.
- [Disjoint timer queries](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) measured GPU work asynchronously. Results were polled later and disjoint samples rejected. Split queries bracketed the shadow render, remaining world draw, explicit blit and post. Readbacks for image comparisons were separate. GPU work can overlap JavaScript. Neither a GPU query nor a browser callback directly measures panel presentation or input latency.
- The raw traces, deterministic comparisons and experimental code are kept outside the game. For quick measurements on another device, use the [frame sampler](../tools/profile-game.js) with the steps below.

### Deciding what to ship on a low-end iPad

1. Record the exact iPad, OS, browser, orientation, canvas dimensions, battery mode and screen cadence. Compare the same saved progress, lighting and time of day. In a release build try `?world=home&quality=0`, `?world=japan&quality=0` and `?world=bangkok&quality=0`. Q0 pins the highest available rung. Repeat with `quality=1`, a genuinely smaller buffer and automatic quality. The ladder removes duplicate rungs on low-DPR screens.
2. Enter play, paste [the 15-second sampler](../tools/profile-game.js) into Web Inspector and repeat the same movement in each version. It reports callbacks, p50/p95/p99, intervals over 24 and 48 ms, calls, triangles and time per quality. It reads the game's existing debug handles. At a stable 30 Hz use the 48 ms column to spot misses. Inspect script, rendering and layout in [Safari Timelines](https://webkit.org/web-inspector/timelines-tab/). Repeat without a live inspector to check for instrumentation overhead.
3. Turn through Home and KIX for CPU pressure. Walk into dense foliage and around the Japan station, pan across Vienna, and aim over the Bangkok water. Include diagonal fences, night lamps, glass, moving clouds, contact shadows, hair, close-up faces, camera flips, screenshots and a ride. Travel through every level twice and check that memory returns after disposal.
4. Alternate control and candidate, repeat at least three times cold and after sustained play. A 10–15 minute run can reveal thermal slowdown. Check both normal and Low Power Mode. Compare missed refreshes, sustained quality, p95/p99 and the worst hitch. If lowering pixel count barely helps, start with UI, material caching and submission. If it helps substantially, start with the noise caches. Remeasure before enabling any extra pass.
5. For release, require a repeatable improvement on the slowest target at the same quality, no new clipping, shimmer or photo differences in a blind comparison, and no meaningful regression on other targets. Keep a simple fallback for each hardware-sensitive path. A stable 60 Hz path should be close to 16.67 ms at p95. An externally capped 30 Hz path should hold 33.33 ms while preserving the best picture it can sustain.
