// src/hooks/useAppearance.js
// Keeps the page in the chosen theme and background (Settings › Look):
// the data-theme, data-texture and data-card attributes on <html> that
// styles/index.css keys on, and the pattern's own CSS. The pre-paint script in index.html applies them first; this
// re-applies them when the store restores or changes them. Used by every
// layout that stands on its own: MainLayout, and the full-screen /focus page.
import { useEffect } from 'react';
import { useStore } from '../store/useStore';
import { applyLook, applyTheme } from '../theme/applyAppearance';

export function useAppearance() {
  // The theme alone: the UI slice also holds the sidebar's collapse, and the
  // whole shell re-rendered when it toggled.
  const theme = useStore((s) => s.theme);
  const look = useStore((s) => s.look);

  useEffect(() => {
    let stored = null;
    try { stored = localStorage.getItem('ree-theme'); } catch { /* storage unavailable */ }
    applyTheme(theme || stored || 'dark');
  }, [theme]);
  useEffect(() => {
    applyLook(look);
  }, [look]);
}
