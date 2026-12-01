import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchWeek } from './lib/api.js';
import { usePersistent } from './lib/persist.js';
import { keepAdjust, shoppingList, hasAdded } from './lib/pricing.js';
import { archiveWeek } from './lib/rank.js';
import { moveItem, moveRun, placeNights, DAY_NAMES } from './lib/week.js';
import { Onboarding } from './components/Onboarding.jsx';
import { SwipeView } from './components/SwipeView.jsx';
import { DishDetail } from './components/DishDetail.jsx';
import { WeekView } from './components/WeekView.jsx';
import { ListView } from './components/ListView.jsx';
import { HomeView } from './components/HomeView.jsx';
import { LibraryView } from './components/LibraryView.jsx';
import { carryOver, migratePantry, pantryAmounts } from './lib/pantry.js';
import { StorePicker } from './components/StorePicker.jsx';
import { Sheet, Stepper } from './components/ui.jsx';
import { Cards, Calendar, List, Home } from './components/icons.jsx';
import { OwnEditor } from './components/OwnEditor.jsx';
import { OWN, removeEverywhere, toRecipe, upsert, usedIn, copyOf, withAdded } from './lib/own.js';

// pantry: Hjemme, { [ingredientId]: { amount, unit } }.
// picks: the product chosen for an ingredient on the list ({ [ingredientId]: offerId }), kept between weeks.
// sides: the tilbehør last chosen per dish ({ [recipeId]: [sideId] }), kept when a dish is closed without adding it.
const PREFS = { onboarded: false, stores: [], people: 2, diet: 'alle', atHome: [], pantry: {}, saved: [], budget: null, sides: {}, picks: {} };
// Weekly state is tagged with the ISO week and starts fresh when the avis changes.
// extras: products added by hand in "Tilføj vare" ({ id, store, title, price, amount, unit, kind, until, qty }).
// plan items: { id, recipeId, days, people, staples, sides?, added?, day?, nights? } – day 0 = Monday, see lib/week.js;
// sides: tilbehør recipe ids that follow the dish's day, days and people.
// adjust: packs bought beyond what the dishes need, per ingredient (+ and − on the list).
// bought: what the list bought of an ingredient when it was ticked off, so the rest
// of the bag can go into Hjemme when the week ends.
// skip: ingredients taken off the list with the last − ({ [ingredientId]: [planItemId] }),
// not bought and not moved to Hjemme.
const WEEK = { week: null, plan: [], seen: [], checked: [], extras: [], adjust: {}, bought: {}, skip: {} };
// Dishes planned in earlier weeks, so the deck can rest them for a while. Stays on the phone.
const PAST = { weeks: {} };

