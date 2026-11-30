// Which catalog products does each ingredient match? Run against the app's own
// published catalogs (no chain is contacted) to check search patterns before they ship.
// Usage: node scripts/check-matches.mjs <catalog.json> [more catalogs…] [-- ingredient ids…]
import { readFileSync } from 'node:fs';
import { INGREDIENTS } from '../src/ingredients.js';
import { RECIPES } from '../src/recipes.js';
import { matchOffer } from '../src/match.js';

// --find ord,ord: list the products whose name holds one of the words, with what they match.
const args = process.argv.slice(2);
const findAt = args.indexOf('--find');
const find = findAt === -1 ? [] : args.splice(findAt, 2)[1].toLowerCase().split(',').map((w) => w.trim()).filter(Boolean);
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
if (find.length) {
  const lines = [];
  for (const w of find) {
    lines.push(`## "${w}"`);
    const seen = new Set();
    for (const i of items.filter((x) => x.title.toLowerCase().includes(w))) {
      const offer = { heading: i.title, description: '', price: i.price, quantity: i.amount ? { unit: i.unit, amount: i.amount } : null };
      const row = `- ${i.title} · ${i.price} kr · ${i.amount ?? '?'} ${i.unit ?? ''} · ${i.kind} → ${matchOffer(offer, { shelf: i.kind === 'hylde' }).map((m) => m.ingredientId).join(', ') || '–'}`;
      if (!seen.has(row)) { seen.add(row); lines.push(row); }
      if (seen.size >= 25) break;
    }
    lines.push('');
  }
  console.log(lines.join('\n'));
  process.exit(0);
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
