// Recipe ingredient lines ("2 fed hvidløg, presset", "1½ dl fløde", "1 dåse hakkede
// tomater (400 g)") → { id, qty } in the canonical ingredient's own unit (see
// ingredients.js), so imported recipes are priced like our own.
import { INGREDIENTS } from './ingredients.js';
import { matchName, firstNamed, BY_UNIT } from './ingredient-aliases.js';

export { matchName };

const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const NUM = String.raw`(?:\d+(?:[.,]\d+)?\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛]|\d+\s*\/\s*\d+)`;

// Unit words → [kind, factor]. kind: 'g' (weight), 'ml' (volume), 'stk' (count),
// or a container whose size depends on the ingredient ('daase', 'pakke', 'bundt').
const UNITS = [
  [/^(kg|kilo)$/, ['g', 1000]], [/^(g|gr|gram)$/, ['g', 1]],
  [/^(l|ltr|liter)$/, ['ml', 1000]], [/^dl$/, ['ml', 100]], [/^cl$/, ['ml', 10]], [/^ml$/, ['ml', 1]],
  [/^(spsk|spiseskefuld|spiseskefulde)$/, ['ml', 15]], [/^(tsk|teskefuld|teskefulde)$/, ['ml', 5]],
  [/^(knsp|knivspids|nip|drys)$/, ['ml', 0.5]],
  [/^(stk|styk|stykker)$/, ['stk', 1]], [/^fed$/, ['fed', 1]],
  [/^(dåse|dåser|ds|dase)$/, ['daase', 1]], [/^(pakke|pakker|pk|pakning|bakke|bakker|pose|poser|glas|net)$/, ['pakke', 1]],
  [/^(bundt|bdt|bundter|potte|potter)$/, ['bundt', 1]], [/^(rulle|ruller|plade|plader)$/, ['pakke', 1]],
  [/^(stængel|stængler|stang|stænger)$/, ['kvist', 1]], [/^(håndfuld|håndfulde|hf)$/, ['haandfuld', 1]],
  [/^(skive|skiver)$/, ['skive', 1]], [/^(kvist|kviste|stilk|stilke|blad|blade)$/, ['kvist', 1]]
];

export function parseNumber(s) {
  if (!s) return null;
  s = s.replace(/\s+/g, '');
  if (s.includes('/')) {
    const [a, b] = s.split('/').map(Number);
    return b ? a / b : null;
  }
  const frac = s.match(/[½¼¾⅓⅔⅛]$/);
  const whole = frac ? s.slice(0, -1) : s;
  return (whole ? Number(whole.replace(',', '.')) : 0) + (frac ? FRACTIONS[frac[0]] : 0);
}

// "2-3 gulerødder" → 2.5; "1½ dl" → 1.5.
function leadingAmount(line) {
  const m = line.match(new RegExp(`^(${NUM})(?:\\s*(?:-|–|til)\\s*(${NUM}))?\\s*`));
  if (!m) return { amount: null, rest: line };
  const a = parseNumber(m[1]);
  const b = m[2] ? parseNumber(m[2]) : null;
  return { amount: b ? (a + b) / 2 : a, rest: line.slice(m[0].length) };
}

