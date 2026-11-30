// Tilbehør for a main course: which sides fit it, best first. Nothing here is kept
// by hand – what a dish lacks, its cuisine and its diet all come from its
// ingredients, so a newly imported dish or side gets suggestions without any
// pairing table.
import { expandRecipe, isSide, priceDish } from './pricing.js';

// The filling part of a meal: potatoes, rice, pasta, bread and the like.
const STARCH = new Set([
  'kartofler', 'sode_kartofler', 'ris', 'basmatiris', 'brune_ris', 'risottoris', 'pasta', 'spaghetti', 'penne',
  'pastaskruer', 'fettuccine', 'fuldkornspasta', 'orzo', 'frisk_pasta', 'tortellini', 'ravioli', 'lasagneplader',
  'friske_lasagneplader', 'nudler', 'risnudler', 'fuldkornsnudler', 'couscous', 'bulgur', 'quinoa', 'perlespelt',
  'polenta', 'tortillas', 'pita', 'fladbroed', 'naan', 'burgerboller', 'brod', 'groft_brod', 'rugbroed', 'landbroed',
  'flute', 'toastbroed', 'ciabatta', 'ciabattaboller', 'pizzadej', 'butterdej', 'taertedej', 'filodej', 'linser',
  'belugalinser', 'groenne_linser', 'kikaerter', 'hvedemel', 'rodfrugter'
]);
// Vegetables that make a meal green – not the onion, garlic, lemon and herbs every dish has.
const NOT_GREEN = new Set(['loeg', 'roedloeg', 'skalotteloeg', 'hvidloeg', 'citron', 'lime', 'ingefaer', 'frisk_chili',
  'roed_chili', 'groen_chili', 'forarsloeg', 'kartofler', 'sode_kartofler']);

const CUISINE = {
  asiatisk: ['soja', 'sesamolie', 'ingefaer', 'riseddike', 'fiskesauce', 'woksauce', 'karrypasta', 'kokosmaelk',
    'teriyakisauce', 'hoisinsauce', 'sriracha', 'sambal_oelek', 'risnudler', 'nudler', 'pak_choi', 'bonnespirer', 'citrongraes'],
  indisk: ['garam_masala', 'karry', 'gurkemeje', 'naan', 'mangochutney', 'kardemomme'],
  mexicansk: ['tortillas', 'tacokrydderi', 'tacosauce', 'nachos', 'tortillachips', 'jalapenos', 'sorte_bonner', 'avocado'],
  italiensk: ['parmesan', 'pastaost', 'pecorino', 'mozzarella', 'burrata', 'pesto', 'groen_pesto', 'roed_pesto',
    'basilikum', 'parmaskinke', 'serranoskinke', 'guanciale', 'ricotta', 'mascarpone'],
  middelhav: ['feta', 'oliven', 'sorte_oliven', 'halloumi', 'aubergine', 'kikaerter', 'graesk_yoghurt', 'oregano']
};

const ids = (recipe) => recipe.ingredients.map(({ id }) => id);

// What a dish has: the filling part, something green, and which kitchen it leans to.
export function profile(data, recipe) {
  const list = ids(recipe);
  const starch = list.some((id) => STARCH.has(id));
  const green = list.some((id) => data.ingredients[id]?.cat === 'gront' && !NOT_GREEN.has(id) && data.ingredients[id]?.label !== 'bundt');
  const hits = Object.entries(CUISINE).map(([name, keys]) => [name, list.filter((id) => keys.includes(id)).length]);
  const [cuisine, n] = hits.sort((a, b) => b[1] - a[1])[0];
  return { starch, green, cuisine: n >= 2 ? cuisine : null };
}

// What a side brings to the plate.
const FILLS = { kartofler: 'starch', korn: 'starch', brod: 'starch', salat: 'green', groent: 'green', dip: null };
export const KIND_LABEL = { kartofler: 'Kartofler', korn: 'Ris og korn', brod: 'Brød', salat: 'Salat', groent: 'Grønt', dip: 'Dip', eget: 'Mit eget' };

// A vegetarian dish gets vegetarian sides; a fish dish no meat on the side.
const dietFits = (main, side) => side.diet === 'vegetar' || (main.diet === 'kod') || (main.diet === 'fisk' && side.diet === 'fisk');

// Every side that fits the dish, with what it adds to the price for the dish's
// people and days next to the sides already chosen, best first: what the dish
// lacks, the same kitchen, then the price.
export function sideOptions(data, main, chosen, { people, days, stores, atHome = {} }) {
  const p = profile(data, main);
  const base = priceDish(data, expandRecipe(data, main, chosen), { people, days, stores, atHome }).total;
  return data.recipes
    .filter((r) => isSide(r) && dietFits(main, r))
    .map((side) => {
      const s = profile(data, side);
      const fills = FILLS[side.kind];
      const lacking = (fills === 'starch' && !p.starch) || (fills === 'green' && !p.green);
      const cuisine = s.cuisine && p.cuisine ? (s.cuisine === p.cuisine ? 2 : -2) : 0;
      const added = chosen.includes(side.id)
        ? 0
        : priceDish(data, expandRecipe(data, main, [...chosen, side.id]), { people, days, stores, atHome }).total - base;
      return { recipe: side, added: Math.max(0, added), score: (lacking ? 3 : 0) + cuisine, lacking };
    })
    .sort((a, b) => b.score - a.score || a.added - b.added);
}
