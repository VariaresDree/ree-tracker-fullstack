# Units and tools: design

Phase 5 of the approved [improvement list](2026-12-22-improvement-list-and-phases.md): D1 to D6, in batches. The owner's priorities: conversions across SI, metric and English units first, ESAS thermodynamics and mechanics as much as electrical, always show the multiplier and the formula, and never call a half-typed number an error.

## Batch 1: finding things, and one shape for every tool

- **One search** above every view: units, tools, shapes, prefixes and constants, matching every word in any order, and what a tool is for as well as its name. A constant shows its value in the results.
- **Tools by the kind of problem:** circuits, machines, power systems, thermodynamics and fluids, mechanics of materials, economics, every subject. Pinned tools and the last four used come first, on this device.
- **One screen for every new tool:** leave one value blank and it's solved for (or pick it under Find); a drawing where one helps, redrawn as the numbers change; the formula, then the formula with your numbers in it; copy the answer or open the sum in the calculator; and board problems on that topic.

### The first new tools

Series and parallel RLC with resonance, motor speed and slip, transformer ratio and regulation, power-factor correction, voltage drop, compound-interest factors, ideal gas and its processes, Bernoulli with Reynolds and head loss, stress, strain and simple beams.

Every number is checked against a published value, and each tool takes SI or English units.

## Batch 2: the older tools, the calculator and drill

Per unit and three-phase move to the same screen. The power triangle, phasor, Δ and Y, resistor colours, wire gauge and the equivalents keep their own: each is a picture or a table more than a formula.

Complex numbers, equation solver, nCr and nPr, base-N; and quick "convert this" rounds that don't count toward progress.

## How

- `toolList.js` holds names, groups and search words. `everything.js` is the search. Both are light, so the tools and the shapes' drawings still load only when opened.
- A tool is data for one form (its fields, its equation solved for each, its working), not another hand-made screen.

## Approaches

- **A tool described as data (picked), or a screen each.** There are eight hand-made screens; nine more would each repeat the fields, the working and the errors.
- **One search box above the views (picked), or one in each view.** Someone looking for "gas constant" shouldn't have to know which view it's in.
