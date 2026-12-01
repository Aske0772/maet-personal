import { describe, it, expect } from 'vitest';
import { cheapest, priceDish, shoppingList, isOnOffer, isExact, addedCost, suggestions, coverage, keepAdjust } from './pricing.js';

const data = {
  ingredients: {
    kylling: { name: 'kyllingebryst', unit: 'g', cat: 'kod', staple: false, normal: [400, 40] },
    ris: { name: 'ris', unit: 'g', cat: 'kolonial', staple: false, normal: [1000, 18] },
    loeg: { name: 'løg', unit: 'stk', cat: 'gront', staple: false, normal: [10, 12] },
    salt: { name: 'salt', unit: 'g', cat: 'basis', staple: true, normal: [1000, 8] }
  },
  offers: {
    kylling: [
      { id: 'n', store: 'netto', price: 25, amount: 400, kind: 'tilbud' },
      { id: 'r', store: 'rema', price: 49, amount: 600, kind: 'tilbud' }
    ],
    ris: [
      { id: 'l', store: 'lidl', price: 8.95, amount: 1000, kind: 'fast' },
      { id: 'rh', store: 'rema', price: 11.95, amount: 1000, kind: 'hylde' }
    ]
  },
  recipes: [
    {
      id: 'karry', title: 'Karry', serves: 4, hero: ['kylling'],
      ingredients: [{ id: 'kylling', qty: 600 }, { id: 'ris', qty: 300 }, { id: 'loeg', qty: 1 }, { id: 'salt', qty: 3 }]
    },
    {
      id: 'wok', title: 'Wok', serves: 4, hero: ['kylling'],
      ingredients: [{ id: 'kylling', qty: 400 }, { id: 'loeg', qty: 1 }]
    },
    {
      id: 'risret', title: 'Risret', serves: 4, hero: ['ris'],
      ingredients: [{ id: 'ris', qty: 300 }]
    }
  ]
};

describe('cheapest', () => {
  it('buys whole packs of the best offer', () => {
    // 600 g: REMA 1 × 600 g = 49 kr beats Netto 2 × 400 g = 50 kr.
    expect(cheapest(data, 'kylling', 600, ['netto', 'rema'])).toMatchObject({ kind: 'tilbud', packs: 1, cost: 49 });
    expect(cheapest(data, 'kylling', 400, ['netto', 'rema'])).toMatchObject({ kind: 'tilbud', packs: 1, cost: 25 });
  });

  it('only uses real prices from chosen stores', () => {
    expect(cheapest(data, 'kylling', 600, ['rema']).offer.store).toBe('rema');
    expect(cheapest(data, 'ris', 300, ['lidl'])).toMatchObject({ kind: 'fast', cost: 8.95 });
    expect(cheapest(data, 'ris', 300, ['rema'])).toMatchObject({ kind: 'hylde', cost: 11.95 });
  });

  it('falls back to REMA shelf price as a labelled reference, then to an estimate', () => {
    const ref = cheapest(data, 'ris', 300, ['netto']);
    expect(ref).toMatchObject({ kind: 'reference', cost: 11.95 });
    expect(isExact(ref)).toBe(false);
    const est = cheapest(data, 'loeg', 2, ['netto']);
    expect(est).toMatchObject({ kind: 'estimate', packs: 1, cost: 12 });
    expect(isExact(est)).toBe(false);
  });
});

