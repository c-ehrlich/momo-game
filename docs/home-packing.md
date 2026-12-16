# Home mesh packing experiment

Home-only experiment, disabled by default. Run `npm run dev`, then open the printed address with
`?world=home&packing=1`. Reload with `packing=props`, `packing=static` or `packing=0` to isolate
the two changes or restore the original rendering. Leave off the separate `clock=packed` experiment,
which deliberately changes the clock's finishes and shadow flags.

Keep building parts in TypeScript. After building a rigid group, call `packProp(group)`.
If an updater changes a mesh directly, pass it as an exception, e.g. `packProp(kettle, lid)`.
Child groups retain their own pivots. Exclude meshes that need distinct visibility, recoloring,
interaction or photo references. Merged meshes disappear from the live scene graph, so use
`packing=0` when inspecting individual parts. Test partially faded walls as well as solid ones.
The pendulum rod and bob stay separate because merging them changed transparent sorting.

The existing static bake already combines meshes by material and shadow flag. The new path
also combines compatible opaque kit colors by roughness and shadow flag. It stores linear RGB
in normalized 16-bit vertex attributes when colors differ and preserves source indices.
No exported assets or additional authoring tools are required.

## Local measurement

Production build based on `9b33c3f`, including shadow culling and fixed scenery transforms.
Tested on an M4 Pro Mac in Chromium, 960 × 720 CSS pixels at DPR 2.
Used `?world=home&quality=0&hour=14&prepass=0` with each packing value. From a fresh title
screen, rebuilt Home with a fixed random seed. Turned through a full circle in the bedroom,
living room, kitchen and garden at pitch 0.8. Allowed 20 warmup frames at each spot, then
sampled 60 frames at six degrees per frame. Ran the four variants in order and in reverse,
480 samples each. These are renderer submissions across passes, including shadows.

| Packing | Mean draws/frame | Mean triangles/frame | Meshes | Geometry bytes |
| ------- | ---------------: | -------------------: | -----: | -------------: |
| 0       |              475 |              274,951 |    764 |     16,213,204 |
| props   |              416 |              275,186 |    659 |     16,275,160 |
| static  |              364 |              299,247 |    634 |     16,674,248 |
| 1       |              304 |              299,520 |    529 |     16,736,204 |

All four sustained 60 fps. Geometry bytes count unique mesh attribute and index arrays under
the Home root, excluding textures, caches and driver allocations. The static bake went from
1,334 inputs and 166 outputs to the same inputs and 36 outputs. Larger bounds reduce culling,
so submissions contain more triangles even though the scene still contains 316,207 triangles.
Median warm Home rebuild time rose from 27.1 to 31.1 ms across ten runs per variant, excluding
the following draw. Cold startup and iPad performance remain unmeasured.

Checked 16 paired views including night, wall fade and restoration. At most 25 of 2,764,800
pixels per view differed by more than 8/255 in any RGB channel. Both versions registered
109 colliders, 48 interactions and the same photo subjects. Sampled poses matched for the clock,
teddy, closet, fridge, kettle, chime, beckoning cat, pig and daruma. Eye and selfie modes opened
and closed. These checks did not cover saving a photo or playing through every interaction.

Try props first on the target device. Measure the scenery path separately in close views
and while rotating the camera before enabling it by default.
