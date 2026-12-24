// Draws the rewards (docs/design/rewards/README.md): node scripts/rewards/draw.mjs [out folder]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { frames } from './frames.mjs';

const OUT = process.argv[2] || '../docs/design/rewards';
const more = async (file, key) => (existsSync(new URL(file, import.meta.url)) ? (await import(file))[key] : {});
const pieces = { ...frames, ...(await more('./avatars.mjs', 'avatars')), ...(await more('./scenes.mjs', 'scenes')) };
mkdirSync(OUT, { recursive: true });
for (const [name, draw] of Object.entries(pieces)) { const art = draw(); writeFileSync(`${OUT}/${name}.svg`, art); console.log(name, art.length); }
