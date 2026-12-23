import { prefersReducedMotion } from '../../motion/presets';

/** Scroll a section to the top and move the keyboard there (OnThisPage's links, and a shape found by search). */
export function jumpTo(id) {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView?.({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  target.focus?.({ preventScroll: true });
}
