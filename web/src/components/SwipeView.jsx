import { useEffect, useMemo, useRef, useState } from 'react';
import { DishArt, preloadImages } from './ui.jsx';
import { X, Plus, Undo, Store, Chevron } from './icons.jsx';
import { KIND_LABEL } from '../lib/sides.js';
import { heroOffers, portionPrice, suggestions, expandRecipe, isSide, recipeById } from '../lib/pricing.js';
import { rankDeck } from '../lib/rank.js';
import { krSmall, andList, partLabel } from '../lib/format.js';
import { usesPantry } from '../lib/pantry.js';

const FILTERS = [
  { id: 'alle', label: 'Alle' },
  { id: 'kod', label: 'Kød' },
  { id: 'fisk', label: 'Fisk' },
  { id: 'vegetar', label: 'Vegetar' },
  { id: 'hurtig', label: 'Hurtig' },
  { id: 'hjemme', label: 'Fra Hjemme' },
  { id: 'gemte', label: 'Gemte' }
];

export const DIET_LABEL = { kod: 'Kød', fisk: 'Fisk', vegetar: 'Vegetar' };

// Gemte: what you saved with the heart, and the dishes and tilbehør you made yourself.
const CATS = [
  { id: 'retter', label: 'Gemte retter', one: 'ret', many: 'retter', empty: 'Tryk på hjertet i en ret for at gemme den her.' },
  { id: 'tilbehor', label: 'Gemte tilbehør', one: 'tilbehør', many: 'tilbehør', empty: 'Tryk på hjertet i et tilbehør for at gemme det her.' },
  { id: 'mine-retter', label: 'Mine retter', one: 'ret', many: 'retter', make: 'main', makeLabel: 'Lav ny ret' },
  { id: 'mine-tilbehor', label: 'Mine tilbehør', one: 'tilbehør', many: 'tilbehør', make: 'side', makeLabel: 'Lav nyt tilbehør' }
];
const catOf = (r, saved) => (r.own ? (isSide(r) ? 'mine-tilbehor' : 'mine-retter') : !saved.includes(r.id) ? null : isSide(r) ? 'tilbehor' : 'retter');
const subOf = (r) => [r.own ? (isSide(r) ? 'Mit tilbehør' : 'Min ret') : isSide(r) ? KIND_LABEL[r.kind] : `${r.minutes} min`, DIET_LABEL[r.diet]].join(' · ');

// A dish not on offer still joins the deck when the week already buys most of it:
// what it adds per portion is at most this share of its own portion price.
export const REUSE_SHARE = 0.6;

const passes = (filter, recipe, saved, home) => {
  if (filter === 'hurtig') return recipe.minutes <= 30;
  if (filter === 'hjemme') return home.length > 0;
  if (filter === 'gemte') return saved.includes(recipe.id);
  return filter === 'alle' || recipe.diet === filter;
};

