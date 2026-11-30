// Which catalog products does each ingredient match? Run against the app's own
// published catalogs (no chain is contacted) to check search patterns before they ship.
// Usage: node scripts/check-matches.mjs <catalog.json> [more catalogs…] [-- ingredient ids…]
import { readFileSync } from 'node:fs';
import { INGREDIENTS } from '../src/ingredients.js';
import { RECIPES } from '../src/recipes.js';
import { matchOffer } from '../src/match.js';

const args = process.argv.slice(2);
const cut = args.indexOf('--');
const files = cut === -1 ? args.filter((a) => a.endsWith('.json')) : args.slice(0, cut);
const only = cut === -1 ? args.filter((a) => !a.endsWith('.json')) : args.slice(cut + 1);
const items = files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')).items);
const hits = {};
for (const i of items) {
  if (i.cat && ['husholdning', 'pleje', 'baby'].includes(i.cat)) continue;
  const offer = { heading: i.title, description: '', price: i.price, quantity: i.amount ? { unit: i.unit, amount: i.amount } : null };
  for (const m of matchOffer(offer, { shelf: i.kind === 'hylde' })) (hits[m.ingredientId] ??= []).push(i);
}
const used = new Map();
for (const r of RECIPES) for (const [id] of r.ingredients) used.set(id, (used.get(id) ?? 0) + 1);
const ids = only.length ? only : Object.keys(INGREDIENTS).filter((id) => INGREDIENTS[id].match);
const out = [`# Match-tjek mod ${items.length} varer`, ''];
const none = [...used.keys()].filter((id) => !(hits[id]?.length));
out.push(`## Varer i opskrifterne uden en eneste pris i dag (${none.length} af ${used.size})`, '');
out.push('Disse vises med en anslået pris, indtil søgemønstret finder varen i butikkerne.', '');
for (const id of none.sort((a, b) => used.get(b) - used.get(a))) {
  out.push(`- ${INGREDIENTS[id].name} (${id}) · i ${used.get(id)} retter${INGREDIENTS[id].staple ? ' · basisvare' : ''}`);
}
out.push('');
for (const id of ids) {
  const list = hits[id] ?? [];
  out.push(`## ${id} (${INGREDIENTS[id].name}): ${list.length} varer`);
  for (const i of list.slice(0, 8)) out.push(`- ${i.title} · ${i.price} kr · ${i.amount ?? '?'} ${i.unit ?? ''} · ${i.kind}`);
  out.push('');
}
console.log(out.join('\n'));