// Split a line into amount, unit and the name of the thing, plus any weight
// printed in brackets ("1 dåse tomater (400 g)").
export function splitLine(raw) {
  let line = raw.toLowerCase().replace(/\s+/g, ' ').trim();
  const optional = /^(evt\.?|eventuelt|gerne)\s/.test(line) || /\(evt\.?\)/.test(line);
  line = line.replace(/^(evt\.?|eventuelt|gerne|ca\.?|cirka)\s+/, '');
  const bracket = line.match(/\(([^)]*)\)/)?.[1] ?? '';
  const brackets = [...line.matchAll(/\(+([^)]*)\)/g)].map((m) => m[1]);
  const weightHint = bracket.match(new RegExp(`(${NUM})\\s*(g|gram|kg|ml|dl|l)\\b`));
  line = line.replace(/\([^)]*\)/g, ' ');
  const { amount, rest } = leadingAmount(line);
  let name = rest.trim();
  let unit = null;
  let unitWord = null;
  const word = name.match(/^([a-zæøå]+)\.?\s+/);
  if (word) {
    const hit = UNITS.find(([re]) => re.test(word[1]));
    if (hit) {
      unit = hit[1];
      unitWord = word[1];
      name = name.slice(word[0].length);
    }
  }
  // "12 rensede salatblade": leaves, not heads.
  if (!unit && /blade?(?![a-zæøå])/.test(name.split(/,| - /)[0])) unit = ['kvist', 1];
  // "200 g. kyllingebryst, i strimler" → name stops at the first comma; "af"/"à" fillers go.
  const parts = name.split(/,| - | – /);
  // "200 g blandede, tørrede frugter og nødder": the comma sits between two adjectives,
  // so the name goes on to the noun.
  if (parts.length > 1 && /^(blandede|hakkede|tørrede|friske|kogte|revne|frosne|små|store)$/.test(parts[0].trim())) parts.splice(0, 2, `${parts[0].trim()} ${parts[1].trim()}`);
  name = parts[0].replace(/^(af|à|a)\s+/, '').replace(/\s+/g, ' ').trim();
  // What the recipe says about the thing besides its name: "(grøntsagsbouillon)",
  // ", fx penne". An alternative ("(eller madlavningsfløde)") is not the thing.
  const more = [...brackets, ...parts.slice(1)].map((t) => t.trim()).filter((t) => t && !/^-?\s*(eller|el\.|eler)\s/.test(t));
  const hint = weightHint ? { amount: parseNumber(weightHint[1]), unit: weightHint[2] } : null;
  return { amount, unit, unitWord, name, more, optional, hint, raw };
}

const toGrams = { g: 1, gram: 1, kg: 1000, ml: 1, dl: 100, l: 1000 };

// Amount in the canonical ingredient's unit, or null when the units can't be bridged.
export function toIngredientUnit(parsed, id) {
  const ing = INGREDIENTS[id];
  let { amount, unit } = parsed;
  if (amount == null) amount = ing.staple ? 0 : 1;
  const [kind, factor] = unit ?? ['stk', 1];
  const conv = ing.convert ?? {};
  // A container ("1 dåse") is its printed weight when there is one, else the ingredient's own size.
  if (['daase', 'pakke'].includes(kind) && parsed.hint) {
    const g = parsed.hint.amount * (toGrams[parsed.hint.unit] ?? 1);
    return fromBase(ing, amount * g, 'g');
  }
  if (kind === 'daase') return fromBase(ing, amount * (conv.daase ?? 400), ing.unit === 'stk' ? 'g' : ing.unit === 'ml' ? 'ml' : 'g');
  if (kind === 'pakke') return amount * (conv.pakke ?? ing.normal[0]);
  if (kind === 'skive' && conv.skive != null) return amount * conv.skive;
  if (kind === 'bundt' || kind === 'haandfuld' || kind === 'kvist' || kind === 'skive') {
    if (conv[kind] != null) return amount * conv[kind];
    // A slice or a leaf of something we count whole (an agurk, a head of salad) is a small part of it.
    if (ing.unit === 'stk') return kind === 'kvist' ? amount * 0.1 : kind === 'skive' ? amount / 15 : amount;
    if (kind === 'kvist' && ing.gPerStk) return amount * Math.min(15, ing.gPerStk / 15);
    return amount * ({ bundt: 30, haandfuld: 30, kvist: 2, skive: 25 }[kind]);
  }
  if (kind === 'fed') return ing.unit === 'stk' ? amount : amount * 5;
  if (kind === 'skive' && conv.skive != null) return amount * conv.skive;
  if (kind === 'stk') {
    if (ing.unit === 'stk') return amount;
    if (conv.stk != null) return amount * conv.stk;
    if (ing.gPerStk) return amount * ing.gPerStk;
    return null;
  }
  return fromBase(ing, amount * factor, kind);
}

