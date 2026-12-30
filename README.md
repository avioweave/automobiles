<a href="https://avioweave.github.io/"><img src="https://avioweave.github.io/brand/avioweave-icon-rounded.svg" width="32" height="32" alt="AvioWeave" align="left"></a>

# AvioWeave Automobiles

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


Cars and trucks for the county sim's roads. Part of the [AvioWeave](https://github.com/avioweave)
family. All AvioWeave libraries: https://github.com/avioweave and https://avioweave.github.io/

**See the family together:** [AvioWeave Sim](https://github.com/avioweave/sim) drives and flies a real
county (Warren County, Virginia); this repo supplies the ground-vehicle traffic/parked-car content for
its road network.

## Vision

Lewis's own wishlist (Dec 2026): *"We are also going to need a repo for watercraft, automobiles, parks
& rec..."* — this repo is the automobiles piece, split out as its own repo because road vehicles are a
genuinely distinct domain from aircraft ([avioweave/hangar](https://github.com/avioweave/hangar)) and
rail rolling stock ([avioweave/railroad](https://github.com/avioweave/railroad)).

- Cars and trucks (sedans, pickups, SUVs, work trucks) as three.js meshes, multiple LODs
- Liveries/paint variety reusing lessons from [avioweave/liveries](https://github.com/avioweave/liveries)
  where applicable (that repo currently targets aircraft paint masks; a shared paint-mask approach for
  automobiles is an open question, not yet decided)
- Feeds Sim's road network (parked traffic first, moving traffic as a later step)

## Not in scope here
- Aircraft — [avioweave/hangar](https://github.com/avioweave/hangar)
- Rail rolling stock — [avioweave/railroad](https://github.com/avioweave/railroad)
- Watercraft — [avioweave/watercraft](https://github.com/avioweave/watercraft)
- Park/rec land-side facilities — [avioweave/parks](https://github.com/avioweave/parks)

## License
MIT — see [LICENSE](LICENSE).
