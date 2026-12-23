// src/features/people/PhotoPlacer.jsx
//
// Fit a photo to the picture circle: drag it (or the arrow keys), and zoom.
import { useRef } from 'react';
import { BOX, MAX_ZOOM, placed, zoomed } from './crop';

const STEP = 10;
const ARROWS = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };

export default function PhotoPlacer({ photo, place, onPlace }) {
  const from = useRef(null); // where a drag began
  const at = placed(photo, place);
  const move = (x, y) => {
    const next = placed(photo, { zoom: place.zoom, x, y });
    onPlace({ zoom: place.zoom, x: next.x, y: next.y });
  };
  return (
    <div className="flex flex-col items-center gap-5">
      <div
        role="group"
        aria-label="Place your photo. Drag it, or use the arrow keys."
        tabIndex={0}
        onKeyDown={(e) => {
          const by = ARROWS[e.key];
          if (!by) return;
          e.preventDefault();
          move(at.x + by[0], at.y + by[1]);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          from.current = { px: e.clientX, py: e.clientY, x: at.x, y: at.y };
        }}
        onPointerMove={(e) => { if (from.current) move(from.current.x + e.clientX - from.current.px, from.current.y + e.clientY - from.current.py); }}
        onPointerUp={() => { from.current = null; }}
        onPointerCancel={() => { from.current = null; }}
        className="relative overflow-hidden rounded-full bg-surface3 cursor-grab active:cursor-grabbing touch-none select-none max-w-full"
        style={{ width: BOX, height: BOX }}
      >
        <img
          src={photo.src}
          alt=""
          draggable="false"
          className="absolute left-1/2 top-1/2 max-w-none pointer-events-none"
          style={{ width: photo.w * at.scale, height: photo.h * at.scale, transform: `translate(calc(-50% + ${at.x}px), calc(-50% + ${at.y}px))` }}
        />
      </div>
      <label className="w-full max-w-64 flex items-center gap-3 min-h-11 text-sm text-textMain">
        Zoom
        <input type="range" min={1} max={MAX_ZOOM} step={0.05} value={place.zoom} onChange={(e) => onPlace(zoomed(photo, place, Number(e.target.value)))} className="flex-1 min-h-11 accent-[var(--accent)] cursor-pointer" />
      </label>
      <p className="text-xs text-muted2 text-center">Drag the photo to place it. Only this circle is sent, and others see it as soon as you use it.</p>
    </div>
  );
}
