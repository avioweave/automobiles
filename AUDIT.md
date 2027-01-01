# Audit (2027-01-01)

Scope: verify the live Pages demo, verify real test coverage, and check whether the new
minivan / box_truck / motorcycle vehicle types (and the repo generally) are actually wired
into any consuming repo.

## Live demo
`https://avioweave.github.io/automobiles/` checked with a real headless Chromium
(`test/browser-demo.mjs --pages`, SwiftShader WebGL): every scene (each of the 8 types, all
LODs, the 48-vehicle mixed lot, the 1,000-vehicle instanced stress test) rendered with real
non-flat pixels, **zero console/page errors**. Stress scene: 1,000 vehicles / 60,000 tris / 1
draw call, ~2 ms/frame.

## Tests
`npm test` (node --test): **18/18 pass**, fresh clone, fresh `npm install`. Covers every type x
LOD, determinism by seed, wheel counts, LOD triangle ordering, batch instancing, and that the
`docs/` Pages copy uses the same source modules as the package (no silent fork). No bugs found
in the library itself — this is real, substantive coverage, not placeholder assertions.

## Consumption check — THE REAL FINDING
**`automobiles` (including the brand-new minivan, box_truck and motorcycle types) is not
imported or referenced by any of the three named candidate consumers:**
- `avioweave/sim` — no match for "automobiles" anywhere in source, package.json, or docs.
  Confirmed `web/js/vehicles.js` + `web/js/models/car-v2.js` are sim's own hand-rolled,
  independent sedan model (a single player-drivable car with its own headlight/material
  logic), entirely separate from this library. Sim has not adopted this repo at all.
- `avioweave/carnival` — no reference.
- `avioweave/heavy-equipment` — no reference (and out of scope anyway: that repo is
  construction/paving machinery, not road traffic).

This repo's own README explicitly states its v1 scope is "parked/static traffic content for
**Sim's road network**" and ships `createVehicleBatch()` specifically for that (1,000 vehicles
in one draw call) — i.e. it was built FOR sim, but sim was never actually switched over to use
it. Every new vehicle type this session (minivan/box_truck/motorcycle) lands in a catalog with
zero live consumers.

### Needs Lewis's decision
1. Should `avioweave/sim` migrate its parked/background traffic to
   `createVehicleBatch()`/`generateVehicleLOD()` from this repo instead of (or alongside) its
   own `car-v2.js`? This would be the first real consumer and is exactly the integration this
   repo's README already promises ("Feeds Sim's road network").
2. `sim` is a mature, shipped repo (tests, live demo, real player-facing car model) — per the
   org's no-direct-push-to-mature-repos convention, any such wiring belongs on a feature branch
   with Lewis's review, not a direct push. Not attempted here; flagging for a scoped follow-up
   task against `avioweave/sim` specifically.
3. The open paint-mask question already in the README (reuse `avioweave/liveries`'s approach
   vs. automobiles' own flat/metallic paint) is still unresolved and affects how a future sim
   integration would pick colors — worth deciding together with #1.

## Changes made this audit
None needed in this repo's code — library and demo are both solid. No commit required.
