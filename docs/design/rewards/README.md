# Rewards: the art direction

![What there is since 2026-12-26](sheet-2026-12-26.webp)

The owner's direction (2026-12-24): ornate and artistic, not plain; in the spirit of HoYoverse games and HoYoLAB; flat vector with a
little depth (2.5D); anime-style characters and scenery; across Mathematics, the engineering sciences and allied subjects, not mostly EE.

**Everything is our own.** The games are a reference for how rich a frame can be. No character, emblem, costume or drawing of theirs
is copied, traced or closely imitated, and no piece is named after one.

## Frames

One for each field, 240 across, the picture in the middle 66%.

| Field | Frame |
|---|---|
| Mathematics | A protractor ring, a golden spiral in a ringed sphere, an integral drawn as a gold ribbon |
| Thermodynamics | Frost climbs one side and fire runs down the other: a cold and a hot reservoir |
| Fluid mechanics | One long wave that breaks, and a pawikan riding it |
| Chemistry | A flask of light, a chain of atoms, honeycomb glass, leaves that took to it |
| Mechanics | Newton's garden: a branch in flower, a golden apple, gears at the roots |
| Electricity | Amethyst and gold, held together by one long arc |

Nine more since 2026-12-26: **Clockwork** (a watch opened from the back), **Library** (carved wood, ivy and an owl), **Voyager** (a ship's wheel),
**Sarimanok plume** (a wing of feathers, then the bird), **Bakunawa** (the sea serpent and its moon) and **Comet** grow with a badge; **Origami**,
**Prism**, **Daybreak** and **Summit** are earned once. Three are free: **Sampaguita**, **Brass** and **Chalk line**.

And three for habits: **Lantern** (a ring that turns from dusk to dawn, with lanterns), **Laurel** (a wreath, a quill and a wax seal) and
**Parol** (capiz petals, bulbs and a star with long tails).

- **Uneven on purpose:** a large ornament at the lower left, a small one at the upper right, wisps that leave the ring.
- **Eleven grow with their level**: the ring alone, then an orbit, then plates and a star, then wisps, lights and the second ornament. The
  outline changes each time, so colour is never the only sign.

## Badges

An emblem for what was earned, in a setting whose **shape is its group's** and whose metal is its level's:

| Group | Copper | Silver | Gold | Superconductor |
|---|---|---|---|---|
| Skill | A cut hexagon | with fins | with blades and a red gem | Violet, with crystals and a halo |
| Habit | A scalloped sun | with rays | with flames between them | Sunset, with a corona and the moon's quarters |
| Exams | A crest | (silver) | with laurel | Ice blue, with wings and a crystal crown |
| Together | An eight-pointed star | with ribbons | with pennants | Teal and rose, with fireworks |

One to four pips along the foot. A badge earned once has a jade star on a cloud, and one the reviewer gave rose petals and a bow. The road's
ten are kilometre markers, from plain stone to all of it at once. All 105 are in the app (`ree-tracker/public/rewards/medals/`).

## Pictures

Seventeen people and fifteen companions. The first ten people: six young engineers, one for each field, a surveyor in a hijab, a programmer, a professor and a lineworker. Eight
companions: a tarsier, a Philippine eagle, a carabao calf, a pawikan hatchling, a butanding, a workshop cat, a site dog and a robot. Large lit eyes, two
or three tones of hair, one shine, a background from the field. Skin runs from fair to brown. The later seven people hold what
they work with (a watch, a spyglass, a folded crane), and lean a little. The later companions: a maya, a pangolin, a kalaw, a tamaraw, a cloud rat,
a sarimanok and a bakunawa hatchling. Folk creatures come from the stories, not from any game's version of them.

## Banners

Morning on the terraces, the observatory, the floating laboratory, lantern night, a storm over the line, the breakwater, the glass
garden, the clockwork orchard, the forge valley, the library at night. Built-up skies, one light source, far things paler.
The lower left stays quiet, since the picture sits there. Eight lighter ones are everyone's: a plotting table, a sea of sines, a circuit
board and the hunter's stars, then a row of windmills on a northern beach, a long steel bridge, a proof left on the board and the field lines of a
small world. The subject of each stands right of the middle: the Leaderboard fades a banner out to the left, under the name.

Fourteen more since 2026-12-26, a few of them close to home: the perfect cone, the last jeepney, the moon-eater. `scenery/road.svg` is the road
itself, painted through the same points the app stands its markers on (`src/features/achievements/roadStops.js`).

## Title plates

A dark plate with ornate ends, one for each metal, one jade, one rose and the road's own. The middle stretches to the words, so only the ends
are drawn on.

## How they are drawn

- A coloured outline (never black), a gradient of two or three tones, one line of light, one of shade. Soft lights only behind an
  ornament, and inside the picture's edge, or the edge shows as a box.
- Each must read on black and on white, and at 52 px in a list.
- They stand still.
- `node scripts/rewards/draw.mjs`, from `ree-tracker/`, draws them all: `kit.mjs` has the brushes, crystals, stars and flowers;
  `badges.mjs`, `frames.mjs`, `avatars.mjs`, `scenes.mjs`, `starters.mjs` (four of the free banners), the three `-more.mjs` files (2026-12-26),
  `plates.mjs` and `road.mjs` the pieces. Each picture loads only where it shows,
  and a device keeps it for up to 30 days: to replace one that is live, give the file a new name.

`sheet.png` is the first set of samples, from before the levels and habit frames were drawn.
