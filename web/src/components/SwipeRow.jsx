import { useEffect, useRef, useState } from 'react';
import { gesture, pull, commits } from '../lib/swipe.js';
import { X } from './icons.jsx';

// Which row in a list was swiped to the left and now asks "Slet". Only one at a
// time; a tap anywhere else, or Escape, takes the question back.
export function useAsking() {
  const [asking, setAsking] = useState(null);
  useEffect(() => {
    if (!asking) return undefined;
    // A tap anywhere else only takes the question back: the click that follows it
    // must not also tick the row off or press a button under the finger.
    const away = (e) => {
      if (e.target.closest?.('.home-delete')) return;
      setAsking(null);
      const eat = (c) => { c.preventDefault(); c.stopPropagation(); };
      document.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', eat, true), 500);
    };
    const esc = (e) => { if (e.key === 'Escape') setAsking(null); };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', esc);
    };
  }, [asking]);
  return [asking, setAsking];
}

// A list row that can be swiped to the left: it fades and asks "Slet" at the right
// edge, where the swipe ended; one tap on that button removes it. label: what is removed, for screen readers.
export function SwipeRow({ className = '', label, asking, onAsk, onDelete, children }) {
  const [dx, setDx] = useState(0);
  const touch = useRef(null); // { x, y, kind } while a finger is down
  const swiped = useRef(false);
  const down = (e) => {
    if (asking) return;
    touch.current = { x: e.clientX, y: e.clientY, kind: null };
    swiped.current = false;
  };
  const move = (e) => {
    const t = touch.current;
    if (!t) return;
    const mx = e.clientX - t.x;
    t.kind ??= gesture(mx, e.clientY - t.y);
    if (t.kind !== 'swipe') return;
    swiped.current = true;
    setDx(pull(mx));
  };
  const up = () => {
    if (touch.current?.kind === 'swipe' && commits(dx)) onAsk();
    touch.current = null;
    setDx(0);
    // A swipe by finger ends without a click: forget it, so the first tap on Slet counts.
    setTimeout(() => { swiped.current = false; }, 0);
  };
  // The finger ended on a button: that was the end of a swipe, not a press.
  const swallow = (e) => {
    if (!swiped.current || e.target.closest?.('.home-delete')) return;
    swiped.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <li
      className={`${className} home-row ${asking ? 'is-asking' : ''} ${dx ? 'is-dragging' : ''}`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={swallow}
    >
      <span className="home-row-body" style={dx ? { transform: `translateX(${dx}px)` } : undefined} inert={asking ? '' : undefined}>
        {children}
      </span>
      {asking && (
        <button type="button" className="home-delete" onClick={onDelete} aria-label={`Slet ${label}`}>
          Slet
        </button>
      )}
    </li>
  );
}

// A search field with a × that empties it in one tap.
export function SearchField({ value, onChange, className, ...props }) {
  const ref = useRef(null);
  return (
    <span className="search-field">
      <input ref={ref} type="search" className={className} value={value} onChange={(e) => onChange(e.target.value)} {...props} />
      {value && (
        <button
          type="button" className="search-clear" aria-label="Ryd søgningen"
          onPointerDown={(e) => e.preventDefault()} // keep the keyboard open
          onClick={() => { onChange(''); ref.current?.focus(); }}
        >
          <X size={14} />
        </button>
      )}
    </span>
  );
}
