import { useEffect, useMemo, useRef, useState } from 'react';
import { DishArt } from './ui.jsx';
import { X } from './icons.jsx';
import { Counter } from './DishDetail.jsx';
import { IngredientPicker } from './IngredientPicker.jsx';
import { priceDish } from '../lib/pricing.js';
import { canSave, newOwn, toRecipe } from '../lib/own.js';
import { kr } from '../lib/format.js';

// Make or change one of your own dishes or tilbehør: a name, how many it serves,
// what goes in it (from the app's ingredients, so it gets real prices – or typed
// freely when we don't have it), and how you make it if you want to write that down.
// confirmLabel(price): the text on the button, e.g. "Gem og tilføj til mandag".
export function OwnEditor({ data, prefs, course = 'main', initial = null, inUse = 0, confirmLabel, onSave, onDelete, onClose }) {
  const [own, setOwn] = useState(() => initial ?? newOwn(course, prefs.people));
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

  const patch = (p) => setOwn((o) => ({ ...o, ...p }));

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
          <IngredientPicker
            ingredients={ings} items={own.items} free={own.free} onChange={patch}
            hint="Søg efter det, der skal i. Varerne får priser fra dine butikker og kommer på indkøbslisten."
          />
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