describe('priceDish', () => {
  it('scales with people and days and leaves staples out', () => {
    const p = priceDish(data, data.recipes[0], { people: 4, days: 2, stores: ['netto'] });
    // 1200 g chicken = 3 × 25, 600 g rice = REMA reference 11.95, 2 onions = estimate 12
    expect(p.total).toBeCloseTo(75 + 11.95 + 12);
    expect(p.approx).toBeCloseTo(11.95 + 12);
    expect(p.meals).toBe(8);
    expect(p.lines.find((l) => l.id === 'salt').source).toBeNull();
  });

  it('adds a staple when the user needs it', () => {
    const p = priceDish(data, data.recipes[0], { people: 4, days: 1, staples: ['salt'], stores: ['netto'] });
    expect(p.lines.find((l) => l.id === 'salt').source.cost).toBe(8);
  });

  it('skips what the user has at home', () => {
    const p = priceDish(data, data.recipes[0], { people: 4, days: 1, atHome: ['ris'], stores: ['netto'] });
    expect(p.lines.find((l) => l.id === 'ris').source).toBeNull();
  });
});

describe('shoppingList', () => {
  it('shares packs across dishes and groups by store', () => {
    const plan = [
      { recipeId: 'karry', days: 1, people: 4, staples: [] },
      { recipeId: 'wok', days: 1, people: 4, staples: [] }
    ];
    const list = shoppingList(data, plan, { stores: ['netto'] });
    const onions = list.groups.find((g) => g.key === 'other').items.find((i) => i.id === 'loeg');
    expect(onions.need).toBe(2);
    expect(onions.source.packs).toBe(1); // one net covers both dishes
    expect(list.groups[0].key).toBe('netto');
    expect(list.meals).toBe(8);
    expect(list.approx).toBeGreaterThan(0);
  });

  it('buys the product you picked while your stores sell it', () => {
    const plan = [{ id: 'a', recipeId: 'risret', days: 1, people: 4, staples: [] }];
    const auto = shoppingList(data, plan, { stores: ['lidl', 'rema'] });
    expect(auto.groups[0].items[0].source.offer.id).toBe('l');
    const picked = shoppingList({ ...data, picks: { ris: 'rh' } }, plan, { stores: ['lidl', 'rema'] });
    expect(picked.groups[0].items[0].source.offer.id).toBe('rh');
    // Not in your stores: the cheapest again.
    const gone = shoppingList({ ...data, picks: { ris: 'rh' } }, plan, { stores: ['lidl'] });
    expect(gone.groups[0].items[0].source.offer.id).toBe('l');
  });

  it('leaves out a line taken off with the last −, until another dish needs it', () => {
    const plan = [{ id: 'a', recipeId: 'karry', days: 1, people: 4, staples: [] }];
    const full = shoppingList(data, plan, { stores: ['netto'] });
    const list = shoppingList(data, plan, { stores: ['netto'], skip: { kylling: ['a'] } });
    const ids = list.groups.flatMap((g) => g.items.map((i) => i.id));
    expect(ids).not.toContain('kylling');
    expect(list.skipped.map((i) => i.id)).toEqual(['kylling']);
    expect(list.home).toEqual([]); // not counted as at home
    expect(list.total).toBeLessThan(full.total);
    // A new dish with kylling puts it back on the list.
    const more = shoppingList(data, [...plan, { id: 'b', recipeId: 'wok', days: 1, people: 4, staples: [] }], { stores: ['netto'], skip: { kylling: ['a'] } });
    expect(more.groups.flatMap((g) => g.items.map((i) => i.id))).toContain('kylling');
  });
});

it('only a running avis tilbud puts a dish in the deck', () => {
  expect(isOnOffer(data, data.recipes[0], ['netto'])).toBe(true);
  expect(isOnOffer(data, data.recipes[0], ['lidl'])).toBe(false);
  // Lidl's rice is a catalog price, not a tilbud.
  expect(isOnOffer(data, data.recipes[2], ['lidl'])).toBe(false);
});

