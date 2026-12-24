// Draws the rewards (docs/design/rewards/README.md): node scripts/rewards/draw.mjs
// The badges go to public/rewards/badges, where the app loads them; the rest are samples
// for docs/design/rewards until the phase that uses them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { avatars } from './avatars.mjs';
import { badges } from './badges.mjs';
import { frames } from './frames.mjs';
import { scenes } from './scenes.mjs';

function write(folder, pieces) {
  mkdirSync(folder, { recursive: true });
  let size = 0;
  for (const [name, draw] of Object.entries(pieces)) { const art = draw(); size += art.length; writeFileSync(`${folder}/${name}.svg`, art); }
  console.log(folder, Object.keys(pieces).length, 'files', Math.round(size / 1000), 'kB');
}
write('public/rewards/badges', badges);
write('../docs/design/rewards', { ...frames, ...avatars, ...scenes });
