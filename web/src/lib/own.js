// Mine retter og mine tilbehør: the user's own catalog, kept on the phone apart from
// the week ('mad.own'), so a dish can be added again any week. An own dish is stored
// as the user typed it and turned into a recipe like the app's own, so prices, the
// shopping list, Hjemme and tilbehør treat it the same way.
//
// Stored: { id, course: 'main' | 'side', title, serves, items: [{ id, amount, unit }],
//           free: ['name without a price'], method: 'free text, one step per line' }
import { toOwnUnit } from './pantry.js';

export const OWN = { recipes: [] };
export const isOwn = (recipe) => !!recipe?.own;

export function newOwn(course = 'main', serves = 2) {
  return { id: `own-${crypto.randomUUID()}`, course, title: '', serves, items: [], free: [], method: '' };
}

// Meat, fish or vegetarian, from what is in it.
export function dietOf(ids, ingredients) {
  const cats = ids.map((id) => ingredients[id]?.cat);
  if (cats.includes('kod')) return 'kod';
  if (cats.includes('fisk')) return 'fisk';
  return 'vegetar';
}

const hueOf = (text) => [...text].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 360, 7);
const EMOJI = { kod: '🍖', fisk: '🐟', vegetar: '🥗' };

// The stored dish as a recipe. Items of ingredients that no longer exist are left out.
export function toRecipe(own, ingredients) {
  const items = own.items.filter((x) => ingredients[x.id] && x.amount > 0);
  const diet = dietOf(items.map((x) => x.id), ingredients);
  return {
    id: own.id, own: true, title: own.title.trim() || 'Uden navn', blurb: '', minutes: null,
    diet, serves: Math.max(1, own.serves), emoji: EMOJI[diet], hue: hueOf(own.title), image: null, color: null,
    source: null, tags: [], hero: [],
    ...(own.course === 'side' ? { course: 'side', kind: 'eget' } : {}),
    ingredients: items.map((x) => ({ id: x.id, qty: toOwnUnit(x.amount, x.unit, ingredients[x.id]) })),
    extra: (own.free ?? []).map((name) => ({ name, amount: null, unit: null })),
    steps: (own.method ?? '').split('\n').map((s) => s.trim()).filter(Boolean)
  };
}

export const canSave = (own) => own.title.trim().length > 0 && (own.items.length > 0 || (own.free ?? []).length > 0);

// Save a new dish or the changes to one: an edit shows everywhere the dish is used.
export function upsert(store, own) {
  const recipes = store.recipes.some((r) => r.id === own.id)
    ? store.recipes.map((r) => (r.id === own.id ? own : r))
    : [...store.recipes, own];
  return { ...store, recipes };
}

// Deleting a dish takes it out of everything that points at it, so the week never
// holds a dish that is gone: plan items of it, it as tilbehør on other dishes,
// Gemte and the remembered tilbehør.
export function removeEverywhere({ store, week, prefs }, id) {
  const sides = Object.fromEntries(
    Object.entries(prefs.sides ?? {}).filter(([k]) => k !== id).map(([k, v]) => [k, v.filter((x) => x !== id)])
  );
  return {
    store: { ...store, recipes: store.recipes.filter((r) => r.id !== id) },
    week: {
      ...week,
      plan: week.plan.filter((p) => p.recipeId !== id).map((p) => (p.sides?.includes(id) ? { ...p, sides: p.sides.filter((x) => x !== id) } : p))
    },
    prefs: { ...prefs, saved: (prefs.saved ?? []).filter((x) => x !== id), sides }
  };
}

// Where a dish is in use right now, for the question before deleting.
export function usedIn(week, id) {
  return week.plan.filter((p) => p.recipeId === id || p.sides?.includes(id)).length;
}