describe('shared packs', () => {
  const plan = [
    { id: 'a', recipeId: 'karry', days: 1, people: 4, staples: [] },
    { id: 'b', recipeId: 'wok', days: 1, people: 4, staples: [] }
  ];

  it('splits a shared pack between the dishes, so their shares add up to the total', () => {
    const list = shoppingList(data, plan, { stores: ['netto'] });
    expect(list.shares.a + list.shares.b).toBeCloseTo(list.total);
    // Each dish pays half of the one onion net (12 kr), not a whole net each.
    const standalone = priceDish(data, data.recipes[1], { people: 4, days: 1, stores: ['netto'] }).total;
    expect(list.shares.b).toBeLessThan(standalone);
  });

  it('charges a new dish only for what the week does not already buy', () => {
    // Wok next to karry: the chicken packs grow, but the onions are already in the net.
    const extra = addedCost(data, [plan[0]], { recipeId: 'wok', people: 4, days: 1, staples: [] }, { stores: ['netto'] });
    const standalone = priceDish(data, data.recipes[1], { people: 4, days: 1, stores: ['netto'] }).total;
    expect(extra).toBeLessThan(standalone);
  });

  it('suggests dishes that use what is already on the list', () => {
    const out = suggestions(data, [plan[0]], { stores: ['netto'], people: 4 });
    expect(out.map((s) => s.recipe.id)).toEqual(['wok']); // shares chicken and onions; risret shares only rice
    // Karry leaves 200 g in the second chicken pack: wok's 400 g is only half covered.
    expect(out[0].shared).toEqual(['loeg']);
    expect(out[0].partial).toEqual([{ id: 'kylling', have: 200, need: 400 }]);
    expect(suggestions(data, [], { stores: ['netto'] })).toEqual([]);
  });
});

describe('hand-added products', () => {
  it('go in their store and count in the total', () => {
    const extras = [{ id: 'kaffe', store: 'netto', title: 'Kaffe 400 g', price: 30, qty: 2, kind: 'tilbud' }];
    const list = shoppingList(data, [], { stores: ['netto'], extras });
    expect(list.total).toBe(60);
    expect(list.groups[0].key).toBe('netto');
    expect(list.groups[0].items[0]).toMatchObject({ id: 'x-kaffe', source: { cost: 60, packs: 2 } });
  });
});

describe('pack choice', () => {
  const milk = {
    ingredients: { maelk: { name: 'mælk', unit: 'ml', cat: 'mejeri', staple: false, normal: [1000, 13] } },
    offers: {
      maelk: [
        { id: 'small', store: 'rema', price: 3.95, amount: 250, kind: 'hylde' },
        { id: 'liter', store: 'rema', price: 10.95, amount: 1000, kind: 'hylde' }
      ]
    },
    recipes: []
  };
  it('takes a liter over two small cartons when it costs only a little more', () => {
    expect(cheapest(milk, 'maelk', 500, ['rema'])).toMatchObject({ offer: { id: 'liter' }, packs: 1, cost: 10.95 });
  });
  it('keeps the small pack when the big one costs much more', () => {
    expect(cheapest(milk, 'maelk', 200, ['rema']).offer.id).toBe('small');
  });
});

describe('+ and − on the list', () => {
  const plan = [{ id: 'p1', recipeId: 'karry', people: 4, days: 1, staples: [] }];
  it('buys extra packs without changing what the dish costs', () => {
    const base = shoppingList(data, plan, { stores: ['netto'] });
    const more = shoppingList(data, plan, { stores: ['netto'], adjust: { kylling: 1 } });
    const line = more.groups.flatMap((g) => g.items).find((i) => i.id === 'kylling');
    expect(line.source.packs).toBe(base.groups.flatMap((g) => g.items).find((i) => i.id === 'kylling').source.packs + 1);
    expect(more.total - base.total).toBe(25);
    expect(more.dishTotal).toBe(base.dishTotal);
    expect(more.shares.p1).toBe(base.shares.p1);
  });
  it('never goes below one pack', () => {
    const list = shoppingList(data, plan, { stores: ['netto'], adjust: { kylling: -9 } });
    expect(list.groups.flatMap((g) => g.items).find((i) => i.id === 'kylling').source.packs).toBe(1);
  });
  it('puts another brand of an ingredient right below its line', () => {
    const extras = [
      { id: 'kaffe', store: 'netto', title: 'Kaffe', price: 30, qty: 1, kind: 'tilbud' },
      { id: 'k2', store: 'netto', title: 'Andet kyllingebryst', price: 30, qty: 1, kind: 'tilbud', ing: 'kylling' }
    ];
    const ids = shoppingList(data, plan, { stores: ['netto'], extras }).groups[0].items.map((i) => i.id);
    expect(ids.indexOf('x-k2')).toBe(ids.indexOf('kylling') + 1);
    expect(ids.at(-1)).toBe('x-kaffe');
  });
});

