// Facitlisten: hver ingredienslinje i hver opskrift og hvad appen gør den til.
//
//   node scripts/facit.mjs           → skriver data/ingrediens-facit.md
//   node scripts/facit.mjs --check   → fejler, hvis filen ikke passer med koden
//
// Filen ligger i repoet, så en ændring i hvad en linje bliver til altid kan ses i
// en diff. test/facit.test.js kører samme tjek.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseIngredient, splitLine } from '../src/parse-ingredient.js';
import { INGREDIENTS } from '../src/ingredients.js';

const here = dirname(fileURLToPath(import.meta.url));
const DATA = join(here, '..', 'data');
export const FACIT_FILE = join(DATA, 'ingrediens-facit.md');

// What one line becomes, as shown to the user.
export function outcome(line) {
  const p = parseIngredient(line);
  if (p.skip) return p.heading ? 'springes over (overskrift)' : 'springes over (vand eller overskrift)';
  if (p.free) return 'UDEN PRIS – vises som opskriften skriver det';
  const also = p.also ? ` + ${INGREDIENTS[p.also].name}` : '';
  return `${INGREDIENTS[p.id].name}${also}${INGREDIENTS[p.id].staple ? ' (basisvare)' : ''}`;
}

export function buildFacit() {
  const raw = JSON.parse(readFileSync(join(DATA, 'recipes-raw.json'), 'utf8')).recipes;
  const rows = new Map();
  for (const r of raw) {
    for (const line of r.ingredients) {
      const name = splitLine(line).name || line.trim().toLowerCase();
      const key = `${name} → ${outcome(line)}`;
      rows.set(key, (rows.get(key) ?? 0) + 1);
    }
  }
  const sorted = [...rows.entries()].sort((a, b) => a[0].localeCompare(b[0], 'da'));
  const free = sorted.filter(([k]) => k.includes('UDEN PRIS'));
  return [
    '# Facit: opskriftslinje → vare i appen',
    '',
    'Lavet af `node server/scripts/facit.mjs`. Ret ikke i hånden.',
    'Venstre side er varen, som opskriften skriver den (uden mængde). Højre side er',
    'navnet, appen viser i retten og på indkøbslisten. De to skal være samme vare.',
    '',
    `- Linjer i alt: ${[...rows.values()].reduce((a, b) => a + b, 0)}`,
    `- Forskellige linjer: ${sorted.length}`,
    `- Uden pris: ${free.length}`,
    '',
    ...sorted.map(([k, n]) => `- ${k}${n > 1 ? ` · ${n} ×` : ''}`),
    ''
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const now = buildFacit();
  if (process.argv.includes('--check')) {
    if (readFileSync(FACIT_FILE, 'utf8') !== now) {
      console.error('Facitlisten passer ikke med koden. Kør: node server/scripts/facit.mjs – og gennemgå diffen.');
      process.exit(1);
    }
    console.log('Facitlisten passer.');
  } else {
    writeFileSync(FACIT_FILE, now);
    console.log(`Skrev ${FACIT_FILE}`);
  }
}
