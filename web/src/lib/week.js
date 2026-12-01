// The week's dishes laid out on seven evenings, Monday first (0 = Monday … 6 = Sunday).
// A plan item covers `days` evenings: `nights` lists them (they need not follow each
// other: cook on Wednesday, eat the rest on Saturday); older items carry only `day`,
// the first of `days` evenings in a row. Items without evenings, or whose evenings
// are taken, go on the first free evenings.

export const DAY_SHORT = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'];
export const DAY_NAMES = ['Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag', 'Søndag'];

const range = (start, len) => Array.from({ length: len }, (_, i) => start + i);
const sorted = (xs) => [...xs].sort((a, b) => a - b);
const clampStart = (start, len) => Math.max(0, Math.min(start, 7 - len));

// The evenings an item asks for, or null when it has none (or they do not add up).
export function nightsOf(item) {
  if (Array.isArray(item.nights) && item.nights.length === item.days
    && item.nights.every((d) => Number.isInteger(d) && d >= 0 && d < 7) && new Set(item.nights).size === item.days) {
    return sorted(item.nights);
  }
  if (Number.isInteger(item.day) && item.day >= 0 && item.day + item.days <= 7) return range(item.day, item.days);
  return null;
}

const allFree = (taken, nights) => nights.every((d) => d >= 0 && d < 7 && taken[d] == null);
const take = (taken, nights, id) => { for (const d of nights) taken[d] = id; };
const fits = (taken, start, len) => start >= 0 && start + len <= 7 && allFree(taken, range(start, len));

const firstFree = (taken, len) => {
  for (let s = 0; s + len <= 7; s++) if (fits(taken, s, len)) return s;
  return null;
};

// Free run closest to `near` (ties go to the later evening, so a dish rather slides down than up).
const nearestFree = (taken, len, near) => {
  for (let dist = 0; dist < 7; dist++) {
    if (fits(taken, near + dist, len)) return near + dist;
    if (fits(taken, near - dist, len)) return near - dist;
  }
  return null;
};

// Free evenings nearest to `near`, for a dish that cannot have them in a row.
const nearestNights = (taken, count, near) => {
  const free = range(0, 7).filter((d) => taken[d] == null).sort((a, b) => Math.abs(a - near) - Math.abs(b - near) || b - a);
  return free.length >= count ? sorted(free.slice(0, count)) : null;
};

// → { nights: { [id]: [day] }, starts: { [id]: first day }, unplaced: [item] }
export function layoutWeek(plan) {
  const taken = Array(7).fill(null);
  const nights = {};
  const later = [];
  for (const item of plan) {
    const n = nightsOf(item);
    if (n && allFree(taken, n)) {
      take(taken, n, item.id);
      nights[item.id] = n;
    } else later.push(item);
  }
  const unplaced = [];
  for (const item of later) {
    const s = firstFree(taken, item.days);
    const n = s != null ? range(s, item.days) : nearestNights(taken, item.days, 0);
    if (!n) unplaced.push(item);
    else {
      take(taken, n, item.id);
      nights[item.id] = n;
    }
  }
  const starts = Object.fromEntries(Object.entries(nights).map(([id, n]) => [id, n[0]]));
  return { nights, starts, unplaced };
}

// The evenings of an item split into runs of evenings in a row: [{ start, len }].
export function runsOf(nights) {
  const runs = [];
  for (const d of nights) {
    const last = runs.at(-1);
    if (last && last.start + last.len === d) last.len += 1;
    else runs.push({ start: d, len: 1 });
  }
  return runs;
}