describe('Hjemme (amounts at home)', () => {
  const stores = ['netto', 'rema', 'lidl'];
  it('buys only what Hjemme does not cover', () => {
    // 600 g chicken needed, 400 g at home → buy 200 g: one 400 g Netto pack (25 kr).
    const p = priceDish(data, data.recipes[0], { people: 4, days: 1, stores, atHome: { kylling: 400 } });
    const line = p.lines.find((l) => l.id === 'kylling');
    expect(line.fromHome).toBe(400);
    expect(line.source).toMatchObject({ packs: 1, cost: 25 });
  });
  it('leaves an ingredient out when Hjemme has enough', () => {
    const p = priceDish(data, data.recipes[0], { people: 4, days: 1, stores, atHome: { ris: 1000 } });
    expect(p.lines.find((l) => l.id === 'ris').source).toBeNull();
  });
  it('still accepts the old list of ids as "har nok"', () => {
    const p = priceDish(data, data.recipes[0], { people: 4, days: 1, stores, atHome: ['ris'] });
    expect(p.lines.find((l) => l.id === 'ris').source).toBeNull();
  });
  it('shares what you have across the week instead of counting it twice', () => {
    // Karry 600 g + Wok 400 g = 1000 g; 500 g at home → buy 500 g.
    const plan = [
      { id: 'a', recipeId: 'karry', people: 4, days: 1, staples: [] },
      { id: 'b', recipeId: 'wok', people: 4, days: 1, staples: [] }
    ];
    const list = shoppingList(data, plan, { stores, atHome: { kylling: 500 } });
    const line = list.groups.flatMap((g) => g.items).find((i) => i.id === 'kylling');
    expect(line.fromHome).toBe(500);
    expect(line.need - line.fromHome).toBe(500);
    // Fully covered goes to "Har hjemme".
    const covered = shoppingList(data, plan, { stores, atHome: { kylling: 2000 } });
    expect(covered.home.map((i) => i.id)).toContain('kylling');
  });
});

