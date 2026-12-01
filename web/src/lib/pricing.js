// All price maths lives here so swipe cards, the add sheet, the week view and the
// shopping list agree. Everything is "what you pay at the till": you buy whole
// packs, so 450 g of chicken from a 400 g offer costs two packs.
//
// Where a price comes from, best first:
//   tilbud    – this week's avis in one of your stores
//   fast      – a long-running catalog price in one of your stores
//   hylde     – a shelf price (REMA 1000, Lidl, Nemlig.com) in one of your stores
//   reference – the cheapest shelf price elsewhere, when your stores have none (approximate)
//   estimate  – our own estimate, only when no real price exists (approximate)

const EPS = 1e-9;

// Tilbehør (course 'side') is added to a main course and never stands alone in the week.
export const isSide = (recipe) => recipe?.course === 'side';
const byIdCache = new WeakMap();
export function recipeById(data) {
  let map = byIdCache.get(data.recipes);
  if (!map) { map = Object.fromEntries(data.recipes.map((r) => [r.id, r])); byIdCache.set(data.recipes, map); }
  return map;
}

// A main course with its tilbehør as one recipe, for prices, the list and Hjemme:
// each side scaled from its own servings to the main's, and the same ingredient
// summed (agurk in the dish and in the salad is one need). Unknown ids are dropped.
// added: what the user put in the dish on top of the recipe, for the recipe's own
// number of servings: { items: [{ id, amount, unit }], free: ['name without a price'] }.
// Same as pantry.js toOwnUnit (which imports this file).
const inOwnUnit = (amount, unit, ing) => {
  if (unit === 'g' && ing.unit === 'stk' && ing.gPerStk) return amount / ing.gPerStk;
  if (unit === 'stk' && ing.unit === 'g' && ing.gPerStk) return amount * ing.gPerStk;
  return amount;
};
export const hasAdded = (added) => (added?.items?.length ?? 0) + (added?.free?.length ?? 0) > 0;

export function expandRecipe(data, recipe, sideIds = [], added = null) {
  if (!recipe) return recipe;
  const byId = recipeById(data);
  const sides = (sideIds ?? []).map((id) => byId[id]).filter(isSide);
  if (!sides.length && !hasAdded(added)) return recipe;
  const qty = new Map(recipe.ingredients.map(({ id, qty: q }) => [id, q]));
  const extra = [...(recipe.extra ?? [])];
  for (const side of sides) {
    const f = recipe.serves / side.serves;
    for (const { id, qty: q } of side.ingredients) qty.set(id, (qty.get(id) ?? 0) + q * f);
    for (const x of side.extra ?? []) extra.push({ ...x, amount: x.amount == null ? null : x.amount * f });
  }
  for (const x of added?.items ?? []) {
    const ing = data.ingredients[x.id];
    if (ing && x.amount > 0) qty.set(x.id, (qty.get(x.id) ?? 0) + inOwnUnit(x.amount, x.unit, ing));
  }
  for (const name of added?.free ?? []) if (!extra.some((x) => x.name === name)) extra.push({ name, amount: null, unit: null });
  return { ...recipe, ingredients: [...qty].map(([id, q]) => ({ id, qty: q })), extra, sides: sides.map((x) => x.id) };
}
const packsFor = (need, packSize) => Math.max(1, Math.ceil(need / packSize - EPS));
export const isExact = (source) => ['tilbud', 'fast', 'hylde'].includes(source?.kind);

// What you have at home, per ingredient, in its own unit. `atHome` is either the
// Hjemme map ({ id: amount }, Infinity = "har nok") or a plain list of ids (har nok).
export function homeMap(atHome = []) {
  if (Array.isArray(atHome)) return Object.fromEntries(atHome.map((id) => [id, Infinity]));
  return atHome ?? {};
}
const haveOf = (home, id) => home[id] ?? 0;

// Real prices for an ingredient in the chosen stores.
export function offersFor(data, ingredientId, stores) {
  return (data.offers[ingredientId] ?? []).filter((o) => stores.includes(o.store));
}

// A bigger pack wins over the cheapest total when it costs only a little more and
// is clearly cheaper per kg/l: 1 l milk rather than 2 × 0,25 l, a bag of carrots
// rather than four loose ones.
const BIGGER_PACK_KR = 4;
const BIGGER_PACK_SHARE = 0.3;
const BIGGER_PACK_UNIT = 0.75;

