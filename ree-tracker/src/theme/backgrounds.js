// src/theme/backgrounds.js
//
// The patterns a learner can put behind the page in place of their theme's own (Settings ›
// Look). Loaded with the picker, not the app: the pick keeps its own CSS (`vars`), which
// applyLook and the script in index.html put on <html>. Shapes only: the theme's ink paints
// them at the theme's strength (styles/index.css, PAGE TEXTURES), so any pattern reads on any
// theme. Tiles: scripts/brand/build-textures.mjs.
const tile = (name, size, more = {}) => ({ '--bg-mask': `url("/textures/${name}.svg")`, '--bg-size': size, '--bg-position': '0 0', '--bg-repeat': 'repeat', ...more });
const lines = (mask, size) => ({ '--bg-mask': mask, '--bg-size': size, '--bg-position': '0 0', '--bg-repeat': 'repeat' });

export const BACKGROUNDS = [
  { id: 'phasors', label: 'Phasors', vars: tile('phasors', '240px 200px') },
  { id: 'lines', label: 'Transmission lines', vars: tile('lines', '320px 200px') },
  { id: 'formulas', label: 'Formulas', vars: tile('formulas', '260px 260px') },
  { id: 'capiz', label: 'Capiz windows', vars: tile('capiz', '120px 120px') },
  { id: 'pcb', label: 'Circuit board', vars: tile('pcb', '160px 160px') },
  { id: 'blueprint', label: 'Blueprint', vars: lines('linear-gradient(rgb(0 0 0 / 0.45) 1px, transparent 1px), linear-gradient(90deg, rgb(0 0 0 / 0.45) 1px, transparent 1px), linear-gradient(#000 1px, transparent 1px), linear-gradient(90deg, #000 1px, transparent 1px)', '20px 20px, 20px 20px, 100px 100px, 100px 100px') },
  { id: 'graph', label: 'Graph paper', vars: lines('linear-gradient(#000 1px, transparent 1px), linear-gradient(90deg, #000 1px, transparent 1px)', '24px 24px') },
  { id: 'dots', label: 'Dots', vars: lines('radial-gradient(circle, #000 1.1px, transparent 1.6px)', '28px 28px') },
  { id: 'topo', label: 'Contours', vars: tile('topo', '240px 240px') },
  { id: 'waves', label: 'Waves', vars: tile('waves', '120px 36px') },
  { id: 'hex', label: 'Honeycomb', vars: tile('hex', '27.7px 48px') },
  { id: 'stars', label: 'Stars', vars: tile('stars', '280px 280px') },
  { id: 'petals', label: 'Petals', vars: tile('petals', '260px 260px') },
  { id: 'cells', label: 'Cells', vars: tile('cells', '200px 200px') },
  { id: 'fibre', label: 'Paper fibre', vars: tile('fibre', '220px 220px') },
  { id: 'horizon', label: 'Horizon', vars: tile('synth-grid', '100% 42%', { '--bg-position': '0 100%', '--bg-repeat': 'no-repeat' }) },
  { id: 'scanlines', label: 'Scanlines', vars: lines('repeating-linear-gradient(#000 0 1px, transparent 1px 3px)', 'auto') },
];