describe('rester fra ugens indkøb', () => {
  const kart = {
    ingredients: {
      kartofler: { name: 'kartofler', unit: 'g', cat: 'gront', staple: false, normal: [1000, 15] },
      loeg: { name: 'løg', unit: 'stk', cat: 'gront', staple: false, normal: [10, 12] },
      floede: { name: 'fløde', unit: 'ml', cat: 'mejeri', staple: false, normal: [250, 12] }
    },
    offers: {
      kartofler: [{ id: 'k', store: 'rema', price: 15, amount: 1000, kind: 'hylde' }],
      loeg: [{ id: 'l', store: 'rema', price: 10, amount: 10, kind: 'hylde' }],
      floede: [{ id: 'f', store: 'rema', price: 12, amount: 250, kind: 'hylde' }]
    },
    recipes: [
      { id: 'a', title: 'A', serves: 2, hero: [], ingredients: [{ id: 'kartofler', qty: 500 }, { id: 'loeg', qty: 1 }] },
      { id: 'b', title: 'B', serves: 2, hero: [], ingredients: [{ id: 'kartofler', qty: 600 }, { id: 'loeg', qty: 1 }] },
      { id: 'c', title: 'C', serves: 2, hero: [], ingredients: [{ id: 'kartofler', qty: 400 }, { id: 'loeg', qty: 1 }] },
      { id: 'd', title: 'D', serves: 2, hero: [], ingredients: [{ id: 'kartofler', qty: 300 }, { id: 'floede', qty: 200 }] }
    ]
  };
  const plan = [{ id: 'p1', recipeId: 'a', people: 2, days: 1, staples: [] }];
  const opts = { stores: ['rema'] };
  const item = (recipeId) => ({ recipeId, people: 2, days: 1, staples: [] });

  it('knows what is left in the bag', () => {
    const list = shoppingList(kart, plan, opts);
    expect(list.spare.kartofler).toBe(500);
    expect(list.spareFrom.kartofler).toBe('week');
    expect(list.spare.loeg).toBe(9);
  });

  it('600 g next to 500 g left: 500 g from the bag, 100 g and a new bag bought', () => {
    const cov = coverage(kart, plan, item('b'), opts);
    const k = cov.lines.find((l) => l.id === 'kartofler');
    expect(k).toMatchObject({ need: 600, fromWeek: 500, fromHome: 0, buy: 100, cost: 15 });
    expect(cov.total).toBe(15);
    const s = suggestions(kart, plan, { ...opts, limit: Infinity }).find((x) => x.recipe.id === 'b');
    expect(s.shared).toEqual(['loeg']);
    expect(s.partial).toEqual([{ id: 'kartofler', have: 500, need: 600 }]);
    expect(s.cost).toBe(15);
  });

  it('400 g next to 500 g left is fully covered and free', () => {
    const cov = coverage(kart, plan, item('c'), opts);
    expect(cov.lines.find((l) => l.id === 'kartofler')).toMatchObject({ fromWeek: 400, buy: 0, cost: 0 });
    const s = suggestions(kart, plan, { ...opts, limit: Infinity }).find((x) => x.recipe.id === 'c');
    expect(s.shared).toEqual(['kartofler', 'loeg']);
    expect(s.partial).toEqual([]);
    expect(s.cost).toBe(0);
  });

  it('an extra bag from + on the list covers the 600 g dish', () => {
    const s = suggestions(kart, plan, { ...opts, adjust: { kartofler: 1 }, limit: Infinity }).find((x) => x.recipe.id === 'b');
    expect(s.shared).toContain('kartofler');
    expect(s.cost).toBe(0);
    // Adding the dish turns the extra bag into the one it needs: still two bags.
    const two = [...plan, { id: 'p2', ...item('b') }];
    const adjust = keepAdjust(kart, plan, two, { ...opts, adjust: { kartofler: 1 } });
    expect(adjust).toEqual({});
    expect(shoppingList(kart, two, { ...opts, adjust }).needs.kartofler.bought).toBe(2000);
    // Two extra bags: one is still extra afterwards.
    expect(keepAdjust(kart, plan, two, { ...opts, adjust: { kartofler: 2 } })).toEqual({ kartofler: 1 });
  });

  it('a second dish uses up the rest, so the next suggestion sees less', () => {
    const two = [...plan, { id: 'p2', ...item('d') }];
    const list = shoppingList(kart, two, opts);
    expect(list.spare.kartofler).toBe(200);
    const s = suggestions(kart, two, { ...opts, minShared: 1, limit: Infinity }).find((x) => x.recipe.id === 'c');
    expect(s.partial).toEqual([{ id: 'kartofler', have: 200, need: 400 }]);
  });

  it('Hjemme counts only what the week leaves of it', () => {
    const list = shoppingList(kart, [{ id: 'p', recipeId: 'b', people: 2, days: 1, staples: [] }], { ...opts, atHome: { kartofler: 1000 } });
    expect(list.spare.kartofler).toBe(400);
    expect(list.spareFrom.kartofler).toBe('home');
    // Unused Hjemme stays whole; "har nok" stays har nok.
    const l2 = shoppingList(kart, plan, { ...opts, atHome: { floede: 250, loeg: Infinity } });
    expect(l2.spare.floede).toBe(250);
    expect(l2.spare.loeg).toBe(Infinity);
  });
});

