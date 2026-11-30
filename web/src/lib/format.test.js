import { describe, it, expect } from 'vitest';
import { isLoose, looseLabel, buyLabel, restLabel } from './format.js';

describe('løse varer', () => {
  it('kendes på navnet og en lille vægt pr. stk', () => {
    expect(isLoose({ title: 'Løse kartofler', size: 0.07, sizeUnit: 'kg' })).toBe(true);
    expect(isLoose({ title: 'Tomater vej selv', size: 0.12, sizeUnit: 'kg' })).toBe(true);
    expect(isLoose({ title: 'Kartofler', size: 2, sizeUnit: 'kg' })).toBe(false);
    expect(isLoose({ title: 'Agurk', size: 1, sizeUnit: 'pcs' })).toBe(false);
  });
  it('viser stykker og den samlede vægt', () => {
    expect(looseLabel({ packs: 2, offer: { title: 'Løse kartofler', size: 0.07, sizeUnit: 'kg' } })).toBe('2 løse · ca. 140 g');
  });
});

describe('hvad retten bruger, og hvad du køber', () => {
  const selleri = { name: 'knoldselleri', unit: 'stk', gPerStk: 700 };
  it('½ knoldselleri: du køber en hel pakke og betaler for den', () => {
    const source = { packs: 1, packSize: 0.71, cost: 5, offer: { title: 'Selleri', size: 0.5, sizeUnit: 'kg' } };
    expect(buyLabel(source, selleri)).toBe('1 stk · 500 g');
    expect(restLabel(source, 0.5, selleri)).toBe('ca. 150 g til overs');
    expect(restLabel({ packs: 1, packSize: 1, offer: { title: 'Porre', size: 1, sizeUnit: 'pcs' } }, 0.5, { unit: 'stk' })).toBe('ca. 0,5 stk til overs');
  });
  it('stykvarer og skøn', () => {
    expect(buyLabel({ packs: 2, packSize: 1, offer: { title: 'Porrer', size: 1, sizeUnit: 'pcs' } }, { unit: 'stk' })).toBe('2 stk');
    expect(buyLabel({ packs: 1, packSize: 3, offer: { title: 'Danske Porrer', size: 3, sizeUnit: 'pcs' } }, { unit: 'stk' })).toBe('1 × 3 stk');
    expect(buyLabel({ packs: 1, packSize: 400, kind: 'estimate' }, { unit: 'g' })).toBe('400 g');
    expect(buyLabel({ packs: 2, packSize: 500, offer: { title: 'Nakkefilet', size: 0.5, sizeUnit: 'kg' } }, { unit: 'g' })).toBe('2 × 500 g');
  });
  it('intet til overs, når pakken passer', () => {
    expect(restLabel({ packs: 1, packSize: 400 }, 400, { unit: 'g' })).toBe('');
  });
});