const best = (candidates, need, kindOf) => {
  const options = candidates.map((offer) => {
    const packs = packsFor(need, offer.amount);
    return { offer, packs, cost: packs * offer.price, per: offer.price / offer.amount };
  });
  if (options.length === 0) return null;
  const cheapestTotal = options.reduce((a, b) => (b.cost < a.cost - EPS ? b : a));
  const room = Math.max(BIGGER_PACK_KR, cheapestTotal.cost * BIGGER_PACK_SHARE);
  const better = options
    .filter((o) => o.cost - cheapestTotal.cost <= room + EPS && o.per <= cheapestTotal.per * BIGGER_PACK_UNIT)
    .sort((a, b) => a.per - b.per || a.cost - b.cost)[0];
  const w = better ?? cheapestTotal;
  return { kind: kindOf(w.offer), offer: w.offer, packs: w.packs, packSize: w.offer.amount, cost: w.cost };
};

// Buying `need` units of one product.
export function sourceFor(offer, need) {
  const packs = packsFor(need, offer.amount);
  return { kind: offer.kind ?? 'tilbud', offer, packs, packSize: offer.amount, cost: packs * offer.price, picked: true };
}

// Cheapest way to buy `need` units at a real price in your stores; otherwise the
// closest real reference; otherwise an estimate.
// data.picks: the product you chose for an ingredient ({ [ingredientId]: offerId });
// used while it is sold in your stores, else the cheapest is taken as usual.
export function cheapest(data, ingredientId, need, stores) {
  const picked = data.picks?.[ingredientId];
  const offer = picked && offersFor(data, ingredientId, stores).find((o) => o.id === picked);
  if (offer) return sourceFor(offer, need);
  const exact = best(offersFor(data, ingredientId, stores), need, (o) => o.kind ?? 'tilbud');
  if (exact) return exact;
  const shelf = (data.offers[ingredientId] ?? []).filter((o) => o.kind === 'hylde');
  const reference = best(shelf, need, () => 'reference');
  if (reference) return reference;
  const [normalSize, normalPrice] = data.ingredients[ingredientId].normal;
  const packs = packsFor(need, normalSize);
  return { kind: 'estimate', packs, packSize: normalSize, cost: packs * normalPrice };
}

// Running avis tilbud on a dish's hero ingredients in the chosen stores.
export function heroOffers(data, recipe, stores) {
  return recipe.hero.flatMap((id) =>
    offersFor(data, id, stores)
      .filter((o) => (o.kind ?? 'tilbud') === 'tilbud')
      .map((offer) => ({ ingredientId: id, offer }))
  );
}

export function isOnOffer(data, recipe, stores) {
  return heroOffers(data, recipe, stores).length > 0;
}

// Price one dish for a number of people and days.
// staples: ids of basisvarer the user needs to buy for this dish.
// atHome: what the user already has (see homeMap) – only the rest is bought.
export function priceDish(data, recipe, { people, days, staples = [], atHome = [], stores }) {
  const home = homeMap(atHome);
  const factor = (people * days) / recipe.serves;
  const lines = recipe.ingredients.map(({ id, qty }) => {
    const ing = data.ingredients[id];
    const need = qty * factor;
    // "Fløde" in the dish is covered by piskefløde at home.
    const kinds = (ing.variants ?? []).filter((k) => data.ingredients[k]?.unit === ing.unit);
    const have = haveOf(home, id) || kinds.reduce((sum, k) => sum + haveOf(home, k), 0);
    const fromHome = Math.min(need, have);
    const buy = need - fromHome;
    const included = (ing.staple ? staples.includes(id) : true) && buy > EPS;
    const source = included ? cheapest(data, id, buy, stores) : null;
    return { id, ing, need, fromHome, staple: ing.staple, included, source };
  });
  const total = lines.reduce((sum, l) => sum + (l.source?.cost ?? 0), 0);
  const approx = lines.reduce((sum, l) => sum + (l.source && !isExact(l.source) ? l.source.cost : 0), 0);
  const meals = people * days;
  return {
    total,
    approx,
    meals,
    perMeal: meals ? total / meals : 0,
    onOffer: lines.filter((l) => l.source?.kind === 'tilbud').length,
    bought: lines.filter((l) => l.source).length,
    lines
  };
}

// Cheapest price per portion for a typical household – used to sort the deck.
export function portionPrice(data, recipe, stores, people = 2, atHome = []) {
  return priceDish(data, recipe, { people, days: 1, stores, atHome }).perMeal;
}

