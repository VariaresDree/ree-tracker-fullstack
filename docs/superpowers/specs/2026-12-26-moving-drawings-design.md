# Moving drawings: design

Phase 6 of the [improvement list](2026-12-22-improvement-list-and-phases.md) (C4, and C6 for the two pilot topics). The owner said
"Do step 6" on 2026-12-26. Pilot: **Algebra** and **Electric Circuits 1**.

## What a learner gets

A drawing in a lesson has sliders under it. Move one and the drawing, its figures and its words change at once: raise the load
resistance and watch the current slow down, tilt the lever until it balances, add acid until the mixture reaches 30%.

```
   [ the drawing ]
   Current 1.09 A   Terminal voltage 11.89 V        <- worked out as you move
   Load resistance            11 Ω
   ———————●—————————————
   Try this  Find the load that pulls the battery down to 11 V.
```

- **Try this:** one small question at a time, answered with the sliders. Reaching it ticks it, says why, and offers the next. It is
  the part that teaches: a slider alone is a toy.
- **It opens on the lesson's own numbers,** so the text, the caption and the worked example still match. **Reset** goes back to them.
- **Current you can see:** in the circuits, dots run along the wires, faster for more current and backwards when it reverses.
- Every subtopic of both topics gets one. Seven of Algebra's sixteen had no drawing at all.

## How

A figure is already data. A `move` beside it adds the sliders (`controls`), what they change (`at`), what to read off (`read`) and the
questions (`tasks`). Nothing else about a figure changes, so any of the other 48 lessons can take one a drawing at a time.

Six new kinds of drawing, for what a graph or a schematic can't show: a clock, a Venn diagram, bars, Pascal's triangle, tanks and a
lever.

## Rules

- **The arithmetic is the lesson's.** Each drawing is tested against the lesson's worked answer, and every setting of its sliders must
  draw without a gap. Every question must have an answer the sliders can reach, and none is answered before anything is moved.
- **Reads without seeing it.** Sliders are native ones with their value and unit spoken. Once moved, the drawing's description is made
  from the settings and the results.
- **Moving by itself can be stopped.** The dots have a Pause button and stay still for anyone who asks for less motion.
- Works offline, in every theme, and loads only with a lesson that has a drawing.

## Approaches

- **Add `move` to the figures we have (picked).** One small wrapper; every drawing stays in the lesson's file, beside its text, and its sliders are in
  `features/lessons/moves/<topic>.js`.
- **A separate component for each drawing.** Freer, but thirty of them would each need their own sliders, words and checks.
- **Outside simulations (PhET and others).** Turned down in the improvement list: not offline, not our numbers, no licence named.

## After the pilot

Nothing is recorded, so ask the learners whether they used them. The next batch goes by board weight: Electric Circuits 2, Electrical
Machinery 1, Power System Analysis.

**2026-12-29:** the owner asked for every topic. Each of the other 48 lessons got one, and five of them more: 54 in all, each on a drawing the
lesson already had. A test now holds each one to opening on exactly what its lesson drew.
