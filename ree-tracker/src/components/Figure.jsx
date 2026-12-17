// src/components/Figure.jsx
// A picture in a question, choice or explanation (@ree/shared/figures),
// rendered by LatexRenderer. It sits on white paper in either theme, since a
// handout's drawing is black ink. Its space is kept before it loads. Tapping
// it opens it full screen with zoom: a circuit is hard to read at 375 px.
import { Suspense, lazy, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { parseFigurePath } from '@ree/shared/figures';
import { Modal } from './ui';

const ZoomableImage = lazy(() => import('./ZoomableImage'));

// px; a choice's picture is smaller, so the four fit a phone.
const MAX_HEIGHT = 320;
const CHOICE_HEIGHT = 140;
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
// Raster only. A data: picture is a pack's, shown in its preview before it is saved.
const DATA_IMAGE = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;

/** Whether an image address may be shown: ours, or a picture held in the text itself. Never another site's. */
// eslint-disable-next-line react-refresh/only-export-components
export const isFigureSrc = (src) => !!parseFigurePath(src) || DATA_IMAGE.test(src || '');

// On the web the site's own address, which Vercel caches (vercel.json). The
// Android app's pages aren't on that site, so it asks the API.
const urlOf = (src) => (src.startsWith('/figures/') && Capacitor.isNativePlatform() ? `${BACKEND_URL}/api${src}` : src);

export default function Figure({ src, alt, zoomable = true }) {
  const [open, setOpen] = useState(false);
  const [tries, setTries] = useState(0);
  const [failed, setFailed] = useState(false);
  if (!isFigureSrc(src)) return alt ? <span>[{alt}]</span> : null;

  const size = parseFigurePath(src);
  const tallest = zoomable ? MAX_HEIGHT : CHOICE_HEIGHT;
  const width = size ? Math.min(size.width, Math.round((tallest * size.width) / size.height)) : null;
  const box = 'figure my-2 block max-w-full rounded-[var(--radius-default)] border border-border2 bg-white p-2';

  if (failed) {
    const text = <>Picture didn’t load{alt ? `: ${alt}` : ''}.</>;
    if (!zoomable) return <span className="figure text-sm text-muted2">{text}</span>;
    return (
      <span className="figure my-2 block text-sm text-muted2">
        {text}{' '}
        <button type="button" className="font-semibold text-[var(--accent-text)] underline cursor-pointer min-h-11" onClick={() => { setFailed(false); setTries((n) => n + 1); }}>Try again</button>
      </span>
    );
  }

  const picture = (
    <img
      key={tries}
      src={urlOf(src)}
      alt={alt || 'Picture for this question'}
      width={size?.width}
      height={size?.height}
      decoding="async"
      draggable="false"
      onError={() => setFailed(true)}
      className={size ? 'block h-auto w-full' : `block max-w-full ${zoomable ? 'max-h-80' : 'max-h-36'}`}
    />
  );
  // 18px: the box's padding and border, so the picture itself gets its width.
  const style = width ? { width: `min(100%, ${width + 18}px)` } : { width: 'fit-content' };
  if (!zoomable) return <span className={box} style={style}>{picture}</span>;
  return (
    <>
      <button type="button" className={`${box} cursor-zoom-in`} style={style} onClick={() => setOpen(true)} aria-label={`Enlarge picture: ${alt || 'for this question'}`}>
        {picture}
      </button>
      {open && (
        <Modal open onClose={() => setOpen(false)} fullscreen title="Picture">
          <div className="min-h-0 flex-1">
            <Suspense fallback={null}><ZoomableImage src={urlOf(src)} alt={alt} paper /></Suspense>
          </div>
        </Modal>
      )}
    </>
  );
}
