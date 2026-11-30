import { describe, it, expect } from 'vitest';
import { isLoose, looseLabel } from './format.js';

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
