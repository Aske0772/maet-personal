const kr0 = new Intl.NumberFormat('da-DK', { maximumFractionDigits: 0 });
const num1 = new Intl.NumberFormat('da-DK', { maximumFractionDigits: 1 });
const num2 = new Intl.NumberFormat('da-DK', { maximumFractionDigits: 2 });

export const kr = (n) => `${kr0.format(Math.round(n))} kr`;

// A single product's shelf price as printed: "12,95 kr".
const kr2 = new Intl.NumberFormat('da-DK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const krPrice = (n) => `${kr2.format(n)} kr`;

// "agurk, tomat og salat"
export const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} og ${xs.at(-1)}`);

// Per-portion prices are small, so keep one decimal below 10 kr.
export const krSmall = (n) => (n < 10 ? `${num1.format(n)} kr` : kr(n));

// A recipe quantity in kitchen language: "450 g", "1,2 kg", "2 spsk", "3 fed".
export function qty(need, ing) {
  if (ing.unit === 'g') {
    if (ing.staple && need <= 12) return need <= 3 ? 'en knivspids' : `${num1.format(need / 5)} tsk`;
    if (need >= 1000) return `${num1.format(need / 1000)} kg`;
    return `${Math.max(5, Math.round(need / 5) * 5)} g`;
  }
  if (ing.unit === 'ml') {
    if (need <= 45) return need < 10 ? `${num1.format(need / 5)} tsk` : `${num1.format(need / 15)} spsk`;
    if (need >= 1000) return `${num1.format(need / 1000)} l`;
    return `${num1.format(need / 100)} dl`;
  }
  // Up to the next half, but 0,52 stk is still ½ (shares of a recipe for 4 are not exact).
  const n = Math.max(0.5, Math.ceil(need * 2 - 0.1) / 2);
  const label = ing.label ?? 'stk';
  return `${num1.format(n)} ${label}`;
}

// A recipe line we have no ingredient for, as the recipe writes it: "½ l karrysauce".
export function freeQty(amount, unit) {
  if (amount == null) return '';
  const n = amount >= 10 ? Math.round(amount) : Math.round(amount * 4) / 4;
  return [num2.format(n), unit].filter(Boolean).join(' ');
}

// A partly covered ingredient: "500 g af 600 g kartofler".
export const partLabel = ({ have, need }, ing) => `${qty(have, ing)} af ${qty(need, ing)} ${ing.name}`;

// Size of one pack as printed in the avis.
export function packSize(amount, ing) {
  if (ing.unit === 'g') return amount >= 1000 ? `${num1.format(amount / 1000)} kg` : `${Math.round(amount)} g`;
  if (ing.unit === 'ml') return amount >= 1000 ? `${num1.format(amount / 1000)} l` : `${Math.round(amount / 10) / 10} dl`;
  return `${num1.format(amount)} ${ing.label ?? 'stk'}`;
}

// Where a price comes from, split for a compact box: the store, and what kind of price it is.
export function sourceParts(source, storesById) {
  const store = source.offer ? storesById[source.offer.store]?.name : null;
  switch (source.kind) {
    case 'tilbud': {
      const day = new Date(source.offer.until).toLocaleDateString('da-DK', { weekday: 'short' });
      return { store, note: `tilbud til ${day}` };
    }
    case 'fast': return { store, note: 'fast pris' };
    case 'hylde': return { store, note: 'hyldepris' };
    case 'reference': return { store, note: 'vejledende' };
    default: return { store: null, note: 'anslået' };
  }
}

// "i dag kl. 10.15", "i går kl. 18.02" or "24.10 kl. 09.00"
export function updatedLabel(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const time = d.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  const day = days === 0 ? 'i dag' : days === 1 ? 'i går' : d.toLocaleDateString('da-DK', { day: 'numeric', month: 'numeric' });
  return `${day} kl. ${time}`;
}

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// A catalog product's pack size: SI amount (kg, l, pcs) → "175 g", "1,5 l", "4 stk".
export function productSize(amount, unit) {
  if (!(amount > 0)) return '';
  if (unit === 'kg') return amount >= 1 ? `${num1.format(amount)} kg` : `${Math.round(amount * 1000)} g`;
  if (unit === 'l') return amount >= 1 ? `${num1.format(amount)} l` : `${num1.format(amount * 100)} cl`;
  return `${num1.format(amount)} stk`;
}

// Loose produce priced per piece ("Løse kartofler · 70 g", "Tomater vej selv"): you
// pick them one at a time, so a dish needs pieces, not grams.
export function isLoose(offer) {
  if (!offer?.title || offer.sizeUnit !== 'kg' || !(offer.size <= 0.3)) return false;
  return /(^|[^a-zæøå])løs(e|t)?([^a-zæøå]|$)|vej selv|pr\.? ?stk/i.test(offer.title);
}

// "2 løse · ca. 140 g": what you put in the bag for a loose product.
export function looseLabel(source) {
  const o = source.offer;
  return `${source.packs} løse · ca. ${productSize(o.size * source.packs, 'kg')}`;
}

// What you take off the shelf for a dish: "1 × 500 g", "2 stk", "2 løse · ca. 140 g".
// The price next to it is for all of it, not for the part the dish uses.
export function buyLabel(source, ing) {
  const o = source.offer;
  const n = source.packs;
  if (isLoose(o)) return looseLabel(source);
  if (o?.sizeUnit === 'pcs' || (!o?.size && ing.unit === 'stk')) {
    const per = o?.size ?? source.packSize;
    return per === 1 || !(per > 0) ? `${num1.format(n)} stk` : `${n} × ${num1.format(per)} stk`;
  }
  const size = o?.size ? productSize(o.size, o.sizeUnit) : packSize(source.packSize, ing);
  // A knoldselleri sold by weight is still one knoldselleri: "1 stk · 500 g".
  if (ing.unit === 'stk') return `${n} stk · ${n === 1 ? size : `${n} × ${size}`}`;
  return n === 1 ? size : `${n} × ${size}`;
}

// What is left of the bought packs once the dish is made, or '' when it is next to nothing.
// It stays for the week's other dishes.
export function restLabel(source, need, ing) {
  const rest = source.packs * source.packSize - need;
  if (!(rest > source.packSize * 0.05)) return '';
  // Counted things: whole halves only, rounded down, so it never promises more than is left.
  // A knoldselleri bought by weight: what is left is weighed too.
  if (ing.unit === 'stk' && source.offer?.sizeUnit === 'kg' && ing.gPerStk) {
    return `ca. ${Math.round((rest * ing.gPerStk) / 10) * 10} g til overs`;
  }
  if (ing.unit === 'stk') {
    const halves = Math.floor(rest * 2 + 0.1) / 2;
    return halves > 0 ? `ca. ${num1.format(halves)} ${ing.label ?? 'stk'} til overs` : 'lidt til overs';
  }
  return `ca. ${qty(rest, ing)} til overs`;
}

// "68,6 kr/kg" – only for weight and volume, where comparing makes sense.
export function unitPrice(price, amount, unit) {
  if (!(amount > 0) || !(price > 0) || (unit !== 'kg' && unit !== 'l')) return '';
  return `${num1.format(price / amount)} kr/${unit}`;
}
