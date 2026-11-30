import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ingredientsFor, amountInUnit, matchOffer } from '../src/match.js';
import { INGREDIENTS } from '../src/ingredients.js';

// Real headings from this week's tilbudsaviser.
const cases = [
  ['Netto hakket oksekød 4-7% eller ØGO økologisk hakket oksekød 14-18%', ['hakket_okse']],
  ['Velsmag hakket dansk grise- og kalvekød 8-12%', ['hakket_grisekalv']],
  ['Røget bacon, hakket okse eller grise/kalvekød', ['hakket_okse', 'hakket_grisekalv', 'bacon']],
  ['Dansk kyllingebrystfilet', ['kyllingebryst', 'kylling']],
  ['Harvest Best bønner eller kikærter', ['kikaerter', 'bonner']],
  ['Lammefjordskartofler', ['kartofler']],
  ['Løg', ['loeg']],
  ['Piskefløde 38 %', ['flode', 'piskeflode']],
  ['Basilikum i potte', ['basilikum']],
  ['Rødløg', ['roedloeg']],
  ['Torskefilet', ['torsk']],
  ['COMBINO Spaghetti', ['pasta', 'spaghetti']],
  ['Xtra! Jasminris', ['ris']],
  ['Spisemodne økologiske avocadoer', ['avocado']]
];

for (const [heading, expected] of cases) {
  test(`matches: ${heading}`, () => {
    assert.deepEqual(ingredientsFor(heading).sort(), expected.sort());
  });
}

const negatives = [
  'Coca-Cola, Fanta, Tuborg Squash eller Schweppes',
  'HARVEST BASKET Kartoffelrøsti',
  'Karolines Køkken risalamande',
  'PAMA Grødris',
  'Lays, Doritos eller Bugles chips',
  "MILA'S WORLD Vådfoder med kyllingefilet",
  'Sylte, blodpølse eller røget medister',
  'CHEF SELECT Baguetter med smør',
  'Egelykke paté med champignon/grønne peberkorn',
  'Samyang nudler',
  'Ris cuisine',
  'RiceUp! zero sugar risbar'
];

for (const heading of negatives) {
  test(`ignores: ${heading}`, () => {
    assert.deepEqual(ingredientsFor(heading), []);
  });
}

test('converts weight offers to pieces for piece-counted ingredients', () => {
  // 1 kg onions ≈ 10 onions at 100 g each
  assert.equal(amountInUnit({ unit: 'kg', amount: 1 }, INGREDIENTS.loeg), 10);
});

test('a garlic head counts as ten cloves', () => {
  assert.equal(amountInUnit({ unit: 'pcs', amount: 3 }, INGREDIENTS.hvidloeg), 30);
});

test('rejects offers with an absurd unit price', () => {
  const offer = { heading: 'Dansk kyllingebrystfilet', price: 400, quantity: { unit: 'kg', amount: 0.4 } };
  assert.deepEqual(matchOffer(offer), []);
});

test('drops a weight-priced offer with no printed size', () => {
  assert.deepEqual(matchOffer({ heading: 'Dansk kyllingebrystfilet', price: 25, quantity: null }), []);
});

test('small packs of meat are pålæg, not the raw ingredient', () => {
  const coldCuts = { heading: 'Kyllingebryst', price: 10, quantity: { unit: 'kg', amount: 0.08 } };
  assert.deepEqual(matchOffer(coldCuts, { shelf: true }), []);
  const fillet = { heading: 'Kyllingebrystfilet', price: 27.95, quantity: { unit: 'kg', amount: 0.28 } };
  assert.equal(matchOffer(fillet, { shelf: true })[0].ingredientId, 'kyllingebryst');
  // Bacon really is sold in 100 g packs.
  assert.equal(matchOffer({ heading: 'Brunchy bacon i skiver', price: 5, quantity: { unit: 'kg', amount: 0.1 } })[0].ingredientId, 'bacon');
});

