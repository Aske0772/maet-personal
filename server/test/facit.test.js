// Opskrifterne skal blive til de varer, opskriften nævner – ikke til noget, der ligner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildFacit, FACIT_FILE } from '../scripts/facit.mjs';
import { parseIngredient } from '../src/parse-ingredient.js';
import { INGREDIENTS } from '../src/ingredients.js';
import { NAMES } from '../src/ingredient-aliases.js';
import { RECIPES } from '../src/recipes.js';
import { rawRecipes } from '../src/raw-recipes.js';

const raw = rawRecipes();

test('facitlisten passer med koden (kør "node server/scripts/facit.mjs" og gennemgå diffen)', () => {
  assert.equal(readFileSync(FACIT_FILE, 'utf8'), buildFacit());
});

test('ingen linje i en opskrift forsvinder: den er en vare, en vare uden pris eller vand/overskrift', () => {
  const byId = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
  for (const r of raw) {
    const built = byId[r.id];
    if (!built) continue;
    const ids = new Set(built.ingredients.map(([id]) => id));
    const extra = new Set((built.extra ?? []).map((x) => x.name));
    for (const line of r.ingredients) {
      const p = parseIngredient(line);
      if (p.skip) continue;
      if (p.free) assert.ok(extra.has(p.free.name), `${r.id}: "${line}" mangler i retten (kør build-recipes)`);
      else {
        assert.ok(ids.has(p.id), `${r.id}: "${line}" → ${p.id} mangler i retten (kør build-recipes)`);
        if (p.also) assert.ok(ids.has(p.also), `${r.id}: "${line}" → ${p.also} mangler i retten`);
      }
    }
  }
});

test('ingen samlekategorier: en ingrediens er én bestemt vare', () => {
  for (const [id, ing] of Object.entries(INGREDIENTS)) {
    assert.ok(!/ eller |øvrige|anden |andet /.test(ing.name), `${id} hedder "${ing.name}"`);
  }
});

test('hvert navn peger på en ingrediens, der findes, og hver ingrediens har et navn', () => {
  for (const id of Object.keys(NAMES)) if (id !== '-') assert.ok(INGREDIENTS[id], `ukendt ingrediens ${id}`);
  for (const id of Object.keys(INGREDIENTS)) assert.ok(NAMES[id]?.length, `${id} kan ikke findes fra en opskrift`);
});

test('det specifikke vinder over det generelle', () => {
  const id = (line) => parseIngredient(line).id;
  assert.equal(id('1 dåse kikærter'), 'kikaerter');
  assert.equal(id('1 bundt purløg'), 'purlog');
  assert.equal(id('2 spsk frisk timian'), 'frisk_timian');
  assert.equal(id('1 tsk tørret timian'), 'timian');
  assert.equal(id('2 kviste timian'), 'frisk_timian');
  assert.equal(id('50 g saltede peanuts'), 'peanuts');
  assert.equal(id('100 g sukkerærter'), 'sukkeraerter');
  assert.equal(id('8 soltørrede tomater i olie'), 'soltorrede_tomater');
  assert.equal(id('1 spsk sesamolie'), 'sesamolie');
  assert.equal(id('1 aubergine'), 'aubergine');
  assert.equal(id('1 håndfuld frisk basilikum'), 'basilikum');
  assert.equal(id('200 g tunbøf'), 'tunbof');
  assert.equal(id('1 glas jalapenos'), 'jalapenos');
});

test('færdigvarer bliver ikke til det ord, de indeholder', () => {
  assert.equal(parseIngredient('½ liter karrysauce').free.name, 'karrysauce');
  assert.equal(parseIngredient('1 liter græskarsuppe').free.name, 'græskarsuppe');
  assert.deepEqual(parseIngredient('2 dl mælkesauce').free, { name: 'mælkesauce', amount: 2, unit: 'dl' });
});

test('opskriftens egen præcisering i parentes eller efter komma bestemmer varen', () => {
  const id = (line) => parseIngredient(line).id;
  assert.equal(id('2 bouillonterninger (grøntsagsbouillon)'), 'groentsagsbouillon');
  assert.equal(id('1 bouillonterning (gerne hønsebouillon)'), 'hoensebouillon');
  assert.equal(id('300 g tørret pasta, fx penne'), 'penne');
  assert.equal(id('200 g tomater (gerne blommetomater)'), 'blommetomater');
  assert.equal(id('2 dl krydderurter, finthakkede - fx dild, persille, purløg og timian'), 'dild');
  // An alternative is not the thing itself.
  assert.equal(id('5 dl fløde (eller madlavningsfløde)'), 'flode');
  // Only kinds of the same thing: rice cooked in stock is still rice.
  assert.equal(id('150 g ris (koges som anvist, gerne i bouillon)'), 'ris');
});

test('«X eller Y» er den først nævnte', () => {
  assert.equal(parseIngredient('2 spsk raps- eller solsikkeolie').id, 'rapsolie');
  assert.equal(parseIngredient('2 dl piskefløde eller madlavningsfløde').id, 'piskeflode');
  assert.equal(parseIngredient('1 dl tør rødvin eller hvidvin').id, 'roedvin');
});

test('tilbehør: hvert importeret tilbehør er i appen som tilbehør, med type og uden helteingrediens', () => {
  const sides = rawRecipes().filter((r) => r.course === 'side');
  assert.ok(sides.length >= 30);
  const byId = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
  for (const s of sides) {
    const r = byId[s.id];
    assert.ok(r, `${s.id} mangler i recipes.json (egne trin i recipe-text.json?)`);
    assert.equal(r.course, 'side');
    assert.ok(['kartofler', 'salat', 'korn', 'groent', 'dip', 'brod'].includes(r.kind), `${s.id}: type ${r.kind}`);
    assert.deepEqual(r.hero, []);
  }
});