describe('varer uden pris', () => {
  const withExtra = {
    ...data,
    recipes: [
      ...data.recipes,
      { id: 'suppe', title: 'Suppe', serves: 2, hero: ['kylling'], ingredients: [{ id: 'kylling', qty: 200 }],
        extra: [{ name: 'græskarsuppe', amount: 0.5, unit: 'liter' }, { name: 'spaghettisquash', amount: 1, unit: null }] },
      { id: 'suppe2', title: 'Suppe 2', serves: 4, hero: ['kylling'], ingredients: [{ id: 'kylling', qty: 200 }],
        extra: [{ name: 'græskarsuppe', amount: 1, unit: 'liter' }] }
    ]
  };

  it('kommer med på indkøbslisten, lagt sammen på tværs af retter, uden at tælle i prisen', () => {
    const plan = [
      { id: 'a', recipeId: 'suppe', people: 4, days: 1, staples: [] },
      { id: 'b', recipeId: 'suppe2', people: 4, days: 1, staples: [] }
    ];
    const list = shoppingList(withExtra, plan, { stores: ['netto'] });
    expect(list.unpriced.map((u) => [u.name, u.amount, u.unit])).toEqual([
      ['græskarsuppe', 2, 'liter'],
      ['spaghettisquash', 2, null]
    ]);
    expect(list.unpriced[0].dishes).toEqual(['Suppe', 'Suppe 2']);
    // 400 g + 200 g kylling = 2 × 400 g hos Netto; suppen og squashen koster ingenting på listen.
    expect(list.total).toBe(50);
  });

  it('en uge uden den slags varer har en tom liste af dem', () => {
    expect(shoppingList(data, [{ id: 'a', recipeId: 'wok', people: 4, days: 1 }], { stores: ['netto'] }).unpriced).toEqual([]);
  });
});

describe('samme vare under to navne', () => {
  const fam = {
    ...data,
    ingredients: {
      ...data.ingredients,
      flode: { name: 'fløde', unit: 'ml', cat: 'mejeri', normal: [250, 10], variants: ['piskeflode', 'madlavningsflode'] },
      piskeflode: { name: 'piskefløde', unit: 'ml', cat: 'mejeri', normal: [500, 15] },
      madlavningsflode: { name: 'madlavningsfløde', unit: 'ml', cat: 'mejeri', normal: [250, 8] }
    },
    recipes: [
      ...data.recipes,
      { id: 'a', title: 'A', serves: 2, hero: [], ingredients: [{ id: 'flode', qty: 200 }] },
      { id: 'b', title: 'B', serves: 2, hero: [], ingredients: [{ id: 'piskeflode', qty: 250 }] }
    ]
  };
  const plan = [{ id: 'p1', recipeId: 'a', people: 2, days: 1 }, { id: 'p2', recipeId: 'b', people: 2, days: 1 }];

  it('«fløde» og «piskefløde» bliver én linje piskefløde', () => {
    const list = shoppingList(fam, plan, { stores: ['netto'] });
    const ids = list.groups.flatMap((g) => g.items.map((i) => i.id));
    expect(ids).toContain('piskeflode');
    expect(ids).not.toContain('flode');
    const line = list.groups.flatMap((g) => g.items).find((i) => i.id === 'piskeflode');
    expect(line.need).toBe(450);
    expect(line.dishes).toEqual(['B', 'A']);
  });

  it('piskefløde i Hjemme dækker «fløde» i retten', () => {
    const list = shoppingList(fam, [plan[0]], { stores: ['netto'], atHome: { piskeflode: 500 } });
    expect(list.groups.flatMap((g) => g.items)).toEqual([]);
    expect(priceDish(fam, fam.recipes.find((r) => r.id === 'a'), { people: 2, days: 1, stores: ['netto'], atHome: { piskeflode: 500 } }).total).toBe(0);
  });
});
