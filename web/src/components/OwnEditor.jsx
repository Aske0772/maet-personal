import { SearchField } from './SwipeRow.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DishArt } from './ui.jsx';
import { X, Minus, Plus } from './icons.jsx';
import { Counter } from './DishDetail.jsx';
import { priceDish } from '../lib/pricing.js';
import { canSave, newOwn, toRecipe } from '../lib/own.js';
import { formatAmount, unitsFor, toOwnUnit, fromOwnUnit } from '../lib/pantry.js';
import { nameScore, wordsOf } from '../lib/search.js';
import { capitalize, kr, qty } from '../lib/format.js';

const LIMIT = 6;
// A first amount that suits a dish (not a whole pack), and the size of one step.
const startFor = (ing) => (ing.unit === 'stk' ? 1 : ing.staple ? 15 : Math.min(ing.normal[0], 250));
const stepOf = (unit, amount) => (unit === 'stk' ? 1 : amount < 50 ? 5 : amount < 200 ? 25 : amount < 1000 ? 50 : 250);
const shown = (item, ing) => (item.unit === ing.unit ? qty(item.amount, ing) : formatAmount(item.amount, item.unit));

// Make or change one of your own dishes or tilbehør: a name, how many it serves,
// what goes in it (from the app's ingredients, so it gets real prices – or typed
// freely when we don't have it), and how you make it if you want to write that down.
// confirmLabel(price): the text on the button, e.g. "Gem og tilføj til mandag".
export function OwnEditor({ data, prefs, course = 'main', initial = null, inUse = 0, confirmLabel, onSave, onDelete, onClose }) {
  const [own, setOwn] = useState(() => initial ?? newOwn(course, prefs.people));
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState(false);
  const titleRef = useRef(null);
  const ings = data.ingredients;
  const side = own.course === 'side';

  useEffect(() => {
    if (!initial) titleRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [initial, onClose]);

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

  const patch = (p) => setOwn((o) => ({ ...o, ...p }));
  const has = (id) => own.items.some((x) => x.id === id);
  const addItem = (id) => {
    if (!has(id)) patch({ items: [...own.items, { id, amount: startFor(ings[id]), unit: ings[id].unit }] });
    setQuery('');
  };
  const addFree = () => {
    const name = query.trim().toLocaleLowerCase('da-DK');
    if (name && !own.free.includes(name)) patch({ free: [...own.free, name] });
    setQuery('');
  };
  const setItem = (id, fn) => patch({ items: own.items.map((x) => (x.id === id ? fn(x) : x)) });
  const step = (id, dir) => setItem(id, (x) => {
    const s = stepOf(x.unit, dir > 0 ? x.amount : x.amount - 1);
    return { ...x, amount: Math.max(s, x.amount + dir * s) };
  });
  const switchUnit = (id) => setItem(id, (x) => {
    const ing = ings[id];
    const units = unitsFor(ing);
    const unit = units[(units.indexOf(x.unit) + 1) % units.length];
    const amount = fromOwnUnit(toOwnUnit(x.amount, x.unit, ing), unit, ing);
    return { ...x, unit, amount: unit === 'stk' ? Math.max(1, Math.round(amount)) : Math.max(5, Math.round(amount / 5) * 5) };
  });

  const recipe = useMemo(() => toRecipe(own, ings), [own, ings]);
  const price = priceDish(data, recipe, { people: own.serves, days: 1, stores: prefs.stores, atHome: prefs.atHome });
  const ok = canSave(own);
  const what = side ? 'tilbehør' : 'ret';

  return (
    <div className="detail own-editor" role="dialog" aria-modal="true" aria-label={initial ? `Redigér ${own.title}` : `Lav ${side ? 'dit eget tilbehør' : 'din egen ret'}`}>
      <DishArt recipe={recipe} className="detail-photo" />
      <div className="detail-bar">
        <button type="button" className="glass-btn" aria-label="Luk uden at gemme" onClick={onClose}><X size={20} /></button>
        {initial && onDelete && !asking && (
          <button type="button" className="glass-btn wide-text own-bar-btn" onClick={() => setAsking(true)}>Slet</button>
        )}
      </div>

      <div className="glass-panel">
        <p className="detail-kicker">{side ? 'Mit tilbehør' : 'Min ret'}</p>
        <input
          ref={titleRef} className="own-title" type="text" maxLength={60} enterKeyHint="done" autoComplete="off"
          placeholder={side ? 'Navn, fx Tzatziki' : 'Navn, fx Mors lasagne'} aria-label="Navn"
          value={own.title} onChange={(e) => patch({ title: e.target.value })}
        />
        <div className="detail-pills">
          <Counter label="Personer" value={own.serves} max={12} onChange={(serves) => patch({ serves })} />
          <div className="counter own-price" aria-live="polite">
            <span className="counter-label">Pris</span>
            <span className="counter-value">{kr(price.total)}</span>
          </div>
        </div>

        <section className="ing-group" aria-label="Varer">
          <h3 className="ing-group-title">Varer</h3>
          <SearchField
            className="own-search" placeholder="Søg fx agurk, græsk yoghurt, hvidløg" aria-label="Søg efter en vare"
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
          {(own.items.length > 0 || own.free.length > 0) && (
            <ul className="ing-boxes">
              {own.items.filter((x) => ings[x.id]).map((x) => {
                const ing = ings[x.id];
                const min = x.amount <= stepOf(x.unit, x.amount - 1);
                return (
                  <li key={x.id} className="ing-box own-item">
                    <span className="box-name">{capitalize(ing.name)}</span>
                    <button type="button" className="own-remove" aria-label={`Fjern ${ing.name}`} onClick={() => patch({ items: own.items.filter((y) => y.id !== x.id) })}>
                      <X size={13} />
                    </button>
                    <span className="own-qty">
                      <button type="button" aria-label={`Mindre ${ing.name}`} disabled={min} onClick={() => step(x.id, -1)}><Minus size={14} /></button>
                      <span aria-live="polite">{shown(x, ing)}</span>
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
              {own.free.map((name) => (
                <li key={name} className="ing-box own-item">
                  <span className="box-name">{capitalize(name)}</span>
                  <button type="button" className="own-remove" aria-label={`Fjern ${name}`} onClick={() => patch({ free: own.free.filter((y) => y !== name) })}>
                    <X size={13} />
                  </button>
                  <span className="box-note">Uden pris</span>
                </li>
              ))}
            </ul>
          )}
          {own.items.length === 0 && own.free.length === 0 && words.length === 0 && (
            <p className="ing-group-hint">Søg efter det, der skal i. Varerne får priser fra dine butikker og kommer på indkøbslisten.</p>
          )}
        </section>

        <section className="ing-group" aria-label="Fremgangsmåde">
          <h3 className="ing-group-title">Fremgangsmåde · valgfri</h3>
          <textarea
            className="own-method" rows={4} placeholder="Skriv et trin pr. linje" aria-label="Fremgangsmåde"
            value={own.method} onChange={(e) => patch({ method: e.target.value })}
          />
        </section>
      </div>

      <div className="detail-actions">
        {asking ? (
          <>
            <p className="detail-hint">
              {inUse > 0 ? `${side ? 'Tilbehøret' : 'Retten'} står i ugen og bliver også fjernet derfra.` : `Slet ${side ? 'tilbehøret' : 'retten'} fra dit katalog?`}
            </p>
            <button type="button" className="glass-btn wide-text" onClick={() => setAsking(false)}>Behold</button>
            <button type="button" className="primary wide own-delete" onClick={() => onDelete(own.id)}>
              {inUse > 0 ? 'Fjern fra ugen og slet' : 'Slet'}
            </button>
          </>
        ) : (
          <button type="button" className="primary wide" disabled={!ok} onClick={() => onSave({ ...own, title: own.title.trim() })}>
            {ok ? (confirmLabel ?? `Gem ${what}`) : 'Giv den et navn og mindst én vare'}
          </button>
        )}
      </div>
    </div>
  );
}
