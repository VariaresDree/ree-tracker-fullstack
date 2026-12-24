// src/theme/themes.js
//
// The 16 themes and each one's card surface (--bg-surface), which the browser bar and the
// phone header share. The colours themselves live in styles/index.css; their names and places
// in the picker in themeList.js, which only the picker loads. themeMeta.test.js keeps these
// in step with index.css and the pre-paint script in index.html.
export const META_COLOR = {
  dark: '#121826',
  light: '#ffffff',
  midnight: '#09090b',
  paper: '#fefce8',
  cyberpunk: '#1e1b4b',
  retrowave: '#3b0764',
  forest: '#064e3b',
  ocean: '#164e63',
  sakura: '#fce7f3',
  terminal: '#000000',
  organs: '#7f1d1d',
  math: '#1e40af',
  electrical: '#451a03',
  slate: '#253040',
  dusk: '#161f3e',
  contrast: '#ffffff',
};

export const DEFAULT_THEME = 'dark';

/** The id, or the default for one there isn't. */
export const knownTheme = (id) => (Object.hasOwn(META_COLOR, id ?? '') ? id : DEFAULT_THEME);
