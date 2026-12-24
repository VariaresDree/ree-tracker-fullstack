// Draws the rewards (docs/design/rewards/README.md): node scripts/rewards/draw.mjs
// Each goes to public/rewards, where the app loads it when it shows.
import { mkdirSync, writeFileSync } from 'node:fs';
import { avatars } from './avatars.mjs';
import { badges } from './badges.mjs';
import { frames } from './frames.mjs';
import { scenes } from './scenes.mjs';
import { starters } from './starters.mjs';

for (const [kind, pieces] of Object.entries({ badges, frames, banners: { ...scenes, ...starters }, pictures: avatars })) {
  const folder = `public/rewards/${kind}`; mkdirSync(folder, { recursive: true });
  let size = 0;
  for (const [name, draw] of Object.entries(pieces)) { const art = draw(); size += art.length; writeFileSync(`${folder}/${name}.svg`, art); }
  console.log(folder, Object.keys(pieces).length, 'files', Math.round(size / 1000), 'kB');
}
