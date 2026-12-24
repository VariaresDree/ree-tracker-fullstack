// @vitest-environment jsdom
// One list of themes: the picker, the browser's theme colour and the
// pre-paint script must agree with the themes styles/index.css defines.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { META_COLOR } from './themes';
import { THEMES } from './themeList';
import { applyLook, applyTheme, DEFAULT_LOOK, savedLook } from './applyAppearance';
import { BACKGROUNDS } from './backgrounds';

const css = fs.readFileSync(path.resolve(process.cwd(), 'src/styles/index.css'), 'utf8');
const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const cssThemes = Object.fromEntries([...css.matchAll(/(:root|\[data-theme="([a-z]+)"\])\s*\{([^}]*)\}/g)]
  .map((m) => [m[2] || 'dark', m[3]]));

describe('themes', () => {
  it('lists exactly the themes index.css defines', () => {
    expect(THEMES.map((t) => t.id).sort()).toEqual(Object.keys(cssThemes).sort());
    expect(Object.keys(META_COLOR).sort()).toEqual(Object.keys(cssThemes).sort());
  });

  it("each theme's browser colour is its card surface", () => {
    for (const [id, color] of Object.entries(META_COLOR)) {
      const surface = cssThemes[id].match(/--bg-surface:\s*(#[0-9a-f]{6})/i)?.[1].toLowerCase();
      expect(color, id).toBe(surface);
    }
  });

  it('the pre-paint script in index.html uses the same colours', () => {
    const map = JSON.parse(html.match(/var META = (\{[^}]*\});/)[1]);
    expect(map).toEqual(META_COLOR);
  });

  it('applyTheme sets data-theme (none for the default) and the theme colour', () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000000">';
    applyTheme('ocean');
    expect(document.documentElement.getAttribute('data-theme')).toBe('ocean');
    expect(document.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe(META_COLOR.ocean);
    applyTheme('dark');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(applyTheme('no-such-theme')).toBe('dark');
  });

  // The script in the page and applyLook must leave <html> the same, or the first paint
  // shows one look and the app another.
  const bare = () => { const r = document.documentElement; r.removeAttribute('data-texture'); r.removeAttribute('data-card'); r.removeAttribute('style'); };
  const seen = () => { const r = document.documentElement; return { texture: r.getAttribute('data-texture'), card: r.getAttribute('data-card'), mask: r.style.getPropertyValue('--bg-mask'), size: r.style.getPropertyValue('--bg-size') }; };
  const boot = () => new Function(html.match(/<script>\s*(\(function\(\) \{\s*try \{\s*var META[\s\S]*?\}\)\(\);)/)[1])();
  const LOOKS = [DEFAULT_LOOK, { background: 'capiz', vars: BACKGROUNDS.find((b) => b.id === 'capiz').vars, strength: 'soft', card: 'glass' }, { ...DEFAULT_LOOK, strength: 'off', card: 'flat' }];
  it.each(LOOKS)('the look %j is the same before first paint and after', (look) => {
    bare();
    localStorage.setItem('ree-look', JSON.stringify(look));
    boot();
    const first = seen();
    bare();
    applyLook(look);
    expect(seen()).toEqual(first);
    expect(first).toMatchObject({ texture: look.strength === 'clear' ? null : look.strength, card: look.card === 'standard' ? null : look.card, mask: look.vars?.['--bg-mask'] ?? '' });
    applyLook(DEFAULT_LOOK);
    expect(seen()).toEqual({ texture: null, card: null, mask: '', size: '' });
    localStorage.removeItem('ree-look');
  });

  it('Plain, from before there were patterns, is still Off', () => {
    localStorage.removeItem('ree-look');
    localStorage.setItem('ree-texture', 'off');
    expect(savedLook()).toEqual({ ...DEFAULT_LOOK, strength: 'off' });
    bare();
    boot();
    expect(seen().texture).toBe('off');
    localStorage.setItem('ree-look', 'not json');
    expect(savedLook()).toEqual(DEFAULT_LOOK);
    localStorage.clear();
    bare();
  });
});
