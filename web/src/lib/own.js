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
    id: own.id, own: true, title: own.title.trim() || 'Uden navn', blurb: own.blurb ?? '', minutes: own.minutes ?? null,
    diet, serves: Math.max(1, own.serves), emoji: EMOJI[diet], hue: hueOf(own.title), image: own.image ?? null, color: own.color ?? null,
    source: own.source ?? null, tags: [], hero: [], ...(own.base ? { base: own.base } : {}),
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

// Merge what was added into a list of items; the same ingredient twice becomes one line.
function mergeItems(items, added, ingredients) {
  const out = items.map((x) => ({ ...x }));
  for (const x of added ?? []) {
    const ing = ingredients[x.id];
    if (!ing || !(x.amount > 0)) continue;
    const at = out.find((y) => y.id === x.id);
    if (!at) out.push({ ...x });
    else {
      at.amount = toOwnUnit(at.amount, at.unit, ing) + toOwnUnit(x.amount, x.unit, ing);
      at.unit = ing.unit;
    }
  }
  return out;
}
const mergeFree = (free, added) => [...new Set([...(free ?? []), ...(added ?? [])])];

// "Ungarsk kylling à la Aske" – with a number when that name is taken.
export function alaTitle(title, name, store) {
  const base = `${title} à la ${name.trim()}`;
  const taken = new Set(store.recipes.map((r) => r.title));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
}

// One of the app's dishes (or tilbehør) with what the user added, as a dish of their
// own: a copy that keeps the photo, the time, the steps and where it came from.
export function copyOf(recipe, added, name, ingredients, store) {
  const items = recipe.ingredients
    .filter(({ id }) => ingredients[id])
    .map(({ id, qty }) => ({ id, amount: Math.round(qty * 100) / 100, unit: ingredients[id].unit }));
  return {
    id: `own-${crypto.randomUUID()}`, course: recipe.course === 'side' ? 'side' : 'main',
    title: alaTitle(recipe.title, name, store), serves: recipe.serves,
    items: mergeItems(items, added?.items, ingredients),
    free: mergeFree((recipe.extra ?? []).map((x) => x.name), added?.free),
    method: (recipe.steps ?? []).join('\n'),
    base: recipe.base ?? recipe.id, image: recipe.image ?? null, color: recipe.color ?? null,
    minutes: recipe.minutes ?? null, blurb: recipe.blurb ?? '', source: recipe.source ?? null
  };
}

// What was added to one of the user's own dishes, saved into that dish.
export function withAdded(own, added, ingredients) {
  return { ...own, items: mergeItems(own.items, added?.items, ingredients), free: mergeFree(own.free, added?.free) };
}

// Several sets of added ingredients as one.
export function mergeAdded(sets, ingredients) {
  let items = [];
  let free = [];
  for (const a of sets) {
    items = mergeItems(items, a?.items, ingredients);
    free = mergeFree(free, a?.free);
  }
  return { items, free };
}
