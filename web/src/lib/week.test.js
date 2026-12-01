import { describe, it, expect } from 'vitest';
import { layoutWeek, moveItem, moveRun, placeNights, tapNight, resizeNights, runsOf, weekMonday } from './week.js';

const item = (id, days = 1, day) => (day == null ? { id, days } : { id, days, day });
const daysOf = (plan) => Object.fromEntries(plan.map((p) => [p.id, p.day]));

describe('layoutWeek', () => {
  it('puts dishes without a day on the first free evenings, in order', () => {
    const { starts, unplaced } = layoutWeek([item('a', 2), item('b'), item('c', 3)]);
    expect(starts).toEqual({ a: 0, b: 2, c: 3 });
    expect(unplaced).toEqual([]);
  });

  it('keeps chosen days and fills around them', () => {
    const { starts } = layoutWeek([item('a', 1, 4), item('b', 2), item('c')]);
    expect(starts).toEqual({ a: 4, b: 0, c: 2 });
  });

  it('bumps a dish whose day is taken, and leaves out what does not fit', () => {
    const { starts, unplaced } = layoutWeek([item('a', 3, 0), item('b', 1, 1), item('c', 4), item('d', 1)]);
    expect(starts).toEqual({ a: 0, b: 3, d: 4 });
    expect(unplaced.map((p) => p.id)).toEqual(['c']);
  });
});

describe('moveItem', () => {
  it('swaps two dishes', () => {
    const plan = moveItem([item('a', 1, 0), item('b', 1, 2)], 'a', 2);
    expect(daysOf(plan)).toEqual({ a: 2, b: 0 });
  });

  it('slides a dish to the nearest free evening when the swap does not fit', () => {
    // a (1 day, Mon) onto b (2 days, Wed–Thu): b cannot fit on Monday alone next to c on Tue.
    const plan = moveItem([item('a', 1, 0), item('c', 1, 1), item('b', 2, 2)], 'a', 2);
    expect(daysOf(plan)).toEqual({ a: 2, c: 1, b: 3 });
  });

  it('keeps a multi-day dish inside the week', () => {
    const plan = moveItem([item('a', 3, 0)], 'a', 6);
    expect(daysOf(plan)).toEqual({ a: 4 });
  });

  it('places a dish that had no room', () => {
    const full = [item('a', 4, 0), item('b', 3, 4), item('c', 1)];
    expect(layoutWeek(full).unplaced.map((p) => p.id)).toEqual(['c']);
    const plan = moveItem(full, 'c', 6);
    expect(plan.find((p) => p.id === 'c').day).toBe(6);
    expect(layoutWeek(plan).unplaced.map((p) => p.id)).toEqual(['b']);
  });

  it('writes a day on every placed dish so the layout stays', () => {
    const plan = moveItem([item('a'), item('b'), item('c')], 'c', 0);
    expect(daysOf(plan)).toEqual({ c: 0, a: 2, b: 1 });
  });
});

describe('evenings that need not follow each other', () => {
  it('keeps a dish on Wednesday and Saturday', () => {
    const plan = placeNights([{ id: 'a', days: 2 }, { id: 'b', days: 1 }], 'a', [2, 5]);
    expect(layoutWeek(plan).nights).toEqual({ a: [2, 5], b: [0] });
    expect(runsOf([2, 3, 5])).toEqual([{ start: 2, len: 2 }, { start: 5, len: 1 }]);
  });

  it('swaps the dish in the way onto the evening that was left', () => {
    const plan = placeNights([{ id: 'a', days: 2, nights: [2, 3] }, { id: 'b', days: 1, day: 5 }], 'a', [2, 5]);
    expect(layoutWeek(plan).nights).toEqual({ a: [2, 5], b: [3] });
  });

  it('drags one run of a dish and leaves the rest', () => {
    const plan = moveRun([{ id: 'a', days: 2, nights: [2, 5] }], 'a', 5, 6);
    expect(layoutWeek(plan).nights.a).toEqual([2, 6]);
  });

  it('reads an older item that only has a start day', () => {
    expect(layoutWeek([{ id: 'a', days: 3, day: 1 }]).nights.a).toEqual([1, 2, 3]);
  });
});

describe('the day picker', () => {
  it('starts a run on a tapped evening and moves the latest one on a free evening', () => {
    expect(tapNight(null, 2, 2)).toEqual([2, 3]);          // onsdag → onsdag og torsdag
    expect(tapNight([2, 3], 2, 5)).toEqual([2, 5]);        // lørdag → torsdag rykker til lørdag
    expect(tapNight([2, 5], 2, 5)).toEqual([5, 6]);        // tap a chosen evening: a new run from there
    expect(tapNight([1, 2], 2, 6)).toEqual([1, 6]);
    expect(tapNight([0, 1, 2], 3, 6)).toEqual([0, 1, 6]);
    expect(tapNight(null, 3, 6)).toEqual([4, 5, 6]);       // runs stay inside the week
    expect(tapNight([3], 1, 0)).toEqual([0]);
  });

  it('adds or drops evenings when the number of days changes', () => {
    expect(resizeNights([2, 5], 3)).toEqual([2, 5, 6]);
    expect(resizeNights([5, 6], 3)).toEqual([4, 5, 6]);
    expect(resizeNights([2, 5, 6], 2)).toEqual([2, 5]);
  });
});

describe('weekMonday', () => {
  it('finds the Monday of an ISO week', () => {
    const d = weekMonday('2026-W46');
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getDay()]).toEqual([2026, 11, 9, 1]);
    expect(weekMonday('2027-W01').getDate()).toBe(4);
  });
});