export function SwipeView({ data, prefs, setPrefs, plan = [], seen, past, week = {}, budgetLeft = null, onSkip, onLike, onUndo, canUndo, onOpen, onStores, onReset, savedCat = null, onSavedCat = () => {}, onNew = () => {} }) {
  const storesById = useMemo(() => Object.fromEntries(data.stores.map((s) => [s.id, s])), [data]);
  const filter = FILTERS.some((f) => f.id === prefs.diet) ? prefs.diet : 'alle';
  const saved = prefs.saved ?? [];

  // This week's deck: dishes with a hero ingredient on offer in the chosen stores,
  // plus dishes that mostly use what the week already buys ("Bruger det, du har"),
  // ranked by price and discount, with dishes from the last weeks resting at the
  // back (lib/rank.js). A reuse dish is ranked by what it adds per portion.
  // Saved dishes show up under "Gemte" even without an offer, cheapest first.
  const deck = useMemo(() => {
    const reuse = new Map(
      suggestions(data, plan, {
        stores: prefs.stores, atHome: prefs.atHome, adjust: week.adjust, people: prefs.people, limit: Infinity
      }).map((s) => [s.recipe.id, s])
    );
    // Dishes using what you have in Hjemme join the deck even without a tilbud;
    // their price already leaves out what you have. Only what the week's dishes
    // leave of Hjemme counts, and only when there is enough of it for the dish.
    const left = week.homeLeft ?? prefs.atHome;
    const items = data.recipes
      .filter((r) => !isSide(r) && !r.own)
      .map((r) => ({ r, home: usesPantry(r, left, data.ingredients, prefs.people) }))
      .filter(({ r, home }) => filter !== 'gemte' && !seen.includes(r.id) && passes(filter, r, saved, home))
      .map(({ r, home }) => {
        // With the tilbehør chosen for it, when there is any.
        const price = portionPrice(data, expandRecipe(data, r, prefs.sides?.[r.id]), prefs.stores, prefs.people, left);
        const r2 = reuse.get(r.id);
        const reuses = r2 && r2.perMeal <= REUSE_SHARE * price ? r2 : null;
        return { recipe: r, heroes: heroOffers(data, r, prefs.stores), price: reuses ? reuses.perMeal : price, reuses, home };
      });
    return rankDeck(data, items.filter((x) => x.heroes.length > 0 || x.reuses || x.home.length > 0), { week: data.week, past });
  }, [data, plan, prefs.stores, prefs.people, prefs.atHome, prefs.sides, week.adjust, week.homeLeft, filter, saved, seen, past]);

  // Gemte is a grid to look over, not a deck: every saved dish, cheapest first,
  // also the ones skipped in the deck.
  const savedGroups = useMemo(() => {
    const groups = Object.fromEntries(CATS.map((c) => [c.id, []]));
    if (filter !== 'gemte') return groups;
    const left = week.homeLeft ?? prefs.atHome;
    const inWeek = new Set(plan.flatMap((p) => [p.recipeId, ...(p.sides ?? [])]));
    for (const r of data.recipes) {
      const cat = catOf(r, saved);
      if (!cat) continue;
      // A dish in the week is priced with its tilbehør there, else with the last chosen.
      const sides = isSide(r) ? [] : plan.find((p) => p.recipeId === r.id)?.sides ?? prefs.sides?.[r.id];
      groups[cat].push({ recipe: r, price: portionPrice(data, expandRecipe(data, r, sides), prefs.stores, prefs.people, left), inWeek: inWeek.has(r.id) });
    }
    for (const c of CATS) groups[c.id].sort(c.make ? (a, b) => a.recipe.title.localeCompare(b.recipe.title, 'da') : (a, b) => a.price - b.price);
    return groups;
  }, [data, plan, prefs.stores, prefs.people, prefs.atHome, prefs.sides, week.homeLeft, filter, saved]);
  const cat = CATS.find((c) => c.id === savedCat);

  const [fling, setFling] = useState(null);
  const top = deck[0];

  // The card you see is always loaded: the next five photos are fetched and decoded
  // ahead, and each swipe moves the window one on.
  useEffect(() => {
    preloadImages(deck.slice(0, 6).map((x) => x.recipe.image));
  }, [deck]);

  useEffect(() => {
    const onKey = (e) => {
      if (!top || document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowLeft') setFling({ id: top.recipe.id, dir: -1 });
      if (e.key === 'ArrowRight') setFling({ id: top.recipe.id, dir: 1 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [top]);

  const done = (recipe, dir) => {
    setFling(null);
    if (dir > 0) onLike(recipe);
    else onSkip(recipe);
  };

  return (
    <div className="swipe-view">
      <header className="topbar">
        <div className="brand">Mæt</div>
        <button type="button" className="pill" onClick={onStores}>
          <Store size={18} />
          {prefs.stores.length === 1 ? storesById[prefs.stores[0]]?.name : `${prefs.stores.length} butikker`}
        </button>
      </header>

      <nav className="tabs" aria-label="Filtre">
        {FILTERS.map((f) => (
          <button
            key={f.id} type="button" className={`tab-link ${filter === f.id ? 'is-on' : ''}`}
            aria-pressed={filter === f.id} onClick={() => { setPrefs((p) => ({ ...p, diet: f.id })); onSavedCat(null); }}
          >
            {f.label}
          </button>
        ))}
      </nav>

      {filter === 'gemte' ? (
        <div className="saved-view">
          {!cat ? (
            <ul className="saved-grid">
              {CATS.map((c) => {
                const items = savedGroups[c.id];
                return (
                  <li key={c.id}>
                    <button type="button" className="saved-tile saved-tile--cat" onClick={() => onSavedCat(c.id)}>
                      {items[0] && <DishArt recipe={items[0].recipe} className="card-photo" />}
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
          ) : (
            <>
              <div className="saved-head">
                <button type="button" className="saved-back" aria-label="Tilbage til Gemte" onClick={() => onSavedCat(null)}>
                  <Chevron size={18} />
                </button>
                <h2>{cat.label}</h2>
              </div>
              {savedGroups[cat.id].length === 0 && !cat.make ? (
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
                  {savedGroups[cat.id].map(({ recipe, price, inWeek }) => (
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
            </>
          )}
        </div>
      ) : (
      <>
      <div className="deck">
        {deck.length === 0 && (
          <div className="deck-empty">
            <p className="deck-empty-title">Det var ugens retter</p>
            <p className="muted">
              {filter === 'hjemme'
                  ? 'Ingen retter bruger det, du har i Hjemme. Tilføj mere under Hjemme.'
                  : 'Skift butikker eller filtre for at se flere.'}
            </p>
            {seen.length > 0 && (
              <button type="button" className="secondary" onClick={onReset}>Se de overspringte igen</button>
            )}
          </div>
        )}
        {deck.slice(0, 3).reverse().map((item) => {
          const depth = deck.indexOf(item);
          return (
            <SwipeCard
              key={item.recipe.id}
              title={item.recipe.title}
              depth={depth}
              fling={fling?.id === item.recipe.id ? fling.dir : 0}
              onSwiped={(dir) => done(item.recipe, dir)}
              onTap={() => onOpen(item.recipe)}
            >
              <DishArt recipe={item.recipe} className="card-photo" />
              <div className="card-shade" aria-hidden="true" />
              <div className="card-top">
                <h2 className="card-title">{item.recipe.title}</h2>
                <p className="card-sub">{item.recipe.minutes} min · {DIET_LABEL[item.recipe.diet]}</p>
              </div>
              <div className="card-bottom">
                <div className="card-price">
                  {item.reuses ? `+${krSmall(item.price)}` : krSmall(item.price)}
                  <small>{item.reuses ? 'ekstra pr. portion' : 'pr. portion'}</small>
                </div>
                <div className="card-offers">
                  {(prefs.sides?.[item.recipe.id] ?? []).length > 0 && (
                    <span className="glass-chip">
                      Med {prefs.sides[item.recipe.id].map((id) => recipeById(data)[id]?.title.toLocaleLowerCase('da-DK')).filter(Boolean).join(' og ')}
                    </span>
                  )}
                  {budgetLeft != null && item.price * prefs.people > budgetLeft && (
                    <span className="glass-chip glass-chip--over">
                      {budgetLeft > 0 ? `Over budget · ${krSmall(budgetLeft)} tilbage` : 'Ugebudgettet er brugt'}
                    </span>
                  )}
                  {item.reuses && item.reuses.shared.length > 0 && (
                    <span className="glass-chip glass-chip--reuse">
                      Bruger det, du har: {andList(item.reuses.shared.slice(0, 3).map((id) => data.ingredients[id].name))}
                    </span>
                  )}
                  {item.reuses && item.reuses.partial.slice(0, 2).map((p) => (
                    <span className="glass-chip glass-chip--part" key={p.id}>
                      Har {partLabel(p, data.ingredients[p.id])}
                    </span>
                  ))}
                  {item.home.length > 0 && !item.reuses && (
                    <span className="glass-chip glass-chip--reuse">
                      Fra Hjemme: {andList(item.home.slice(0, 3).map((id) => data.ingredients[id].name))}
                    </span>
                  )}
                  {item.heroes.length === 0 && !item.reuses && !item.home.length && <span className="glass-chip">Ikke på tilbud denne uge</span>}
                  {uniqueHeroes(item.heroes).slice(0, item.reuses ? 1 : 2).map(({ ingredientId, offer }) => (
                    <span className="glass-chip" key={ingredientId}>
                      {data.ingredients[ingredientId].name} {krSmall(offer.price)} · {storesById[offer.store]?.name}
                    </span>
                  ))}
                </div>
              </div>
            </SwipeCard>
          );
        })}
      </div>

      <div className="swipe-actions">
        <button type="button" className="round big nope" aria-label="Spring over" disabled={!top}
          onClick={() => top && setFling({ id: top.recipe.id, dir: -1 })}>
          <X size={28} />
        </button>
        <button type="button" className="round" aria-label="Fortryd" disabled={!canUndo} onClick={onUndo}>
          <Undo size={20} />
        </button>
        <button type="button" className="round big like" aria-label="Vil have" disabled={!top}
          onClick={() => top && setFling({ id: top.recipe.id, dir: 1 })}>
          <Plus size={30} />
        </button>
      </div>
      </>
      )}
    </div>
  );
}

// Cheapest offer per hero ingredient.
function uniqueHeroes(heroes) {
  const best = new Map();
  for (const h of heroes) {
    const cur = best.get(h.ingredientId);
    if (!cur || h.offer.price < cur.offer.price) best.set(h.ingredientId, h);
  }
  return [...best.values()];
}

const THRESHOLD = 110;

function SwipeCard({ children, title, depth, fling, onSwiped, onTap }) {
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [leaving, setLeaving] = useState(0);
  const start = useRef(null);
  // pointerup can fire before React re-renders a fast flick, so read the live offset from a ref.
  const offset = useRef({ x: 0, y: 0 });
  const isTop = depth === 0;

  const leave = (dir) => {
    setLeaving(dir);
    setTimeout(() => onSwiped(dir), 220);
  };

  useEffect(() => {
    if (fling && isTop) leave(fling);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fling]);

  const onPointerDown = (e) => {
    if (!isTop || leaving) return;
    start.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    offset.current = { x: 0, y: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!start.current) return;
    offset.current = { x: e.clientX - start.current.x, y: e.clientY - start.current.y };
    setDrag(offset.current);
  };
  const onPointerUp = (e) => {
    if (!start.current) return;
    if (e.type === 'pointerup') {
      offset.current = { x: e.clientX - start.current.x, y: e.clientY - start.current.y };
    }
    const { x: dx, y: dy } = offset.current;
    const velocity = dx / Math.max(performance.now() - start.current.t, 1);
    start.current = null;
    if (Math.abs(dx) > THRESHOLD || (Math.abs(dx) > 30 && Math.abs(velocity) > 0.7)) {
      setDrag(offset.current);
      leave(dx > 0 ? 1 : -1);
    } else {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) onTap();
      setDrag({ x: 0, y: 0 });
    }
  };

  const x = leaving ? leaving * window.innerWidth * 1.2 : drag.x;
  const rotate = x / 18;
  const style = isTop
    ? { transform: `translate(${x}px, ${leaving ? drag.y : drag.y * 0.3}px) rotate(${rotate}deg)` }
    : { transform: `translateY(${depth * 10}px) scale(${1 - depth * 0.04})` };
  const dragging = start.current != null;
  const like = Math.max(0, Math.min(1, x / THRESHOLD));
  const nope = Math.max(0, Math.min(1, -x / THRESHOLD));

  return (
    <div
      className={`card ${isTop ? 'is-top' : ''} ${dragging ? 'is-dragging' : ''}`}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      // Tap opens the dish; on a keyboard the focused top card opens with Enter.
      role={isTop ? 'button' : undefined}
      tabIndex={isTop ? 0 : -1}
      aria-label={isTop ? `${title} – se ingredienser og opskrift` : undefined}
      onKeyDown={(e) => isTop && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onTap())}
      aria-hidden={!isTop}
      inert={isTop ? undefined : ''}
    >
      {children}
      {isTop && (
        <>
          <span className="stamp stamp--like" style={{ opacity: like }}>JA TAK</span>
          <span className="stamp stamp--nope" style={{ opacity: nope }}>NÆSTE</span>
        </>
      )}
    </div>
  );
}
