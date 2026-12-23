// src/features/people/photoFile.js
//
// A photo from the device: opened, then drawn as the small square that is sent.
// The original stays here, with whatever it says about where it was taken.
import { cutOf } from './crop';

const EDGE = 192;
const MAX_BYTES = 40 * 1024; // the server's limit (utils/photos.js)

/** { src, w, h, img, close }: `src` to show, `img` to draw from. Rejects when it isn't a picture this device can open. */
export async function openPhoto(file) {
  const src = URL.createObjectURL(file);
  const close = () => URL.revokeObjectURL(src);
  try {
    // One picture element to show and to draw from, so a phone photo that is
    // stored on its side is turned the same way in both.
    const img = new Image();
    img.src = src;
    await img.decode();
    return { src, w: img.naturalWidth, h: img.naturalHeight, img, close };
  } catch (err) {
    close();
    throw err;
  }
}

/** The part of the photo in the circle, as base64 JPEG. */
export function jpegOf(photo, place) {
  const { sx, sy, side } = cutOf(photo, place);
  const canvas = document.createElement('canvas');
  canvas.width = EDGE;
  canvas.height = EDGE;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // a see-through picture must not turn black
  ctx.fillRect(0, 0, EDGE, EDGE);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo.img, sx, sy, side, side, 0, 0, EDGE, EDGE);
  let data = '';
  for (const quality of [0.85, 0.7, 0.5]) {
    data = canvas.toDataURL('image/jpeg', quality).split(',')[1];
    if ((data.length * 3) / 4 <= MAX_BYTES) break;
  }
  return data;
}
