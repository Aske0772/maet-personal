import { chromium } from 'playwright';
import fs from 'node:fs';
const week = JSON.parse(fs.readFileSync('dist/week.json', 'utf8'));
console.log('week', week.week, 'recipes', week.recipes.length, 'stores', week.stores.map((s) => s.id).join(','));
const mains = week.recipes.filter((r) => r.course !== 'side');
const stores = week.stores.map((s) => s.id).slice(0, 4);
const prefs = { onboarded: true, stores, people: 2, diet: 'gemte', atHome: [], pantry: { ingefaer: { amount: 195, unit: 'g' }, gulerod: { amount: 50, unit: 'g' }, aeble: { amount: null, unit: null } }, saved: mains.slice(0, 11).map((r) => r.id), budget: null, sides: {} };
const own = { recipes: [{ id: 'own-1', course: 'main', title: 'Test', serves: 2, items: [{ id: 'kylling', amount: 400, unit: 'g' }], free: ['x'], method: '' }] };
const plan = [{ id: 'p1', recipeId: mains[0].id, days: 1, people: 2, staples: [], sides: [] }, { id: 'p2', recipeId: 'own-1', days: 1, people: 2, staples: [], sides: [] }, { id: 'p3', recipeId: mains[5].id, days: 2, people: 2, staples: [], sides: [] }];
const states = {
  fresh: null,
  user: { prefs, week: { week: week.week, plan, seen: [], checked: [], extras: [], adjust: {}, bought: {} }, own },
  oldweek: { prefs, week: { week: '2026-W48', plan, seen: [], checked: [], extras: [], adjust: {}, bought: {} }, own }
};
const b = await chromium.launch();
for (const [name, st] of Object.entries(states)) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  if (st) await ctx.addInitScript((s) => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', 1); localStorage.setItem('mad.prefs', JSON.stringify(s.prefs)); localStorage.setItem('mad.week', JSON.stringify(s.week)); localStorage.setItem('mad.own', JSON.stringify(s.own)); } }, st);
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(e.stack?.slice(0, 600)));
  pg.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text().slice(0, 300)));
  await pg.goto('http://localhost:4173/');
  await pg.waitForTimeout(4000);
  for (const tab of ['Uge', 'Hjemme', 'Indkøb', 'Swipe']) {
    const t = pg.locator('.tabbar', { hasText: tab });
    if (await t.count()) { await pg.locator(`.tabbar >> text=${tab}`).click().catch((e) => errs.push('click ' + tab)); await pg.waitForTimeout(800); }
    console.log(name, tab, '|', (await pg.innerText('body')).slice(0, 80).replace(/\n/g, ' '));
  }
  console.log(name, 'ERRORS', JSON.stringify(errs, null, 1));
}
await b.close();
