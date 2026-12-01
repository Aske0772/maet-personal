import { useMemo } from 'react';
import { DishArt, useEdgeBack } from './ui.jsx';
import { Plus, Chevron } from './icons.jsx';
import { DIET_LABEL } from './SwipeView.jsx';
import { KIND_LABEL } from '../lib/sides.js';
import { portionPrice, expandRecipe, isSide } from '../lib/pricing.js';
import { usesPantry } from '../lib/pantry.js';
import { krSmall } from '../lib/format.js';

// The Hjemme tab: what you have and what you keep. Hjemme (the cupboard) and the
// four collections – what you saved with the heart, and what you made yourself.
export const CATS = [
  { id: 'retter', label: 'Gemte retter', one: 'ret', many: 'retter', empty: 'Tryk på hjertet i en ret for at gemme den her.' },
  { id: 'tilbehor', label: 'Gemte tilbehør', one: 'tilbehør', many: 'tilbehør', empty: 'Tryk på hjertet i et tilbehør for at gemme det her.' },
  { id: 'mine-retter', label: 'Mine retter', one: 'ret', many: 'retter', make: 'main', makeLabel: 'Lav ny ret' },
  { id: 'mine-tilbehor', label: 'Mine tilbehør', one: 'tilbehør', many: 'tilbehør', make: 'side', makeLabel: 'Lav nyt tilbehør' }
];
const catOf = (r, saved) => (r.own ? (isSide(r) ? 'mine-tilbehor' : 'mine-retter') : !saved.includes(r.id) ? null : isSide(r) ? 'tilbehor' : 'retter');
const subOf = (r) => [r.own ? (isSide(r) ? 'Mit tilbehør' : 'Min ret') : isSide(r) ? KIND_LABEL[r.kind] : `${r.minutes} min`, DIET_LABEL[r.diet]].join(' · ');

// cat: the open category, null for the overview. 'hjemme' is rendered by App (HomeView).
export function LibraryView({ data, prefs, plan = [], week = {}, pantryCount = 0, carried = false, cat: catId, onCat, onOpen, onNew }) {
  const saved = prefs.saved ?? [];
  const left = week.homeLeft ?? prefs.atHome;

  // Every saved and own dish, priced like in the deck: a dish in the week with its
  // tilbehør there, else with the tilbehør last chosen for it.
  const groups = useMemo(() => {
    const out = Object.fromEntries(CATS.map((c) => [c.id, []]));
    const inWeek = new Set(plan.flatMap((p) => [p.recipeId, ...(p.sides ?? [])]));
    for (const r of data.recipes) {
      const c = catOf(r, saved);
      if (!c) continue;
      const sides = isSide(r) ? [] : plan.find((p) => p.recipeId === r.id)?.sides ?? prefs.sides?.[r.id];
      out[c].push({ recipe: r, price: portionPrice(data, expandRecipe(data, r, sides), prefs.stores, prefs.people, left), inWeek: inWeek.has(r.id) });
    }
    for (const c of CATS) out[c.id].sort(c.make ? (a, b) => a.recipe.title.localeCompare(b.recipe.title, 'da') : (a, b) => a.price - b.price);
    return out;
  }, [data, plan, prefs.stores, prefs.people, prefs.sides, left, saved]);

  // The Hjemme tile shows a dish that can use what you have.
  const homeDishes = useMemo(
    () => (pantryCount ? data.recipes.filter((r) => !isSide(r) && !r.own && usesPantry(r, prefs.atHome, data.ingredients, prefs.people).length > 0) : []),
    [data, prefs.atHome, prefs.people, pantryCount]
  );

  const cat = CATS.find((c) => c.id === catId);
  const edgeRef = useEdgeBack(cat ? () => onCat(null) : null);
  if (!cat) {
    return (
      <div className="page">
        <header className="page-head"><h1>Hjemme</h1></header>
        <ul className="saved-grid">
          <li className="saved-wide">
            <button type="button" className="saved-tile saved-tile--cat saved-tile--home" onClick={() => onCat('hjemme')}>
              {homeDishes.find((r) => r.image) && <DishArt recipe={homeDishes.find((r) => r.image)} className="card-photo" />}
              <span className="card-shade" aria-hidden="true" />
              {carried && <span className="glass-chip saved-chip saved-new-chip">Nyt fra sidste uge</span>}
              <span className="saved-bottom">
                <span className="saved-cat">Hjemme</span>
                <span className="saved-sub">
                  {pantryCount === 0
                    ? 'Skriv, hvad du har i køleskab og skab'
                    : `${pantryCount} ${pantryCount === 1 ? 'vare' : 'varer'}${homeDishes.length ? ` · ${homeDishes.length} retter kan bruge det` : ''}`}
                </span>
              </span>
            </button>
          </li>
          {CATS.map((c) => {
            const items = groups[c.id];
            const art = items.find((x) => x.recipe.image) ?? items[0];
            return (
              <li key={c.id}>
                <button type="button" className="saved-tile saved-tile--cat" onClick={() => onCat(c.id)}>
                  {art && <DishArt recipe={art.recipe} className="card-photo" />}
                  <span className="card-shade" aria-hidden="true" />
                  <span className="saved-bottom">
                    <span className="saved-cat">{c.label}</span>
                    <span className="saved-sub">{items.length === 0 ? 'Ingen endnu' : `${items.length} ${items.length === 1 ? c.one : c.many}`}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <div className="page" ref={edgeRef}>
      <div className="saved-head">
        <button type="button" className="saved-back" aria-label="Tilbage til Hjemme" onClick={() => onCat(null)}>
          <Chevron size={18} />
        </button>
        <h1>{cat.label}</h1>
      </div>
      {groups[cat.id].length === 0 && !cat.make ? (
        <div className="deck-empty saved-empty">
          <p className="deck-empty-title">Ingen {cat.label.toLocaleLowerCase('da-DK')} endnu</p>
          <p className="muted">{cat.empty}</p>
        </div>
      ) : (
        <ul className="saved-grid">
          {cat.make && (
            <li>
              <button type="button" className="saved-new" onClick={() => onNew(cat.make)}>
                <Plus size={24} />
                <span>{cat.makeLabel}</span>
              </button>
            </li>
          )}
          {groups[cat.id].map(({ recipe, price, inWeek }) => (
            <li key={recipe.id}>
              <button type="button" className="saved-tile" onClick={() => onOpen(recipe)}>
                <DishArt recipe={recipe} className="card-photo" />
                <span className="card-shade" aria-hidden="true" />
                <span className="saved-top">
                  <span className="saved-title">{recipe.title}</span>
                  <span className="saved-sub">{subOf(recipe)}</span>
                </span>
                <span className="saved-bottom">
                  {inWeek && <span className="glass-chip saved-chip">I ugen</span>}
                  <span className="saved-price">{krSmall(price)}<small>pr. portion</small></span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
