import { describe, it, expect } from 'vitest';
import { expandRecipe, shoppingList, priceDish } from './pricing.js';
import { sideOptions, profile } from './sides.js';
import { carryOver } from './pantry.js';

const ing = (name, cat, unit, normal, o = {}) => ({ name, cat, unit, normal, ...o });
const data = {
  stores: [{ id: 'netto', name: 'Netto' }],
  categories: {},
  ingredients: {
    kylling: ing('kylling', 'kod', 'g', [400, 40]),
    nachos: ing('nachos', 'kolonial', 'g', [200, 10]),
    agurk: ing('agurk', 'gront', 'stk', [1, 7]),
    kartofler: ing('kartofler', 'gront', 'g', [2000, 20]),
    mayonnaise: ing('mayonnaise', 'kolonial', 'g', [400, 12]),
    bacon: ing('bacon', 'kod', 'g', [150, 10]),
    salt: ing('salt', 'basis', 'g', [1000, 8], { staple: true })
  },
  offers: {
    kylling: [{ store: 'netto', price: 40, amount: 400, kind: 'tilbud' }],
    nachos: [{ store: 'netto', price: 10, amount: 200, kind: 'fast' }],
    agurk: [{ store: 'netto', price: 7, amount: 1, kind: 'fast' }],
    kartofler: [{ store: 'netto', price: 20, amount: 2000, kind: 'fast' }],
    mayonnaise: [{ store: 'netto', price: 12, amount: 400, kind: 'fast' }],
    bacon: [{ store: 'netto', price: 10, amount: 150, kind: 'fast' }]
  },
  recipes: [
    { id: 'nuggets', title: 'Nuggets', serves: 4, diet: 'kod', hero: ['kylling'], ingredients: [{ id: 'kylling', qty: 400 }, { id: 'nachos', qty: 100 }, { id: 'agurk', qty: 0.5 }] },
    { id: 'vegret', title: 'Vegret', serves: 4, diet: 'vegetar', hero: [], ingredients: [{ id: 'nachos', qty: 100 }, { id: 'agurk', qty: 1 }] },
    { id: 'agurkesalat', title: 'Agurkesalat', serves: 2, diet: 'vegetar', course: 'side', kind: 'salat', hero: [], ingredients: [{ id: 'agurk', qty: 1 }, { id: 'salt', qty: 2 }] },
    { id: 'kartoffelsalat', title: 'Kartoffelsalat', serves: 4, diet: 'vegetar', course: 'side', kind: 'kartofler', hero: [], ingredients: [{ id: 'kartofler', qty: 750 }, { id: 'mayonnaise', qty: 100 }] },
    { id: 'baconsalat', title: 'Broccolisalat med bacon', serves: 4, diet: 'kod', course: 'side', kind: 'salat', hero: [], ingredients: [{ id: 'bacon', qty: 100 }] }
  ]
};
const nuggets = data.recipes[0];

describe('tilbehør på en ret', () => {
  it('skaleres fra sine egne portioner til rettens, og samme vare lægges sammen', () => {
    const full = expandRecipe(data, nuggets, ['agurkesalat']);
    // Agurkesalaten er til 2, retten til 4: 1 agurk bliver 2, plus rettens ½.
    expect(full.ingredients.find((i) => i.id === 'agurk').qty).toBe(2.5);
    expect(full.ingredients.find((i) => i.id === 'salt').qty).toBe(4);
    expect(full.sides).toEqual(['agurkesalat']);
    expect(expandRecipe(data, nuggets, [])).toBe(nuggets);
    expect(expandRecipe(data, nuggets, ['findes-ikke'])).toBe(nuggets);
  });

  it('indkøbslisten og prisen tæller tilbehøret med', () => {
    const plan = [{ id: 'a', recipeId: 'nuggets', people: 4, days: 1, staples: [], sides: ['kartoffelsalat'] }];
    const list = shoppingList(data, plan, { stores: ['netto'] });
    const ids = list.groups.flatMap((g) => g.items.map((i) => i.id));
    expect(ids).toEqual(expect.arrayContaining(['kylling', 'nachos', 'agurk', 'kartofler', 'mayonnaise']));
    expect(list.dishTotal).toBe(40 + 10 + 7 + 20 + 12);
    expect(priceDish(data, expandRecipe(data, nuggets, ['kartoffelsalat']), { people: 4, days: 1, stores: ['netto'] }).total).toBe(89);
  });

  it('resterne til Hjemme regner tilbehøret med', () => {
    const plan = [{ id: 'a', recipeId: 'nuggets', people: 4, days: 1, staples: [], sides: ['kartoffelsalat'] }];
    const { pantry } = carryOver(data, { plan, checked: ['kartofler'], bought: { kartofler: 2000 } }, {});
    expect(pantry.kartofler).toEqual({ amount: 1250, unit: 'g' });
  });
});

describe('forslag til tilbehør', () => {
  it('det, retten mangler, kommer først', () => {
    expect(profile(data, nuggets)).toMatchObject({ starch: false });
    const opts = sideOptions(data, nuggets, [], { people: 4, days: 1, stores: ['netto'] });
    expect(opts[0].recipe.id).toBe('kartoffelsalat');
    // Retten bruger ½ agurk (køb 1), salaten 2 mere: 3 agurker, altså 2 mere til 7 kr.
    expect(opts.find((o) => o.recipe.id === 'agurkesalat').added).toBe(14);
  });

  it('en vegetarret får kun vegetartilbehør', () => {
    const opts = sideOptions(data, data.recipes[1], [], { people: 4, days: 1, stores: ['netto'] });
    expect(opts.map((o) => o.recipe.id)).not.toContain('baconsalat');
  });

  it('valgt tilbehør koster ikke noget ekstra at vælge igen', () => {
    const opts = sideOptions(data, nuggets, ['agurkesalat'], { people: 4, days: 1, stores: ['netto'] });
    expect(opts.find((o) => o.recipe.id === 'agurkesalat').added).toBe(0);
  });
});