export default function App() {
  const [fetched, setData] = useState(null);
  // Mine retter og mine tilbehør: the user's own catalog, kept apart from the week.
  const [own, setOwn] = usePersistent('mad.own', OWN);
  const [error, setError] = useState(null);
  const [waiting, setWaiting] = useState(false);
  const [storedPrefs, setPrefs] = usePersistent('mad.prefs', PREFS);
  // The app's dishes and the user's own as one list, so prices, the week and the
  // shopping list treat them alike; picks: the products chosen on the list.
  const data = useMemo(
    () => (fetched ? {
      ...fetched, picks: storedPrefs.picks ?? {},
      recipes: [...fetched.recipes, ...own.recipes.map((r) => toRecipe(r, fetched.ingredients))]
    } : null),
    [fetched, own, storedPrefs.picks]
  );
  // "Har nok" (and the old "har hjemme" list) become normal amounts in Hjemme.
  useEffect(() => {
    if (fetched) setPrefs((p) => migratePantry(p, fetched.ingredients));
  }, [fetched, storedPrefs.atHome, storedPrefs.pantry, setPrefs]);
  // Every price in the app reads atHome: what Hjemme holds, in each ingredient's unit.
  const home = useMemo(
    () => (data ? pantryAmounts(storedPrefs.pantry, data.ingredients) : {}),
    [data, storedPrefs.pantry]
  );
  const prefs = useMemo(() => ({ ...storedPrefs, atHome: home }), [storedPrefs, home]);
  const setPantry = (fn) => setPrefs((p) => ({ ...p, pantry: fn(p.pantry ?? {}) }));
  const [state, setState] = usePersistent('mad.week', WEEK);
  const [past, setPast] = usePersistent('mad.history', PAST);
  const [tab, setTab] = useState('swipe');
  const [sheet, setSheet] = useState(null); // { recipe, item?, mode, fromSwipe? }
  // The editor for an own dish: { course, initial?, day?, onSaved? } – day: the evening
  // a new dish goes on; onSaved: what the dish that asked for a new tilbehør does with it.
  const [editor, setEditor] = useState(null);
  // The category open in the Hjemme tab: 'hjemme', a Gemte or Mine category, or null for the overview.
  const [homeCat, setHomeCat] = useState(null);
  const [freeDay, setFreeDay] = useState(null); // the free evening tapped in the week
  const [storesOpen, setStoresOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const mainRef = useRef(null);

  useEffect(() => {
    let fetchedAt = 0;
    const load = () => {
      fetchedAt = Date.now();
      return fetchWeek({ onWaiting: () => setWaiting(true) }).then(setData);
    };
    load().catch((e) => setError(e.message));

    // Keep prices current: refetch when the app comes back into view or every 15 min.
    // A failed background refresh keeps the prices already shown.
    const STALE_MS = 15 * 60_000;
    const refetchIfStale = () => {
      if (document.visibilityState === 'visible' && Date.now() - fetchedAt > STALE_MS) load().catch(() => {});
    };
    document.addEventListener('visibilitychange', refetchIfStale);
    const timer = setInterval(refetchIfStale, STALE_MS);
    return () => {
      document.removeEventListener('visibilitychange', refetchIfStale);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!data || state.week === data.week) return;
    // A new avis week: remember what was planned before starting fresh.
    setPast((p) => archiveWeek(p, state.week, state.plan.map((i) => i.recipeId)));
    // The old week's dishes count as made: what they used comes off Hjemme, and
    // the rest of every bag ticked off as bought goes into it.
    if (state.week && state.plan.length) {
      const old = shoppingList(data, state.plan, { stores: prefs.stores, atHome: prefs.atHome, adjust: state.adjust });
      setPrefs((p) => {
        const { pantry, added } = carryOver(data, state, p.pantry ?? {}, old.needs);
        return { ...p, pantry, carried: added.length ? { week: data.week, items: added } : null };
      });
    }
    setState({ ...WEEK, week: data.week });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, state.week, state.plan, setState, setPast]);

  const list = useMemo(
    () => (data ? shoppingList(data, state.plan, { stores: prefs.stores, atHome: prefs.atHome, extras: state.extras, adjust: state.adjust, skip: state.skip }) : null),
    [data, state.plan, prefs.stores, prefs.atHome, state.extras, state.adjust, state.skip]
  );
  // What is left of Hjemme once the week's dishes are made: what new dishes can use.
  const homeLeft = useMemo(() => {
    if (!list) return home;
    return Object.fromEntries(Object.entries(list.spare).filter(([id]) => list.spareFrom[id] === 'home'));
  }, [list, home]);
  const week = { adjust: state.adjust, homeLeft };

  const markSeen = (id) => setState((s) => ({ ...s, seen: [...s.seen, id] }));
  const unSee = (id) => setState((s) => ({ ...s, seen: s.seen.filter((x) => x !== id) }));

  const onSkip = (recipe) => {
    markSeen(recipe.id);
    setHistory((h) => [...h, recipe.id]);
  };
  const onLike = (recipe) => {
    markSeen(recipe.id);
    setSheet({ recipe, mode: 'add', fromSwipe: true });
  };
  const onUndo = () => {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    unSee(last);
  };

  const closeSheet = useCallback(() => {
    // Closing after a right swipe without adding puts the card back on top.
    if (sheet?.fromSwipe) unSee(sheet.recipe.id);
    setSheet(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet]);

  // nights: the evenings picked in the dish view, or null to take the first free ones.
  // recipeId: the dish was kept as a copy of the user's own, which the week then uses.
  // added: ingredients added on top of the recipe, for this week.
  const confirm = ({ days, people, staples, nights, sides = [], added = null, recipeId = null }) => {
    const { recipe, item } = sheet;
    setState((s) => {
      const id = item?.id ?? crypto.randomUUID();
      const fields = { recipeId: recipeId ?? recipe.id, days, people, staples, sides, added: hasAdded(added) ? added : undefined };
      let plan = item
        ? s.plan.map((p) => (p.id === item.id ? { ...p, ...fields } : p))
        : [...s.plan, { id, ...fields }];
      if (nights?.length === days) plan = placeNights(plan, id, nights);
      const seen = s.seen.includes(recipe.id) ? s.seen : [...s.seen, recipe.id];
      // Extra packs from + become the new dish's packs, as its price promised.
      const adjust = item ? s.adjust : keepAdjust(data, s.plan, plan, { stores: prefs.stores, atHome: prefs.atHome, adjust: s.adjust });
      return { ...s, plan, seen, adjust };
    });
    setSheet(null);
  };

  // The new dish takes the old one's place, days and people; the old one goes back in the deck.
  const replace = (old, { staples, sides = [], added = null }) => {
    const { recipe } = sheet;
    setState((s) => {
      const plan = s.plan.map((p) => (p.id === old.id
        ? { ...p, id: crypto.randomUUID(), recipeId: recipe.id, staples, sides, added: hasAdded(added) ? added : undefined }
        : p));
      const seen = s.seen.filter((x) => x !== old.recipeId);
      return { ...s, plan, seen: seen.includes(recipe.id) ? seen : [...seen, recipe.id] };
    });
    setSheet(null);
  };

  // The tilbehør last chosen for a dish, so it is there the next time the dish is opened.
  const rememberSides = (recipeId, sides) => setPrefs((p) => ({ ...p, sides: { ...(p.sides ?? {}), [recipeId]: sides } }));
  // A tilbehør opened on its own from the week: taking it off its dish.
  const removeSide = () => {
    const { recipe, item } = sheet;
    setState((s) => ({ ...s, plan: s.plan.map((p) => (p.id === item.id ? { ...p, sides: (p.sides ?? []).filter((x) => x !== recipe.id) } : p)) }));
    const main = data.recipes.find((r) => r.id === item.recipeId);
    if (main) rememberSides(main.id, (item.sides ?? []).filter((x) => x !== recipe.id));
    setSheet(null);
  };

  const remove = () => {
    const { item, recipe } = sheet;
    let before = null;
    setState((s) => {
      before = { plan: s.plan, seen: s.seen };
      return { ...s, plan: s.plan.filter((p) => p.id !== item.id), seen: s.seen.filter((x) => x !== recipe.id) };
    });
    setSheet(null);
    showUndo("Retten er fjernet fra ugen", () => setState((s) => ({ ...s, ...before })));
  };
  // A short "Fortryd" after something is removed; it goes away by itself.
  const [undo, setUndo] = useState(null); // { text, restore, key }
  const showUndo = (text, restore) => setUndo({ text, restore, key: Date.now() });

  // Saving an own dish: it goes in the catalog, and a new one made from a free
  // evening goes on that evening too.
  const saveOwn = (dish) => {
    const { day, onSaved } = editor;
    setOwn((o) => upsert(o, dish));
    if (day != null) {
      const id = crypto.randomUUID();
      setState((s) => ({ ...s, plan: moveItem([...s.plan, { id, recipeId: dish.id, days: 1, people: dish.serves, staples: [], sides: [] }], id, day) }));
    }
    onSaved?.(dish.id);
    setEditor(null);
  };
  // Deleting takes the dish out of the catalog and of everything that uses it.
  const deleteOwn = (id) => {
    const next = removeEverywhere({ store: own, week: state, prefs: storedPrefs }, id);
    setOwn(next.store);
    setState(next.week);
    setPrefs(next.prefs);
    if (sheet?.recipe.id === id) setSheet(null);
    setEditor(null);
  };
  // A dish with what the user added, kept as "Ret à la Navn" in the catalog. → its id
  const saveCopy = (recipe, added, name) => {
    const dish = copyOf(recipe, added, name, data.ingredients, own);
    setOwn((o) => upsert(o, dish));
    if (name && name !== storedPrefs.name) setPrefs((p) => ({ ...p, name }));
    return dish.id;
  };
  const saveIntoOwn = (id, added) => setOwn((o) => {
    const dish = o.recipes.find((r) => r.id === id);
    return dish ? upsert(o, withAdded(dish, added, data.ingredients)) : o;
  });
  const editOwn = (id) => {
    const initial = own.recipes.find((r) => r.id === id);
    if (initial) setEditor({ course: initial.course, initial });
  };
  const showHome = (cat) => {
    setHomeCat(cat);
    setTab('home');
  };

  // Tapping + again buys one more; minus takes one off and removes the last.
  const addExtra = (item) => setState((s) => {
    const found = s.extras.find((x) => x.id === item.id);
    const extras = found
      ? s.extras.map((x) => (x.id === item.id ? { ...x, qty: x.qty + 1 } : x))
      : [...s.extras, { id: item.id, store: item.store, title: item.title, price: item.price, amount: item.amount,
          unit: item.unit, kind: item.kind, until: item.until, ing: item.ing ?? null, qty: 1 }];
    return { ...s, extras };
  });
  const removeExtra = (id) => setState((s) => ({
    ...s,
    extras: s.extras.flatMap((x) => (x.id !== id ? [x] : x.qty > 1 ? [{ ...x, qty: x.qty - 1 }] : [])),
    checked: s.checked.filter((c) => c !== `x-${id}`)
  }));

  // + and − on the list. The last − takes a dish's ingredient off the list for the
  // dishes that need it now; it is not bought and does not go into Hjemme.
  const skip = (item) => setState((s) => {
    const adjust = { ...s.adjust };
    delete adjust[item.id];
    return {
      ...s, adjust,
      skip: { ...(s.skip ?? {}), [item.id]: Object.keys(item.byItem) },
      checked: s.checked.filter((c) => c !== item.id)
    };
  });
  const unskip = (id) => setState((s) => {
    const next = { ...(s.skip ?? {}) };
    delete next[id];
    return { ...s, skip: next };
  });
  const step = (item, d) => {
    if (item.extra) return d > 0 ? addExtra(item.extra) : removeExtra(item.extra.id);
    if (d < 0 && item.source.packs <= 1) return skip(item);
    setState((s) => ({ ...s, adjust: { ...s.adjust, [item.id]: (s.adjust?.[item.id] ?? 0) + d } }));
  };
  // A product from the search that a dish line already buys counts on that line,
  // so adding the same agurk gives "3 × Agurk" instead of a second row.
  const lines = list ? list.groups.flatMap((g) => g.items) : [];
  const lineOf = (productId) => lines.find((i) => !i.extra && i.source.offer?.id === productId);
  const countOf = (product) => {
    const line = lineOf(product.id);
    if (line) return { n: line.source.packs };
    return { n: state.extras.find((x) => x.id === product.id)?.qty ?? 0 };
  };
  const stepProduct = (product, d) => {
    const line = lineOf(product.id);
    if (line) return step(line, d);
    if (d > 0) addExtra(product);
    else removeExtra(product.id);
  };

  const toggleIn = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  if (error) {
    return (
      <div className="center-screen">
        <p className="deck-empty-title">Kunne ikke hente ugens tilbud</p>
        <p className="muted">{error}</p>
        <button type="button" className="primary" onClick={() => location.reload()}>Prøv igen</button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="center-screen">
        <div className="loader" aria-hidden="true" />
        <p className="muted">{waiting ? 'Henter ugens tilbudsaviser … første gang tager det et minut' : 'Henter ugens tilbud …'}</p>
      </div>
    );
  }
  if (!prefs.onboarded) {
    return <Onboarding data={data} onDone={({ stores, people }) => setPrefs((p) => ({ ...p, stores, people, onboarded: true }))} />;
  }

  const days = state.plan.reduce((sum, i) => sum + i.days, 0);
  // The open dish as it is now, so an edit shows at once; gone when it was deleted.
  const open = sheet && data.recipes.find((r) => r.id === sheet.recipe.id);

  return (
    <div className="app">
      <main className="main" ref={mainRef}>
        {tab === 'swipe' && (
          <SwipeView
            data={data} prefs={prefs} setPrefs={setPrefs} plan={state.plan} seen={state.seen} past={past} week={week}
            budgetLeft={prefs.budget && list ? prefs.budget - list.total : null}
            onSkip={onSkip} onLike={onLike} onUndo={onUndo} canUndo={history.length > 0}
            onOpen={(recipe) => setSheet({ recipe, mode: 'add' })}
            onStores={() => setStoresOpen(true)} onPeople={() => setPeopleOpen(true)}
            onReset={() => setState((s) => ({ ...s, seen: s.seen.filter((id) => s.plan.some((p) => p.recipeId === id)) }))}
          />
        )}
        {tab === 'week' && (
          <WeekView
            data={data} plan={state.plan} prefs={prefs} list={list} scroller={mainRef} week={week}
            onOpen={(recipe, item) => setSheet({ recipe, item, mode: 'edit' })}
            onOpenSide={(side, item) => setSheet({ recipe: side, item, mode: 'side' })}
            onMove={(id, from, day) => setState((s) => ({ ...s, plan: moveRun(s.plan, id, from, day) }))}
            onSuggest={(recipe) => setSheet({ recipe, mode: 'add' })}
            onSwipe={() => setTab('swipe')} onFree={setFreeDay} onNew={() => setEditor({ course: 'main' })}
            onBudget={(budget) => setPrefs((p) => ({ ...p, budget }))}
          />
        )}
        {tab === 'list' && (
          <ListView
            data={data} list={list} checked={state.checked} stores={prefs.stores}
            countOf={countOf} onStep={step} onStepProduct={stepProduct}
            onCheck={(id) => setState((s) => {
              const bought = { ...(s.bought ?? {}) };
              if (s.checked.includes(id)) delete bought[id];
              else if (list.needs[id]) bought[id] = list.needs[id].bought;
              return { ...s, checked: toggleIn(s.checked, id), bought };
            })}
            onUnskip={unskip}
            onDelete={(item) => (item.extra
              ? setState((s) => ({ ...s, extras: s.extras.filter((x) => x.id !== item.extra.id), checked: s.checked.filter((c) => c !== item.id) }))
              : skip(item))}
            onPick={(id, offerId) => setPrefs((p) => {
              const picks = { ...(p.picks ?? {}) };
              if (offerId) picks[id] = offerId;
              else delete picks[id];
              return { ...p, picks };
            })}
            onBackHome={(id) => setPantry((pantry) => { const next = { ...pantry }; delete next[id]; return next; })}
          />
        )}
        {tab === 'home' && homeCat === 'hjemme' && (
          <HomeView
            data={data} prefs={prefs} pantry={storedPrefs.pantry ?? {}} onChange={setPantry} week={week}
            carried={storedPrefs.carried} onDismissCarried={() => setPrefs((p) => ({ ...p, carried: null }))}
            onOpen={(recipe) => setSheet({ recipe, mode: 'add' })} onBack={() => setHomeCat(null)}
            under={(
              <LibraryView
                data={data} prefs={prefs} plan={state.plan} week={week} cat={null} onCat={() => {}}
                pantryCount={Object.keys(storedPrefs.pantry ?? {}).length} carried={storedPrefs.carried?.items?.length > 0}
                onOpen={() => {}} onNew={() => {}}
              />
            )}
            onDeleted={(id, entry, name) => showUndo(`${name} er slettet`, () => setPantry((p) => ({ ...p, [id]: entry })))}
          />
        )}
        {tab === 'home' && homeCat !== 'hjemme' && (
          <LibraryView
            data={data} prefs={prefs} plan={state.plan} week={week} cat={homeCat} onCat={setHomeCat}
            pantryCount={Object.keys(storedPrefs.pantry ?? {}).length} carried={storedPrefs.carried?.items?.length > 0}
            onOpen={(recipe) => setSheet({ recipe, mode: recipe.course === 'side' ? 'side' : 'add' })}
            onNew={(course) => setEditor({ course })}
          />
        )}
      </main>

      <nav className="tabbar" aria-label="Hovedmenu">
        <TabButton id="swipe" tab={tab} setTab={setTab} icon={<Cards />} label="Swipe" />
        <TabButton id="week" tab={tab} setTab={setTab} icon={<Calendar />} label="Uge" badge={days || null} />
        <TabButton id="home" tab={tab} setTab={(id) => { if (tab === 'home') setHomeCat(null); setTab(id); }} icon={<Home />} label="Hjemme" badge={Object.keys(storedPrefs.pantry ?? {}).length || null} />
        <TabButton id="list" tab={tab} setTab={setTab} icon={<List />} label="Indkøb" />
      </nav>

      {open && (
        <DishDetail
          key={sheet.recipe.id + (sheet.item?.id ?? '')}
          data={data} recipe={open} item={sheet.item} mode={sheet.mode} prefs={prefs} plan={state.plan} week={week}
          onToggleSave={(id) => setPrefs((p) => ({ ...p, saved: toggleIn(p.saved, id) }))}
          onSaveCopy={saveCopy} onSaveOwn={saveIntoOwn} catalog={own}
          onEdit={editOwn} onNewSide={(onSaved) => setEditor({ course: 'side', onSaved })}
          onAttach={(itemId) => {
            setState((s) => ({ ...s, plan: s.plan.map((p) => (p.id === itemId && !(p.sides ?? []).includes(open.id) ? { ...p, sides: [...(p.sides ?? []), open.id] } : p)) }));
            setSheet(null);
            setTab('week');
          }}
          onConfirm={confirm} onReplace={replace} onRemove={remove} onClose={closeSheet} onSides={rememberSides}
          {...(sheet.mode === 'side' && sheet.item ? {
            parent: { title: data.recipes.find((r) => r.id === sheet.item.recipeId)?.title, days: sheet.item.days, people: sheet.item.people },
            chosen: true, onToggleSide: removeSide,
            sharedStaples: state.plan.find((p) => p.id === sheet.item.id)?.staples ?? [],
            onToggleSharedStaple: (id) => setState((s) => ({
              ...s, plan: s.plan.map((p) => (p.id === sheet.item.id ? { ...p, staples: toggleIn(p.staples ?? [], id) } : p))
            }))
          } : {})}
        />
      )}

      <Sheet open={freeDay != null} onClose={() => setFreeDay(null)} label="Ledig aften">
        <h2 className="sheet-title">{freeDay != null ? DAY_NAMES[freeDay] : ''}</h2>
        <div className="choice-list">
          <button type="button" className="choice" onClick={() => { setFreeDay(null); setTab('swipe'); }}>
            <strong>Find en ret</strong><span>Swipe i ugens retter</span>
          </button>
          {own.recipes.some((r) => r.course === 'main') && (
            <button type="button" className="choice" onClick={() => { setFreeDay(null); showHome('mine-retter'); }}>
              <strong>Mine retter</strong><span>Vælg en, du har lavet før</span>
            </button>
          )}
          <button type="button" className="choice" onClick={() => { setEditor({ course: 'main', day: freeDay }); setFreeDay(null); }}>
            <strong>Lav din egen ret</strong><span>Navn og varer – den gemmes i Mine retter</span>
          </button>
        </div>
      </Sheet>

      {editor && (
        <OwnEditor
          key={`edit-${editor.initial?.id ?? 'new'}`}
          data={data} prefs={prefs} course={editor.course} initial={editor.initial}
          inUse={editor.initial ? usedIn(state, editor.initial.id) : 0}
          confirmLabel={editor.day != null ? `Gem og tilføj til ${DAY_NAMES[editor.day].toLowerCase()}` : editor.onSaved ? 'Gem og tilføj til retten' : null}
          onSave={saveOwn} onDelete={deleteOwn} onClose={() => setEditor(null)}
        />
      )}

      <Sheet open={peopleOpen} onClose={() => setPeopleOpen(false)} label="Personer">
        <div>
          <h2 className="sheet-title">Hvor mange spiser med?</h2>
          <p className="muted small">Bruges, når du tilføjer en ret. Du kan stadig ændre det for hver ret.</p>
        </div>
        <Stepper label="Personer" value={prefs.people} onChange={(people) => setPrefs((p) => ({ ...p, people }))} />
        <button type="button" className="primary wide" onClick={() => setPeopleOpen(false)}>Færdig</button>
      </Sheet>

      {undo && <UndoToast key={undo.key} text={undo.text} onUndo={() => { undo.restore(); setUndo(null); }} onDone={() => setUndo(null)} />}

      <Sheet open={storesOpen} onClose={() => setStoresOpen(false)} label="Butikker">
        <h2 className="sheet-title">Hvor handler du?</h2>
        <StorePicker
          stores={data.stores} selected={prefs.stores}
          onChange={(stores) => stores.length && setPrefs((p) => ({ ...p, stores }))}
        />
        <p className="muted small">Tilbud fra uge {data.week.split('-W')[1]} · {data.stores.reduce((n, s) => n + s.offerCount, 0)} madvarer på tilbud</p>
        <button type="button" className="primary wide" onClick={() => setStoresOpen(false)}>Færdig</button>
      </Sheet>
    </div>
  );
}

function TabButton({ id, tab, setTab, icon, label, badge }) {
  return (
    <button
      type="button" className={`tab ${tab === id ? 'is-on' : ''}`}
      aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}
    >
      <span className="tab-icon">{icon}{badge ? <span className="badge">{badge}</span> : null}</span>
      <span className="tab-label">{label}</span>
    </button>
  );
}

// "Retten er fjernet · Fortryd" above the tab bar, for five seconds.
function UndoToast({ text, onUndo, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 5000);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="toast toast--undo" role="status">
      <span>{text}</span>
      <button type="button" onClick={onUndo}>Fortryd</button>
    </div>
  );
}