// The week's shopping list. Needs are summed across dishes before choosing packs,
// so two dishes with carrots share one bag. Items without a real price in your
// stores go in the 'other' group. extras are products the user added by hand
// ("Tilføj vare"); they go in their store's group.
// shares: what each plan item costs as its part of the shared packs, so the
// dishes in the week add up to the list total instead of each paying a whole bag.
// adjust: packs bought beyond (or below) what the dishes need, per ingredient,
// from + and − on the list. Never below one pack; dish prices ignore it.
// skip: ingredients taken off the list with the last −, per ingredient the plan items
// they were taken off for ({ [ingredientId]: [planItemId] }). Such a line is left out
// – not bought, not counted – until a dish that is not in that list needs it too.
export function shoppingList(data, plan, { stores, atHome = [], extras = [], adjust = {}, skip = {} }) {
  const home = homeMap(atHome);
  const recipes = Object.fromEntries(data.recipes.map((r) => [r.id, r]));
  const needs = new Map();
  // Recipe lines we have no ingredient for: on the list as the recipe writes them, without a price.
  const unpriced = new Map();
  let meals = 0;
  for (const item of plan) {
    const recipe = expandRecipe(data, recipes[item.recipeId], item.sides, item.added);
    if (!recipe) continue;
    meals += item.people * item.days;
    const factor = (item.people * item.days) / recipe.serves;
    for (const x of recipe.extra ?? []) {
      const key = `u-${x.name}|${x.unit ?? ''}`;
      const row = unpriced.get(key) ?? { id: key, name: x.name, unit: x.unit ?? null, amount: x.amount == null ? null : 0, dishes: [] };
      if (row.amount != null && x.amount != null) row.amount += x.amount * factor;
      if (!row.dishes.includes(recipe.title)) row.dishes.push(recipe.title);
      unpriced.set(key, row);
    }
    for (const { id, qty } of recipe.ingredients) {
      const ing = data.ingredients[id];
      if (ing.staple && !item.staples?.includes(id)) continue;
      const entry = needs.get(id) ?? { id, ing, need: 0, dishes: [], byItem: {} };
      entry.need += qty * factor;
      entry.byItem[item.id] = (entry.byItem[item.id] ?? 0) + qty * factor;
      if (!entry.dishes.includes(recipe.title)) entry.dishes.push(recipe.title);
      needs.set(id, entry);
    }
  }

  // "Fløde" in one dish and "piskefløde" in another is one line of piskefløde: a general
  // need joins a kind of it (same unit) that the week buys or you have at home.
  for (const [id, entry] of [...needs]) {
    const kinds = (entry.ing.variants ?? []).filter((k) => data.ingredients[k]?.unit === entry.ing.unit);
    const into = kinds.filter((k) => needs.has(k)).sort((a, b) => needs.get(b).need - needs.get(a).need)[0]
      ?? kinds.find((k) => haveOf(home, k) > EPS);
    if (!into) continue;
    const target = needs.get(into) ?? { id: into, ing: data.ingredients[into], need: 0, dishes: [], byItem: {} };
    target.need += entry.need;
    for (const [itemId, n] of Object.entries(entry.byItem)) target.byItem[itemId] = (target.byItem[itemId] ?? 0) + n;
    for (const d of entry.dishes) if (!target.dishes.includes(d)) target.dishes.push(d);
    needs.set(into, target);
    needs.delete(id);
  }

  const items = [];
  const fromHome = [];
  const skipped = [];
  for (const entry of needs.values()) {
    if (skip[entry.id] && Object.keys(entry.byItem).every((itemId) => skip[entry.id].includes(itemId))) {
      skipped.push(entry);
      continue;
    }
    // What you have covers the dishes in plan order; only the rest is bought.
    const have = Math.min(entry.need, haveOf(home, entry.id));
    if (entry.need - have <= EPS) {
      fromHome.push({ ...entry, fromHome: have });
      continue;
    }
    items.push({ ...entry, fromHome: have, source: cheapest(data, entry.id, entry.need - have, stores) });
  }

  const shares = {};
  for (const i of items) {
    const perUnit = i.need > 0 ? i.source.cost / i.need : 0;
    for (const [itemId, need] of Object.entries(i.byItem)) shares[itemId] = (shares[itemId] ?? 0) + need * perUnit;
  }
  const dishTotal = items.reduce((sum, i) => sum + i.source.cost, 0);
  // + and − on a dish line change its packs; the difference is counted as extra shopping.
  let adjustTotal = 0;
  for (const i of items) {
    const d = Math.round(adjust[i.id] ?? 0);
    if (!d) continue;
    const packs = Math.max(1, i.source.packs + d);
    const cost = (i.source.cost / i.source.packs) * packs;
    adjustTotal += cost - i.source.cost;
    i.source = { ...i.source, packs, cost, adjusted: packs - (i.source.packs) };
  }
  const approx = items.reduce((sum, i) => sum + (isExact(i.source) ? 0 : i.source.cost), 0);
  const groups = new Map();
  const groupFor = (key) => {
    const group = groups.get(key) ?? { key, items: [], total: 0 };
    groups.set(key, group);
    return group;
  };
  for (const item of items) {
    const group = groupFor(isExact(item.source) ? item.source.offer.store : 'other');
    group.items.push(item);
    group.total += item.source.cost;
  }
  const byName = (a, b) => a.ing.cat.localeCompare(b.ing.cat) || a.ing.name.localeCompare(b.ing.name);
  for (const g of groups.values()) g.items.sort(byName);
  // Hand-added products come after the recipe items in their store, except one of
  // an ingredient already on the list (another brand of agurk): it goes right below it.
  let extrasTotal = adjustTotal;
  for (const x of extras) {
    const cost = x.price * x.qty;
    extrasTotal += cost;
    const group = groupFor(x.store);
    const row = { id: `x-${x.id}`, extra: x, source: { kind: x.kind, offer: x, packs: x.qty, cost } };
    let at = -1;
    if (x.ing) for (let k = group.items.length - 1; k >= 0 && at === -1; k--) {
      const it = group.items[k];
      if (it.id === x.ing || it.extra?.ing === x.ing) at = k + 1;
    }
    if (at === -1) group.items.push(row);
    else group.items.splice(at, 0, row);
    group.total += cost;
  }
  // Your stores in your order, other chains after them, items without a price last.
  const order = (key) => {
    if (key === 'other') return Infinity;
    const i = stores.indexOf(key);
    return i === -1 ? stores.length : i;
  };
  const sorted = [...groups.values()].sort((a, b) => order(a.key) - order(b.key));

  // spare: what is left once the week's dishes are made, per ingredient in its own
  // unit – the rest of a bought bag (spareFrom 'week') or of Hjemme ('home').
  // Infinity = "har nok". A new dish can only count on this much.
  const spare = {};
  const spareFrom = {};
  for (const [id, amount] of Object.entries(home)) {
    if (amount > EPS) { spare[id] = amount; spareFrom[id] = 'home'; }
  }
  for (const h of fromHome) {
    const left = haveOf(home, h.id) - h.need;
    if (left > EPS) spare[h.id] = left;
    else delete spare[h.id];
  }
  for (const i of items) {
    const left = i.source.packs * i.source.packSize + i.fromHome - i.need;
    if (left > EPS) { spare[i.id] = left; spareFrom[i.id] = 'week'; }
    else { delete spare[i.id]; delete spareFrom[i.id]; }
  }
  for (const id of Object.keys(spareFrom)) if (!(id in spare)) delete spareFrom[id];

  const total = dishTotal + extrasTotal;
  return {
    total, dishTotal, extrasTotal, approx, meals, perMeal: meals ? dishTotal / meals : 0, groups: sorted, home: fromHome, skipped, shares,
    unpriced: [...unpriced.values()],
    // Needs per ingredient and what was bought for them (after + and −).
    needs: Object.fromEntries(items.map((i) => [i.id, { need: i.need, bought: i.source.packs * i.source.packSize }])),
    costs: Object.fromEntries(items.map((i) => [i.id, i.source.cost])),
    packSizes: Object.fromEntries(items.map((i) => [i.id, i.source.packSize])),
    spare, spareFrom
  };
}

