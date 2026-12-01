import { useMemo, useState } from 'react';
import { SearchField } from './SwipeRow.jsx';
import { AmountField } from './AmountField.jsx';
import { X, Minus, Plus } from './icons.jsx';
import { formatAmount, unitsFor, toOwnUnit, fromOwnUnit } from '../lib/pantry.js';
import { nameScore, wordsOf } from '../lib/search.js';
import { capitalize, qty } from '../lib/format.js';

const LIMIT = 6;
// A first amount that suits a dish (not a whole pack), and the size of one step.
const startFor = (ing) => (ing.unit === 'stk' ? 1 : ing.staple ? 15 : Math.min(ing.normal[0], 250));
const stepOf = (unit, amount) => (unit === 'stk' ? 1 : amount < 50 ? 5 : amount < 200 ? 25 : amount < 1000 ? 50 : 250);
const shown = (item, ing) => (item.unit === ing.unit ? qty(item.amount, ing) : formatAmount(item.amount, item.unit));

// Search the app's ingredients and set how much of each: used for your own dishes
// and for what you add to a dish. An ingredient we don't have is added as free text,
// without a price. items: [{ id, amount, unit }], free: [name]; onChange gets both.
export function IngredientPicker({ ingredients: ings, items, free, onChange, placeholder = 'Søg fx agurk, græsk yoghurt, hvidløg', hint = null }) {
  const [query, setQuery] = useState('');
  const words = wordsOf(query);
  const hits = useMemo(() => {
    if (!words.length) return [];
    const out = [];
    for (const [id, ing] of Object.entries(ings)) {
      const scores = [ing.name, ...(ing.names ?? [])].map((n) => nameScore(n, words)).filter((s) => s != null);
      if (scores.length) out.push({ id, score: Math.min(...scores) });
    }
    return out.sort((a, b) => a.score - b.score || ings[a.id].name.length - ings[b.id].name.length).slice(0, LIMIT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, ings]);

  const has = (id) => items.some((x) => x.id === id);
  const setItems = (next) => onChange({ items: next, free });
  const addItem = (id) => {
    if (!has(id)) setItems([...items, { id, amount: startFor(ings[id]), unit: ings[id].unit }]);
    setQuery('');
  };
  const addFree = () => {
    const name = query.trim().toLocaleLowerCase('da-DK');
    if (name && !free.includes(name)) onChange({ items, free: [...free, name] });
    setQuery('');
  };
  const setItem = (id, fn) => setItems(items.flatMap((x) => (x.id !== id ? [x] : [fn(x)].filter(Boolean))));
  const step = (id, dir) => setItem(id, (x) => {
    const s = stepOf(x.unit, dir > 0 ? x.amount : x.amount - 1);
    return { ...x, amount: Math.max(s, Math.round((x.amount + dir * s) / s) * s) };
  });
  const switchUnit = (id) => setItem(id, (x) => {
    const ing = ings[id];
    const units = unitsFor(ing);
    const unit = units[(units.indexOf(x.unit) + 1) % units.length];
    const amount = fromOwnUnit(toOwnUnit(x.amount, x.unit, ing), unit, ing);
    return { ...x, unit, amount: unit === 'stk' ? Math.max(1, Math.round(amount)) : Math.max(5, Math.round(amount / 5) * 5) };
  });

  return (
    <>
      <SearchField
        className="own-search" placeholder={placeholder} aria-label="Søg efter en vare"
        enterKeyHint="search" autoComplete="off" value={query} onChange={setQuery}
      />
      {words.length > 0 && (
        <ul className="own-hits">
          {hits.map(({ id }) => (
            <li key={id}>
              <button type="button" className="own-hit" disabled={has(id)} onClick={() => addItem(id)}>
                <span>{capitalize(ings[id].name)}</span>
                <span className="own-hit-note">{has(id) ? 'Tilføjet' : ings[id].staple ? 'Basisvare' : ''}</span>
                {!has(id) && <Plus size={16} />}
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="own-hit own-hit--free" onClick={addFree}>
              <span>{hits.length ? 'Ikke den rigtige?' : 'Den har vi ikke.'} Tilføj "{query.trim()}" uden pris</span>
              <Plus size={16} />
            </button>
          </li>
        </ul>
      )}
      {(items.length > 0 || free.length > 0) && (
        <ul className="ing-boxes">
          {items.filter((x) => ings[x.id]).map((x) => {
            const ing = ings[x.id];
            const min = x.amount <= stepOf(x.unit, x.amount - 1);
            return (
              <li key={x.id} className="ing-box own-item">
                <span className="box-name">{capitalize(ing.name)}</span>
                <button type="button" className="own-remove" aria-label={`Fjern ${ing.name}`} onClick={() => setItem(x.id, () => null)}>
                  <X size={13} />
                </button>
                <span className="own-qty">
                  <button type="button" aria-label={`Mindre ${ing.name}`} disabled={min} onClick={() => step(x.id, -1)}><Minus size={14} /></button>
                  <AmountField
                    amount={x.amount} unit={x.unit} units={unitsFor(ing)} name={ing.name} text={shown(x, ing)}
                    onSet={(typed) => setItem(x.id, (y) => (typed.amount > 0 ? { ...y, ...typed } : null))}
                  />
                  <button type="button" aria-label={`Mere ${ing.name}`} onClick={() => step(x.id, 1)}><Plus size={14} /></button>
                </span>
                {unitsFor(ing).length > 1 && (
                  <button type="button" className="own-unit" onClick={() => switchUnit(x.id)}>
                    Skift til {unitsFor(ing)[(unitsFor(ing).indexOf(x.unit) + 1) % unitsFor(ing).length]}
                  </button>
                )}
              </li>
            );
          })}
          {free.map((name) => (
            <li key={name} className="ing-box own-item">
              <span className="box-name">{capitalize(name)}</span>
              <button type="button" className="own-remove" aria-label={`Fjern ${name}`} onClick={() => onChange({ items, free: free.filter((y) => y !== name) })}>
                <X size={13} />
              </button>
              <span className="box-note">Uden pris</span>
            </li>
          ))}
        </ul>
      )}
      {items.length === 0 && free.length === 0 && words.length === 0 && hint && <p className="ing-group-hint">{hint}</p>}
    </>
  );
}
