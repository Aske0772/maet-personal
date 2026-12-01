import { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from './icons.jsx';

// Pull a bottom sheet down to close it, like a native sheet: from the handle always,
// from the content when it is scrolled to the top. Let go past a third of the way (or
// with a quick flick) and it closes; else it springs back.
export function usePullDown(onClose) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let g = null; // { y, t, top, dy, on }
    const start = (e) => {
      if (e.touches.length !== 1) return;
      const onHandle = !!e.target.closest?.('.sheet-handle');
      g = { y: e.touches[0].clientY, t: Date.now(), free: onHandle || el.scrollTop <= 0, dy: 0, on: false };
    };
    const move = (e) => {
      if (!g || !g.free) return;
      const dy = e.touches[0].clientY - g.y;
      if (!g.on && dy < 6) { if (dy < -6) g = null; return; }
      g.on = true;
      g.dy = Math.max(0, dy);
      e.preventDefault(); // the sheet follows the finger instead of scrolling
      el.style.transition = 'none';
      el.style.transform = `translateY(${g.dy}px)`;
    };
    const end = () => {
      if (!g?.on) { g = null; return; }
      const fast = g.dy > 40 && g.dy / (Date.now() - g.t) > 0.5;
      const gone = g.dy > Math.min(160, el.offsetHeight / 3) || fast;
      g = null;
      el.style.transition = 'transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1)';
      el.style.transform = gone ? 'translateY(100%)' : '';
      if (gone) setTimeout(() => close.current(), 160);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);
  return ref;
}

export function Sheet({ open, onClose, children, label }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return <SheetBody onClose={onClose} label={label}>{children}</SheetBody>;
}

function SheetBody({ onClose, label, children }) {
  const ref = usePullDown(onClose);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        ref={ref} className="sheet" role="dialog" aria-modal="true" aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" />
        {children}
      </div>
    </div>
  );
}

export function Stepper({ label, value, min = 1, max = 12, onChange, unit }) {
  return (
    <div className="stepper">
      <span className="stepper-label">{label}</span>
      <div className="stepper-controls">
        <button
          type="button" className="round" aria-label={`Færre ${label.toLowerCase()}`}
          disabled={value <= min} onClick={() => onChange(value - 1)}
        >
          <Minus size={18} />
        </button>
        <span className="stepper-value" aria-live="polite">
          {value}
          {unit && <small> {unit(value)}</small>}
        </span>
        <button
          type="button" className="round" aria-label={`Flere ${label.toLowerCase()}`}
          disabled={value >= max} onClick={() => onChange(value + 1)}
        >
          <Plus size={18} />
        </button>
      </div>
    </div>
  );
}

// Photos come from the recipe's own site. Before one has loaded the card shows the
// photo's main colour, so there is never a white gap; one that fails becomes the plate.
const failed = new Set();
const loaded = new Set();

// Fetch and decode photos ahead of the swipe (the next cards in the deck).
export function preloadImages(urls) {
  for (const url of urls) {
    if (!url || loaded.has(url) || failed.has(url)) continue;
    loaded.add(url);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.src = url;
    img.decode().catch(() => { loaded.delete(url); failed.add(url); });
  }
}

// Photo when we have one, otherwise a generated plate in the dish's own colour.
export function DishArt({ recipe, className = '' }) {
  const [broken, setBroken] = useState(() => failed.has(recipe.image));
  if (recipe.image && !broken) {
    return (
      <img
        className={`dish-art ${className}`} src={recipe.image} alt="" draggable="false"
        referrerPolicy="no-referrer" decoding="async"
        style={recipe.color ? { backgroundColor: recipe.color } : undefined}
        onError={() => { failed.add(recipe.image); setBroken(true); }}
      />
    );
  }
  const h = recipe.hue;
  return (
    <div
      className={`dish-art dish-art--gen ${className}`}
      style={{ '--h1': `${h}`, '--h2': `${(h + 28) % 360}` }}
      aria-hidden="true"
    >
      <span className="dish-emoji">{recipe.emoji}</span>
    </div>
  );
}
