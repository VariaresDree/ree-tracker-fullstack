# Rewards: the art direction

![The samples](sheet.png)

**The idea:** every reward is a real object, from the trade or from home, and what it shows is what was earned. If the same
drawing would suit a language app or a fitness app, it isn't finished.

| Earned for | Object | What it says |
|---|---|---|
| Days in a row | Insulator string | One disc more each level. The glaze changes as on real lines: brown and grey porcelain, green and blue glass |
| Days studied | Energy meter | The register reads the count itself |
| Balanced weeks | Phasor diagram | Three equal phasors, 120° apart: three subjects, no neutral current |
| EE | Core-type transformer | Fewer thick turns, more thin ones; polarity marks and the flux around the core |
| Mock boards | Panel meter | The needle past 70, the pass mark |
| Battle nights | Parol | And its frame and banner, the San Fernando giant lantern, lit by rotors |

**Levels:** copper winding, silver conductor, gold meter bezel, superconductor. The last is a field that has to bend around the
ring, which is what one does. Four studs at the foot say the level too, so colour is never the only sign.

## How they are drawn

- Flat inks and one dark outline, like an enamel pin or a screen print. No gradients, glow, sparkles, shields, ribbons, laurels,
  crowns or lightning bolts.
- **Inks:** outline `#1b1a22`, copper `#c26a35`, silver `#a9b3bf`, gold `#d49a2a`, cold blue `#8ea2f2`, porcelain `#7f3f2b`,
  meter cream `#f6ead0`. Phases are always red, yellow, blue.
- The engineering has to be right: a learner preparing for the board will look. The mimic board is a real main-tie-main with its
  tie open.
- Each must read on black and on white, and at 48 px (frames) and 32 px (badges).
- They stand still.

`node scripts/rewards/draw.mjs`, from `ree-tracker/`, draws them all. The files here are samples; the app gets the whole set with the
achievements phases.
