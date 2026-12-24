// src/theme/applyAppearance.js
//
// Puts a theme on the page: the data-theme attribute styles/index.css keys on
// (none for the default) and the browser's theme colour, so the status bar
// and the installed app's title bar match the theme instead of staying navy.
// index.html runs the same steps before first paint; the store's setTheme and
// MainLayout call this afterwards. applyLook does the same for the background
// and card style.
import { DEFAULT_THEME, knownTheme, META_COLOR } from './themes';

export function applyTheme(id) {
  const theme = knownTheme(id);
  const root = document.documentElement;
  if (theme === DEFAULT_THEME) root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLOR[theme]);
  return theme;
}

// A learner's look (Settings › Look): their pattern in place of the theme's (`vars`, its CSS,
// from theme/backgrounds.js), its strength and the card style.
export const DEFAULT_LOOK = { background: null, vars: null, strength: 'clear', card: 'standard' };
const VARS = ['--bg-mask', '--bg-size', '--bg-position', '--bg-repeat'];

export function applyLook({ vars, strength, card } = DEFAULT_LOOK) {
  const root = document.documentElement;
  const mark = (name, value) => (value ? root.setAttribute(name, value) : root.removeAttribute(name));
  mark('data-texture', strength === 'clear' ? null : strength);
  mark('data-card', card === 'standard' ? null : card);
  for (const v of VARS) {
    if (vars?.[v]) root.style.setProperty(v, vars[v]);
    else root.style.removeProperty(v);
  }
}

/** The look kept on this device. Before 2026-12-24 there was only Textured or Plain (`ree-texture`). */
export function savedLook() {
  try {
    const look = JSON.parse(localStorage.getItem('ree-look'));
    if (look) return { ...DEFAULT_LOOK, ...look };
    return localStorage.getItem('ree-texture') === 'off' ? { ...DEFAULT_LOOK, strength: 'off' } : DEFAULT_LOOK;
  } catch {
    return DEFAULT_LOOK;
  }
}
