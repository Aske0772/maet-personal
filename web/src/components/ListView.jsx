import { useMemo, useState } from 'react';
import { Check, Share, Undo, Chevron } from './icons.jsx';
import { Sheet } from './ui.jsx';
import { Qty } from './Qty.jsx';
import { isExact, offersFor, sourceFor, cheapest } from '../lib/pricing.js';
import { kr, krPrice, packSize, productSize, unitPrice, capitalize, sourceParts, updatedLabel, qty, freeQty, isLoose } from '../lib/format.js';
import { AddItem } from './AddItem.jsx';
import { SwipeRow, useAsking } from './SwipeRow.jsx';

export function ListView({ data, list, checked, stores, countOf, onCheck, onStep, onStepProduct, onBackHome, onUnskip, onDelete, onPick }) {
  const [asking, setAsking] = useAsking();
  const [choosing, setChoosing] = useState(null); // the line whose product is being chosen
  const storesById = Object.fromEntries(data.stores.map((s) => [s.id, s]));
  const [toast, setToast] = useState('');

  // What one pack is, as printed: "Letmælk · 1 l". The stepper shows how many.
  const pack = (i) => {
    if (i.extra) return productSize(i.extra.amount, i.extra.unit);
    const o = i.source.offer;
    // Loose produce: the count is pieces, so the size is per piece.
    const size = isLoose(o) ? `ca. ${productSize(o.size, o.sizeUnit)} pr. stk` : o?.size ? productSize(o.size, o.sizeUnit) : packSize(i.source.packSize, i.ing);
    // The product name only when it says more than the ingredient ("Letmælk" under Mælk, not "Agurk" under Agurk).
    const title = o && o.title.toLocaleLowerCase('da-DK') !== i.ing.name.toLocaleLowerCase('da-DK') ? o.title : null;
    return [title, size].filter(Boolean).join(' · ');
  };
  // "i alt 2 kg" when more than one pack is bought.
  const totalOf = (i) => {
    const n = i.source.packs;
    if (n <= 1) return '';
    const o = i.extra ?? i.source.offer;
    const amount = i.extra ? o.amount : o?.size;
    const unit = i.extra ? o.unit : o?.sizeUnit;
    if (amount > 0 && unit !== 'pcs') return `i alt ${productSize(amount * n, unit)}`;
    return '';
  };
  const product = (i) => (isLoose(i.source.offer) ? `${i.source.packs} løse (${pack(i)})` : `${i.source.packs} × ${pack(i)}`);
  const nameOf = (i) => (i.extra ? i.extra.title : capitalize(i.ing.name));

  const unpriced = list.unpriced ?? [];
  const share = async () => {
    const text = list.groups.map((g) => {
      const name = g.key === 'other' ? 'Øvrige varer' : storesById[g.key]?.name;
      return `${name}\n${g.items.map((i) => `• ${nameOf(i)}: ${product(i)}`).join('\n')}`;
    }).concat(unpriced.length ? [`Uden pris\n${unpriced.map((u) => `• ${[capitalize(u.name), freeQty(u.amount, u.unit)].filter(Boolean).join(': ')}`).join('\n')}`] : []).join('\n\n');
    try {
      if (navigator.share) await navigator.share({ title: 'Indkøbsliste', text });
      else {
        await navigator.clipboard.writeText(text);
        setToast('Kopieret');
        setTimeout(() => setToast(''), 1600);
      }
    } catch {
      /* user cancelled share */
    }
  };

  const lines = list.groups.flatMap((g) => g.items).filter((i) => !i.extra);
  const empty = list.groups.length === 0 && unpriced.length === 0;
  const items = [...list.groups.flatMap((g) => g.items), ...unpriced];
  const done = items.filter((i) => checked.includes(i.id)).length;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Indkøb</h1>
        {!empty && (
          <button type="button" className="round" aria-label="Del listen" onClick={share}>
            <Share size={20} />
          </button>
        )}
      </header>

      {empty ? (
        <div className="empty"><p>Listen fyldes, når du tilføjer retter til ugen eller selv tilføjer varer.</p></div>
      ) : (
        <div className="summary">
          <div className="summary-total">{kr(list.total)}</div>
          <div className="summary-sub"><strong>{done}</strong> af {items.length} varer i kurven</div>
          <div
            className="shop-progress" role="progressbar" aria-label="Varer i kurven"
            aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}
          >
            <span style={{ width: `${(done / items.length) * 100}%` }} />
          </div>
          <div className="summary-fresh">
            Priser opdateret {updatedLabel(data.refreshedAt)}
            {list.approx > 0 && ` · heraf ca. ${kr(list.approx)} vejledende`}
          </div>
        </div>
      )}

      <AddItem stores={stores} storesById={storesById} ingredients={data.ingredients} countOf={countOf} onStep={onStepProduct} />

      {list.groups.map((g) => {
        const store = storesById[g.key];
        return (
          <section key={g.key} className="shop-group" aria-label={store ? store.name : 'Øvrige varer'}>
            <h2 className="shop-group-title">
              <span>{store ? store.name : 'Øvrige varer'}</span>
              <span>{store ? '' : 'ca. '}{kr(g.total)}</span>
            </h2>
            {!store && (
              <p className="shop-group-hint">Ingen pris i dine butikker. Prisen er en hyldepris fra REMA 1000 eller Nemlig.com, eller et skøn.</p>
            )}
            <ul className="shop-items">
              {g.items.map((i) => {
                const on = checked.includes(i.id);
                // The store is already the section title; only "Øvrige varer" names it per item.
                const { store: where, note } = sourceParts(i.source, storesById);
                return (
                  <SwipeRow
                    key={i.id} className={`shop-item ${on ? 'is-done' : ''}`} label={nameOf(i)}
                    asking={asking === i.id} onAsk={() => setAsking(i.id)}
                    onDelete={() => { setAsking(null); onDelete(i); }}
                  >
                    <button
                      type="button" className="shop-check" aria-pressed={on}
                      aria-label={`${nameOf(i)} ${on ? 'købt' : 'ikke købt'}`}
                      onClick={() => onCheck(i.id)}
                    >
                      {on && <Check size={15} />}
                    </button>
                    <span className="shop-text">
                      <span className="shop-name">{nameOf(i)}</span>
                      <span className="shop-product">{[pack(i), totalOf(i), i.fromHome > 0 ? `${qty(i.fromHome, i.ing)} fra Hjemme` : ''].filter(Boolean).join(' · ')}</span>
                      <span className="shop-pick-row">
                        <span className={`shop-kind ${i.source.kind}`}>{store ? note : [where, note].filter(Boolean).join(' · ')}</span>
                        {!i.extra && offersFor(data, i.id, stores).length > 1 && (
                          <button type="button" className="shop-pick" onClick={() => setChoosing(i.id)} aria-label={`Skift vare: ${nameOf(i)}`}>
                            Skift <Chevron size={14} />
                          </button>
                        )}
                      </span>
                    </span>
                    <span className="shop-side">
                      <span className="shop-price">{isExact(i.source) ? '' : 'ca. '}{kr(i.source.cost)}</span>
                      <Qty
                        n={i.source.packs} label={i.extra ? i.extra.title : i.ing.name} onStep={(d) => onStep(i, d)}
                      />
                    </span>
                  </SwipeRow>
                );
              })}
            </ul>
          </section>
        );
      })}

      {unpriced.length > 0 && (
        <section className="shop-group" aria-label="Uden pris">
          <h2 className="shop-group-title"><span>Uden pris</span></h2>
          <p className="shop-group-hint">Står i opskriften, men vi har ingen pris på dem endnu. De tæller ikke med i beløbet.</p>
          <ul className="shop-items">
            {unpriced.map((u) => {
              const on = checked.includes(u.id);
              return (
                <li key={u.id} className={`shop-item ${on ? 'is-done' : ''}`}>
                  <button
                    type="button" className="shop-check" aria-pressed={on}
                    aria-label={`${u.name} ${on ? 'købt' : 'ikke købt'}`}
                    onClick={() => onCheck(u.id)}
                  >
                    {on && <Check size={15} />}
                  </button>
                  <span className="shop-text">
                    <span className="shop-name">{capitalize(u.name)}</span>
                    <span className="shop-product">{[freeQty(u.amount, u.unit), u.dishes.join(', ')].filter(Boolean).join(' · ')}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {list.home.length > 0 && (
        <section className="shop-group" aria-label="Har hjemme">
          <h2 className="shop-group-title"><span>Har hjemme</span></h2>
          <p className="shop-group-hint">Dækket af det, du har i Hjemme. Tryk for at købe det alligevel.</p>
          <ul className="shop-home-list">
            {list.home.map((i) => (
              <li key={i.id}>
                <button type="button" className="shop-pill" aria-label={`Køb ${i.ing.name} alligevel`} onClick={() => onBackHome(i.id)}>
                  {capitalize(i.ing.name)} <Undo size={14} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {list.skipped?.length > 0 && (
        <section className="shop-group" aria-label="Fjernet fra listen">
          <h2 className="shop-group-title"><span>Fjernet fra listen</span></h2>
          <p className="shop-group-hint">Købes ikke og tæller ikke med i prisen. Tryk for at sætte det på listen igen.</p>
          <ul className="shop-home-list">
            {list.skipped.map((i) => (
              <li key={i.id}>
                <button type="button" className="shop-pill" aria-label={`Sæt ${i.ing.name} på listen igen`} onClick={() => onUnskip(i.id)}>
                  {capitalize(i.ing.name)} <Undo size={14} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {choosing && lines.find((l) => l.id === choosing) && (
        <ProductPicker
          data={data} line={lines.find((l) => l.id === choosing)} stores={stores} storesById={storesById}
          onPick={(offerId) => { onPick(choosing, offerId); setChoosing(null); }} onClose={() => setChoosing(null)}
        />
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

// "Øko. hvidløg", "økologisk", "Hvidløg øko." – \b does not work before ø.
const ORGANIC = /(^|[^a-zæøå])øko/i;

// Every product of the ingredient in your stores, priced for what the list needs of
// it, cheapest first. The one you pick is bought from now on; "Lad appen vælge"
// goes back to the cheapest.
function ProductPicker({ data, line, stores, storesById, onPick, onClose }) {
  const need = Math.max(0, line.need - (line.fromHome ?? 0));
  const auto = useMemo(() => cheapest({ ...data, picks: {} }, line.id, need, stores), [data, line.id, need, stores]);
  const options = useMemo(
    () => offersFor(data, line.id, stores)
      .map((o) => sourceFor(o, need))
      .sort((a, b) => a.cost - b.cost || a.offer.price / a.offer.amount - b.offer.price / b.offer.amount),
    [data, line.id, need, stores]
  );
  const current = line.source.offer?.id;
  const picked = !!data.picks?.[line.id] && line.source.picked;
  return (
    <Sheet open onClose={onClose} label={`Vælg ${line.ing.name}`}>
      <div>
        <h2 className="sheet-title">Vælg {line.ing.name}</h2>
        <p className="muted small">Du skal bruge {qty(need, line.ing)}. Prisen er for det, du skal købe af varen.</p>
      </div>
      {picked && (
        <button type="button" className="secondary" onClick={() => onPick(null)}>Lad appen vælge den billigste</button>
      )}
      <ul className="pick-list">
        {options.map((src) => {
          const o = src.offer;
          const { store, note } = sourceParts(src, storesById);
          const on = o.id === current;
          return (
            <li key={o.id}>
              <button type="button" className={`pick-option ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => onPick(o.id)}>
                <span className="pick-main">
                  <span className="pick-title">{o.title}</span>
                  <span className="pick-sub">{[store, productSize(o.size, o.sizeUnit), unitPrice(o.price, o.size, o.sizeUnit)].filter(Boolean).join(' · ')}</span>
                  <span className="pick-chips">
                    {ORGANIC.test(o.title) && <span className="pick-chip is-eco">Øko</span>}
                    <span className={`pick-chip ${src.kind === 'tilbud' ? 'is-tilbud' : ''}`}>{note}</span>
                    {o.id === auto.offer?.id && <span className="pick-chip">Billigst</span>}
                  </span>
                </span>
                <span className="pick-price">
                  <strong>{kr(src.cost)}</strong>
                  {src.packs > 1 && <small>{src.packs} × {krPrice(o.price)}</small>}
                  {on && <span className="pick-check"><Check size={14} /></span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
