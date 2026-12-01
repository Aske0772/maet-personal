import { useEffect, useMemo, useRef, useState } from 'react';
import { DishArt } from './ui.jsx';
import { X, Heart, Minus, Plus, Clock, Tag, Check } from './icons.jsx';
import { DIET_LABEL } from './SwipeView.jsx';
import { priceDish, isExact, coverage, expandRecipe, recipeById, hasAdded } from '../lib/pricing.js';
import { mergeAdded, alaTitle } from '../lib/own.js';
import { IngredientPicker } from './IngredientPicker.jsx';
import { sideOptions, KIND_LABEL } from '../lib/sides.js';
import { kr, krSmall, qty, capitalize, sourceParts, freeQty } from '../lib/format.js';
import { layoutWeek, toggleNight, resizeNights, DAY_SHORT, DAY_NAMES } from '../lib/week.js';

// Order of ingredient groups in the dish view (keys from server CATEGORIES).
const CATEGORY_ORDER = ['kod', 'fisk', 'gront', 'mejeri', 'brod', 'kolonial', 'frost'];

const isTilbud = (line) => line.source?.kind === 'tilbud';

const groupByCategory = (lines) =>
  CATEGORY_ORDER
    .map((cat) => ({ cat, lines: lines.filter((l) => l.ing.cat === cat) }))
    .filter((g) => g.lines.length > 0);