test('shelf products are vetoed on their description too', () => {
  const p = { heading: 'Citron', description: '1000 GR. / CHEASY, YOGHURT', price: 21.95, quantity: { unit: 'kg', amount: 1 } };
  assert.deepEqual(matchOffer(p, { shelf: true }), []);
});

test('REMA shelf names are recognised', () => {
  assert.deepEqual(ingredientsFor('Hk. oksekød 8-12%'), ['hakket_okse']);
  assert.deepEqual(ingredientsFor('Hk. gris & kalv 8-12%'), ['hakket_grisekalv']);
  assert.deepEqual(ingredientsFor('Rød peber'), ['peberfrugt', 'roed_peberfrugt']);
  assert.deepEqual(ingredientsFor('Rapsolie'), ['olie', 'rapsolie']);
});

test('assumes one piece when a piece-priced offer has no size', () => {
  const [m] = matchOffer({ heading: 'Agurk', price: 7, quantity: null });
  assert.equal(m.ingredientId, 'agurk');
  assert.equal(m.assumed, true);
  assert.equal(m.amount, 1);
});

test('a product is what it is, not what it comes with', () => {
  assert.deepEqual(ingredientsFor('Naanbrød m. koriander/hvidløg'), ['naan']);
  assert.deepEqual(ingredientsFor('Hakkede tomater m. basilikum'), ['hakkede_tomater']);
  assert.deepEqual(ingredientsFor('Paté m. grøn peber'), []);
  assert.deepEqual(ingredientsFor('Chili cheese tops'), []);
  // ... unless the combination is the ingredient.
  assert.deepEqual(ingredientsFor('Flødeost m. hvidløg og urter'), ['hvidlogsflodeost']);
  assert.deepEqual(ingredientsFor('Mandler m. salt'), ['saltmandler']);
  // An avis heading with several products: each is looked at on its own.
  assert.ok(ingredientsFor('Flæskesteg med svær eller nakkefilet').includes('nakkefilet'));
});

test('fresh herbs and the dried jar of the same name are told apart by size', () => {
  const pot = { heading: 'Øko. basilikum', price: 15, quantity: { unit: 'pcs', amount: 1 } };
  assert.deepEqual(matchOffer(pot, { shelf: true }).map((m) => m.ingredientId), ['krydderurter', 'basilikum']);
  const jar = { heading: 'Basilikum', price: 28.5, quantity: { unit: 'kg', amount: 0.01 } };
  assert.deepEqual(matchOffer(jar, { shelf: true }).map((m) => m.ingredientId), ['toerret_basilikum']);
  assert.equal(matchOffer({ heading: 'Øko. mynte', price: 15, quantity: { unit: 'pcs', amount: 1 } }, { shelf: true }).at(-1).ingredientId, 'mynte');
});

test('drinks are not fruit and vegetables, and a bag-in-box is not a splash of wine', () => {
  const ids = (heading, amount, unit) => matchOffer({ heading, price: 10, quantity: { amount, unit } }, { shelf: true }).map((m) => m.ingredientId);
  assert.deepEqual(ids('Lemon ingefær', 0.33, 'l'), []);
  assert.deepEqual(ids('Squash orange', 0.5, 'l'), []);
  assert.ok(!matchOffer({ heading: 'Rødvin eller hvidvin', price: 99.95, quantity: { amount: 3, unit: 'l' } }).length);
  assert.ok(!ingredientsFor('Rahbek indbagte rejer, laks eller sej').includes('sej'));
});

test('what the shelf scan found: a product is not what it tastes of', () => {
  assert.ok(!ingredientsFor('Ingefærmarmelade').includes('ingefaer'));
  assert.ok(!ingredientsFor('Squash nul sukker').includes('sukker'));
  assert.deepEqual(ingredientsFor('Kartoffelskruer m/bbq'), []);
  assert.ok(!ingredientsFor('Sejfilet (sprødbagt)').includes('sej'));
  assert.ok(!ingredientsFor('FRESHONA Broccoli, blomkål eller rosenkål').includes('broccoli'));
});
