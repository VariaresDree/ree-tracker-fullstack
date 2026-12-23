// src/features/people/crop.js
//
// Where a photo sits in the picture circle. Pure. `x` and `y` are how far its
// middle is from the circle's, in screen pixels.
export const BOX = 256; // the circle on screen
export const MAX_ZOOM = 4;

const clamp = (n, most) => Math.min(most, Math.max(-most, n)) || 0;

/** The photo's scale and place, never leaving part of the circle empty. */
export function placed({ w, h }, { zoom, x, y }) {
  const scale = (BOX / Math.min(w, h)) * zoom;
  return { scale, x: clamp(x, (w * scale - BOX) / 2), y: clamp(y, (h * scale - BOX) / 2) };
}

/** The square of the photo that shows, in its own pixels. */
export function cutOf(photo, place) {
  const { scale, x, y } = placed(photo, place);
  const side = BOX / scale;
  return { sx: (photo.w - side) / 2 - x / scale, sy: (photo.h - side) / 2 - y / scale, side };
}

/** The same place at another zoom, keeping what is in the middle there. */
export function zoomed(photo, place, zoom) {
  const at = placed(photo, place);
  const by = zoom / place.zoom;
  const next = placed(photo, { zoom, x: at.x * by, y: at.y * by });
  return { zoom, x: next.x, y: next.y };
}