// Give one dish exactly these evenings. Dishes in the way go to the evenings it left
// when they fit there, so two dishes swap; otherwise to the nearest free evenings,
// in a row when they can. Every placed dish gets its evenings written down, so the
// layout stays put afterwards.
export function placeNights(plan, id, wanted) {
  const moving = plan.find((p) => p.id === id);
  const target = sorted(new Set(wanted));
  if (!moving || target.length !== moving.days || !target.every((d) => d >= 0 && d < 7)) return plan;
  const { nights: cur } = layoutWeek(plan);
  const freed = (cur[id] ?? []).filter((d) => !target.includes(d));

  const taken = Array(7).fill(null);
  take(taken, target, id);
  const next = { [id]: target };

  const others = plan.filter((p) => p.id !== id);
  const placed = others.filter((p) => cur[p.id]).sort((a, b) => cur[a.id][0] - cur[b.id][0]);
  const overlaps = (p) => cur[p.id].some((d) => target.includes(d));
  for (const p of placed.filter((p) => !overlaps(p))) {
    take(taken, cur[p.id], p.id);
    next[p.id] = cur[p.id];
  }
  const displaced = [...placed.filter(overlaps), ...others.filter((p) => !cur[p.id])];
  for (const p of displaced) {
    const near = cur[p.id]?.[0];
    let n = null;
    // The evenings the moved dish left, then the nearest free evenings in a row.
    if (freed.length >= p.days && fits(taken, freed[0], p.days)) n = range(freed[0], p.days);
    if (!n) {
      const s = near != null ? nearestFree(taken, p.days, near) : firstFree(taken, p.days);
      if (s != null) n = range(s, p.days);
    }
    // Else keep what it still has and add the nearest free evenings.
    if (!n && cur[p.id]) {
      const keep = cur[p.id].filter((d) => taken[d] == null);
      const more = nearestNights([...taken].map((x, d) => (keep.includes(d) ? 'keep' : x)), p.days - keep.length, near);
      if (more) n = sorted([...keep, ...more]);
    }
    if (n) {
      take(taken, n, p.id);
      next[p.id] = n;
    }
  }

  return plan.map((p) => {
    const { day, nights, ...rest } = p;
    return next[p.id] ? { ...rest, day: next[p.id][0], nights: next[p.id] } : rest;
  });
}

// Move one dish to start on `to`, its evenings in a row. It always gets that evening
// (pulled earlier if it would run past Sunday).
export function moveItem(plan, id, to) {
  const moving = plan.find((p) => p.id === id);
  if (!moving || moving.days > 7) return plan;
  return placeNights(plan, id, range(clampStart(to, moving.days), moving.days));
}

// Move one run of a dish's evenings (held and dragged in the week) to start on `to`;
// its other evenings stay. A run landing on the dish's own evenings moves the whole dish.
export function moveRun(plan, id, from, to) {
  const moving = plan.find((p) => p.id === id);
  const nights = layoutWeek(plan).nights[id];
  if (!moving || !nights || from == null) return moveItem(plan, id, to);
  const run = runsOf(nights).find((r) => r.start === from);
  if (!run) return moveItem(plan, id, to);
  const rest = nights.filter((d) => d < run.start || d >= run.start + run.len);
  const moved = range(clampStart(to, run.len), run.len);
  if (moved.some((d) => rest.includes(d))) return moveItem(plan, id, to);
  return placeNights(plan, id, [...rest, ...moved]);
}

// The day picker: tapping an evening. With none chosen, or on one already chosen,
// the dish gets that evening and the next ones in a row; on a free evening it takes
// the place of the latest chosen one ("onsdag og torsdag", tap lørdag → "onsdag og lørdag").
export function tapNight(nights, days, tapped) {
  if (days === 1) return [tapped];
  if (!nights || nights.length !== days || nights.includes(tapped)) return range(clampStart(tapped, days), days);
  return sorted([...sorted(nights).slice(0, -1), tapped]);
}

// More or fewer evenings: an extra one goes after the last (or before the first at
// the end of the week); one less drops the latest.
export function resizeNights(nights, days) {
  let n = sorted(nights ?? []);
  if (!n.length) return null;
  while (n.length > days) n = n.slice(0, -1);
  while (n.length < days) {
    const after = range(n.at(-1) + 1, 6 - n.at(-1)).find((d) => !n.includes(d));
    const before = range(0, n[0]).reverse().find((d) => !n.includes(d));
    const add = after ?? before ?? range(0, 7).find((d) => !n.includes(d));
    if (add == null) break;
    n = sorted([...n, add]);
  }
  return n;
}

// Monday of an ISO week key such as "2026-W46", as a local date.
export function weekMonday(key) {
  const m = /^(\d{4})-W(\d{1,2})$/.exec(key ?? '');
  if (!m) return null;
  const jan4 = new Date(Number(m[1]), 0, 4);
  const monday = new Date(jan4);
  monday.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7) + (Number(m[2]) - 1) * 7);
  return monday;
}
