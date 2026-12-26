// Draws the rewards (docs/design/rewards/README.md): node scripts/rewards/draw.mjs
// Each goes to public/rewards, where the app loads it when it shows.
import { mkdirSync, writeFileSync } from 'node:fs';
import { avatars } from './avatars.mjs';
import { moreAvatars } from './avatars-more.mjs';
import { badges } from './badges.mjs';
import { frames } from './frames.mjs';
import { moreFrames } from './frames-more.mjs';
import { plates } from './plates.mjs';
import { road } from './road.mjs';
import { scenes } from './scenes.mjs';
import { moreScenes } from './scenes-more.mjs';
import { starters } from './starters.mjs';

for (const [kind, pieces] of Object.entries({ medals: badges, frames: { ...frames, ...moreFrames }, banners: { ...scenes, ...starters, ...moreScenes }, pictures: { ...avatars, ...moreAvatars }, plates, scenery: { road } })) {
  const folder = `public/rewards/${kind}`; mkdirSync(folder, { recursive: true });
  let size = 0;
  for (const [name, draw] of Object.entries(pieces)) { const art = draw(); size += art.length; writeFileSync(`${folder}/${name}.svg`, art); }
  console.log(folder, Object.keys(pieces).length, 'files', Math.round(size / 1000), 'kB');
}
