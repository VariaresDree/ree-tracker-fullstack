# Rewards: the art direction

![The samples](sheet.png)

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

And three for habits: **Lantern** (a ring that turns from dusk to dawn, with lanterns), **Laurel** (a wreath, a quill and a wax seal) and
**Parol** (capiz petals, bulbs and a star with long tails).

- **Uneven on purpose:** a large ornament at the lower left, a small one at the upper right, wisps that leave the ring.
- **Five grow with their level** (Mathematics, Electricity, Lantern, Laurel, Parol): the ring alone, then an orbit, then plates and a star, then wisps, lights and the second ornament. The
  outline changes each time, so colour is never the only sign.

## Badges

An emblem for what was earned, in a setting that grows with its level: a copper disc; silver with small wings; gold with wide wings
and a red gem; a superconductor with crystals, wings and a halo. One to four pips along the foot. A badge earned once has a jade
star setting, and one the reviewer gave a rose one with rays. All 58 are in the app (`ree-tracker/public/rewards/badges/`).

## Pictures

Ten people: six young engineers, one for each field, a surveyor in a hijab, a programmer, a professor and a lineworker. Eight
companions: a tarsier, a Philippine eagle, a carabao calf, a pawikan hatchling, a butanding, a workshop cat, a site dog and a robot. Large lit eyes, two
or three tones of hair, one shine, a background from the field. Skin runs from fair to brown.

## Banners

Morning on the terraces, the observatory, the floating laboratory, lantern night, a storm over the line, the breakwater, the glass
garden, the clockwork orchard, the forge valley, the library at night. Built-up skies, one light source, far things paler.
The lower left stays quiet, since the picture sits there. Eight lighter ones are everyone's: a plotting table, a sea of sines, a circuit
board and the hunter's stars, then a row of windmills on a northern beach, a long steel bridge, a proof left on the board and the field lines of a
small world. The subject of each stands right of the middle: the Leaderboard fades a banner out to the left, under the name.

## How they are drawn

- A coloured outline (never black), a gradient of two or three tones, one line of light, one of shade. Soft lights only behind an
  ornament, and inside the picture's edge, or the edge shows as a box.
- Each must read on black and on white, and at 52 px in a list.
- They stand still.
- `node scripts/rewards/draw.mjs`, from `ree-tracker/`, draws them all: `kit.mjs` has the brushes, crystals, stars and flowers;
  `badges.mjs`, `frames.mjs`, `avatars.mjs`, `scenes.mjs` and `starters.mjs` (four of the free banners) the pieces. Each picture loads only where it shows,
  and a device keeps it for up to 30 days: to replace one that is live, give the file a new name.

`sheet.png` is the first set of samples, from before the levels and habit frames were drawn.