// g or ml → the ingredient's unit.
function fromBase(ing, value, kind) {
  const conv = ing.convert ?? {};
  if (ing.unit === kind) return value;
  if (ing.unit === 'g' && kind === 'ml') return value * (conv.density ?? 1);
  if (ing.unit === 'ml' && kind === 'g') return value / (conv.density ?? 1);
  if (ing.unit === 'stk') {
    if (kind === 'ml' && conv.mlPerStk) return value / conv.mlPerStk;
    const g = ing.gPerStk ?? conv.gPerStk;
    if (g) return (kind === 'ml' ? value * (conv.density ?? 1) : value) / g;
  }
  return null;
}

// Water is free; a section heading ("Mornaysauce", "Til servering:") is not an ingredient.
const FREE = /^((koldt|kogende|varmt|lunkent|stuetempereret|tempereret|håndvarmt|is) )?vand$|^isterninger$|^kolde?$|pastavand|kogevand/;

// One line → { id, qty, optional }, or { free } for something we have no ingredient
// for (it stays in the dish and on the shopping list, without a price), or { skip }
// for water and headings. A line is never turned into the nearest thing we do have. Basisvarer without an amount ("salt og friskkværnet peber", "smør
// til stegning") get a small amount: they are not priced unless you buy them.
export function parseIngredient(raw) {
  const parsed = splitLine(raw);
  if (!parsed.name || FREE.test(parsed.name) || /:$/.test(raw.trim())) return { skip: true };
  const saltPeber = parsed.name.match(/^(groft |fint )?salt\s*(og|&|\/|,)\s*.*peber$/);
  if (saltPeber) {
    return { id: saltPeber[1] === 'groft ' ? 'groft_salt' : 'salt', qty: 3, optional: true, also: 'peber' };
  }
  let id = matchName(parsed.name);
  // A general name made specific by the recipe itself: "2 bouillonterninger (grøntsagsbouillon)".
  const kinds = id && INGREDIENTS[id].variants;
  if (kinds) {
    const kind = firstNamed(`${parsed.name} ${parsed.more.join(' ')}`, kinds);
    if (kind) id = kind === 'timian' ? 'frisk_timian' : kind;
  }
  // "1 tsk chili" is dried, "1 chili" is fresh; "2 kviste timian" is fresh, "1 tsk timian" dried.
  const kind = parsed.unit?.[0];
  if (BY_UNIT[id]?.spoon && kind === 'ml') id = BY_UNIT[id].spoon;
  // "1 kylling" is a whole bird, "500 g kylling" is chicken meat.
  if (BY_UNIT[id]?.whole && (kind == null || kind === 'stk')) id = BY_UNIT[id].whole;
  // "2 spsk timian (friske blade)": the recipe itself says fresh.
  const saysFresh = parsed.more.some((t) => /(^|[^a-zæøå])friske?([^a-zæøå]|$)/.test(t));
  if (BY_UNIT[id]?.fresh && (['kvist', 'bundt', 'haandfuld'].includes(kind) || saysFresh)) id = BY_UNIT[id].fresh;
  const free = { free: { name: parsed.name, amount: parsed.amount, unit: parsed.unitWord }, optional: parsed.optional };
  if (!id) return parsed.amount == null ? { skip: true, heading: parsed.name } : free;
  const ing = INGREDIENTS[id];
  let qty = toIngredientUnit(parsed, id);
  if ((qty == null || qty <= 0) && ing.staple) qty = ing.unit === 'stk' ? 1 : 5;
  if (qty == null && parsed.amount == null) qty = ing.unit === 'stk' ? 1 : ing.normal[0] / 4;
  if (qty == null) return { ...free, reason: `kan ikke omregne ${parsed.unit?.[0]} til ${ing.unit}` };
  return { id, qty: round(qty), optional: parsed.optional };
}

const round = (n) => (n >= 10 ? Math.round(n) : Math.round(n * 100) / 100);
