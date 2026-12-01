import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchCatalog } from '../lib/api.js';
import { capitalize, krSmall, productSize, andList } from '../lib/format.js';
import { nameScore, wordsOf } from '../lib/search.js';
import { formatAmount, pantryAmounts, parseAmount, startAmount, stepFor, unitsFor, usesPantry } from '../lib/pantry.js';
import { portionPrice, isSide } from '../lib/pricing.js';
import { gesture, pull, commits } from '../lib/swipe.js';
import { Minus, Plus, X, Chevron } from './icons.jsx';

const LIMIT = 12;
const IDEAS = 6;

// Hjemme: what's in the cupboard. Search an ingredient (or a product that is one),
// set how much you have, and the dishes use it first: their price leaves it out.
export function HomeView({ data, prefs, pantry, onChange, onOpen, week = {}, carried = null, onDismissCarried, onBack }) {
  const [query, setQuery] = useState('');
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState('');
  const ings = data.ingredients;

  // The row that was swiped to the left and now asks "Slet". Only one at a time; a
  // tap anywhere else, or Escape, takes the question back.
  const [asking, setAsking] = useState(null);
  useEffect(() => {
    if (!asking) return undefined;
    const away = (e) => { if (!e.target.closest?.('.home-delete')) setAsking(null); };
    const esc = (e) => { if (e.key === 'Escape') setAsking(null); };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', esc);
    };
  }, [asking]);

  // Products are only a way to find the ingredient ("Barilla spaghetti" → pasta), so
  // the catalog loads the first time someone types.
  const storeKey = prefs.stores.join(',');
  const [loadedFor, setLoadedFor] = useState('');
  const load = () => {
    if (catalog && loadedFor === storeKey) return;
    setLoadedFor(storeKey);
    fetchCatalog(prefs.stores).then(setCatalog).catch((e) => setLoadError(e.message));
  };

  const words = wordsOf(query);
  const hits = useMemo(() => {
    if (!words.length) return [];
    const found = new Map(); // ingredient id → { id, score, product }
    for (const [id, ing] of Object.entries(ings)) {
      const score = [ing.name, ...(ing.names ?? [])].map((n) => nameScore(n, words)).filter((x) => x != null).sort((a, b) => a - b)[0] ?? null;
      if (score != null) found.set(id, { id, score });
    }
    for (const p of catalog?.items ?? []) {
      if (!p.ing || !ings[p.ing] || !prefs.stores.includes(p.store)) continue;
      const score = nameScore(p.title, words);
      if (score == null) continue;
      const cur = found.get(p.ing);
      if (!cur) found.set(p.ing, { id: p.ing, score: score + 1, product: p });
      else if (!cur.product) cur.product = p;
    }
    return [...found.values()]
      .sort((a, b) => a.score - b.score || ings[a.id].name.localeCompare(ings[b.id].name))
      .slice(0, LIMIT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, catalog, ings, prefs.stores]);

  const set = (id, entry) => onChange((p) => {
    const next = { ...p };
    if (entry) next[id] = entry;
    else delete next[id];
    return next;
  });
  const add = (id, product) => {
    if (!pantry[id]) set(id, startAmount(ings[id], product));
    setQuery('');
  };

  // Dishes that use the most of what you have, cheapest per portion after it.
  // Only what the week's dishes leave over counts.
  const all = useMemo(() => pantryAmounts(pantry, ings), [pantry, ings]);
  const amounts = week.homeLeft ?? all;
  const ideas = useMemo(() => {
    if (!Object.keys(amounts).length) return [];
    return data.recipes
      .filter((recipe) => !isSide(recipe))
      .map((recipe) => ({ recipe, uses: usesPantry(recipe, amounts, ings) }))
      .filter((x) => x.uses.length > 0)
      .map((x) => ({ ...x, price: portionPrice(data, x.recipe, prefs.stores, prefs.people, amounts) }))
      .sort((a, b) => b.uses.length - a.uses.length || a.price - b.price)
      .slice(0, IDEAS);
  }, [data, ings, amounts, prefs.stores, prefs.people]);

  // What you have, by aisle.
  const groups = useMemo(() => {
    const byCat = new Map();
    for (const id of Object.keys(pantry)) {
      const ing = ings[id];
      if (!ing) continue;
      const list = byCat.get(ing.cat) ?? [];
      list.push(id);
      byCat.set(ing.cat, list);
    }
    const order = Object.keys(data.categories);
    return [...byCat.entries()]
      .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
      .map(([cat, ids]) => ({ cat, ids: ids.sort((a, b) => ings[a].name.localeCompare(ings[b].name)) }));
  }, [pantry, ings, data.categories]);

  const usedIn = useMemo(() => {
    const n = {};
    for (const r of data.recipes) if (!isSide(r)) for (const { id } of r.ingredients) n[id] = (n[id] ?? 0) + 1;
    return n;
  }, [data.recipes]);

  return (
    <div className="page">
      <div className="saved-head">
        {onBack && (
          <button type="button" className="saved-back" aria-label="Tilbage" onClick={onBack}>
            <Chevron size={18} />
          </button>
        )}
        <h1>Hjemme</h1>
      </div>
      <p className="muted small home-intro">
        Skriv, hvad du har i køleskab og skab. Retterne bruger det først, og det trækkes fra prisen.
      </p>
      {carried?.items?.length > 0 && (
        <div className="home-carried" role="status">
          <p>
            Lagt i Hjemme fra sidste uge: {andList(carried.items.map((c) => `${formatAmount(c.amount, c.unit)} ${ings[c.id]?.name ?? c.id}`))}.
            {' '}Ret det, hvis noget ikke passer.
          </p>
          <button type="button" className="secondary home-carried-ok" onClick={onDismissCarried}>OK</button>
        </div>
      )}

      <section className="add-item" aria-label="Tilføj til Hjemme">
        <input
          type="search" className="add-search" placeholder="Søg fx spaghetti, løg, fløde"
          aria-label="Søg efter noget, du har hjemme" enterKeyHint="search" autoComplete="off"
          value={query} onFocus={load} onChange={(e) => { setQuery(e.target.value); load(); }}
        />
        {loadError && <p className="shop-group-hint">{loadError}</p>}
        {words.length > 0 && hits.length === 0 && (
          <p className="shop-group-hint">Ingen ingredienser hedder noget med "{query}".</p>
        )}
        {hits.length > 0 && (
          <ul className="shop-items">
            {hits.map(({ id, product }) => {
              const have = pantry[id];
              return (
                <li key={id} className="shop-item">
                  <span className="shop-text">
                    <span className="shop-name">{capitalize(ings[id].name)}</span>
                    <span className="shop-product">
                      {product ? `fx ${product.title} ${productSize(product.amount, product.unit) ?? ''}` : `${usedIn[id] ?? 0} retter bruger det`}
                    </span>
                  </span>
                  {have ? (
                    <span className="shop-kind">Har {formatAmount(have.amount, have.unit)}</span>
                  ) : (
                    <button type="button" className="add-btn" onClick={() => add(id, product)} aria-label={`Har ${ings[id].name} hjemme`}>
                      <Plus size={18} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {groups.length === 0 && words.length === 0 && (
        <div className="empty"><p>Intet her endnu. Søg efter det, du har, og angiv hvor meget.</p></div>
      )}

      {groups.map(({ cat, ids }) => (
        <section key={cat} className="shop-group" aria-label={data.categories[cat]}>
          <h2 className="shop-group-title"><span>{data.categories[cat]}</span></h2>
          <ul className="shop-items">
            {ids.map((id) => (
              <PantryRow
                key={id} ing={ings[id]} entry={pantry[id]} uses={usedIn[id] ?? 0} onSet={(e) => set(id, e)}
                asking={asking === id} onAsk={() => setAsking(id)}
                onDelete={() => { setAsking(null); set(id, null); }}
              />
            ))}
          </ul>
        </section>
      ))}

      {ideas.length > 0 && (
        <section className="shop-group" aria-label="Retter med det, du har">
          <h2 className="shop-group-title"><span>Retter med det, du har</span></h2>
          <ul className="shop-items">
            {ideas.map(({ recipe, uses, price }) => (
              <li key={recipe.id} className="shop-item">
                <button type="button" className="home-idea" onClick={() => onOpen(recipe)}>
                  <span className="shop-text">
                    <span className="shop-name">{recipe.title}</span>
                    <span className="shop-product">Bruger {andList(uses.map((u) => ings[u].name))}</span>
                  </span>
                  <span className="shop-price">{krSmall(price)}<small className="muted"> /portion</small></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// One thing you have: − amount + and, where it makes sense, g ↔ stk. Swiped to the
// left, the row fades and asks "Slet" in the middle; that button removes it.
function PantryRow({ ing, entry, uses, onSet, asking, onAsk, onDelete }) {
  const [dx, setDx] = useState(0);
  const touch = useRef(null); // { x, y, kind } while a finger is down
  const swiped = useRef(false);
  const down = (e) => {
    if (asking) return;
    touch.current = { x: e.clientX, y: e.clientY, kind: null };
    swiped.current = false;
  };
  const move = (e) => {
    const t = touch.current;
    if (!t) return;
    const mx = e.clientX - t.x;
    t.kind ??= gesture(mx, e.clientY - t.y);
    if (t.kind !== 'swipe') return;
    swiped.current = true;
    setDx(pull(mx));
  };
  const up = () => {
    if (touch.current?.kind === 'swipe' && commits(dx)) onAsk();
    touch.current = null;
    setDx(0);
  };
  // The finger ended on − or +: that was the end of a swipe, not a press.
  const swallow = (e) => {
    if (!swiped.current) return;
    swiped.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const units = unitsFor(ing);
  const enough = entry.amount == null;
  const step = (d) => {
    if (enough) {
      if (d < 0) return onSet(null);
      return onSet(startAmount(ing));
    }
    const s = stepFor(entry.unit, entry.amount);
    const next = Math.max(0, Math.round((entry.amount + d * s) / s) * s);
    onSet(next > 0 ? { ...entry, amount: next } : null);
  };
  const switchUnit = () => {
    const unit = units[(units.indexOf(entry.unit) + 1) % units.length];
    const g = ing.gPerStk;
    const amount = unit === 'g' ? Math.round(entry.amount * g) : Math.max(1, Math.round(entry.amount / g));
    onSet({ amount, unit });
  };
  return (
    <li
      className={`shop-item home-row ${asking ? 'is-asking' : ''} ${dx ? 'is-dragging' : ''}`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={swallow}
    >
      <span className="home-row-body" style={dx ? { transform: `translateX(${dx}px)` } : undefined} inert={asking ? '' : undefined}>
      <span className="shop-text">
        <span className="shop-name">{capitalize(ing.name)}</span>
        <span className="shop-product">{uses ? `${uses} retter bruger det` : 'Ingen retter bruger det'}</span>
      </span>
      <span className="shop-side">
        <span className="qty">
          <button type="button" aria-label={`Mindre ${ing.name}`} onClick={() => step(-1)}>
            {!enough && entry.amount <= stepFor(entry.unit, entry.amount) ? <X size={16} /> : <Minus size={16} />}
          </button>
          <AmountField ing={ing} entry={entry} onSet={onSet} />
          <button type="button" aria-label={`Mere ${ing.name}`} onClick={() => step(1)}><Plus size={16} /></button>
        </span>
        {!enough && units.length > 1 && (
          <button type="button" className="shop-pill home-unit" onClick={switchUnit} aria-label={`Angiv i ${units.find((u) => u !== entry.unit)}`}>
            {units.find((u) => u !== entry.unit)}
          </button>
        )}
      </span>
      </span>
      {asking && (
        <button type="button" className="home-delete" onClick={onDelete} aria-label={`Slet ${ing.name} fra Hjemme`}>
          Slet
        </button>
      )}
    </li>
  );
}

// The amount in the middle of − and +: tap it to type the amount yourself.
// Enter or tapping away saves it; 0 removes the row, anything else that is not a number keeps the old amount.
function AmountField({ ing, entry, onSet }) {
  const [text, setText] = useState(null); // null while not typing
  const unit = entry.unit ?? startAmount(ing).unit;
  const commit = () => {
    if (text == null) return;
    const typed = parseAmount(text, unit, unitsFor(ing));
    setText(null);
    if (!typed) return;
    onSet(typed.amount > 0 ? typed : null);
  };
  if (text == null) {
    return (
      <button
        type="button" className="qty-n home-amount" aria-live="polite" aria-label={`${formatAmount(entry.amount, entry.unit)} – skriv mængden`}
        onClick={() => setText(entry.amount == null ? '' : String(entry.amount).replace('.', ','))}
      >
        {formatAmount(entry.amount, entry.unit)}
      </button>
    );
  }
  return (
    <span className="qty-n home-amount home-amount--edit">
      <input
        autoFocus type="text" inputMode="decimal" enterKeyHint="done" aria-label={`Hvor meget ${ing.name} i ${unit}`}
        value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { e.stopPropagation(); setText(null); }
        }}
      />
      <span>{unit}</span>
    </span>
  );
}
