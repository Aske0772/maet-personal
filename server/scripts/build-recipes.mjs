// Build server/data/recipes.json from the imported facts (data/recipes-raw.json)
// and our own words for each dish (data/recipe-text.json: blurb + steps).
//
//   node scripts/build-recipes.mjs            → recipes.json + import-report.md
//   node scripts/build-recipes.mjs --report   → only the report (what maps, what doesn't)
//
// Every line of the source recipe is kept: as one of our ingredients (priced), or –
// when we have no such ingredient – as the recipe writes it, without a price (`extra`).
// A dish is taken only when we have written its steps.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rawRecipes } from '../src/raw-recipes.js';
import { parseIngredient } from '../src/parse-ingredient.js';
import { INGREDIENTS } from '../src/ingredients.js';

const here = dirname(fileURLToPath(import.meta.url));
const DATA = join(here, '..', 'data');
// Main courses and tilbehør (src/raw-recipes.js).
const raw = rawRecipes();
const textFile = join(DATA, 'recipe-text.json');
const texts = existsSync(textFile) ? JSON.parse(readFileSync(textFile, 'utf8')) : {};
const reportOnly = process.argv.includes('--report');
// Photo colours and load check (scripts/recipe-colors.mjs); a photo that failed to load is left out.
const colorFile = join(DATA, 'recipe-colors.json');
const colors = existsSync(colorFile) ? JSON.parse(readFileSync(colorFile, 'utf8')) : {};

const unitPrice = (id) => INGREDIENTS[id].normal[1] / INGREDIENTS[id].normal[0];

export function mapRecipe(r) {
  const lines = [];
  const extra = [];
  for (const line of r.ingredients) {
    const p = parseIngredient(line);
    if (p.skip) continue;
    if (p.free) {
      // No ingredient of ours is this thing: it stays in the dish and on the list as written.
      extra.push({ name: p.free.name, amount: p.free.amount ?? null, unit: p.free.unit ?? null });
      continue;
    }
    lines.push(p);
    if (p.also) lines.push({ id: p.also, qty: 1 });
  }
  // The same ingredient twice (onion in the sauce and the salad) is one line.
  const merged = new Map();
  for (const l of lines) merged.set(l.id, (merged.get(l.id) ?? 0) + l.qty);
  const ingredients = [...merged.entries()].map(([id, qty]) => [id, Math.round(qty * 100) / 100]);
  return { ingredients, extra };
}

// Hero: what makes the dish worth suggesting when it is on offer – its most
// expensive ingredient, and the second when that is a big part of the price too.
// Herbs, cheese on top, cream and sauces are never what a dish is about.
const NOT_HERO = new Set(['krydderurter', 'parmesan', 'flode', 'creme_fraiche', 'revet_ost', 'citron', 'lime',
  'hvidloeg', 'loeg', 'pesto', 'nodder', 'oliven', 'kapers', 'vin', 'mayonnaise', 'chilisauce', 'woksauce',
  'ingefaer', 'frisk_chili', 'jalapenos', 'tomatpure', 'remoulade', 'maelk', 'yoghurt', 'burgerboller', 'brod', 'tortillas', 'pita',
  // the same kinds of things, now one ingredient each
  'pastaost', 'pecorino', 'piskeflode', 'madlavningsflode', 'flodeost', 'hvidlogsflodeost', 'pikant_flodeost', 'mascarpone',
  'creme_fraiche_18', 'creme_fraiche_38', 'graesk_yoghurt', 'skyr', 'kvark', 'cheddar', 'havarti', 'revet_mozzarella',
  'roedloeg', 'skalotteloeg', 'syltede_roedloeg', 'citrongraes', 'groen_pesto', 'roed_pesto', 'peberfrugtpesto',
  'pinjekerner', 'mandler', 'saltmandler', 'graeskarkerner', 'hasselnodder', 'cashewnodder', 'saltede_cashewnodder', 'peanuts',
  'hoerfro', 'solsikkekerner', 'cashewsmor', 'mandelmel', 'sorte_oliven', 'hvidvin', 'roedvin', 'portvin', 'chilimayo',
  'sweet_chilisauce', 'sriracha', 'sambal_oelek', 'tacosauce', 'teriyakisauce', 'hoisinsauce', 'barbecuesauce',
  'roed_chili', 'groen_chili', 'sesamolie', 'chiliolie', 'mangochutney', 'ananasjuice', 'syltede_agurker', 'soltorrede_tomater',
  'ciabattaboller', 'fladbroed', 'naan', 'groft_brod', 'rugbroed', 'landbroed', 'flute', 'toastbroed', 'ciabatta',
  'tortillachips', 'nachos', 'toerrede_svampe', 'ansjoser', 'rucola', 'pizzasauce', 'pastasauce', 'passata', 'flaaede_tomater']);
