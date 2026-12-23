import { useState } from 'react';

/** The views opened so far: each is kept once it has been, so what's typed in one is there after a look at another. */
export function useOpened(current) {
  const [opened, setOpened] = useState(() => new Set([current]));
  if (!opened.has(current)) setOpened(new Set([...opened, current]));
  return opened;
}
