<a href="https://avioweave.github.io/"><img src="https://avioweave.github.io/brand/avioweave-icon-rounded.svg" width="32" height="32" alt="AvioWeave" align="left"></a>

# AvioWeave Automobiles

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


Cars, trucks and motorcycles for the county sim's roads. Part of the [AvioWeave](https://github.com/avioweave)
family. All AvioWeave libraries: https://github.com/avioweave and https://avioweave.github.io/

**See the family together:** [AvioWeave Sim](https://github.com/avioweave/sim) drives and flies a real
county (Warren County, Virginia); this repo supplies the ground-vehicle traffic/parked-car content for
its road network.

## Vision

Lewis's own wishlist (Dec 2026): *"We are also going to need a repo for watercraft, automobiles, parks
& rec..."* — this repo is the automobiles piece, split out as its own repo because road vehicles are a
genuinely distinct domain from aircraft ([avioweave/hangar](https://github.com/avioweave/hangar)) and
rail rolling stock ([avioweave/railroad](https://github.com/avioweave/railroad)).

- Eight road vehicle types as three.js meshes with three levels of detail
- Liveries/paint variety reusing lessons from [avioweave/liveries](https://github.com/avioweave/liveries)
  where applicable (that repo currently targets aircraft paint masks; a shared paint-mask approach for
  automobiles is an open question, not yet decided)
- Feeds Sim's road network (parked traffic first, moving traffic as a later step)

## Not in scope here
- Aircraft — [avioweave/hangar](https://github.com/avioweave/hangar)
- Rail rolling stock — [avioweave/railroad](https://github.com/avioweave/railroad)
- Watercraft — [avioweave/watercraft](https://github.com/avioweave/watercraft)
- Park/rec land-side facilities — [avioweave/parks](https://github.com/avioweave/parks)

Status: **0.1.0**, public on GitHub. [Live demo](https://avioweave.github.io/automobiles/).

## Quick start

```html
<script type="importmap">{ "imports": { "three": "https://unpkg.com/three@0.170.0/build/three.module.js" } }</script>
<script type="module">
import * as THREE from 'three';
import { generateVehicle, generateVehicleLOD } from './src/index.js';

const car = generateVehicle({ type: 'sedan', color: '#173a63', seed: 42, lod: 0 });
scene.add(car);

// or a THREE.LOD that swaps detail levels by camera distance automatically:
scene.add(generateVehicleLOD({ type: 'pickup', seed: 7 }));
</script>
```

Run the demo locally from the repo root: `python3 -m http.server 18799 --bind 127.0.0.1`, open
http://127.0.0.1:18799/docs/ (WebGL 2 needed). It has type, paint (12 presets, seeded random or custom hex), seed/randomize, LOD (or auto by
distance) and a lights-on toggle, plus scenes: one vehicle, LOD 0–2 side by side, every type together, a mixed
parking lot of 48 vehicles, and a 1,000-vehicle instanced-batch stress test.

## API

### `generateVehicle(input) → THREE.Group`

| Field | Type | Default | Notes |
|---|---|---|---|
| `type` | `sedan` `hatchback` `suv` `pickup` `work_truck` `minivan` `box_truck` `motorcycle` (or alias, e.g. `truck`, `cuv`) | random | Picks the body dimensions, LOD budgets and wheel count from [`src/catalog.js`](src/catalog.js). |
| `seed` | number | 0 | For a given type, the seed controls both the palette pick and lightness variation. |
| `color` | hex number, `'#rrggbb'` or `'random'` | from `PAINT_COLORS` by seed | Omit or use `'random'` for a weighted pick. Use a different seed for each vehicle. |
| `scale`, `length`, `width`, `height`, `wheelbase` | metres / multiplier | catalog defaults | Override the body's size directly. |
| `lod` | `0` `1` `2` | `0` | `0` = full detail (glass, trim, lights, mirrors, two-piece wheels). `1` drops mirrors. `2` is a simplified silhouette with tyre-only wheels for distant traffic. |
| `lightsOn` | boolean | `false` | Headlights/taillights emissive intensity. |
| `metalness`, `roughness` | 0–1 | 0.65 / 0.32 | Paint `MeshPhysicalMaterial` overrides; LOD 0 also gets a clearcoat layer. |

The group holds separate meshes for painted surfaces, trim, lights and wheels. Its `userData` includes
`spec` (the resolved, data-only description) and `triangles`. All levels share the same seeded paint.
The `PAINT_PRESETS` export contains `[name, hex, weight]` entries for building a colour selector.
The existing `PAINT_COLORS` export supplies the corresponding `[hex, weight]` pairs.

### Other entry points

- `generateVehicleLOD(input)` → `THREE.LOD` with all three levels (switch distances 14 m and 40 m).
- `createVehicleBatch(entries)` → one `THREE.InstancedMesh` (shared sedan silhouette and wheels, per-instance paint colour) for
  parked or distant traffic in a single draw call. `entries: [{ x, y, z, rotationY, scale, color }, ...]`.
- `resolveSpec(input)` (pure data) and the geometry builders `buildBodyGeometry`, `buildGlassGeometries`,
  `buildTrimGeometries`, `buildWheelGeometry`, `wheelPositions`, `buildProfile` — plain `THREE.BufferGeometry`/array
  output, usable without a renderer.
- Data tables include `CATALOG`, `TYPE_ALIASES`, `PAINT_PRESETS` and `PAINT_COLORS`.

## Vehicle types

| `type` | What you get | Notable features | Also accepts |
|---|---|---|---|
| `sedan` | 4-door sedan | raked windshield + sloped trunk, 4 side windows | car, saloon, coupe |
| `hatchback` | Compact hatchback | short/steep rear glass, shorter overall length | hatch |
| `suv` | SUV / crossover | boxier roofline, 3 window bays per side, taller ride height | suburban, crossover, cuv |
| `pickup` | Pickup truck | short cab, separate flat open bed, no rear glass | truck, pick-up |
| `work_truck` | Flatbed work truck | utility flatbed, dual rear wheels | flatbed, utility_truck |
| `minivan` | Three-row passenger van | short hood, long roof, three window bays per side | mini-van |
| `box_truck` | Enclosed delivery truck | full-height cargo box with rear doors, dual rear wheels | cube_truck |
| `motorcycle` | Two-wheeled motorcycle | fuel tank, saddle, forks and inline wheels | motorbike |

The `box_truck` key previously selected the flatbed. Use `work_truck` or `flatbed` to keep that shape.

Cars and trucks start with a lofted shell and a side-profile silhouette (nose → hood → windshield rake → roof → rear
glass/tailgate → bumper) built from each type's own control points in [`src/build.js`](src/build.js), with the
greenhouse (cabin) narrower than the fenders. Windows are flat glass panes fitted to that same profile so they never
clip through a sloped roof or windshield. Wheels (tyre + rim), headlights, taillights, grille, bumpers and mirrors are
separate meshes. The box truck adds a closed cargo body spanning its bed. The motorcycle has a dedicated
frame and tank in place of the cabin, with a simplified engine and wheels at distance.

## Levels of detail

| Type | LOD 0 triangles | LOD 1 | LOD 2 |
|---|---:|---:|---:|
| Sedan / hatchback | 1,088 | 632 | 108 |
| SUV / minivan | 1,092 | 636 | 108 |
| Pickup | 1,086 | 630 | 108 |
| Work truck | 1,338 | 786 | 156 |
| Box truck | 1,434 | 810 | 168 |
| Motorcycle | 1,324 | 368 | 132 |

## Performance and size

- The library uses ~32 KB of ES modules with no build step and depends on `three` as a peer.
  Each vehicle uses a single `MeshPhysicalMaterial` for paint.
- 1,000 vehicles via `createVehicleBatch`: 60,000 triangles in **1 draw call** using simplified open-ended tyres.

## Tests

```sh
npm test                                           # node --test: determinism, every type x LOD, triangle sanity,
                                                    # wheel counts, profile bounds, LOD wiring, batch instancing
python3 -m http.server 18799 --bind 127.0.0.1 &    # then, with Playwright available:
NODE_PATH=/path/to/node_modules node test/browser-demo.mjs http://127.0.0.1:18799 docs/screenshots
```

The browser check loads the demo in headless Chromium (SwiftShader, or `--gpu` for Vulkan), renders every type and
scene, fails on any page error or a flat-colour frame, measures the 1,000-vehicle stress scene and writes
`results.json`. Pass `--pages` with the live demo URL to check the published site. When editing library
modules, copy the updated files into `docs/src/` before running the tests.

## Limitations (honest list)

- v1 scope: parked/static traffic content for Sim's road network. No wheel rotation, suspension travel or moving
  animation yet.
- No real fender/wheel-well cutouts — wider-than-body track width is used instead so wheels read as visible discs
  rather than being swallowed by the body's lower edge.
- No license-plate, badge or brand geometry/decals by design (avoids drawing real trademarks).
- Liveries/paint-mask reuse from [avioweave/liveries](https://github.com/avioweave/liveries) is still an open
  question (see Vision above) — v1 ships flat/metallic solid paint only.

## License
MIT — see [LICENSE](LICENSE). three.js (MIT) is vendored for the demo only. See [docs/CREDITS.md](docs/CREDITS.md).
