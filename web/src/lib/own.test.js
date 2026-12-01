import { describe, it, expect } from 'vitest';
import { toRecipe, dietOf, canSave, upsert, removeEverywhere, usedIn, copyOf, withAdded, alaTitle } from './own.js';
import { shoppingList, expandRecipe } from './pricing.js';

const ingredients = {
  yoghurt: { name: 'græsk yoghurt', cat: 'mejeri', unit: 'g', normal: [500, 15] },
  agurk: { name: 'agurk', cat: 'gront', unit: 'stk', normal: [1, 7], gPerStk: 300 },
  kylling: { name: 'kylling', cat: 'kod', unit: 'g', normal: [400, 40] }
};
const tzatziki = { id: 'own-1', course: 'side', title: 'Min tzatziki', serves: 4,
  items: [{ id: 'yoghurt', amount: 500, unit: 'g' }, { id: 'agurk', amount: 300, unit: 'g' }, { id: 'væk', amount: 1, unit: 'stk' }],
  free: ['sumakdrys'], method: 'Riv agurken.\n\nRør det sammen.' };

describe('egne retter', () => {
  it('bliver til en opskrift som appens egne', () => {
    const r = toRecipe(tzatziki, ingredients);
    expect(r).toMatchObject({ id: 'own-1', own: true, course: 'side', kind: 'eget', title: 'Min tzatziki', serves: 4, diet: 'vegetar', hero: [] });
    // 300 g agurk er 1 agurk; varen, der ikke findes længere, er væk.
    expect(r.ingredients).toEqual([{ id: 'yoghurt', qty: 500 }, { id: 'agurk', qty: 1 }]);
    expect(r.extra).toEqual([{ name: 'sumakdrys', amount: null, unit: null }]);
    expect(r.steps).toEqual(['Riv agurken.', 'Rør det sammen.']);
  });

  it('kosten følger varerne', () => {
    expect(dietOf(['agurk', 'kylling'], ingredients)).toBe('kod');
    expect(dietOf(['agurk'], ingredients)).toBe('vegetar');
  });

  it('kræver et navn og mindst én vare', () => {
    expect(canSave({ title: ' ', items: [{ id: 'agurk' }], free: [] })).toBe(false);
    expect(canSave({ title: 'Salat', items: [], free: [] })).toBe(false);
    expect(canSave({ title: 'Salat', items: [], free: ['noget'] })).toBe(true);
  });

  it('en ændring erstatter retten, en ny lægges til', () => {
    const store = upsert({ recipes: [] }, tzatziki);
    expect(store.recipes).toHaveLength(1);
    expect(upsert(store, { ...tzatziki, title: 'Tzatziki 2' }).recipes).toEqual([{ ...tzatziki, title: 'Tzatziki 2' }]);
  });

  it('sletning fjerner retten fra ugen, fra andre retters tilbehør og fra Gemte', () => {
    const week = { plan: [
      { id: 'a', recipeId: 'app-ret', sides: ['own-1', 'coleslaw'] },
      { id: 'b', recipeId: 'own-2' },
      { id: 'c', recipeId: 'app-ret-2' }
    ] };
    const prefs = { saved: ['own-1', 'x'], sides: { 'app-ret': ['own-1'], 'own-2': ['coleslaw'] } };
    expect(usedIn(week, 'own-1')).toBe(1);
    const a = removeEverywhere({ store: { recipes: [tzatziki, { id: 'own-2' }] }, week, prefs }, 'own-1');
    expect(a.store.recipes.map((r) => r.id)).toEqual(['own-2']);
    expect(a.week.plan[0].sides).toEqual(['coleslaw']);
    expect(a.prefs).toMatchObject({ saved: ['x'], sides: { 'app-ret': [], 'own-2': ['coleslaw'] } });
    const b = removeEverywhere({ store: a.store, week: a.week, prefs: a.prefs }, 'own-2');
    expect(b.week.plan.map((p) => p.id)).toEqual(['a', 'c']);
    expect(b.prefs.sides).toEqual({ 'app-ret': [] });
  });

  it('en egen ret i ugen kommer på indkøbslisten med rigtige priser', () => {
    const data = {
      ingredients, recipes: [toRecipe({ ...tzatziki, course: 'main' }, ingredients)],
      offers: { yoghurt: [{ store: 'netto', price: 15, amount: 500, kind: 'fast' }], agurk: [{ store: 'netto', price: 7, amount: 1, kind: 'fast' }] }
    };
    const list = shoppingList(data, [{ id: 'p', recipeId: 'own-1', people: 4, days: 1 }], { stores: ['netto'] });
    expect(list.dishTotal).toBe(22);
    expect(list.unpriced.map((u) => u.name)).toEqual(['sumakdrys']);
  });
});

describe('tilføjede ingredienser', () => {
  const ret = { id: 'gryde', title: 'Gryde', serves: 4, image: 'foto.jpg', minutes: 30, steps: ['Steg.', 'Kog.'],
    ingredients: [{ id: 'kylling', qty: 400 }, { id: 'agurk', qty: 1 }], extra: [{ name: 'laurbær', amount: 1, unit: 'stk' }] };
  const added = { items: [{ id: 'yoghurt', amount: 200, unit: 'g' }, { id: 'agurk', amount: 300, unit: 'g' }], free: ['sumak'] };
  const data = { ingredients, recipes: [ret], offers: {} };

  it('tæller med i retten og på indkøbslisten', () => {
    const full = expandRecipe(data, ret, [], added);
    expect(full.ingredients).toEqual([{ id: 'kylling', qty: 400 }, { id: 'agurk', qty: 2 }, { id: 'yoghurt', qty: 200 }]);
    expect(full.extra.map((x) => x.name)).toEqual(['laurbær', 'sumak']);
    const list = shoppingList(data, [{ id: 'p', recipeId: 'gryde', days: 1, people: 4, staples: [], added }], { stores: [] });
    expect(Object.keys(list.needs).sort()).toEqual(['agurk', 'kylling', 'yoghurt']);
    expect(list.unpriced.map((u) => u.name)).toEqual(['laurbær', 'sumak']);
  });

  it('gemmes som en kopi à la brugeren, med foto og fremgangsmåde', () => {
    const store = { recipes: [] };
    const copy = copyOf(ret, added, 'Aske', ingredients, store);
    expect(copy).toMatchObject({ title: 'Gryde à la Aske', course: 'main', serves: 4, base: 'gryde', image: 'foto.jpg', minutes: 30, method: 'Steg.\nKog.' });
    expect(copy.items).toEqual([{ id: 'kylling', amount: 400, unit: 'g' }, { id: 'agurk', amount: 2, unit: 'stk' }, { id: 'yoghurt', amount: 200, unit: 'g' }]);
    expect(copy.free).toEqual(['laurbær', 'sumak']);
    const r = toRecipe(copy, ingredients);
    expect(r).toMatchObject({ own: true, image: 'foto.jpg', minutes: 30, base: 'gryde' });
    expect(alaTitle('Gryde', 'Aske', { recipes: [copy] })).toBe('Gryde à la Aske 2');
  });

  it('gemmes ind i en egen ret', () => {
    const next = withAdded(tzatziki, { items: [{ id: 'yoghurt', amount: 100, unit: 'g' }], free: ['sumakdrys', 'mynte'] }, ingredients);
    expect(next.items.find((x) => x.id === 'yoghurt')).toEqual({ id: 'yoghurt', amount: 600, unit: 'g' });
    expect(next.free).toEqual(['sumakdrys', 'mynte']);
  });
});
