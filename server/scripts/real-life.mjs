// What each dish asks you to buy, line by line, at the prices in week.json:
// node scripts/real-life.mjs week.json [personer]
// Shows the product picked for every ingredient, so packs that can't be bought
// in a real shop (75 g kartofler, ½ dåse) stand out.
import { readFileSync } from 'node:fs';
import { priceDish } from '../../web/src/lib/pricing.js';

const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const people = Number(process.argv[3] ?? 3);
const stores = data.stores.map((s) => s.id);
const seen = new Map();
for (const r of data.recipes) {
  const p = priceDish(data, r, { people, days: 1, stores });
  for (const l of p.lines) {
    if (!l.source) continue;
    const o = l.source.offer;
    const key = `${l.id}|${o?.title ?? 'skøn'}|${o?.size ?? ''}${o?.sizeUnit ?? ''}|${o?.amount ?? l.source.packSize}`;
    const e = seen.get(key) ?? { id: l.id, unit: l.ing.unit, title: o?.title ?? '(skøn)', store: o?.store ?? '-', kind: l.source.kind,
      size: o ? `${o.size ?? '?'} ${o.sizeUnit ?? ''}` : '', amount: l.source.packSize, price: l.source.cost / l.source.packs, needs: [], dishes: 0 };
    e.needs.push(Math.round(l.need)); e.dishes++;
    seen.set(key, e);
  }
}
const rows = [...seen.values()].sort((a, b) => a.id.localeCompare(b.id) || b.dishes - a.dishes);
console.log(`id | produkt | butik | kind | pakke (produkt) | pakke i ingrediensens enhed | pris pr. pakke | retter | behov (min–max, ${people} pers.)`);
for (const e of rows) {
  const lo = Math.min(...e.needs), hi = Math.max(...e.needs);
  console.log([e.id, e.title, e.store, e.kind, e.size, `${Math.round(e.amount * 100) / 100} ${e.unit}`, `${e.price.toFixed(2)} kr`, e.dishes, `${lo}–${hi} ${e.unit}`].join(' | '));
}