// Fresh herbs are sold by the bunch and are never what a dish is about.
const minor = (id) => NOT_HERO.has(id) || INGREDIENTS[id].label === 'bundt';
const PROTEIN = (id) => ['kod', 'fisk'].includes(INGREDIENTS[id].cat) || ['tun', 'fiskepinde', 'halloumi'].includes(id);
export function heroesOf(ingredients) {
  const costs = ingredients
    .filter(([id]) => !INGREDIENTS[id].staple && !minor(id))
    .map(([id, qty]) => [id, qty * unitPrice(id)])
    .sort((a, b) => b[1] - a[1]);
  // The meat or fish when there is one; otherwise the main vegetable, pulse or cheese.
  const proteins = costs.filter(([id]) => PROTEIN(id));
  const pool = proteins.length ? proteins : costs;
  const total = pool.reduce((s, [, c]) => s + c, 0);
  const hero = pool.slice(0, 1).map(([id]) => id);
  if (pool[1] && pool[1][1] / total >= 0.25) hero.push(pool[1][0]);
  return hero;
}

export function dietOf(ingredients) {
  const cats = ingredients.map(([id]) => INGREDIENTS[id].cat);
  if (cats.includes('kod')) return 'kod';
  if (cats.includes('fisk') || ingredients.some(([id]) => ['tun', 'fiskepinde'].includes(id))) return 'fisk';
  return 'vegetar';
}

// Arla's image service resizes on request: the card is at most ~400 px wide on a phone
// (×1.5 for sharp screens), so 600×840 at quality 70 keeps photos well under 150 kB.
const sizedImage = (url) => url?.includes('images.arla.com')
  ? url.replace(/width=\d+&height=\d+/, 'width=600&height=840').replace(/&quality=\d+/, '') + '&quality=70'
  : url;

const hueOf = (hex) => {
  if (!hex) return 30;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max === min) return 30;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round(((h * 60) + 360) % 360);
};
const EMOJI = { kod: '🍖', fisk: '🐟', vegetar: '🥗' };

const out = [];
const report = { ok: [], missing: new Map(), noText: 0, noServes: 0 };
for (const r of raw) {
  const { ingredients, extra } = mapRecipe(r);
  if (!r.serves && !texts[r.id]?.serves) { report.noServes++; continue; }
  for (const x of extra) report.missing.set(x.name, [...(report.missing.get(x.name) ?? []), r.id]);
  // A main course needs two things to buy; a side can be one (lynstegt spidskål).
  if (ingredients.filter(([id]) => !INGREDIENTS[id].staple).length < (r.course === 'side' ? 1 : 2)) continue;
  report.ok.push(r.id);
  const text = texts[r.id];
  if (!text) { report.noText++; continue; }
  const diet = text.diet ?? dietOf(ingredients);
  out.push({
    id: r.id,
    title: text.title ?? r.title,
    blurb: text.blurb,
    minutes: text.minutes ?? r.minutes ?? 40,
    diet, serves: text.serves ?? r.serves, emoji: EMOJI[diet], hue: hueOf(colors[r.id]?.color ?? r.color),
    // Tilbehør is never in the deck, so it has no hero ingredient to be on offer.
    hero: r.course === 'side' ? [] : text.hero ?? heroesOf(ingredients),
    // 'side': tilbehør, added to a main course. kind: kartofler, salat, korn, groent, dip or brod.
    ...(r.course === 'side' ? { course: 'side', kind: text.kind } : {}),
    ingredients,
    // Lines we have no ingredient for: shown as written, never priced.
    ...(extra.length ? { extra } : {}),
    steps: text.steps,
    source: { name: r.siteName, url: r.url },
    image: colors[r.id] && colors[r.id].status !== 200 ? null : sizedImage(r.image),
    color: colors[r.id]?.color ?? r.color, tags: text.tags ?? []
  });
}

const missing = [...report.missing.entries()].sort((a, b) => b[1].length - a[1].length);
const used = new Map();
for (const r of out) for (const [id] of r.ingredients) used.set(id, (used.get(id) ?? 0) + 1);
const md = [
  `# Opskriftsimport – rapport`,
  '',
  `- Importeret: ${raw.length} opskrifter`,
  `- Retter med mindst to varer: **${report.ok.length}**`,
  `- Heraf med egne trin (i appen): **${out.length}**`,
  `- Uden portioner (sprunget over): ${report.noServes}`,
  '',
  `- Forskellige varer i brug: **${used.size}**`,
  '',
  `## Linjer uden en vare i kataloget (${missing.length})`,
  '',
  'Vises i retten og på indkøbslisten, som opskriften skriver dem, uden pris.',
  '',
  ...missing.map(([name, ids]) => `- ${name} · ${ids.join(', ')}`),
  '',
  'Hvad hver eneste opskriftslinje bliver til, står i `ingrediens-facit.md`.'
].join('\n');
writeFileSync(join(DATA, 'import-report.md'), md + '\n');
if (!reportOnly) writeFileSync(join(DATA, 'recipes.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`${raw.length} importeret · ${report.ok.length} kan prissættes · ${out.length} med egne trin · ${missing.length} ukendte ingredienser`);
