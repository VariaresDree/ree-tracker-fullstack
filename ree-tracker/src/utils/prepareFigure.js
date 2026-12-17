// A picture ready for a question: a phone photo or a screenshot scaled to a
// size that reads well zoomed in, on white, as small as it goes (the server
// takes 300 KB). A data URL, for POST /api/figures.
export const FIGURE_EDGE = 1200;
const TARGET_BYTES = 120 * 1024;
const MAX_BYTES = 300 * 1024;

// WebP first. Safari can't write WebP and gives a PNG instead, which is small
// for line art and large for a photo, so JPEG is there for that.
const ENCODINGS = [['image/webp', 0.9], ['image/webp', 0.75], ['image/jpeg', 0.8], ['image/jpeg', 0.6]];
const bytesOf = (dataUrl) => Math.floor(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);

export async function prepareFigure(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('That picture couldn’t be opened. Use a PNG, JPEG or WebP file.');
  }
  const scale = Math.min(1, FIGURE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // a drawing with no background must not turn black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  let best = null;
  for (const [type, quality] of ENCODINGS) {
    const url = canvas.toDataURL(type, quality);
    if (!best || url.length < best.length) best = url;
    if (bytesOf(best) <= TARGET_BYTES) break;
  }
  if (bytesOf(best) > MAX_BYTES) throw new Error('That picture is too detailed. Crop it to the figure alone.');
  return best;
}
