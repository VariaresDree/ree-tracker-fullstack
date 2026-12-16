// src/features/rankings/useOwnRowPin.js
//
// True while the learner's own row exists but is scrolled out of view, so the
// list can show a pinned copy (position: sticky, above the bottom bar). Without
// IntersectionObserver (old browsers, jsdom) it never pins. Attach `ref` to the
// own row's element.
import { useCallback, useEffect, useRef, useState } from 'react';

export default function useOwnRowPin() {
  const [pinned, setPinned] = useState(false);
  const observer = useRef(null);
  const ref = useCallback((el) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) { setPinned(false); return; }
    if (typeof IntersectionObserver === 'undefined') return;
    observer.current = new IntersectionObserver(([entry]) => setPinned(!entry.isIntersecting));
    observer.current.observe(el);
  }, []);
  useEffect(() => () => observer.current?.disconnect(), []);
  return [ref, pinned];
}