// What adding a dish to the week really costs: the list total with it minus the
// list total without it. Shared packs (the carrots already in the bag) are free.
export function addedCost(data, plan, newItem, opts) {
  const before = shoppingList(data, plan, opts).dishTotal;
  const after = shoppingList(data, [...plan, { id: '__new', ...newItem }], opts).dishTotal;
  return Math.max(0, after - before);
}

// Where each ingredient of a new dish comes from next to the week: the rest of a
// bag the week already buys (fromWeek), Hjemme (fromHome), or the shop (buy), and
// what the shop part adds to the bill (cost). 600 g potatoes next to a dish that
// leaves 500 g in the bag: fromWeek 500, buy 100, cost = whatever the list now
// buys on top. `base` is the list without the dish, when the caller has it.
export function coverage(data, plan, newItem, opts, base = shoppingList(data, plan, opts)) {
  const recipe = expandRecipe(data, recipeById(data)[newItem.recipeId], newItem.sides, newItem.added);
  if (!recipe) return { lines: [], total: 0 };
  const next = [...plan, { id: '__new', ...newItem }];
  const adjust = keepAdjust(data, plan, next, opts, base);
  const after = shoppingList(data, next, { ...opts, adjust });
  const factor = (newItem.people * newItem.days) / recipe.serves;
  const byId = new Map();
  for (const { id, qty } of recipe.ingredients) {
    const ing = data.ingredients[id];
    if (ing.staple && !newItem.staples?.includes(id)) continue;
    const line = byId.get(id) ?? { id, ing, need: 0 };
    line.need += qty * factor;
    byId.set(id, line);
  }
  const lines = [...byId.values()].map((l) => {
    const covered = Math.min(l.need, base.spare[l.id] ?? 0);
    const fromHome = base.spareFrom[l.id] === 'home' ? covered : 0;
    const buy = Math.max(0, l.need - covered);
    const cost = Math.max(0, (after.costs[l.id] ?? 0) - (base.costs[l.id] ?? 0));
    return { ...l, fromWeek: covered - fromHome, fromHome, buy: buy > 1e-6 ? buy : 0, cost };
  });
  // total, not dishTotal: extra packs from + count as bought.
  return { lines, total: Math.max(0, after.total - base.total) };
}

