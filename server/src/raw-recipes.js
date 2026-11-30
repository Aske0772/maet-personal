// Every imported recipe, facts only: the main courses (data/recipes-raw.json) and
// the tilbehør (data/sides-raw.json, course 'side'). Read by the build, the facit
// and the tests, so a side goes through exactly the same checks as a main course.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const read = (file, course) => {
  const path = join(DATA, file);
  if (!existsSync(path)) return [];
  return JSON.parse(readFileSync(path, 'utf8')).recipes.map((r) => ({ ...r, course: r.course ?? course }));
};

export function rawRecipes() {
  return [...read('recipes-raw.json', 'main'), ...read('sides-raw.json', 'side')];
}
