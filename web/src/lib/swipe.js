// A finger moving over a row: is it a swipe to the left, or the page being scrolled?
export const SWIPE_START = 10;   // px before we decide what the finger is doing
export const SWIPE_COMMIT = 56;  // px to the left that counts as "I want to remove this"
export const SWIPE_MAX = 84;     // the row follows the finger no further than this

// 'swipe' once the finger has clearly moved sideways, 'scroll' once it has clearly
// moved up or down, null while it is still too early to tell.
export function gesture(dx, dy) {
  if (Math.abs(dx) < SWIPE_START && Math.abs(dy) < SWIPE_START) return null;
  return Math.abs(dx) > Math.abs(dy) * 1.5 ? 'swipe' : 'scroll';
}

// How far the row is drawn to the left for a finger dx away from where it started.
export const pull = (dx) => Math.max(-SWIPE_MAX, Math.min(0, dx));

export const commits = (dx) => dx <= -SWIPE_COMMIT;
