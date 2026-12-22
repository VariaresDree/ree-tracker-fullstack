// src/hooks/useScrolledPast.js
// Whether the page has scrolled down more than `px`. Re-renders only when that changes.
import { useSyncExternalStore } from 'react';

const subscribe = (onChange) => {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => window.removeEventListener('scroll', onChange);
};

export default function useScrolledPast(px) {
  return useSyncExternalStore(subscribe, () => window.scrollY > px, () => false);
}