// + on the list buys packs beyond what the dishes need. When a new dish needs
// them, they become its packs instead of extra ones: 1 kg potatoes + 1 extra bag,
// then a 600 g dish → still two bags, no longer one of them extra. Returns the
// adjust to use for `next` (the plan with the new dish). − is left as it is.
export function keepAdjust(data, plan, next, opts, base = shoppingList(data, plan, opts)) {
  const adjust = opts.adjust ?? {};
  if (!Object.values(adjust).some((d) => d > 0)) return adjust;
  const raw = shoppingList(data, next, { ...opts, adjust: {} });
  const out = {};
  for (const [id, d] of Object.entries(adjust)) {
    if (!(d > 0) || !base.needs[id] || !raw.needs[id]) { if (d) out[id] = d; continue; }
    const size = raw.packSizes[id];
    const extra = Math.floor((base.needs[id].bought - raw.needs[id].bought) / size + EPS);
    if (extra > 0) out[id] = extra;
  }
  return out;
}

// A partly covered ingredient only counts when the rest covers a real part of it.
const PARTIAL_SHARE = 0.25;

// Dishes that use what the week leaves over. For every dish not in the plan: which
// ingredients the rest covers fully (shared), which only partly (partial: have
// of need, the shop buys the difference), and what it adds to the bill for one
// evening. Only dishes with at least `minShared` such ingredients count;
// cheapest per portion first.
export function suggestions(data, plan, { stores, atHome = [], adjust = {}, people = 2, filter = () => true, minShared = 2, limit = 3 }) {
  if (plan.length === 0) return [];
  const opts = { stores, atHome, adjust };
  const base = shoppingList(data, plan, opts);
  const planned = new Set(plan.map((p) => p.recipeId));
  const out = [];
  for (const recipe of data.recipes) {
    if (isSide(recipe) || planned.has(recipe.id) || !filter(recipe)) continue;
    const quick = recipe.ingredients.filter(({ id }) => !data.ingredients[id].staple && base.spare[id] > 0).length;
    if (quick < minShared) continue;
    const cov = coverage(data, plan, { recipeId: recipe.id, people, days: 1, staples: [] }, opts, base);
    const lines = cov.lines.filter((l) => !l.ing.staple);
    const shared = lines.filter((l) => l.buy === 0).map((l) => l.id);
    const partial = lines
      .filter((l) => l.buy > 0 && l.fromWeek + l.fromHome >= PARTIAL_SHARE * l.need)
      .map((l) => ({ id: l.id, have: l.fromWeek + l.fromHome, need: l.need }));
    if (shared.length + partial.length < minShared) continue;
    out.push({ recipe, shared, partial, cost: cov.total, perMeal: cov.total / people });
  }
  return out.sort((a, b) => a.perMeal - b.perMeal || b.shared.length - a.shared.length).slice(0, limit);
}
