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

// Swipe in from the left edge to go back, like a pushed page on iPhone: the page
// follows the finger and shows the page it goes back to under it (`under`), which
// slides in from a little to the left. Past a third of the width (or with a flick)
// it goes back; else it springs into place. onBack null: an ordinary page.
const EDGE_PX = 28;
export function PushPage({ under = null, onBack, className = 'page', children }) {
  const [el, ref] = useState(null);
  const [underEl, underRef] = useState(null);
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    if (!el) return undefined;
    let g = null; // { x, y, t, on, dx, w }
    const reset = () => {
      for (const k of ['transition', 'transform', 'boxShadow', 'background', 'minHeight', 'position', 'zIndex']) el.style[k] = '';
      if (underEl) underEl.style.cssText = '';
    };
    const paint = (dx) => {
      const p = dx / g.w;
      el.style.transform = `translateX(${dx}px)`;
      if (underEl) {
        underEl.style.transform = `translateX(${-28 * (1 - p)}%)`;
        underEl.style.filter = `brightness(${0.9 + 0.1 * p})`;
      }
    };
    const start = (e) => {
      const t = e.touches[0];
      // Not when a sheet or a dish is open on top of the page.
      const covered = document.querySelector('[role="dialog"]');
      g = back.current && !covered && e.touches.length === 1 && t.clientX <= EDGE_PX ? { x: t.clientX, y: t.clientY, t: Date.now(), on: false, dx: 0 } : null;
    };
    const lift = () => {
      const box = (el.closest('.main') ?? document.documentElement).getBoundingClientRect();
      g.w = el.offsetWidth;
      Object.assign(el.style, {
        position: 'relative', zIndex: '1', background: 'var(--bg)', minHeight: `${box.height}px`,
        boxShadow: '-14px 0 30px -16px rgba(0, 0, 0, 0.35)', transition: 'none'
      });
      if (underEl) {
        Object.assign(underEl.style, {
          display: 'block', top: `${box.top}px`, left: `${box.left}px`, width: `${box.width}px`, height: `${box.height}px`, transition: 'none'
        });
      }
    };
    const move = (e) => {
      if (!g) return;
      const dx = e.touches[0].clientX - g.x;
      const dy = e.touches[0].clientY - g.y;
      if (!g.on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > dx) { g = null; return; } // a scroll
        if (dx < 8) return;
        g.on = true;
        lift();
      }
      e.preventDefault();
      g.dx = Math.max(0, dx);
      paint(g.dx);
    };
    const end = () => {
      if (!g?.on) { g = null; return; }
      const gone = g.dx > g.w / 3 || (g.dx > 40 && g.dx / (Date.now() - g.t) > 0.5);
      const ease = 'transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), filter 0.22s ease';
      el.style.transition = ease;
      if (underEl) underEl.style.transition = ease;
      paint(gone ? g.w : 0);
      g = null;
      setTimeout(() => {
        if (gone) back.current?.();
        reset();
      }, 210);
    };
    // On the document: the edge is outside the page's own padding box.
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', end);
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', end);
      reset();
    };
  }, [el, underEl]);
  return (
    <>
      {under && onBack && <div className="push-under" ref={underRef} aria-hidden="true" inert="">{under}</div>}
      <div className={className} ref={ref}>{children}</div>
    </>
  );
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