// Full-screen dish view: the photo fills the screen and a frosted glass panel
// holds everything about the dish. mode: 'add' (from the deck), 'edit' (from the week)
// or 'side' (a tilbehør on its own; it follows `parent`, its main course, in days and people).
export function DishDetail({
  data, recipe, item, mode, prefs, plan, week = {}, onToggleSave, onConfirm, onReplace, onRemove, onClose,
  parent = null, chosen = false, onSides = () => {}, onToggleSide, sharedStaples, onToggleSharedStaple,
  onEdit, onNewSide, onAttach, onSaveCopy, onSaveOwn, catalog = { recipes: [] }
}) {
  const asSide = mode === 'side';
  const saved = (prefs.saved ?? []).includes(recipe.id);
  const [attaching, setAttaching] = useState(false);
  const [days, setDays] = useState(item?.days ?? parent?.days ?? 1);
  const [people, setPeople] = useState(item?.people ?? parent?.people ?? prefs.people);
  const [ownStaples, setStaples] = useState(item?.staples ?? []);
  // A side shares the basisvarer of the dish it belongs to.
  const staples = sharedStaples ?? ownStaples;
  // Tilbehør chosen for this dish: the week's, else the last chosen for it (kept even
  // when the dish was closed without adding it).
  const [sides, setSidesState] = useState(() => (asSide ? [] : item?.sides ?? prefs.sides?.[recipe.id] ?? []));
  const setSides = (next) => { setSidesState(next); onSides(recipe.id, next); };
  const toggleSide = (id) => setSides(sides.includes(id) ? sides.filter((x) => x !== id) : [...sides, id]);
  const [sidePicker, setSidePicker] = useState(false);
  const [sideOpen, setSideOpen] = useState(null);
  const sideRecipes = sides.map((id) => recipeById(data)[id]).filter(Boolean);
  // What the user adds on top of the recipe, kept for the recipe's own servings so it
  // follows people and days. sideExtra: added to a tilbehør "kun denne uge", per side.
  const [added, setAdded] = useState(() => item?.added ?? NONE);
  const [sideExtra, setSideExtra] = useState({});
  const [adderOpen, setAdderOpen] = useState(() => hasAdded(item?.added));
  const [saving, setSaving] = useState(false); // the question "gem i Mine retter?"
  const allAdded = useMemo(
    () => mergeAdded([added, ...sides.map((id) => sideExtra[id])], data.ingredients),
    [added, sides, sideExtra, data.ingredients]
  );
  const full = expandRecipe(data, recipe, sides, allAdded);
  // null until picked: a new dish then takes the first free evening.
  // The evenings picked; null until picked: a new dish then takes the first free ones.
  const [nights, setNights] = useState(() => (item ? layoutWeek(plan).nights[item.id] ?? null : null));
  const changeDays = (n) => { setDays(n); setNights((x) => resizeNights(x, n)); };
  const [tab, setTab] = useState('ingredienser');
  const [picking, setPicking] = useState(false);
  const closeRef = useRef(null);
  const pickingRef = useRef(false);
  pickingRef.current = picking;
  // A layer over the dish (the side picker or a side) takes Escape first.
  const layerRef = useRef(false);
  layerRef.current = sidePicker || sideOpen != null || attaching || saving;
  // The button that opened the picker. The rest of the view is inert while the
  // picker is open, so focus goes back here once it closes.
  const pickerOpener = useRef(null);
  const openPicker = (e) => {
    pickerOpener.current = e.currentTarget;
    setPicking(true);
  };

  useEffect(() => {
    if (!picking) pickerOpener.current?.focus();
  }, [picking]);
  const storesById = useMemo(() => Object.fromEntries(data.stores.map((s) => [s.id, s])), [data]);

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    // Escape closes the replace picker first, then the dish.
    const onKey = (e) => {
      if (e.key !== 'Escape' || layerRef.current) return;
      if (pickingRef.current) setPicking(false);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      // Give focus back to whatever opened the view (the card or a week row).
      if (opener?.isConnected) opener.focus();
    };
  }, [onClose]);

  // A new dish can only use what the week's dishes leave of Hjemme.
  const adding = mode === 'add';
  const priceOpts = { people, days, staples, atHome: adding ? week.homeLeft ?? prefs.atHome : prefs.atHome, stores: prefs.stores };
  // The total is for the dish with its tilbehør; the boxes show the dish's own ingredients.
  const price = priceDish(data, full, priceOpts);
  const own = sides.length || hasAdded(allAdded) ? priceDish(data, recipe, priceOpts) : price;
  // Next to the dishes already in the week, packs are shared: what is left in the
  // bags is used first, and only the rest is bought (500 g of the 600 g potatoes).
  const cov = useMemo(
    () => (adding && plan.length > 0
      ? coverage(data, plan, { recipeId: recipe.id, people, days, staples, sides, added: allAdded }, { stores: prefs.stores, atHome: prefs.atHome, adjust: week.adjust })
      : null),
    [adding, data, plan, recipe.id, people, days, staples, sides, allAdded, prefs.stores, prefs.atHome, week.adjust]
  );
  const extraCost = cov ? cov.total : null;
  const fromWeek = Object.fromEntries((cov?.lines ?? []).filter((l) => l.fromWeek > 0).map((l) => [l.id, l]));
  const sharesPacks = extraCost != null && extraCost < price.total - 0.5;
  const bought = own.lines.filter((l) => !l.staple);
  const stapleLines = own.lines.filter((l) => l.staple);
  const toggleStaple = (id) => (onToggleSharedStaple
    ? onToggleSharedStaple(id)
    : setStaples((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])));
  const send = (extra = {}) => onConfirm({ days, people, staples, nights, sides: sides.filter((id) => recipeById(data)[id]), added: allAdded, ...extra });
  // Something new was added: ask whether it should be kept as a dish of your own.
  const changed = hasAdded(added) && JSON.stringify(added) !== JSON.stringify(item?.added ?? NONE);
  const canKeep = recipe.own ? !!onSaveOwn : !!onSaveCopy;
  const add = () => (changed && canKeep ? setSaving(true) : send());
  const addSide = () => (hasAdded(added) && canKeep ? setSaving(true) : onToggleSide());
  // The amounts shown and typed are for the people and days chosen.
  const factor = (people * days) / recipe.serves;
  const shownItems = added.items.map((x) => ({ ...x, amount: x.unit === 'stk' ? Math.round(x.amount * factor * 10) / 10 : Math.round(x.amount * factor) }));
  const setShown = ({ items, free }) => setAdded({
    free,
    items: items.map((x) => {
      const was = shownItems.find((y) => y.id === x.id);
      const same = was && was.amount === x.amount && was.unit === x.unit;
      return same ? added.items.find((y) => y.id === x.id) : { ...x, amount: x.amount / factor };
    })
  });
  const keep = (name) => {
    setSaving(false);
    if (asSide) {
      if (recipe.own) { onSaveOwn(recipe.id, added); return onToggleSide(); }
      return onToggleSide(onSaveCopy(recipe, added, name));
    }
    const rest = mergeAdded(sides.map((id) => sideExtra[id]), data.ingredients);
    if (recipe.own) { onSaveOwn(recipe.id, added); return send({ added: rest }); }
    return send({ recipeId: onSaveCopy(recipe, added, name), added: rest });
  };
  const onlyThisWeek = () => {
    setSaving(false);
    if (asSide) return onToggleSide(recipe.id, { items: shownItems, free: added.free });
    return send();
  };
  const canAddMore = !asSide || (!chosen && !!onToggleSide);
  // Where the dish lands as things stand, shown before anything is picked.
  const shownNights = nights ?? layoutWeek([...plan.filter((p) => p.id !== item?.id), { id: '_', days }]).nights._ ?? null;

  // A new dish can take the place of one already in the week. When adding it
  // would go past 7 evenings, replacing becomes the main action.
  const plannedDays = plan.reduce((n, p) => n + p.days, 0);
  const canReplace = mode === 'add' && plan.length > 0 && !asSide;
  const weekFull = canReplace && plannedDays + days > 7;

  return (
    <div className="detail" role="dialog" aria-modal="true" aria-label={recipe.title}>
      <DishArt recipe={recipe} className="detail-photo" />
      <div className="detail-bar" inert={picking ? '' : undefined}>
        <button ref={closeRef} type="button" className="glass-btn" aria-label="Luk" onClick={onClose}>
          <X size={20} />
        </button>
        {recipe.own ? onEdit && (
          <button type="button" className="glass-btn wide-text own-bar-btn" onClick={() => onEdit(recipe.id)}>Redigér</button>
        ) : onToggleSave && (
          <button
            type="button" className={`glass-btn ${saved ? 'is-saved' : ''}`} aria-pressed={saved}
            aria-label={saved ? 'Fjern fra gemte' : asSide ? 'Gem tilbehøret' : 'Gem retten'} onClick={() => onToggleSave(recipe.id)}
          >
            <Heart size={20} fill={saved ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>

      <div className="glass-panel" inert={picking || sidePicker || sideOpen || attaching || saving ? '' : undefined}>
        {(asSide || recipe.own) && (
          <p className="detail-kicker">
            {asSide ? (recipe.own ? 'Mit tilbehør' : 'Tilbehør') : 'Min ret'}{asSide && parent?.title ? ` til ${parent.title}` : ''}
          </p>
        )}
        <h2 className="detail-title">{recipe.title}</h2>
        {recipe.blurb && <p className="detail-blurb">{recipe.blurb}</p>}
        <div className="detail-chips">
          <span className="glass-chip">{DIET_LABEL[recipe.diet]}</span>
          {recipe.minutes != null && <span className="glass-chip"><Clock size={14} /> {recipe.minutes} min</span>}
          {own.bought > 0 && <span className="glass-chip"><Tag size={14} /> {own.onOffer} af {own.bought} på tilbud</span>}
          {asSide && <span className="glass-chip">{people} pers. · {days} {days === 1 ? 'dag' : 'dage'}</span>}
        </div>

        {!asSide && (
          <>
            <div className="detail-pills">
              <Counter label="Dage" value={days} max={7} onChange={changeDays} />
              <Counter label="Personer" value={people} max={12} onChange={setPeople} />
            </div>
            <DayPicker nights={shownNights} onTap={(d) => { const n = toggleNight(shownNights, d); setNights(n); setDays(n.length); }} />
          </>
        )}

        <div className="detail-price" aria-live="polite">
          <span className="detail-total">{kr(price.total)}</span>
          <span className="detail-per">
            <strong>{krSmall(price.perMeal)}</strong> pr. person pr. måltid · {price.meals} måltider
          </span>
          {sharesPacks && (
            <span className="detail-shared">Med det, du allerede har i ugen: kun +{kr(extraCost)}</span>
          )}
          {price.approx > 0 && <span className="detail-approx">heraf ca. {kr(price.approx)} for varer uden pris i dine butikker</span>}
          {sides.length > 0 && <span className="detail-with">med {sideRecipes.map((r) => r.title.toLocaleLowerCase('da-DK')).join(' og ')}</span>}
        </div>

        {!asSide && (
          <section className="sides" aria-label="Tilbehør">
            <h3 className="ing-group-title">Tilbehør</h3>
            <ul className="sides-grid">
              {sideRecipes.map((r) => (
                <li key={r.id} className="side-chosen">
                  <button type="button" className="side-tile" onClick={() => setSideOpen(r)}>
                    <DishArt recipe={r} className="card-photo" />
                    <span className="card-shade" aria-hidden="true" />
                    <span className="side-tile-text">
                      <span className="side-tile-kind">{KIND_LABEL[r.kind]}</span>
                      <span className="side-tile-title">{r.title}</span>
                    </span>
                  </button>
                  <button type="button" className="side-remove" aria-label={`Fjern ${r.title}`} onClick={() => toggleSide(r.id)}>
                    <X size={14} />
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="side-add" onClick={() => setSidePicker(true)}>
                  <Plus size={18} />
                  <span>Tilføj tilbehør</span>
                </button>
              </li>
            </ul>
          </section>
        )}

        <div className="segmented" role="tablist" aria-label="Indhold">
          {['ingredienser', 'opskrift'].map((t) => (
            <button
              key={t} type="button" role="tab" aria-selected={tab === t}
              className={tab === t ? 'is-on' : ''} onClick={() => setTab(t)}
            >
              {capitalize(t)}
            </button>
          ))}
        </div>

        {tab === 'ingredienser' ? (
          <div role="tabpanel" className="ing-groups">
            {groupByCategory(bought).map((g) => (
              <section key={g.cat} className="ing-group" aria-label={data.categories[g.cat]}>
                <h3 className="ing-group-title">{data.categories[g.cat]}</h3>
                <ul className="ing-boxes">
                  {g.lines.map((l) => (
                    <li key={l.id} className={`ing-box ${l.source ? '' : 'is-home'} ${isTilbud(l) ? 'is-tilbud' : ''}`}>
                      <IngredientBody line={l} storesById={storesById} week={fromWeek[l.id]} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {(recipe.extra ?? []).length > 0 && (
              <section className="ing-group" aria-label="Uden pris">
                <h3 className="ing-group-title">Uden pris</h3>
                <p className="ing-group-hint">Står i opskriften, men vi har ingen pris på dem endnu. Kommer med på indkøbslisten.</p>
                <ul className="ing-boxes">
                  {recipe.extra.map((x) => (
                    <li key={x.name} className="ing-box">
                      <span className="box-name">{capitalize(x.name)}</span>
                      <span className="box-qty">{freeQty(x.amount == null ? null : (x.amount * people * days) / recipe.serves, x.unit)}</span>
                      <span className="box-note">Uden pris</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {stapleLines.length > 0 && (
              <section className="ing-group" aria-label="Basisvarer">
                <h3 className="ing-group-title">Basisvarer</h3>
                <p className="ing-group-hint">Ikke med i prisen. Tryk på det, du mangler.</p>
                <ul className="ing-boxes">
                  {stapleLines.map((l) => {
                    const on = staples.includes(l.id);
                    return (
                      <li key={l.id}>
                        <button
                          type="button" className={`ing-box as-button ${on ? 'is-on' : ''} ${on && isTilbud(l) ? 'is-tilbud' : ''}`}
                          aria-pressed={on} onClick={() => toggleStaple(l.id)}
                        >
                          {on ? (
                            <IngredientBody line={l} storesById={storesById} week={fromWeek[l.id]} />
                          ) : (
                            <>
                              <span className="box-name">{capitalize(l.ing.name)}</span>
                              <span className="box-note">Har det hjemme</span>
                            </>
                          )}
                          <span className="box-check" aria-hidden="true">{on ? <Check size={14} /> : <Plus size={14} />}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            {canAddMore && (
              <section className="ing-group" aria-label="Tilføjet af dig">
                {adderOpen ? (
                  <>
                    <h3 className="ing-group-title">Tilføjet af dig</h3>
                    <IngredientPicker
                      ingredients={data.ingredients} items={shownItems} free={added.free} onChange={setShown}
                      placeholder="Søg fx citron, chili, parmesan"
                      hint={`Mængden er til ${people} pers.${days > 1 ? ` i ${days} dage` : ''}. Det kommer med i prisen og på indkøbslisten.`}
                    />
                  </>
                ) : (
                  <button type="button" className="side-add ing-add" onClick={() => setAdderOpen(true)}>
                    <Plus size={18} />
                    <span>Tilføj ingrediens</span>
                  </button>
                )}
              </section>
            )}
          </div>
        ) : (
          <div role="tabpanel">
            {recipe.steps.length > 0 ? (
              <ol className="detail-steps">
                {recipe.steps.map((s, i) => <li key={i}>{s}</li>)}
              </ol>
            ) : (
              <p className="ing-group-hint">Ingen fremgangsmåde skrevet. Tryk Redigér for at tilføje en.</p>
            )}
            {sideRecipes.filter((r) => r.steps.length > 0).map((r) => (
              <section key={r.id} className="detail-side-steps">
                <h3 className="ing-group-title">Tilbehør · {r.title}</h3>
                <ol className="detail-steps">
                  {r.steps.map((s, i) => <li key={i}>{s}</li>)}
                </ol>
              </section>
            ))}
            {recipe.source && (
              <p className="detail-source">
                Inspireret af <a href={recipe.source.url} target="_blank" rel="noopener noreferrer">{recipe.source.name}</a>
                {' '}· trinene er skrevet med egne ord
              </p>
            )}
          </div>
        )}
      </div>

      <div className="detail-actions" inert={picking || sidePicker || sideOpen || attaching || saving ? '' : undefined}>
        {asSide && !onToggleSide ? (
          plan.length > 0 && onAttach ? (
            <button type="button" className="primary wide" onClick={() => setAttaching(true)}>Tilføj til en ret i ugen</button>
          ) : (
            <p className="detail-hint">Åbn en ret og tryk Tilføj tilbehør for at bruge det.</p>
          )
        ) : asSide ? (
          <button type="button" className="primary wide" onClick={chosen ? () => onToggleSide() : addSide}>
            {chosen ? 'Fjern fra retten' : `Tilføj til retten${parent?.added == null ? '' : parent.added < 0.5 ? ' · ingen merpris' : ` · +${kr(parent.added)}`}`}
          </button>
        ) : (
        <>
        {weekFull && <p className="detail-hint">Ugen er fyldt · {plannedDays} af 7 aftener</p>}
        {mode === 'edit' && (
          <button type="button" className="glass-btn wide-text" onClick={onRemove}>Fjern</button>
        )}
        {canReplace && (
          <button type="button" className="glass-btn wide-text" onClick={weekFull ? add : openPicker}>
            {weekFull ? 'Tilføj' : 'Erstat'}
          </button>
        )}
        <button type="button" className="primary wide" onClick={weekFull ? openPicker : add}>
          {(() => {
            const label = weekFull ? 'Erstat en ret' : `${mode === 'edit' ? 'Gem ændringer' : 'Tilføj til ugen'} · ${sharesPacks ? `+${kr(extraCost)}` : kr(price.total)}`;
            // A new node for a new label: iOS can leave the old text painted under the glass.
            return <span key={label}>{label}</span>;
          })()}
        </button>
        </>
        )}
      </div>

      {sidePicker && (
        <SidePicker
          data={data} recipe={recipe} chosen={sides} people={people} days={days} prefs={prefs} atHome={priceOpts.atHome}
          onOpen={(r, added) => setSideOpen({ ...r, added })} onClose={() => setSidePicker(false)}
          onNew={onNewSide && (() => onNewSide((id) => { setSides([...sides, id]); setSidePicker(false); }))}
        />
      )}
      {attaching && (
        <AttachPicker data={data} side={recipe} plan={plan} onPick={onAttach} onCancel={() => setAttaching(false)} />
      )}
      {sideOpen && recipeById(data)[sideOpen.id] && (
        <DishDetail
          onToggleSave={onToggleSave} onEdit={onEdit}
          data={data} recipe={recipeById(data)[sideOpen.id]} mode="side" prefs={prefs} plan={plan} week={week}
          parent={{ title: recipe.title, days, people, added: sideOpen.added }} chosen={sides.includes(sideOpen.id)}
          sharedStaples={staples} onToggleSharedStaple={toggleStaple}
          onSaveCopy={onSaveCopy} onSaveOwn={onSaveOwn} catalog={catalog}
          onToggleSide={(id = sideOpen.id, extra = null) => {
            // extra: added to the tilbehør for this week only, as totals for the dish's people and days.
            if (extra) setSideExtra((x) => ({ ...x, [id]: { free: extra.free, items: extra.items.map((i) => ({ ...i, amount: i.amount / factor })) } }));
            toggleSide(id);
            setSideOpen(null);
            setSidePicker(false);
          }}
          onClose={() => setSideOpen(null)}
        />
      )}

      {saving && (
        <KeepPicker
          recipe={recipe} asSide={asSide} name={prefs.name ?? ''} catalog={catalog}
          onKeep={keep} onThisWeek={onlyThisWeek} onCancel={() => setSaving(false)}
        />
      )}

      {picking && (
        <ReplacePicker
          data={data} recipe={recipe} plan={plan} prefs={prefs} staples={staples} sides={sides}
          onPick={(old) => onReplace(old, { staples, sides, added: allAdded })} onCancel={() => setPicking(false)}
        />
      )}
    </div>
  );
}

const NONE = { items: [], free: [] };

// "Du har ændret retten": keep it as a dish of your own – "Ret à la Navn" in Mine
// retter (the name is asked for the first time) – or only for this week.
function KeepPicker({ recipe, asSide, name: known, catalog, onKeep, onThisWeek, onCancel }) {
  const [name, setName] = useState(known);
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.querySelector(known ? 'button' : 'input')?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel, known]);
  const what = asSide ? 'tilbehøret' : 'retten';
  const where = asSide ? 'Mine tilbehør' : 'Mine retter';
  return (
    <div className="replace-backdrop keep-backdrop" onClick={onCancel}>
      <div className="replace-sheet" role="dialog" aria-modal="true" aria-label={`Du har ændret ${what}`} onClick={(e) => e.stopPropagation()} ref={ref}>
        <h3 className="replace-title">Du har ændret {what}</h3>
        {recipe.own ? (
          <p className="replace-sub">Skal ændringen gemmes i {recipe.title}, eller gælder den kun denne uge?</p>
        ) : (
          <>
            <p className="replace-sub">Gem den i {where}, så du kan lave den igen – eller brug ændringen kun denne uge.</p>
            {!known && (
              <label className="keep-name">
                <span>Dit navn</span>
                <input
                  type="text" maxLength={24} autoComplete="given-name" enterKeyHint="done" placeholder="fx Aske"
                  value={name} onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
          </>
        )}
        <button type="button" className="primary wide" disabled={!recipe.own && !name.trim()} onClick={() => onKeep(name.trim())}>
          {recipe.own ? `Gem i ${what}` : name.trim() ? `Gem som ${alaTitle(recipe.title, name, catalog)}` : 'Skriv dit navn for at gemme'}
        </button>
        <button type="button" className="glass-btn wide-text replace-cancel" onClick={onThisWeek}>Kun denne uge</button>
      </div>
    </div>
  );
}

// Tilbehør to add to the dish: every side that fits, best first, two to a row.
function SidePicker({ data, recipe, chosen, people, days, prefs, atHome, onOpen, onNew, onClose }) {
  // Your own and the ones you saved come first, then what fits the dish best.
  const options = useMemo(() => {
    const first = (r) => (r.own ? 0 : (prefs.saved ?? []).includes(r.id) ? 1 : 2);
    return sideOptions(data, recipe, chosen, { people, days, stores: prefs.stores, atHome })
      .map((o, i) => ({ ...o, i }))
      .sort((a, b) => first(a.recipe) - first(b.recipe) || a.i - b.i);
  }, [data, recipe, chosen, people, days, prefs.stores, prefs.saved, atHome]);
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.querySelector('button')?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="replace-backdrop" onClick={onClose}>
      <div className="replace-sheet" role="dialog" aria-modal="true" aria-label="Tilføj tilbehør" onClick={(e) => e.stopPropagation()}>
        <h3 className="replace-title">Tilføj tilbehør</h3>
        <p className="replace-sub">Til {recipe.title}, {people} pers. Prisen er det, tilbehøret lægger oveni.</p>
        <ul className="sides-grid sides-grid--pick" ref={ref}>
          {onNew && (
            <li>
              <button type="button" className="side-add side-add--pick" onClick={onNew}>
                <Plus size={20} />
                <span>Lav dit eget</span>
              </button>
            </li>
          )}
          {options.map(({ recipe: r, added }) => (
            <li key={r.id}>
              <button type="button" className="side-tile side-tile--pick" onClick={() => onOpen(r, added)}>
                <DishArt recipe={r} className="card-photo" />
                <span className="card-shade" aria-hidden="true" />
                <span className="side-tile-text">
                  <span className="side-tile-kind">{KIND_LABEL[r.kind]}</span>
                  <span className="side-tile-title">{r.title}</span>
                </span>
                <span className="glass-chip side-tile-price">{chosen.includes(r.id) ? 'Valgt' : added < 0.5 ? 'Ingen merpris' : `+${kr(added)}`}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="glass-btn wide-text replace-cancel" onClick={onClose}>Luk</button>
      </div>
    </div>
  );
}

// A tilbehør opened on its own (from Gemte): which dish in the week it goes with.
function AttachPicker({ data, side, plan, onPick, onCancel }) {
  const recipes = recipeById(data);
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.querySelector('button')?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  const { starts } = layoutWeek(plan);
  return (
    <div className="replace-backdrop" onClick={onCancel}>
      <div className="replace-sheet" role="dialog" aria-modal="true" aria-label="Tilføj til en ret" onClick={(e) => e.stopPropagation()}>
        <h3 className="replace-title">Hvilken ret skal den med til?</h3>
        <p className="replace-sub">{side.title} følger rettens aften og personer.</p>
        <ul className="week-list" ref={ref}>
          {plan.map((item) => {
            const main = recipes[item.recipeId];
            if (!main) return null;
            const has = (item.sides ?? []).includes(side.id);
            return (
              <li key={item.id}>
                <button type="button" className="week-item" disabled={has} onClick={() => onPick(item.id)}>
                  <DishArt recipe={main} className="week-bg" />
                  <span className="week-shade" aria-hidden="true" />
                  <span className="week-text">
                    <span className="week-title">{main.title}</span>
                    <span className="muted small">
                      {starts[item.id] != null ? DAY_NAMES[starts[item.id]] : 'Ikke plads i ugen'} · {item.people} pers.
                    </span>
                  </span>
                  {has && <span className="replace-diff">Har den</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="glass-btn wide-text replace-cancel" onClick={onCancel}>Annuller</button>
      </div>
    </div>
  );
}

// Choose which dish in the week the new one replaces. The new dish takes over
// that dish's days and people, so the week keeps its length.
function ReplacePicker({ data, recipe, plan, prefs, staples, sides, onPick, onCancel }) {
  const recipes = useMemo(() => Object.fromEntries(data.recipes.map((r) => [r.id, r])), [data]);
  const listRef = useRef(null);
  const opts = { atHome: prefs.atHome, stores: prefs.stores };

  useEffect(() => {
    listRef.current?.querySelector('button')?.focus();
  }, []);

  return (
    <div className="replace-backdrop" onClick={onCancel}>
      <div
        className="replace-sheet" role="dialog" aria-modal="true" aria-label="Erstat en ret"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="replace-title">Hvilken ret skal ud?</h3>
        <p className="replace-sub">{recipe.title} overtager dens dage og personer.</p>
        <ul className="week-list" ref={listRef}>
          {plan.map((item) => {
            const old = recipes[item.recipeId];
            if (!old) return null;
            const before = priceDish(data, expandRecipe(data, old, item.sides, item.added), { ...item, ...opts }).total;
            const after = priceDish(data, expandRecipe(data, recipe, sides), { days: item.days, people: item.people, staples, ...opts }).total;
            const diff = Math.round(after - before);
            return (
              <li key={item.id}>
                <button type="button" className="week-item" onClick={() => onPick(item)}>
                  <DishArt recipe={old} className="week-bg" />
                  <span className="week-shade" aria-hidden="true" />
                  <span className="week-text">
                    <span className="week-title">{old.title}</span>
                    <span className="muted small">
                      {item.days} {item.days === 1 ? 'dag' : 'dage'} · {item.people} pers.
                    </span>
                  </span>
                  <span className={`replace-diff ${diff < 0 ? 'is-cheaper' : ''}`}>
                    {diff === 0 ? 'Samme pris' : `${kr(Math.abs(diff))} ${diff < 0 ? 'billigere' : 'dyrere'}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="glass-btn wide-text replace-cancel" onClick={onCancel}>Annuller</button>
      </div>
    </div>
  );
}

// One ingredient: name, amount, where to buy it and what it costs.
// week: how much of it the rest from the week's bags covers, when adding a dish.
function IngredientBody({ line, storesById, week }) {
  const { source } = line;
  if (week) {
    return (
      <>
        <span className="box-name">{capitalize(line.ing.name)}</span>
        <span className="box-qty">{qty(line.need, line.ing)}</span>
        <span className="box-note">
          {week.buy > 0 ? `${qty(week.fromWeek, line.ing)} fra ugens indkøb · køb ${qty(week.buy, line.ing)}` : 'Fra ugens indkøb'}
        </span>
        <span className="box-foot">
          <span className="box-src" />
          <span className="box-price">{week.cost < 0.5 ? 'Gratis' : `+${kr(week.cost)}`}</span>
        </span>
      </>
    );
  }
  if (!source) {
    return (
      <>
        <span className="box-name">{capitalize(line.ing.name)}</span>
        <span className="box-qty">{qty(line.need, line.ing)}</span>
        <span className="box-note">Har hjemme</span>
      </>
    );
  }
  const { store, note } = sourceParts(source, storesById);
  const exact = isExact(source);
  return (
    <>
      <span className="box-name">{capitalize(line.ing.name)}</span>
      <span className="box-qty">{qty(line.need, line.ing)}</span>
      <span className="box-foot">
        <span className={`box-src ${exact ? '' : 'is-approx'}`}>
          {store && <span className="box-store">{store}</span>}
          <span className="box-kind">{note}</span>
        </span>
        <span className="box-price">{exact ? '' : 'ca. '}{kr(source.cost)}</span>
      </span>
    </>
  );
}

// Seven evenings, Monday first. Every evening the dish is eaten lights up; each is
// switched on and off with a tap, and Dage follows.
function DayPicker({ nights, onTap }) {
  return (
    <div className="counter" role="group" aria-label="Aftener">
      <span className="counter-label">{nights?.length > 1 ? 'Aftener' : 'Aften'}</span>
      <div className="day-picker">
        {DAY_SHORT.map((name, i) => {
          const on = !!nights?.includes(i);
          return (
            <button key={name} type="button" className={on ? 'is-on' : ''} aria-pressed={on} aria-label={DAY_NAMES[i]} onClick={() => onTap(i)}>
              {name.slice(0, 2)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Compact −/+ pill, like the "30 mins / 180° / Oven" pills in the panel.
export function Counter({ label, value, min = 1, max, onChange }) {
  return (
    <div className="counter">
      <span className="counter-label">{label}</span>
      <div className="counter-controls">
        <button type="button" aria-label={`Færre ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
          <Minus size={16} />
        </button>
        <span className="counter-value" aria-live="polite">{value}</span>
        <button type="button" aria-label={`Flere ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}
