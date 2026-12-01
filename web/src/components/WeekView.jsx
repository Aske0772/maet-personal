import { useLayoutEffect, useRef } from 'react';
import { DishArt } from './ui.jsx';
import { Chevron } from './icons.jsx';
import { priceDish, suggestions, expandRecipe } from '../lib/pricing.js';
import { kr, krSmall, updatedLabel, andList, partLabel } from '../lib/format.js';
import { layoutWeek, moveRun, runsOf, weekMonday, DAY_SHORT, DAY_NAMES } from '../lib/week.js';
import { useHoldDrag } from '../lib/useHoldDrag.js';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function WeekView({ data, plan, prefs, list, scroller, onOpen, onOpenSide, onMove, onSuggest, onSwipe, onFree = onSwipe, onNew, onBudget, week = {} }) {
  const recipes = Object.fromEntries(data.recipes.map((r) => [r.id, r]));
  const { nights, unplaced } = layoutWeek(plan);
  const placed = plan.filter((p) => nights[p.id]);
  const taken = Array(7).fill(false);
  for (const p of placed) for (const d of nights[p.id]) taken[d] = true;
  // "Ons–Tor + Lør": a dish's evenings, the ones in a row joined.
  const whenOf = (n) => runsOf(n).map((r) => (r.len === 1 ? DAY_SHORT[r.start] : `${DAY_SHORT[r.start]}–${DAY_SHORT[r.start + r.len - 1]}`)).join(' + ');
  const evenings = taken.filter(Boolean).length;

  // Dates for the day labels, and which evening is tonight.
  const monday = weekMonday(data.week);
  const dates = Array.from({ length: 7 }, (_, i) => (monday ? new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i) : null));
  const now = new Date();
  const today = dates.findIndex((d) => d && d.toDateString() === now.toDateString());

  // Dishes that reuse what the week already buys, for one evening at the usual head count.
  const ideas = suggestions(data, plan, {
    stores: prefs.stores, atHome: prefs.atHome, adjust: week.adjust, people: prefs.people,
    filter: (r) => !prefs.diet || prefs.diet === 'alle' || r.diet === prefs.diet
  });

  const gridRef = useRef(null);
  const flipFrom = useRef(null);
  const dayAt = (y) => {
    const rows = [...(gridRef.current?.querySelectorAll('[data-day]') ?? [])].map((el) => el.getBoundingClientRect());
    if (!rows.length || y < rows[0].top - 48 || y > rows[6].bottom + 48) return null;
    const i = rows.findIndex((r) => y < r.bottom + 4);
    return i === -1 ? 6 : i;
  };
  // Measure every card before the move, then slide them from there to their new evening.
  const drop = (id, day) => {
    if (!reducedMotion()) {
      flipFrom.current = Object.fromEntries(
        [...gridRef.current.parentElement.querySelectorAll('[data-flip]')].map((el) => [el.dataset.flip, el.getBoundingClientRect()])
      );
    }
    const [itemId, from] = id.split('@');
    onMove(itemId, from === '' ? null : Number(from), day);
  };
  useLayoutEffect(() => {
    const from = flipFrom.current;
    flipFrom.current = null;
    if (!from || !gridRef.current) return;
    for (const el of gridRef.current.parentElement.querySelectorAll('[data-flip]')) {
      const a = from[el.dataset.flip];
      if (!a) continue;
      for (const run of el.getAnimations()) run.cancel();
      const b = el.getBoundingClientRect();
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
      );
    }
  }, [plan]);

  // Where every other card is on screen right before the target changes – mid-slide
  // included – so the next slide starts from there instead of jumping.
  const liveFrom = useRef(null);
  const beforeTarget = () => {
    liveFrom.current = Object.fromEntries(
      [...(gridRef.current?.querySelectorAll('[data-flip]') ?? [])]
        .filter((el) => !el.classList.contains('is-lifted'))
        .map((el) => [el.dataset.flip, el.getBoundingClientRect().top])
    );
  };
  const { drag, bind } = useHoldDrag({ scroller, dayAt, onDrop: drop, beforeTarget });
  const target = drag?.target != null ? Math.max(0, Math.min(drag.target, 7 - drag.span)) : null;

  // While a dish is held, the others already stand where they would go if it were
  // let go here, and slide there as the finger moves. The held dish keeps its own place
  // in the grid (the finger moves it).
  const [dragItem, dragFrom] = drag ? drag.id.split('@') : [null, null];
  const preview = target != null
    ? layoutWeek(moveRun(plan, dragItem, dragFrom === '' ? null : Number(dragFrom), target)).nights
    : nights;
  const shown = (item) => (item.id === dragItem ? nights[item.id] : preview[item.id] ?? nights[item.id]);
  const shownTaken = Array(7).fill(false);
  for (const p of plan) if (p.id !== dragItem) for (const d of preview[p.id] ?? []) shownTaken[d] = true;
  if (target != null) for (let d = target; d < target + drag.span; d++) shownTaken[d] = true;
  else if (dragItem && nights[dragItem]) for (const d of nights[dragItem]) shownTaken[d] = true;

  // Slide the other dishes to their new evenings whenever the target changes.
  useLayoutEffect(() => {
    const from = liveFrom.current;
    liveFrom.current = null;
    if (!from || !drag || !gridRef.current || reducedMotion()) return;
    for (const el of gridRef.current.querySelectorAll('[data-flip]')) {
      if (el.classList.contains('is-lifted') || from[el.dataset.flip] == null) continue;
      for (const a of el.getAnimations()) a.cancel();
      const dy = from[el.dataset.flip] - el.getBoundingClientRect().top;
      if (Math.abs(dy) < 1) continue;
      el.animate(
        [{ transform: `translateY(${dy}px)` }, { transform: 'none' }],
        { duration: 200, easing: 'cubic-bezier(0.25, 0.9, 0.3, 1)' }
      );
    }
  });

  // A later run of a dish's evenings: the rest of what was cooked on its first evening.
  const restCard = (item, first) => {
    const recipe = recipes[item.recipeId];
    if (!recipe) return null;
    return (
      <button type="button" className="week-item week-item--rest" onClick={() => onOpen(recipe, item)}
        aria-label={`${recipe.title}, rester fra ${DAY_NAMES[first].toLowerCase()}. Hold nede for at flytte.`}>
        <DishArt recipe={recipe} className="week-bg" />
        <span className="week-shade" aria-hidden="true" />
        <span className="week-grip" aria-hidden="true" />
        <span className="week-text">
          <span className="week-title">{recipe.title}</span>
          <span className="muted small">Rester fra {DAY_NAMES[first].toLowerCase()}</span>
        </span>
        <Chevron size={18} className="muted" />
      </button>
    );
  };

  const card = (item, start) => {
    const recipe = recipes[item.recipeId];
    if (!recipe) return null;
    // Its part of the shared packs: two dishes with carrots share one bag and its price.
    const share = list.shares[item.id] ?? priceDish(data, expandRecipe(data, recipe, item.sides, item.added), { ...item, atHome: prefs.atHome, stores: prefs.stores }).total;
    const sides = (item.sides ?? []).map((id) => recipes[id]).filter(Boolean);
    const when = start == null
      ? `${item.days} ${item.days === 1 ? 'dag' : 'dage'}`
      : item.days === 1 ? DAY_NAMES[start] : whenOf(shown(item));
    const main = (
      <button
        type="button" className="week-item" onClick={() => onOpen(recipe, item)}
        aria-label={`${recipe.title}${sides.length ? ` med ${sides.map((x) => x.title).join(' og ')}` : ''}, ${when}. Hold nede for at flytte.`}
      >
        <DishArt recipe={recipe} className="week-bg" />
        <span className="week-shade" aria-hidden="true" />
        <span className="week-grip" aria-hidden="true" />
        <span className="week-text">
          <span className="week-title">{recipe.title}</span>
          <span className="muted small">{when} · {item.people} pers.</span>
        </span>
        <span className="week-price">{kr(share)}</span>
        <Chevron size={18} className="muted" />
      </button>
    );
    if (!sides.length) return main;
    // The dish and its tilbehør in one frame: the dish on top, the sides as small
    // boxes under it. Each opens on its own; the price on the dish is for all of it.
    return (
      <div className="week-combo">
        {main}
        <div className="week-sides">
          {sides.map((side) => (
            <button key={side.id} type="button" className="week-side" onClick={() => onOpenSide(side, item)} aria-label={`Tilbehør: ${side.title}`}>
              <DishArt recipe={side} className="week-bg" />
              <span className="week-shade" aria-hidden="true" />
              <span className="week-side-text">
                <span className="week-side-plus" aria-hidden="true">+</span>
                <span className="week-side-title">{side.title}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>Ugen</h1>
        <span className="muted">{evenings} af 7 aftener</span>
      </header>
      <div className="week-bar" aria-hidden="true">
        {taken.map((on, i) => <span key={i} className={on ? 'is-on' : ''} />)}
      </div>

      {plan.length === 0 ? (
        <div className="empty">
          <p>Ingen retter endnu.</p>
          <button type="button" className="primary" onClick={onSwipe}>Find ugens retter</button>
          {onNew && <button type="button" className="secondary" onClick={onNew}>Lav din egen ret</button>}
        </div>
      ) : (
        <>
          <div className="summary">
            <div className="summary-total">{kr(list.dishTotal)}</div>
            <div className="summary-sub">
              <strong>{krSmall(list.perMeal)}</strong> pr. person pr. måltid · {list.meals} måltider
            </div>
            <div className="summary-fresh">
              Priser opdateret {updatedLabel(data.refreshedAt)}
              {list.approx > 0 && ` · heraf ca. ${kr(list.approx)} vejledende`}
            </div>
            <Budget budget={prefs.budget} total={list.total} onChange={onBudget} />
          </div>
          <div className={`week-grid ${drag ? 'is-dragging' : ''}`} ref={gridRef}>
            {DAY_SHORT.map((name, i) => (
              <div
                key={name} data-day={i} style={{ gridRow: i + 1 }}
                className={`week-day ${i === today ? 'is-today' : ''} ${target != null && i >= target && i < target + drag.span ? 'is-target' : ''}`}
              >
                <span>{name}</span>
                {dates[i] && <small>{i === today ? 'i dag' : `${dates[i].getDate()}.`}</small>}
              </div>
            ))}
            {shownTaken.map((on, i) => !on && (
              <button key={`free-${i}`} type="button" className="week-free" style={{ gridRow: i + 1 }} onClick={() => onFree(i)} aria-label={`${DAY_NAMES[i]}: ledig aften. Find eller lav en ret.`}>
                Ledig aften
              </button>
            ))}
            {target != null && (
              <div className="week-drop" style={{ gridRow: `${target + 1} / span ${drag.span}` }} aria-hidden="true" />
            )}
            {placed.flatMap((item) => runsOf(shown(item)).map((run, k) => (
              <div
                key={`${item.id}#${k}`} data-flip={`${item.id}#${k}`} className="week-slot" style={{ gridRow: `${run.start + 1} / span ${run.len}` }}
                {...bind(`${item.id}@${run.start}`, run.start, run.len)}
              >
                {k === 0 ? card(item, run.start) : restCard(item, shown(item)[0])}
              </div>
            )))}
          </div>
          {unplaced.length > 0 && (
            <section className="week-over" aria-label="Ikke plads i ugen">
              <h2 className="shop-group-title"><span>Ikke plads i ugen</span></h2>
              {unplaced.map((item) => (
                <div key={item.id} data-flip={`${item.id}#u`} className="week-slot" {...bind(`${item.id}@`, null, item.days)}>{card(item, null)}</div>
              ))}
              <p className="shop-group-hint">Træk en ret op på en aften, eller gør en anden ret kortere.</p>
            </section>
          )}

          {ideas.length > 0 && (
            <section className="shop-group" aria-label="Brug det, du allerede har">
              <h2 className="shop-group-title"><span>Brug det, du allerede har</span></h2>
              <ul className="suggest-list">
                {ideas.map(({ recipe, shared, partial, cost, perMeal }) => (
                  <li key={recipe.id}>
                    <button type="button" className="suggest-item" onClick={() => onSuggest(recipe)}>
                      <DishArt recipe={recipe} className="suggest-art" />
                      <span className="shop-text">
                        <span className="shop-name">{recipe.title}</span>
                        {shared.length > 0 && (
                          <span className="suggest-have">Du har allerede {andList(shared.map((id) => data.ingredients[id].name))}</span>
                        )}
                        {partial.length > 0 && (
                          <span className="suggest-part">
                            Du har {andList(partial.map((p) => partLabel(p, data.ingredients[p.id])))} · resten købes
                          </span>
                        )}
                      </span>
                      <span className="suggest-price">
                        <strong>{cost < 0.5 ? 'Gratis' : `+${kr(cost)}`}</strong>
                        <small>{krSmall(perMeal)} pr. portion</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="shop-group-hint">Prisen er det, retten lægger oveni ugens indkøb for {prefs.people} pers. én aften.</p>
            </section>
          )}
        </>
      )}
    </div>
  );
}

// Ugebudget: what the week may cost, and how much of it the list uses (dishes
// and hand-added items). Empty field = no budget.
function Budget({ budget, total, onChange }) {
  const left = budget ? budget - total : null;
  const share = budget ? Math.min(1, total / budget) : 0;
  return (
    <div className="budget">
      <label className="budget-row">
        <span>Ugebudget</span>
        <span className="budget-input">
          <input
            type="number" inputMode="numeric" min="0" step="50" placeholder="Intet"
            value={budget ?? ''} aria-label="Ugebudget i kroner"
            onChange={(e) => onChange(e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))))}
          />
          kr
        </span>
      </label>
      {budget ? (
        <>
          <div className={`shop-progress ${left < 0 ? 'is-over' : ''}`} role="progressbar" aria-label="Brugt af budgettet"
            aria-valuemin={0} aria-valuemax={budget} aria-valuenow={Math.round(total)}>
            <span style={{ width: `${share * 100}%` }} />
          </div>
          <div className={`budget-left ${left < 0 ? 'is-over' : ''}`}>
            {left >= 0 ? `${kr(left)} tilbage` : `${kr(-left)} over budget`}
          </div>
        </>
      ) : null}
    </div>
  );
}
